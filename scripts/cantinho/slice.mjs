import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {unzipSync,strFromU8} from 'fflate';

const folder=resolve(process.argv[2]||'E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/producao-v2');
const exe=resolve(process.argv[3]||'output/playwright/bambu/bin/bambu-studio.exe');
const only=process.argv[4]?Number(process.argv[4]):null;
const project=JSON.parse(await readFile(join(folder,'projeto.json'),'utf8'));
const profiles=join(dirname(exe),'resources/profiles/BBL');
async function preset(kind,name){const p=JSON.parse((await readFile(join(profiles,kind,name+'.json'),'utf8')).replace(/^\uFEFF/,''));if(!p.inherits)return p;const base=await preset(kind,p.inherits);delete p.inherits;return {...base,...p};}
const run=(args,cwd)=>new Promise((yes,no)=>{const p=spawn(exe,args,{cwd,windowsHide:true,stdio:'inherit'});p.on('error',no);p.on('close',yes);});
const reports=[];await mkdir(join(folder,'3mf-a1-fatiado'),{recursive:true});
for(const plate of project.plates.filter(p=>!only||p.number===only)){
  const name=`mesa-${String(plate.number).padStart(2,'0')}`,work=join(folder,'verificacao',name);await mkdir(work,{recursive:true});
  const machine=await preset('machine',`Bambu Lab A1 ${plate.nozzle} nozzle`);
  const processName=plate.nozzle===0.2?'0.10mm Standard @BBL A1 0.2 nozzle':'0.16mm Optimal @BBL A1';
  const proc=await preset('process',processName);
  Object.assign(proc,{layer_height:String(plate.layer),initial_layer_print_height:plate.nozzle===0.2?'0.1':'0.2',wall_loops:'3',sparse_infill_density:'15%',
    enable_support:plate.support?'1':'0',support_type:'tree(auto)',support_on_build_plate_only:'0',support_threshold_angle:'30',
    enable_prime_tower:plate.colors.length>1?'1':'0',prime_tower_width:'25',wipe_tower_x:['190'],wipe_tower_y:['190'],
    brim_type:plate.support?'outer_only':'no_brim',brim_width:plate.support?'3':'0'});
  if(plate.batch==='figura')Object.assign(proc,{support_type:'normal(auto)',support_style:'snug',support_threshold_angle:'55',support_object_xy_distance:'0.2',support_top_z_distance:'0.16',support_bottom_z_distance:'0.16'});
  await writeFile(join(work,'machine.json'),JSON.stringify(machine));await writeFile(join(work,'process.json'),JSON.stringify(proc));
  const filamentFiles=[];
  for(const [i,color] of plate.colors.entries()){
    const filament=await preset('filament',`Generic PLA @BBL A1${plate.nozzle===0.2?' 0.2 nozzle':''}`);
    Object.assign(filament,{filament_colour:[project.palette[color]],default_filament_colour:[project.palette[color]],extruder_colour:[project.palette[color]]});
    const f=join(work,`filament-${i+1}.json`);await writeFile(f,JSON.stringify(filament));filamentFiles.push(f);
  }
  const input=join(work,'entrada.3mf');await copyFile(join(folder,'3mf-geometria',name+'.3mf'),input);
  console.log(`INICIANDO ${name} ${plate.batch} A1 bico ${plate.nozzle}, ${plate.colors.join(', ')}`);
  const code=await run(['--arrange','0','--curr-bed-type','Textured PEI Plate','--load-settings',join(work,'machine.json')+';'+join(work,'process.json'),'--load-filaments',filamentFiles.join(';'),'--slice','0','--export-3mf',name+'-a1.3mf',input],work);
  const result=JSON.parse(await readFile(join(work,'result.json'),'utf8').catch(()=>'{"return_code":-1}'));
  if(code!==0||result.return_code!==0)throw new Error(`Falha de fatiamento ${name}: ${code} ${JSON.stringify(result)}`);
  const bytes=await readFile(join(work,name+'-a1.3mf')),archive=unzipSync(bytes);
  const cfg=JSON.parse(strFromU8(archive['Metadata/project_settings.config']));
  const gcode=archive['Metadata/plate_1.gcode'];
  if(!gcode?.length||cfg.printer_model!=='Bambu Lab A1'||Number(cfg.nozzle_diameter?.[0])!==plate.nozzle||!cfg.printable_area.includes('256x256'))throw new Error(`Perfil incorreto ${name}`);
  const gc=strFromU8(gcode),toolIds=[...new Set([...gc.matchAll(/^T(\d+)\s*$/gm)].map(m=>Number(m[1])).filter(n=>n<4))].sort();
  if(plate.colors.length>1&&toolIds.length<plate.colors.length)throw new Error(`As cores foram perdidas em ${name}: ferramentas ${toolIds}`);
  const info=result.sliced_plates?.[0];
  reports.push({mesa:plate.number,batch:plate.batch,status:'fatiado',impressora:cfg.printer_model,bico_mm:plate.nozzle,cores:plate.colors,filament_colors:cfg.filament_colour,tipo_suporte:cfg.support_type,suporte_ativado:cfg.enable_support,
    ferramentas_gcode:toolIds,tempo_segundos:info?.total_predication,filamentos:info?.filaments,avisos:info?.warning_message||null,resultado:result});
  await writeFile(join(folder,'3mf-a1-fatiado',name+'-a1.3mf'),bytes);
  await writeFile(join(folder,`relatorio-fatiamento-${name}.json`),JSON.stringify(reports.at(-1),null,2));
  console.log(`FATIADO ${name}: ${toolIds.length} ferramentas, ${gcode.length} bytes de G-code. Avisos: ${info?.warning_message||'nenhum'}`);
}
await writeFile(join(folder,only?`relatorio-mesa-${only}.json`:'relatorio-fatiamento.json'),JSON.stringify(reports,null,2));
