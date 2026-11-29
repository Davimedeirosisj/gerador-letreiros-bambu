const $ = (id) => document.getElementById(id);

const form = $('builderForm');
const fields = ['signText','signStyle','signWidth','signHeight','signDepth','clearance','fontChoice','nozzle','quality','usage','bodyFilament','faceFilament','ledType'];

function updateProject(event) {
  if (event) event.preventDefault();
  const text = ($('signText').value.trim() || 'GLOW').toUpperCase();
  const width = Math.max(40, Number($('signWidth').value) || 900);
  const height = Math.max(40, Number($('signHeight').value) || 260);
  const depth = Math.max(4, Number($('signDepth').value) || 48);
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
  updateProject();
});

updateProject();
