import opentype from 'opentype.js';
import manropeUrl from '@fontsource/manrope/files/manrope-latin-800-normal.woff?url';
import montserratUrl from '@fontsource/montserrat/files/montserrat-latin-700-normal.woff?url';
import barlowUrl from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal.woff?url';
import { readLogo, readPng, textOutlines } from './outlines.js';
import { BED, designRules, materials, sourceBounds } from './geometry.js';

const $ = (id) => document.getElementById(id);
const form = $('builderForm');
const fonts = { 'Manrope ExtraBold': manropeUrl, 'Montserrat Bold': montserratUrl, 'Barlow Semi Condensed': barlowUrl };
const fontCache = new Map();
const files = new Map();
const formatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
let worker, timer, sequence = 0, lastAxis = 'width', busy = false;
let plan, logo, logoName, logoSequence = 0, logoLoading = false, logoError;
let source, sourceKey, dimensions, activeRequest, requestCounter = 0;
let dirtyPlan = true;

const svgTag = (name, attrs) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
};
const signedPath = (rings, transform) => rings.map(ring =>
  'M' + ring.map(([x, y]) => transform(x,y).map(n => Number(n.toFixed(3))).join(',')).join('L') + 'Z'
).join('');

function status(message, isError = false) {
  $('generateProgress').textContent = isError ? '' : message;
  $('generateError').hidden = !isError;
  $('generateError').textContent = isError ? message : '';
  $('previewProgress').textContent = message;
  $('previewProgress').classList.toggle('generate-error', isError);
}

function busyState(value) {
  busy = value;
  for (const id of ['generateBtn', 'previewGenerate']) {
    $(id).disabled = value;
    $(id).textContent = value ? 'Preparando arquivos…' : 'Gerar arquivos';
  }
  form.setAttribute('aria-busy', String(value));
}

function clearFiles() {
  for (const { url } of files.values()) URL.revokeObjectURL(url);
  files.clear();
  $('generateResult').hidden = true;
  $('sheetDownloads').replaceChildren();
  $('shareStatus').textContent = '';
}

async function getFont(name) {
  if (!fontCache.has(name)) {
    fontCache.set(name, fetch(fonts[name]).then(res => {
      if (!res.ok) throw new Error('Não foi possível carregar a fonte. Atualize a página e tente de novo.');
      return res.arrayBuffer();
    }).then(buffer => opentype.parse(buffer)).catch(error => {
      fontCache.delete(name);
      throw error;
    }));
  }
  return fontCache.get(name);
}

function readOptions() {
  const number = (id) => {
    const field = $(id);
    if (!field.value || !field.validity.valid) {
      throw new Error(`Confira o campo “${field.closest('label').firstChild.textContent.trim()}”.`);
    }
    return Number(field.value);
  };
  const model = $('projectType')?.value || 'letter';
  const style = $('signStyle').value;
  return {
    name: logo ? logoName : $('signText').value.trim().normalize('NFC'),
    model, style, logo: Boolean(logo), font: logo ? logo.format : $('fontChoice').value,
    width: lastAxis === 'height' && $('keepProportion').checked ? 0 : number('signWidth'),
    height: lastAxis === 'width' && $('keepProportion').checked ? 0 : number('signHeight'),
    depth: number('signDepth'), fit: $('fitMode').value === 'custom' ? number('clearance') : null,
    join: $('joinMode').value, wire: number('wireSize'), ledWidth: style === 'flat' || $('ledType').value === 'Sem iluminação' ? 0 : number('ledWidth'),
    channel: style === 'neon' ? number('channelSize') : 5,
    nozzle: Number($('nozzle').value), quality: $('quality').value, led: style === 'flat' ? 'Sem iluminação' : $('ledType').value,
    usage: $('usage').value, locked: $('keepProportion').checked,
    body: $('bodyFilament').value, face: $('faceFilament').value,
    bookBody: $('bookBodyFilament')?.value || 'PLA Matte · Terracota',
    bookLight: $('bookLightFilament')?.value || 'PLA Basic · Bege',
    bookAccent: $('bookAccentFilament')?.value || 'PLA Basic · Amarelo',
    bookGreen: $('bookGreenFilament')?.value || 'PLA Basic · Verde'
  };
}

const measure = (mm) => mm >= 1000 ? `${formatter.format(mm/1000)} m` : `${formatter.format(mm/10)} cm`;
const oneDecimal = n => Number(n.toFixed(1));

function syncSize(options, ratio) {
  if (options.locked) {
    if (lastAxis === 'height') options.width = Math.max(.1, oneDecimal(options.height * ratio));
    else options.height = Math.max(.1, oneDecimal(options.width / ratio));
  }
  $('signWidth').value = options.width;
  $('signHeight').value = options.height;
  $('measureW').textContent = formatter.format(options.width);
  $('measureH').textContent = formatter.format(options.height);
  $('friendlySize').textContent = `${measure(options.width)} de largura × ${measure(options.height)} de altura × ${measure(options.depth)} de profundidade`;
  $('sizeSlider').value = Math.min(2000, options.width);
  $('proportionHelp').textContent = options.locked ? 'Ao mudar um lado, o outro acompanha o formato original.' : 'A largura e a altura são independentes. A peça pode ficar achatada ou esticada.';
  dimensions = { ...options, ratio };
}

function settingsVisibility() {
  const style = $('signStyle').value;
  const book = $('projectType')?.value === 'book-nook';
  $('channelField').hidden = style !== 'neon';
  $('clearanceField').hidden = $('fitMode').value !== 'custom';
  $('fontChoice').disabled = Boolean(logo) || book;
  $('signText').disabled = Boolean(logo);
  $('removeLogo').hidden = !(logo || logoError || logoLoading);
  $('logoFile').disabled = book;
  $('signStyle').disabled = book;
  $('letterStyleField').hidden = book;
  $('fitMode').closest('label').hidden = book;
  $('joinMode').closest('label').hidden = book;
  $('fontChoice').closest('label').hidden = book;
  $('letterFilamentFields').hidden = book;
  $('bookFilamentFields').hidden = !book;
  $('wireField').hidden = (style === 'flat' || $('ledType').value === 'Sem iluminação') && !book;
  $('ledWidthField').hidden = (style === 'flat' || $('ledType').value === 'Sem iluminação') && !book;
}

const presetValues = {
  fachada: { style: 'front', usage: 'outdoor', body: 'PETG · Preto', face: 'PETG Translucent · Branco', led: '12 V · branco 4000 K', depth: 48, ledWidth: 10, join: 'bridge' },
  painel: { style: 'panel', usage: 'indoor', body: 'PETG · Preto', face: 'PETG Translucent · Branco', led: '12 V · branco 4000 K', depth: 32, ledWidth: 10, join: 'straight' },
  halo: { style: 'halo', usage: 'outdoor', body: 'PETG · Preto', face: 'PETG Translucent · Branco', led: '12 V · branco 4000 K', depth: 48, ledWidth: 10, join: 'straight' },
  neon: { style: 'neon', usage: 'indoor', body: 'PLA Matte · Preto', face: 'Sem face', led: '12 V · branco 4000 K', depth: 24, ledWidth: 8, channel: 8, join: 'straight' },
  relevo: { style: 'flat', usage: 'indoor', body: 'PLA Matte · Preto', face: 'Sem face', led: 'Sem iluminação', depth: 8, ledWidth: 0, join: 'straight' },
  jesus: { model: 'book-nook', text: 'JESUS', width: 195, height: 175, depth: 95, usage: 'indoor', body: 'PLA Matte · Terracota', face: 'PLA Basic · Bege', led: 'Sem iluminação', ledWidth: 10, join: 'straight', bookBody: 'PLA Matte · Terracota', bookLight: 'PLA Basic · Bege', bookAccent: 'PLA Basic · Amarelo', bookGreen: 'PLA Basic · Verde' }
};

function applyPreset(name) {
  const preset = presetValues[name];
  if (!preset) return;
  const fieldIds = { model: 'projectType', text: 'signText', width: 'signWidth', height: 'signHeight', style: 'signStyle', usage: 'usage', body: 'bodyFilament', face: 'faceFilament', led: 'ledType', depth: 'signDepth', ledWidth: 'ledWidth', join: 'joinMode', channel: 'channelSize', bookBody: 'bookBodyFilament', bookLight: 'bookLightFilament', bookAccent: 'bookAccentFilament', bookGreen: 'bookGreenFilament' };
  for (const [field, value] of Object.entries(preset)) {
    const id = fieldIds[field];
    const element = $(id);
    if (!element || !('value' in element)) continue;
    element.value = value;
  }
  if (preset.ledWidth === 0) $('ledWidth').value = 10;
  settingsVisibility();
  changed('presetChoice');
}

function renderLayerLegend(pieces) {
  const counts = new Map();
  const labels = {
    'corpo-fundo-integrado': ['Corpo / fundo', 'Filamento opaco selecionado'],
    'corpo-frente-opaca': ['Corpo frontal opaco', 'Filamento opaco selecionado'],
    face: ['Tampa / difusor', 'Filamento translúcido selecionado'],
    'tampa-traseira': ['Tampa traseira', 'Filamento selecionado'],
    relevo: ['Relevo sem LED', 'Filamento do corpo'],
    emenda: ['Emendas', 'Filamento do corpo'],
    'book-body': ['Estrutura e cadeira', 'Filamento estrutural'],
    'book-light': ['Livros e Jesus', 'Filamento claro'],
    'book-accent': ['Detalhes e placa', 'Filamento de destaque'],
    'book-green': ['Planta e vaso', 'Filamento verde'],
    'book-diffuser': ['Difusor LED', 'Filamento translúcido']
  };
  for (const piece of pieces) counts.set(piece.role, (counts.get(piece.role) || 0) + 1);
  const list = $('layerList');
  list.replaceChildren();
  for (const [role, total] of counts) {
    const [title, material] = labels[role] || [role.replaceAll('-', ' '), 'Material do modelo'];
    const item = document.createElement('span');
    item.className = 'layer-item';
    item.innerHTML = `<strong>${title}</strong><small>${material} · ${total} ${total === 1 ? 'peça' : 'peças'}</small>`;
    list.append(item);
  }
  $('layerLegend').hidden = counts.size === 0;
}

function drawPreview(options, segments, input) {
  const svg = $('previewLetter');
  svg.setAttribute('viewBox', `-2 -2 ${options.width+4} ${options.height+4}`);
  svg.replaceChildren();
  if (segments) {
    const colors = ['#B9FFE6', '#9CCEF8', '#FED097', '#C8AAF8', '#F6AEAE'];
    for (const segment of segments) svg.append(svgTag('path', {
      d: signedPath(segment.outline, (x,y) => [x,options.height-y]),
      fill: colors[(segment.part-1)%colors.length], 'fill-opacity': segment.id === 0 ? 0.34 : 1,
      'fill-rule': 'evenodd', stroke: '#243D38', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke'
    }));
    return;
  }
  const bounds = sourceBounds(input);
  for (const item of input) svg.append(svgTag('path', {
    d: signedPath(item.rings, (x,y) => [(x-bounds.x0)*options.width/bounds.w, options.height-(y-bounds.y0)*options.height/bounds.h]),
    fill: '#B9FFE6', 'fill-rule': item.fillRule === 'EvenOdd' ? 'evenodd' : 'nonzero'
  }));
}

function drawBookPreview(options, segments) {
  const svg = $('previewLetter');
  svg.setAttribute('viewBox', `-4 -4 ${options.width + 8} ${options.height + 8}`);
  svg.replaceChildren();
  const colors = { body: '#A94E2B', light: '#E8D1B2', accent: '#E3B23C', green: '#4A7A52' };
  if (segments?.length) {
    for (const segment of segments) {
      const label = segment.label.toLowerCase();
      const fill = label.includes('livro') || label.includes('jesus') ? (label.includes('cabeçalho') || label.includes('bíblia') ? colors.accent : colors.light)
        : label.includes('planta') || label.includes('vaso') ? colors.green : colors.body;
      svg.append(svgTag('path', { d: signedPath(segment.outline, (x,y) => [x, options.height-y]), fill, 'fill-opacity': label.includes('difusor') ? .5 : .95, 'fill-rule': 'evenodd', stroke: '#5A3025', 'stroke-width': .7, 'vector-effect': 'non-scaling-stroke' }));
    }
    return;
  }
  svg.append(svgTag('rect', { x: 0, y: options.height - 16, width: options.width, height: 16, rx: 6, fill: colors.body }));
  svg.append(svgTag('rect', { x: options.width * .08, y: 18, width: options.width * .52, height: options.height - 34, rx: 3, fill: colors.body }));
  svg.append(svgTag('rect', { x: options.width * .12, y: 25, width: options.width * .44, height: 4, fill: colors.accent }));
  svg.append(svgTag('circle', { cx: options.width * .77, cy: options.height * .58, r: 12, fill: colors.light }));
  const title = svgTag('text', { x: options.width * .33, y: options.height * .12, 'text-anchor': 'middle', fill: colors.accent, 'font-size': Math.max(5, options.width * .035), 'font-family': 'Manrope, sans-serif', 'font-weight': '800' });
  title.append('JESUS');
  svg.append(title);
}

function renderPlan(value) {
  plan = value;
  dirtyPlan = false;
  const pieces = value.plates.flatMap(p => p.pieces);
  $('modulesMetric').textContent = value.segments.length;
  $('platesMetric').textContent = value.plates.length;
  $('partsMetric').textContent = pieces.length;
  $('massMetric').textContent = `~${formatter.format(Math.round(pieces.reduce((sum,p) => sum+p.mass,0)))} g`;
  $('divisionSummary').textContent = `${value.plates.length} ${value.plates.length === 1 ? 'mesa' : 'mesas'}`;
  renderLayerLegend(pieces);
  $('layerLegend').querySelector('small').textContent = value.options.model === 'book-nook'
    ? 'O pacote separa estrutura, livros e Jesus, detalhes, planta e difusor LED por função.'
    : 'O pacote separa corpo, tampa/difusor, relevo e emendas para facilitar a montagem.';
  if (value.options.model === 'book-nook') drawBookPreview(value.options, value.segments);
  else drawPreview(value.options, value.segments);
  $('plateMap').replaceChildren();
  for (const plate of value.plates) {
    const card = document.createElement('details');
    card.className = 'plate-card';
    const heading = document.createElement('summary');
    heading.textContent = `Mesa ${plate.number} · ${plate.pieces.length} ${plate.pieces.length === 1 ? 'peça' : 'peças'}`;
    const material = document.createElement('small');
    material.textContent = plate.material;
    const map = svgTag('svg', { viewBox: `0 0 ${BED} ${BED}`, role: 'img', 'aria-label': `Posições das peças na mesa ${plate.number}` });
    map.classList.add('plate-drawing');
    const list = document.createElement('ul');
    for (const p of plate.pieces) {
      const materialColor = plate.material.includes('Translucent') || plate.material.includes('Translúcido')
        ? '#A9DCE8'
        : '#293038';
      const path = svgTag('path', {
        d: signedPath(p.outline, (x,y) => [p.x + (p.mirror ? p.w-x+p.origin[0] : x-p.origin[0]), BED-y+p.origin[1]-p.y]),
        fill: p.total > 1 ? '#bd713f' : materialColor, 'fill-rule': 'evenodd'
      });
      map.append(path);
      const li = document.createElement('li');
      li.textContent = `${p.key} · ${p.label}${p.total > 1 ? ` (${p.part}/${p.total})` : ''} · ${p.role.replaceAll('-', ' ')}${p.joins ? ` une ${p.joins.join(' e ')}` : ''}`;
      list.append(li);
    }
    const labels = document.createElement('div');
    labels.className = 'plate-letters';
    for (const label of new Set(plate.pieces.map(p => p.label + (p.total > 1 ? ` ${p.part}/${p.total}` : '')))) {
      const badge = document.createElement('span');
      badge.className = 'plate-letter' + (label.includes('/') ? ' split' : '');
      badge.textContent = label;
      labels.append(badge);
    }
    card.append(heading, material, map, labels, list);
    // Keep the map and at-a-glance letter labels visible even when details are collapsed.
    heading.append(material, map, labels);
    $('plateMap').append(card);
  }
  $('validationBox').classList.toggle('warning', value.warnings.length > 0);
  $('validationBox').querySelector('strong').textContent = value.warnings.length ? 'Pontos para revisar' : 'As peças cabem na área planejada da A1';
  $('validationText').textContent = value.warnings.length
    ? `${value.warnings.join(' ')} A geração continua liberada para teste; confirme a fita e a montagem antes de usar como peça final.`
    : 'O mapa mostra as posições usadas nos 3MF. Confirme a área no Bambu Studio ao escolher a placa e o perfil.';
}

function download(link, descriptor) {
  const file = new File([descriptor.bytes], descriptor.name, { type: descriptor.type });
  const url = URL.createObjectURL(file);
  files.set(descriptor.name, { url, file });
  link.href = url;
  link.download = file.name;
}

function showFiles(payload) {
  download($('downloadZip'), payload.zip);
  download($('downloadSvg'), payload.svg);
  download($('downloadPdf'), payload.pdf);
  download($('downloadBriefing'), payload.json);
  payload.sheets.forEach((sheet, i) => {
    const link = document.createElement('a');
    link.className = 'button small-download';
    link.textContent = `Baixar 3MF da mesa ${plan.plates[i].number}`;
    download(link, sheet);
    $('sheetDownloads').append(link);
  });
  const zip = files.get(payload.zip.name).file;
  $('shareFiles').hidden = !navigator.share || !navigator.canShare?.({ files: [zip] });
  const summary = plan.options.model === 'book-nook'
    ? `${plan.options.name} · ${plan.plates.length} ${plan.plates.length === 1 ? 'mesa' : 'mesas'}. Estrutura, livros/Jesus, detalhes e planta separados por filamento.`
    : (() => {
      const faceMaterial = plan.options.style === 'flat' || plan.options.face === 'Sem face'
        ? 'sem tampa translúcida'
        : `tampa/face ${plan.options.face}`;
      return `${plan.options.name} · ${plan.plates.length} ${plan.plates.length === 1 ? 'mesa' : 'mesas'}. Corpo: ${plan.options.body}; ${faceMaterial}.`;
    })();
  $('generatedSummary').textContent = `${summary} Abra os 3MF no Bambu Studio, confirme os filamentos e fatie.`;
  $('generateResult').hidden = false;
  $('generateResult').focus({ preventScroll: true });
  $('generateResult').scrollIntoView({ block: 'start' });
}

function onWorker({ data }) {
  if (data.request !== activeRequest?.id || activeRequest.sequence !== sequence) {
    if (data.request === activeRequest?.id && ['plan','error','files'].includes(data.type)) {
      activeRequest = null;
      if (dirtyPlan) queuePreview(0);
    }
    return;
  }
  if (data.type === 'minimum') {
    $('minimumHeight').textContent = `Altura mínima indicativa: ${measure(data.value)} (${data.value} mm) em proporção original. A geração confere os traços e o espaço interno.`;
    return;
  }
  if (data.type === 'error') {
    activeRequest = null;
    busyState(false);
    status(data.value, true);
  }
  if (data.type === 'progress') status(data.value);
  if (data.type === 'plan') {
    renderPlan(data.value);
    if (!activeRequest.exportFiles) {
      activeRequest = null;
      status('');
    }
  }
  if (data.type === 'files') {
    activeRequest = null;
    busyState(false);
    status('Arquivos gerados.');
    showFiles(data.value);
  }
}

function connectWorker() {
  if (worker) return;
  worker = new Worker(new URL('./geometry-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = onWorker;
  worker.onerror = (event) => {
    console.error(event);
    activeRequest = null;
    worker.terminate();
    worker = null;
    busyState(false);
    status('Não foi possível iniciar o motor 3D. Recarregue o site ou tente outro navegador.', true);
  };
}

async function calculate(exportFiles = false) {
  clearTimeout(timer);
  if (activeRequest && !exportFiles) return;
  const revision = sequence;
  try {
    if (logoError) throw new Error(logoError);
    if (logoLoading) throw new Error('Aguarde a leitura do SVG.');
    settingsVisibility();
    const o = readOptions();
    if (!o.name) throw new Error('Digite o texto do letreiro ou escolha um logo SVG.');
    const key = logo ? `logo:${logoSequence}` : `${o.model}:${o.font}:${o.name}`;
    if (sourceKey !== key) {
      const input = logo || textOutlines(await getFont(o.font), o.name, o.font === 'Barlow Semi Condensed' ? 18 : 35);
      if (revision !== sequence) return;
      source = input;
      sourceKey = key;
    }
    const b = sourceBounds(source);
    syncSize(o, o.model === 'book-nook' ? 195 / 175 : b.w / b.h);
    if (o.model === 'book-nook') drawBookPreview(o);
    else drawPreview(o, null, source);
    $('minimumHeight').textContent = 'Calculando o tamanho mínimo…';
    const minDepth = designRules(o).minDepth;
    if (o.depth < minDepth) throw new Error(`Aumente a profundidade para pelo menos ${minDepth} mm.`);
    connectWorker();
    activeRequest = { id: ++requestCounter, sequence: revision, exportFiles };
    worker.postMessage({ input: source, options: o, exportFiles, request: activeRequest.id,
      minimumKey: JSON.stringify([sourceKey, o.model, o.style, o.nozzle, o.usage, o.fit, o.face, o.body, o.led, o.ledWidth, o.wire, o.channel, o.width, o.height, o.depth]) });
    status(exportFiles ? 'Validando contornos e criando as peças…' : 'Calculando as mesas…');
  } catch (error) {
    if (revision !== sequence) return;
    busyState(false);
    status(error.message, true);
  }
}

function queuePreview(delay = 200) {
  clearTimeout(timer);
  timer = setTimeout(() => calculate(), delay);
}

function changed(target, skipPreview = false) {
  sequence++;
  if (target === 'signHeight') lastAxis = 'height';
  if (target === 'signWidth') lastAxis = 'width';
  clearFiles();
  status('');
  dirtyPlan = true;
  for (const id of ['modulesMetric','platesMetric','partsMetric','massMetric']) $(id).textContent = '—';
  $('divisionSummary').textContent = 'Calculando…';
  $('minimumHeight').textContent = '';
  $('plateMap').replaceChildren();
  $('layerLegend').hidden = true;
  $('layerList').replaceChildren();
  $('validationBox').classList.remove('warning');
  $('validationBox').querySelector('strong').textContent = 'Área planejada da A1';
  $('validationText').textContent = 'Até 240 × 240 mm por mesa, com margens entre as peças.';
  if (busy) {
    worker?.terminate();
    worker = null;
    activeRequest = null;
    busyState(false);
  }
  settingsVisibility();
  if (!skipPreview) queuePreview();
}

form.addEventListener('input', ({ target }) => {
  if (target.id !== 'logoFile' && target.id !== 'presetChoice') changed(target.id);
});
$('presetChoice').addEventListener('change', ({ target }) => applyPreset(target.value));
$('projectType')?.addEventListener('change', ({ target }) => {
  if (target.value === 'book-nook') applyPreset('jesus');
  else { settingsVisibility(); changed('projectType'); }
});
form.addEventListener('submit', event => {
  event.preventDefault();
  if (busy || logoLoading) return;
  clearFiles();
  busyState(true);
  calculate(true);
});
$('logoFile').addEventListener('change', async ({ target }) => {
  const file = target.files[0];
  if (!file) return;
  const request = ++logoSequence;
  logoLoading = true;
  logo = logoError = null;
  changed(null, true);
  $('logoStatus').textContent = 'Lendo o logo…';
  try {
    const png = /\.png$/i.test(file.name) || file.type === 'image/png';
    const parsed = png ? await readPng(file) : await readLogo(file);
    if (request !== logoSequence) return;
    logo = parsed;
    logo.format = png ? 'PNG vetorizado' : 'SVG';
    logoName = file.name.replace(/\.(svg|png)$/i, '').slice(0, 56);
    $('logoStatus').textContent = `Logo ativo: ${logoName}`;
  } catch (error) {
    if (request !== logoSequence) return;
    logoError = error.message;
    $('logoStatus').textContent = logoError;
  } finally {
    if (request === logoSequence) {
      logoLoading = false;
      changed();
    }
  }
});
function resetLogo() {
  logoSequence++;
  logoLoading = false;
  logo = logoError = null;
  $('logoFile').value = '';
  $('logoStatus').textContent = '';
}
$('removeLogo').addEventListener('click', () => { resetLogo(); changed(); });
$('resetBtn').addEventListener('click', () => {
  form.reset();
  resetLogo();
  lastAxis = 'width';
  changed();
});
$('shareFiles').addEventListener('click', async () => {
  const zip = [...files.values()][0]?.file;
  if (!zip) return;
  try {
    await navigator.share({ files: [zip] });
  } catch (error) {
    if (error.name !== 'AbortError') $('shareStatus').textContent = 'Use o botão Baixar pacote ZIP para salvar no aparelho.';
  }
});

function resize(width, height) {
  $('signWidth').value = oneDecimal(Math.max(8, Math.min(10000, width)));
  if (!$('keepProportion').checked) $('signHeight').value = oneDecimal(Math.max(8, Math.min(10000, height)));
  changed('signWidth');
  if (!dimensions || !source) return;
  const options = readOptions();
  syncSize(options, dimensions.ratio);
  if (options.model === 'book-nook') drawBookPreview(options);
  else drawPreview(options, null, source);
}
$('sizeSlider').addEventListener('input', event => resize(Number(event.target.value), dimensions?.height || 40));

const handle = $('resizeHandle');
let drag;
handle.addEventListener('pointerdown', event => {
  if (!dimensions) return;
  handle.setPointerCapture(event.pointerId);
  drag = { ...dimensions, x: event.clientX, y: event.clientY, scale: dimensions.width / Math.max(160, $('previewStage').clientWidth * 0.75) };
});
handle.addEventListener('pointermove', event => {
  if (!drag) return;
  resize(drag.width + (event.clientX-drag.x)*drag.scale, drag.height + (event.clientY-drag.y)*drag.scale);
});
handle.addEventListener('lostpointercapture', () => { drag = null; });
handle.addEventListener('keydown', event => {
  if (!dimensions || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  const delta = event.shiftKey ? 50 : 10;
  const direction = ['ArrowLeft','ArrowDown'].includes(event.key) ? -1 : 1;
  resize(dimensions.width + delta*direction, dimensions.height + delta*direction);
});

const canvas = $('previewLetter');
const touches = new Map();
let pinch;
function touchDistance() {
  const [a,b] = touches.values();
  return Math.hypot(a.x-b.x, a.y-b.y);
}
canvas.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || !dimensions) return;
  canvas.setPointerCapture(event.pointerId);
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (touches.size === 2) pinch = { width: dimensions.width, height: dimensions.height, distance: Math.max(10, touchDistance()) };
});
canvas.addEventListener('pointermove', event => {
  if (!touches.has(event.pointerId)) return;
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (!pinch || touches.size !== 2) return;
  const scale = touchDistance() / pinch.distance;
  resize(pinch.width * scale, pinch.height * scale);
});
canvas.addEventListener('lostpointercapture', event => {
  touches.delete(event.pointerId);
  if (touches.size < 2) pinch = null;
});

for (const name of Object.keys(materials)) {
  if (![...$('bodyFilament').options].some(o => o.value === name)) $('bodyFilament').add(new Option(name));
  if (![...$('faceFilament').options].some(o => o.value === name)) $('faceFilament').add(new Option(name));
}
settingsVisibility();
queuePreview(0);
