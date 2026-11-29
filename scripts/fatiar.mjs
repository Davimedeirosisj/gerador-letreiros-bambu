import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';

const processes = {
  '0.2': ['0.10mm Standard', '0.12mm Draft', '0.06mm Fine'],
  '0.4': ['0.20mm Standard', '0.24mm Draft', '0.12mm Fine'],
  '0.6': ['0.30mm Standard', '0.36mm Draft', '0.18mm Fine'],
  '0.8': ['0.40mm Standard', '0.48mm Draft', '0.24mm Fine']
};
const filamentColors = {
  'PLA Matte · Preto': '#292929',
  'PLA Basic · Branco': '#F1F1EB',
  'PETG · Preto': '#252C34',
  'ASA · Preto': '#292929',
  'ABS · Branco': '#E8E8DD',
  'TPU · Preto': '#303030',
  'PLA Translucent · Branco': '#DCF2E8',
  'PETG Translucent · Branco': '#C9E8F0',
  'TPU · Translúcido': '#CADDC5'
};
const parse = async (name) => JSON.parse((await readFile(name, 'utf8')).replace(/^\uFEFF/, ''));

function withProjectColor(filament, materialName) {
  const color = filamentColors[materialName] ?? (materialName?.includes('Translucent') ? '#C9E8F0' : '#252C34');
  return {
    ...filament,
    filament_colour: [color],
    default_filament_colour: [color],
    extruder_colour: [color]
  };
}

async function preset(folder, name, ancestors = []) {
  if (ancestors.includes(name) || /[\\/:]/.test(name)) throw new Error(`Herança de perfil inválida: ${name}`);
  const leaf = await parse(join(folder, `${name}.json`));
  if (!leaf.inherits) return leaf;
  const parent = await preset(folder, leaf.inherits, [...ancestors, name]);
  const merged = { ...parent, ...leaf };
  delete merged.inherits;
  return merged;
}

function slice(executable, args, cwd) {
  return new Promise((done, reject) => {
    const process = spawn(executable, args, { cwd, windowsHide: true, stdio: 'inherit' });
    process.on('error', reject);
    process.on('close', code => done(code));
  });
}

const unpack = path => readFile(path).then(bytes => unzipSync(bytes));

async function run() {
  const [zipArg, outArg, exeArg, plateArg] = process.argv.slice(2);
  if (!zipArg || !outArg || !exeArg || (plateArg && !/^\d+$/.test(plateArg))) {
    throw new Error('Uso: npm run fatiar -- <projeto.zip> <pasta-de-saída> <bambu-studio.exe> [número-da-mesa]');
  }
  const archive = await unpack(resolve(zipArg));
  const manifests = Object.keys(archive).filter(k => /^[^/]+-projeto\.json$/.test(k));
  if (manifests.length !== 1) throw new Error('Escolha o ZIP de fabricação baixado pelo configurador.');
  const job = JSON.parse(strFromU8(archive[manifests[0]]));
  const options = processes[String(job.bico_mm)];
  if (job.versao !== 2 || job.impressora !== 'Bambu Lab A1 Combo' || !options) throw new Error('Projeto incompatível com o perfil A1.');
  const directory = resolve(outArg);
  const executable = resolve(exeArg);
  await access(executable);
  await mkdir(directory, { recursive: true });
  const model = 'Bambu Lab A1';
  const profiles = join(dirname(executable), 'resources', 'profiles', 'BBL');
  const bedType = 'Textured PEI Plate';
  const nozzle = `${job.bico_mm} nozzle`;
  const suffix = job.bico_mm === 0.4 ? '' : ` ${nozzle}`;
  const machine = await preset(join(profiles,'machine'), `${model} ${nozzle}`);
  const quality = options[job.qualidade === 'Rápida' ? 1 : job.qualidade === 'Detalhada' ? 2 : 0];
  const processSettings = await preset(join(profiles,'process'), `${quality} @BBL A1${suffix}`);
  if (machine.printer_model !== model || Number(machine.nozzle_diameter[0]) !== job.bico_mm ||
      !machine.printable_area?.includes('256x256')) throw new Error('Os perfis precisam ser da A1, com volume útil nominal conferido.');

  const plates = job.mesas.filter(p => !plateArg || p.mesa === Number(plateArg));
  if (!plates.length) throw new Error('Nenhuma mesa encontrada no pacote para fatiar.');
  const reports = [];
  for (const plate of plates) {
    if (!Number.isSafeInteger(plate.mesa) || !/^3mf\/mesa-\d+\.3mf$/.test(plate.modelo) || !archive[plate.modelo]) throw new Error('3MF de mesa inválido ou ausente.');
    if (!['PLA','PETG'].includes(plate.material)) throw new Error(`Mesa ${plate.mesa}: selecione manualmente o perfil de ${plate.material} no Bambu Studio.`);
    const filmName = `Generic ${plate.material} @BBL A1${job.bico_mm === 0.2 ? ' 0.2 nozzle' : ''}`;
    const filament = withProjectColor(await preset(join(profiles,'filament'), filmName), plate.filamento);
    if (!(Number(filament.filament_density?.[0]) > 0) || filament.filament_type?.[0] !== plate.material) throw new Error('Perfil de filamento inválido.');
    const name = `mesa-${String(plate.mesa).padStart(2, '0')}`;
    const working = await mkdtemp(join(directory, `trab-${name}-`));
    const [m,p,f,input] = ['machine.json','process.json','filament.json','mesa.3mf'].map(n => join(working,n));
    await Promise.all([writeFile(m, JSON.stringify(machine)), writeFile(p, JSON.stringify(processSettings)),
      writeFile(f, JSON.stringify(filament)), writeFile(input, archive[plate.modelo])]);
    const targetName = `${name}-fatiada.3mf`;
    console.log(`Fatiando ${name} com ${filmName}…`);
    const code = await slice(executable, ['--arrange', '0', '--curr-bed-type', bedType, '--load-settings', `${m};${p}`, '--load-filaments', f,
      '--slice','0','--export-3mf',targetName,input], working);
    const report = await parse(join(working,'result.json')).catch(() => null);
    if (code !== 0 || report?.return_code !== 0) throw new Error(report?.error_string ?? `Bambu Studio retornou código ${code}.`);
    const sliced = await unpack(join(working,targetName));
    const config = JSON.parse(strFromU8(sliced['Metadata/project_settings.config']));
    const expectedColor = filament.filament_colour[0];
    if (!sliced['Metadata/plate_1.gcode']?.length || config.printer_model !== model ||
        !config.printable_area.includes('256x256') || config.filament_type[0] !== plate.material || config.curr_bed_type !== bedType ||
        !(Number(config.filament_density[0]) > 0) || config.filament_colour?.[0]?.toUpperCase() !== expectedColor.toUpperCase() ||
        config.extruder_colour?.[0]?.toUpperCase() !== expectedColor.toUpperCase()) {
      throw new Error('O fatiador exportou parâmetros diferentes dos esperados, inclusive a cor do filamento.');
    }
    const output = join(directory,targetName);
    await writeFile(output, await readFile(join(working,targetName)), { flag: 'wx' });
    const info = report.sliced_plates?.[0];
    reports.push({ mesa: plate.mesa, arquivo: targetName, filamento: filmName, placa: bedType,
      segundos: info?.total_predication, gramas: info?.filaments?.[0]?.total_used_g, aviso: info?.warning_message || undefined });
    console.log(output);
  }
  const summary = join(directory, `relatorio-${Date.now()}.json`);
  await writeFile(summary, JSON.stringify(reports, null, 2), { flag: 'wx' });
  console.log(summary);
}

run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
