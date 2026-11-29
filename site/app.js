const $ = (id) => document.getElementById(id);

const form = $('builderForm');
const fields = ['signText','signStyle','signWidth','signHeight','signDepth','clearance','fontChoice','nozzle','quality','usage','bodyFilament','faceFilament','ledType'];
const limits = { width: { min: 40, max: 10000 }, height: { min: 40, max: 10000 }, depth: { min: 4, max: 180 } };
let lastDimension = 'width';
let proportionRatio = 900 / 260;
let syncingDimensions = false;

function friendlyMeasure(mm) {
  if (mm >= 1000) return `${(mm / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m`;
  return `${(mm / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} cm`;
}

function getLayout(text, width, height) {
  const safeText = text || 'GLOW';
  const columns = Math.max(1, Math.ceil(width / 240));
  const rows = Math.max(1, Math.ceil(height / 240));
  const factors = Array.from(safeText).map((char) => {
    if (char === ' ') return 0.38;
    if ('Iiljt'.includes(char)) return 0.42;
    if ('MWQG'.includes(char)) return 1.08;
    if ('OCDSBU'.includes(char)) return 0.93;
    return 0.78;
  });
  const totalFactor = factors.reduce((sum, value) => sum + value, 0) + Math.max(0, safeText.length - 1) * 0.12;
  let cursor = 0;
  const letters = Array.from(safeText).map((char, index) => {
    const letterWidth = width * ((factors[index] + (index < safeText.length - 1 ? 0.12 : 0)) / totalFactor);
    const start = cursor;
    const end = cursor + letterWidth;
    cursor = end;
    const firstColumn = Math.floor(start / 240) + 1;
    const lastColumn = Math.floor(Math.max(start, end - 0.01) / 240) + 1;
    const firstRow = 1;
    const lastRow = rows;
    const pieces = [];
    for (let row = firstRow; row <= lastRow; row += 1) {
      for (let column = firstColumn; column <= Math.min(columns, lastColumn); column += 1) {
        pieces.push({ row, column, part: pieces.length + 1 });
      }
    }
    return { char: char === ' ' ? 'ESPAÇO' : char, start, end, firstColumn, lastColumn, pieces, split: pieces.length > 1 };
  });
  const plates = [];
  for (let row = 1; row <= rows; row += 1) {
    for (let column = 1; column <= columns; column += 1) {
      const letters = [];
      for (const letter of lettersForLayout(letters, safeText, factors, width, columns, row, column)) letters.push(letter);
      plates.push({ number: (row - 1) * columns + column, row, column, letters });
    }
  }
  return { columns, rows, plates, letters };
}

function lettersForLayout(existing, text, factors, width, columns, row, column) {
  const totalFactor = factors.reduce((sum, value) => sum + value, 0) + Math.max(0, text.length - 1) * 0.12;
  let cursor = 0;
  return Array.from(text).map((char, index) => {
    const letterWidth = width * ((factors[index] + (index < text.length - 1 ? 0.12 : 0)) / totalFactor);
    const start = cursor;
    const end = cursor + letterWidth;
    cursor = end;
    const firstColumn = Math.floor(start / 240) + 1;
    const lastColumn = Math.floor(Math.max(start, end - 0.01) / 240) + 1;
    if (column < firstColumn || column > lastColumn) return null;
    const span = lastColumn > firstColumn;
    const part = column - firstColumn + 1;
    return { label: char === ' ' ? '␠' : char, split: span, part, total: lastColumn - firstColumn + 1 };
  }).filter(Boolean);
}

function renderPlateMap(layout, height) {
  $('divisionSummary').textContent = `${layout.plates.length} mesa${layout.plates.length === 1 ? '' : 's'} · ${layout.columns}×${layout.rows}`;
  $('plateMap').innerHTML = layout.plates.map((plate) => {
    const letters = plate.letters.length ? plate.letters.map((letter) => `<span class="plate-letter${letter.split ? ' split' : ''}" title="${letter.split ? `parte ${letter.part}/${letter.total}` : 'letra completa'}">${letter.label}${letter.split ? `<sup>${letter.part}</sup>` : ''}</span>`).join('') : '<small>Sem letra neste módulo</small>';
    const note = plate.letters.some((letter) => letter.split) ? 'Tem emenda de letra neste módulo' : 'Módulo completo';
    return `<article class="plate-card"><header><strong>Mesa ${plate.number}</strong><span>${Math.min(240, Math.round(240))}×${Math.min(240, Math.round(height))} mm</span></header><div class="plate-letters">${letters}</div><small>${note}</small></article>`;
  }).join('');
}

function escapeScad(value) { return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"'); }

function makeScad(project, layout) {
  const text = escapeScad(project.texto);
  return `// Gerador de Letreiros Bambu - arquivo paramétrico\n// Abra no OpenSCAD e altere "part" para body, face ou back.\n// Dimensões em milímetros. Mesas planejadas: ${layout.plates.length}.\ntext_value = "${text}";\nfont_name = "Liberation Sans:style=Bold";\nsign_width = ${project.dimensoes_mm.largura};\nsign_height = ${project.dimensoes_mm.altura};\ndepth = ${project.dimensoes_mm.profundidade};\nwall = 2.4;\nback = 2.4;\ndiffuser = 1.2;\npart = "body";\n\nmodule glyph_2d() { resize([sign_width, sign_height]) text(text_value, font=font_name, halign="left", valign="baseline"); }\nmodule body() { difference() { linear_extrude(height=depth) glyph_2d(); translate([0,0,back]) linear_extrude(height=depth-back) offset(delta=-wall) glyph_2d(); } }\nmodule face() { linear_extrude(height=diffuser) glyph_2d(); }\nmodule rear() { linear_extrude(height=back) offset(delta=wall) glyph_2d(); }\nif (part == "body") body();\nif (part == "face") face();\nif (part == "back") rear();\n// Layout calculado: ${layout.columns} coluna(s) × ${layout.rows} fileira(s).\n// Divisões: ${layout.letters.filter((letter) => letter.split).map((letter) => `${letter.char} (${letter.firstColumn}-${letter.lastColumn})`).join(', ') || 'nenhuma'}\n`;
}

function makeSvg(project, layout) {
  const width = project.dimensoes_mm.largura;
  const height = project.dimensoes_mm.altura;
  const lines = Array.from({ length: layout.columns - 1 }, (_, index) => { const x = (index + 1) * 240; return `<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="#e58c48" stroke-width="1" stroke-dasharray="6 4"/><text x="${x + 4}" y="16" font-size="10" fill="#9b541a">MESA ${index + 2}</text>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#f7fbf9" stroke="#0e7567" stroke-width="2"/><text x="${width / 2}" y="${height / 2}" text-anchor="middle" dominant-baseline="middle" font-family="Arial" font-weight="700" font-size="${Math.max(28, height * .48)}" fill="#0e7567">${escapeXml(project.texto)}</text>${lines}<text x="8" y="${height - 8}" font-size="10" fill="#5d746c">Gabarito ${width} × ${height} mm · ${layout.plates.length} mesas</text></svg>`;
}

function escapeXml(value) { return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function setDownload(id, content, filename, type) {
  const link = $(id);
  if (link.dataset.url) URL.revokeObjectURL(link.dataset.url);
  const url = URL.createObjectURL(new Blob([content], { type }));
  link.href = url;
  link.dataset.url = url;
  link.dataset.mime = type;
  link._fileContent = content;
  link._fileName = filename;
  link.download = filename;
}

async function saveForDevice(link) {
  const content = link._fileContent;
  const filename = link._fileName || link.download || 'arquivo-letreiro.txt';
  const type = link.dataset.mime || 'application/octet-stream';
  if (!content) return;
  const file = new File([content], filename, { type });
  const canShareFile = navigator.share && navigator.canShare && navigator.canShare({ files: [file] });
  if (canShareFile) {
    try {
      await navigator.share({ files: [file], title: filename, text: 'Arquivo gerado pelo Gerador de Letreiros Bambu' });
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const opened = window.open(url, '_blank', 'noopener');
  if (!opened) window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

['downloadBriefing', 'downloadScad', 'downloadSvg'].forEach((id) => {
  $(id).addEventListener('click', (event) => {
    const isMobile = window.matchMedia('(pointer: coarse)').matches || /iPhone|iPad|Android/i.test(navigator.userAgent);
    if (isMobile) {
      event.preventDefault();
      saveForDevice(event.currentTarget);
    }
  });
});

function updateProject(event) {
  if (event) event.preventDefault();
  const text = ($('signText').value.trim() || 'GLOW').toUpperCase();
  if (event?.target?.id === 'signHeight') lastDimension = 'height';
  if (event?.target?.id === 'signWidth') lastDimension = 'width';
  let width = Math.min(limits.width.max, Math.max(limits.width.min, Number($('signWidth').value) || 900));
  let height = Math.min(limits.height.max, Math.max(limits.height.min, Number($('signHeight').value) || 260));
  const depth = Math.min(limits.depth.max, Math.max(limits.depth.min, Number($('signDepth').value) || 48));

  if ($('keepProportion').checked && !syncingDimensions) {
    if (lastDimension === 'height') {
      width = Math.round(height * proportionRatio);
      if (width < limits.width.min) { width = limits.width.min; height = Math.round(width / proportionRatio); }
    } else {
      height = Math.round(width / proportionRatio);
      if (height < limits.height.min) { height = limits.height.min; width = Math.round(height * proportionRatio); }
    }
    width = Math.min(limits.width.max, Math.max(limits.width.min, width));
    height = Math.min(limits.height.max, Math.max(limits.height.min, height));
  }
  syncingDimensions = true;
  $('signWidth').value = width;
  $('signHeight').value = height;
  $('signDepth').value = depth;
  syncingDimensions = false;
  const usage = $('usage').value;
  const style = $('signStyle').value;
  const segmentsX = Math.ceil(width / 240);
  const segmentsY = Math.ceil(height / 240);
  const modules = segmentsX * segmentsY;
  const partsPerModule = style === 'flat' ? 1 : style === 'panel' ? 4 : style === 'neon' ? 2 : 3;
  const parts = modules * partsPerModule;
  const plates = Math.max(1, Math.ceil(parts / 8));
  const hours = Math.max(1, Math.round((width * height * Math.max(depth, 12)) / 290000));
  const minutes = (hours * 60 + Math.round((width + height) / 20)) % 60;

  $('previewLetter').textContent = text;
  $('previewLetter').style.fontSize = `${Math.max(40, Math.min(92, 110 - text.length * 4))}px`;
  $('measureW').textContent = width;
  $('measureH').textContent = height;
  $('friendlySize').textContent = `${width} mm = ${friendlyMeasure(width)} de largura · ${height} mm = ${friendlyMeasure(height)} de altura`;
  const recommendedMinimum = Math.max(limits.height.min, Math.round((width / proportionRatio) * 0.72));
  $('minimumHeight').textContent = `Altura mínima recomendada para não achatar: ${recommendedMinimum} mm (${friendlyMeasure(recommendedMinimum)})`;
  $('modulesMetric').textContent = modules;
  $('platesMetric').textContent = plates;
  $('partsMetric').textContent = parts;
  $('timeMetric').textContent = `${hours}h ${String(minutes).padStart(2,'0')}m`;
  const layout = getLayout(text, width, height);
  renderPlateMap(layout, height);
  $('modulesMetric').textContent = layout.plates.length;
  $('platesMetric').textContent = layout.plates.length;
  $('previewStage').dataset.style = style;

  const validation = $('validationBox');
  const validationText = $('validationText');
  validation.classList.remove('warning');
  let title = 'Projeto compatível com o fluxo A1';
  let message = `${segmentsX} × ${segmentsY} módulos calculados para a área útil de 250 × 250 mm, com ${$('clearance').value} mm de folga por lado.`;
  if (!$('keepProportion').checked && height < recommendedMinimum) {
    validation.classList.add('warning');
    title = 'Atenção: proporção muito achatada';
    message = `A altura está abaixo do recomendado (${friendlyMeasure(recommendedMinimum)}). Ative “Ajustar proporção automaticamente” para preservar o formato.`;
  }
  if (usage === 'outdoor' && $('bodyFilament').value.startsWith('ASA')) {
    validation.classList.add('warning');
    title = 'Atenção: ASA na A1 aberta';
    message = 'O corpo foi configurado em ASA, mas a A1 é aberta. Para fachada permanente, use impressora fechada ou altere o material.';
  } else if (usage === 'outdoor') {
    validation.classList.add('warning');
    title = 'Uso externo requer revisão';
    message = 'A A1 deve ser tratada como perfil interno. Revise UV, vedação, fixação e fonte antes de produzir uma fachada.';
  } else if ($('bodyFilament').value.includes('ASA')) {
    validation.classList.add('warning');
    title = 'Material fora do perfil A1';
    message = 'ASA exige controle térmico e não é o perfil recomendado para a A1 Combo.';
  }
  $('validationBox').querySelector('strong').textContent = title;
  $('validationText').textContent = message;
}

form.addEventListener('submit', updateProject);
fields.forEach((id) => $(id).addEventListener('input', updateProject));
fields.forEach((id) => $(id).addEventListener('change', updateProject));
$('keepProportion').addEventListener('change', () => {
  if ($('keepProportion').checked) {
    const currentWidth = Number($('signWidth').value);
    const currentHeight = Number($('signHeight').value);
    if (currentWidth > 0 && currentHeight > 0) proportionRatio = currentWidth / currentHeight;
  }
  updateProject();
});

$('resetBtn').addEventListener('click', () => {
  $('signText').value = 'GLOW';
  $('signStyle').value = 'front';
  $('signWidth').value = '900';
  $('signHeight').value = '260';
  $('signDepth').value = '48';
  $('clearance').value = '0.20';
  $('fontChoice').value = 'Manrope ExtraBold';
  $('nozzle').value = '0.4';
  $('quality').value = 'Equilibrada';
  $('usage').value = 'indoor';
  $('bodyFilament').value = 'PLA Matte · Preto';
  $('faceFilament').value = 'PLA Translucent · Branco';
  $('ledType').value = '12 V · branco 4000 K';
  $('keepProportion').checked = true;
  proportionRatio = 900 / 260;
  lastDimension = 'width';
  updateProject();
});

updateProject();

let resizeState = null;
const resizeHandle = $('resizeHandle');
resizeHandle.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  resizeHandle.setPointerCapture(event.pointerId);
  resizeState = { startX: event.clientX, startWidth: Number($('signWidth').value) || 900 };
});
resizeHandle.addEventListener('pointermove', (event) => {
  if (!resizeState) return;
  const nextWidth = Math.round(Math.max(40, Math.min(10000, resizeState.startWidth + (event.clientX - resizeState.startX) * 4)));
  lastDimension = 'width';
  $('signWidth').value = nextWidth;
  updateProject();
});
resizeHandle.addEventListener('pointerup', () => { resizeState = null; });
resizeHandle.addEventListener('pointercancel', () => { resizeState = null; });

$('generateBtn').addEventListener('click', () => {
  updateProject();
  const project = {
    produto: 'Gerador de Letreiros Bambu',
    texto: $('signText').value.trim() || 'GLOW',
    estilo: $('signStyle').value,
    dimensoes_mm: { largura: Number($('signWidth').value), altura: Number($('signHeight').value), profundidade: Number($('signDepth').value) },
    proporcao_travada: $('keepProportion').checked,
    proporcao_largura_altura: Number((Number($('signWidth').value) / Number($('signHeight').value)).toFixed(3)),
    altura_minima_recomendada_mm: Math.max(limits.height.min, Math.round((Number($('signWidth').value) / proportionRatio) * 0.72)),
    impressora: 'Bambu Lab A1 Combo',
    bico_mm: Number($('nozzle').value),
    qualidade: $('quality').value,
    uso: $('usage').value,
    filamento_corpo: $('bodyFilament').value,
    filamento_face: $('faceFilament').value,
    led: $('ledType').value,
    mesas: layout.plates.map((plate) => ({ mesa: plate.number, fileira: plate.row, coluna: plate.column, letras: plate.letters.map((letter) => ({ letra: letter.label, parte: letter.split ? `${letter.part}/${letter.total}` : 'completa' })) })),
    divisoes_por_letra: layout.letters.filter((letter) => letter.split).map((letter) => ({ letra: letter.char, mesas: `${letter.firstColumn}-${letter.lastColumn}` })),
    saidas_planejadas: ['projeto.scad', 'gabarito.svg', 'projeto.json', 'projeto.3mf (próxima integração)', 'pecas-stl.zip (próxima integração)'],
    status: 'pacote paramétrico gerado; STL/3MF dependem do motor de geometria final'
  };
  const json = JSON.stringify(project, null, 2);
  const slug = (project.texto || 'letreiro').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  setDownload('downloadBriefing', json, `${slug}-projeto.json`, 'application/json');
  setDownload('downloadScad', makeScad(project, layout), `${slug}-modelo.scad`, 'text/plain');
  setDownload('downloadSvg', makeSvg(project, layout), `${slug}-gabarito.svg`, 'image/svg+xml');
  const splitText = project.divisoes_por_letra.length ? ` Divisão detectada nas letras: ${project.divisoes_por_letra.map((item) => `${item.letra} (${item.mesas})`).join(', ')}.` : ' Nenhuma letra cruza uma divisão.';
  $('generatedSummary').textContent = `${project.texto} foi dividido em ${layout.plates.length} mesa(s), com ${project.dimensoes_mm.largura} mm (${friendlyMeasure(project.dimensoes_mm.largura)}) de largura e ${project.dimensoes_mm.altura} mm (${friendlyMeasure(project.dimensoes_mm.altura)}) de altura.${splitText} Baixe o SCAD, o mapa SVG e o JSON abaixo.`;
  $('generateResult').hidden = false;
  $('generateResult').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

$('copySummary').addEventListener('click', async () => {
  const text = $('generatedSummary').textContent;
  try {
    await navigator.clipboard.writeText(text);
    $('copySummary').textContent = 'Resumo copiado ✓';
    setTimeout(() => { $('copySummary').textContent = 'Copiar resumo'; }, 1800);
  } catch {
    $('copySummary').textContent = 'Selecione o resumo acima';
  }
});
