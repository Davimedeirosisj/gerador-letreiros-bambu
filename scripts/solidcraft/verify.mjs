import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {unzipSync,strFromU8} from 'fflate';

const out=resolve(process.argv[2]||'E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/solidcraft-v3');
const report=JSON.parse(await readFile(join(out,'solidcraft-resultados.json'),'utf8'));
const values=Array.isArray(report)?report:report.results;
const nativeMeasure=values.find(v=>v.body_count===7),finalMeasure=values.findLast(v=>v.total&&v.bodies);
if(!nativeMeasure||nativeMeasure.bodies.some(b=>!b.closed)||values.some(v=>v.error||v.warning)||values.some(v=>v.dof!==undefined&&v.dof!==0))throw new Error('CAD contém erros, avisos ou esboços livres.');
const area=(w,h,r)=>w*h-(4-Math.PI)*r*r;
const expected={B01:area(195,95,22)*8-area(181,81,15)*5-(area(183,83,16)-area(181,81,15))*1.7-5*Math.PI*1.75**2*3-122.4,B02:area(182.5,82.5,15.75)*1.6};
const volumes=nativeMeasure.bodies.filter(b=>b.name in expected).map(b=>({body:b.name,analytic:expected[b.name],measured:b.volume_mm3,error:Math.abs(b.volume_mm3-expected[b.name])}));
if(volumes.some(v=>v.error>0.00001))throw new Error('Volume diferente da conta analítica.');
const scales=[];
for(const [n,s]of [['110',1.1],['90',0.9]]){
  const variant=JSON.parse(await readFile(join(out,`escala-${n}-medidas.json`),'utf8'));
  if(variant.body_count!==finalMeasure.body_count||variant.bodies.some(b=>!b.closed))throw new Error('Erro na escala '+n);
  let maxError=0;
  for(const b of variant.bodies){const baseline=finalMeasure.bodies.find(v=>v.name===b.name);if(!baseline)throw new Error('Corpo não encontrado.');for(const side of ['min','max'])for(let i=0;i<3;i++)maxError=Math.max(maxError,Math.abs(b.bbox[side][i]-baseline.bbox[side][i]*s));}
  if(maxError>0.001)throw new Error('Escala desproporcional: '+maxError);
  scales.push({scale:s,bodies:variant.body_count,all_closed:true,max_bbox_error_mm:maxError});
}
const project=JSON.parse(await readFile(join(out,'projeto.json'),'utf8'));
const slices=JSON.parse(await readFile(join(out,'relatorio-fatiamento.json'),'utf8'));
if(project.interferences.length||slices.length!==10||slices.some(r=>r.avisos))throw new Error('Fatiamento ou montagem ainda tem avisos.');
for(const p of project.plates){const z=unzipSync(await readFile(join(out,'3mf-a1-fatiado',`mesa-${String(p.number).padStart(2,'0')}-a1.3mf`)));const c=JSON.parse(strFromU8(z['Metadata/project_settings.config']));
 if(c.printer_model!=='Bambu Lab A1'||Number(c.nozzle_diameter[0])!==p.nozzle||!z['Metadata/plate_1.gcode']?.length)throw new Error('3MF incompatível.');
 if(JSON.stringify(c.filament_colour.map(c=>c.toUpperCase()))!==JSON.stringify(p.colors.map(k=>project.palette[k].toUpperCase())))throw new Error('Cores diferentes.');}
const total=slices.filter(r=>r.mesa<=8),grams=total.flatMap(r=>r.filamentos).reduce((s,f)=>s+f.total_used_g,0),hours=total.reduce((s,r)=>s+r.tempo_segundos,0)/3600;
const summary={source:'SolidCraft 0.52.0',installed:'E:/Codex/Ferramentas/SolidCraft/0.52.0/solidcraft-0.52.0-windows-x64-portable',native_bodies:7,assembly_bodies:finalMeasure.body_count,all_bodies_closed:finalMeasure.bodies.every(b=>b.closed),free_sketches:0,feature_errors:0,feature_warnings:0,analytic_volumes:volumes,proportional_scale_tests:scales,assembly_collisions:0,plates_sliced_A1:10,slicer_warnings:0,production_hours:hours,production_grams:grams,physical_validation:'Pendente: amostras de encaixe, leitura e montagem real.'};
await writeFile(join(out,'verificacao-solidcraft.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
