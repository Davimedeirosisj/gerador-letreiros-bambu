import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import ManifoldModule from 'manifold-3d/manifold';
import {stl} from '../../site/exports.js';
import {encodePlate} from './three-mf.mjs';

const out=resolve(process.argv[2]||'E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/solidcraft-v3');
const v2='E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/producao-v2';
const project=JSON.parse(await readFile(join(v2,'projeto.json'),'utf8'));
const source=JSON.parse(await readFile(join(v2,'montagem-malhas.json'),'utf8'));
const native=['B01','B02','C01','C02','C03','C04','E01'];
const api=await ManifoldModule();api.setup();
const owned=new Set(),K=s=>(owned.add(s),s),solid=mesh=>K(api.Manifold.ofMesh(new api.Mesh(mesh)));
function readStl(bytes){
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),count=d.getUint32(80,true);
  if(bytes.length!==84+50*count)throw new Error('STL binário inválido');
  const vertices=[],triangles=[],map=new Map();
  for(let i=0;i<count;i++)for(let j=0;j<3;j++){
    const p=84+50*i+12+12*j,v=[d.getFloat32(p,true),d.getFloat32(p+4,true),d.getFloat32(p+8,true)],key=v.join(',');
    if(!map.has(key)){map.set(key,vertices.length/3);vertices.push(...v);}triangles.push(map.get(key));
  }
  return {numProp:3,vertProperties:Float32Array.from(vertices),triVerts:Uint32Array.from(triangles)};
}
const assembly=new Map(),validation=[],render=[];
const encode=m=>({vertices:Array.from(m.vertProperties),triangles:Array.from(m.triVerts)});
await mkdir(join(out,'stl'),{recursive:true});await mkdir(join(out,'3mf-geometria'),{recursive:true});
for(const p of project.parts){
  const src=source.parts.find(s=>s.id===p.id),components=[];
  for(const c of src.components){
    const isNative=native.includes(p.id)&&c.color==='terracota';
    const original=isNative?readStl(await readFile(join(out,'CAD',p.id+'-solidcraft.stl'))):{numProp:3,vertProperties:Float32Array.from(c.vertices),triVerts:Uint32Array.from(c.triangles)};
    const a=solid(original);
    if(a.status()!=='NoError'||a.volume()<=0)throw new Error(`Malha ${p.id}/${c.color}: ${a.status()}`);
    components.push({color:c.color,solid:a,assemblyMesh:a.getMesh(),source:isNative?'SolidCraft B-rep nativo':'Malha V2 preservada'});
  }
  const union=K(api.Manifold.union(components.map(c=>c.solid)));
  const printed=K(union.rotate(p.rotation)),b=printed.boundingBox();
  p.size=b.max.map((v,i)=>v-b.min[i]);p.offset=b.min.map(v=>-v);p.assemblyBounds=union.boundingBox();
  if(p.position[0]+p.size[0]>238||p.position[1]+p.size[1]>238||p.size[2]>256)throw new Error('Peça fora da mesa '+p.id);
  const local=K(K(printed.translate(p.offset)).simplify(0.002));p.outline=K(local.project()).toPolygons();
  p.components=components.map(c=>{
    const pr=K(K(K(c.solid.rotate(p.rotation)).translate(p.offset)).simplify(0.002));
    const mesh=pr.getMesh();validation.push({part:p.id,color:c.color,status:pr.status(),source:c.source,triangles:mesh.triVerts.length/3,volume_mm3:pr.volume()});
    return {color:c.color,mesh,volume:pr.volume(),assemblyMesh:c.assemblyMesh,source:c.source};
  });
  assembly.set(p.id,union);
  await writeFile(join(out,'stl',p.id+'-completa.stl'),stl(local.getMesh()));
  await mkdir(join(out,'stl',p.id),{recursive:true});
  for(const c of p.components)await writeFile(join(out,'stl',p.id,p.id+'-'+c.color+'.stl'),stl(c.mesh));
  render.push({id:p.id,label:p.label,rotation:p.rotation,offset:p.offset,components:p.components.map(c=>({color:c.color,...encode(c.assemblyMesh)}))});
}
const collisions=[],parts=project.parts.filter(p=>!p.sample);
for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
  const a=assembly.get(parts[i].id),b=assembly.get(parts[j].id),ba=a.boundingBox(),bb=b.boundingBox();
  if(ba.min.some((v,k)=>v>=bb.max[k]-0.00001)||bb.min.some((v,k)=>v>=ba.max[k]-0.00001))continue;
  const v=K(a.intersect(b)).volume();if(v>0.01)collisions.push({a:parts[i].id,b:parts[j].id,volume_mm3:v});
}
if(collisions.length)throw new Error('Colisões na conversão: '+JSON.stringify(collisions));
for(const plate of project.plates){const p={...plate,parts:plate.parts.map(id=>project.parts.find(p=>p.id===id))};await writeFile(join(out,'3mf-geometria',`mesa-${String(plate.number).padStart(2,'0')}.3mf`),encodePlate(p,project.palette));}
project.version='3.0.0-solidcraft';project.source_tool='SolidCraft 0.52.0';project.native_bodies=native;project.interferences=collisions;
project.parts=project.parts.map(({components,...p})=>({...p,components:components.map(({mesh,assemblyMesh,...c})=>c)}));
await writeFile(join(out,'projeto.json'),JSON.stringify(project,null,2));
await writeFile(join(out,'validacao-malhas-solidcraft.json'),JSON.stringify({source:'SolidCraft 0.52.0',parts:validation,collisions},null,2));
await writeFile(join(out,'montagem-malhas.json'),JSON.stringify({parts:render}));
for(const file of ['livros.csv','gabarito-base-1-para-1.svg','LICENCA-FONTE-BARLOW.txt'])await copyFile(join(v2,file),join(out,file));
for(const s of owned)s.delete();
console.log(JSON.stringify({parts:project.parts.length,native:native.length,components:validation.length,collisions:collisions.length,plates:project.plates.length},null,2));
