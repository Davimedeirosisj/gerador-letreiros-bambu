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
    saidas_planejadas: ['projeto.3mf', 'pecas-stl.zip', 'gabarito.svg', 'manual.pdf'],
    status: 'briefing gerado pelo protótipo; motor STL/3MF em implementação'
  };
  const json = JSON.stringify(project, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const downloadLink = $('downloadBriefing');
  if (downloadLink.dataset.url) URL.revokeObjectURL(downloadLink.dataset.url);
  const objectUrl = URL.createObjectURL(blob);
  downloadLink.href = objectUrl;
  downloadLink.dataset.url = objectUrl;
  downloadLink.download = `${(project.texto || 'letreiro').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-projeto.json`;
  $('generatedSummary').textContent = `${project.texto} foi configurado com ${project.dimensoes_mm.largura} mm (${friendlyMeasure(project.dimensoes_mm.largura)}) de largura e ${project.dimensoes_mm.altura} mm (${friendlyMeasure(project.dimensoes_mm.altura)}) de altura. Toque em “Baixar briefing” para salvar o arquivo.`;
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
