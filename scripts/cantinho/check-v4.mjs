import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import ManifoldModule from 'manifold-3d/manifold';
const out='E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/escultura-v4';
const data=JSON.parse(await readFile(join(out,'montagem-malhas.json'),'utf8'));
const api=await ManifoldModule();api.setup();
const solids=new Map(),components=[];
for(const p of data.parts.filter(p=>!p.id.startsWith('T'))){
 const pieces=[];
 for(const c of p.components){const mesh=new api.Mesh({numProp:3,vertProperties:Float32Array.from(c.vertices),triVerts:Uint32Array.from(c.triangles)});mesh.merge();const s=api.Manifold.ofMesh(mesh);if(s.status()!=='NoError'||s.volume()<=0)throw Error(p.id+' invalid');pieces.push(s);
 if(['J01','J02'].includes(p.id))components.push({id:p.id,color:c.color,status:s.status(),volume:s.volume(),triangles:s.numTri()});}
 solids.set(p.id,api.Manifold.union(pieces));pieces.forEach(s=>s.delete());
}
const collisions=[];
for(const id of ['J01','J02'])for(const [other,b]of solids){
 if(other===id||id==='J02'&&other==='J01')continue;
 const a=solids.get(id),ba=a.boundingBox(),bb=b.boundingBox();
 if(ba.min.some((v,k)=>v>=bb.max[k])||bb.min.some((v,k)=>v>=ba.max[k]))continue;
 const overlap=a.intersect(b),volume=overlap.volume();overlap.delete();if(volume>.01)collisions.push({id,other,volume});
}
const report={components,collisions,physicalValidation:false};
await writeFile(join(out,'validacao-escultura.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(collisions.length)process.exitCode=1;
for(const s of solids.values())s.delete();
