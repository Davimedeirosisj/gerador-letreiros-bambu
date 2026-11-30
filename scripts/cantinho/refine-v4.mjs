import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import ManifoldModule from 'manifold-3d/manifold';
import {stl} from '../../site/exports.js';
import {encodePlate} from '../solidcraft/three-mf.mjs';
const out=resolve(process.argv[2]||'E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/escultura-v4');
const source='E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/solidcraft-v3';
const project=JSON.parse(await readFile(join(source,'projeto.json'),'utf8'));
const assembly=JSON.parse(await readFile(join(source,'montagem-malhas.json'),'utf8'));
const raw=JSON.parse(await readFile(join(out,'sculpt-raw.json'),'utf8'));
const api=await ManifoldModule();api.setup();
const owned=[],K=s=>(owned.push(s),s),U=a=>K(api.Manifold.union(a));
function solid(m){const mesh=new api.Mesh({numProp:3,vertProperties:Float32Array.from(m.vertices),triVerts:Uint32Array.from(m.triangles)});mesh.merge();let s=K(api.Manifold.ofMesh(mesh));if(s.status()!=='NoError')throw Error(s.status());return s;}
const ell=(p,r)=>K(K(K(api.Manifold.sphere(1,96)).scale(r)).translate(p));
const skin0=solid(raw.skin),hair0=solid(raw.hair);
const crop=(s,p)=>K(K(api.Manifold.cube(s)).translate(p));
const moustache=K(hair0.intersect(crop([14,6,3.4],[144,20,96])));
const cheekCurve=K(K(K(K(api.Manifold.cylinder(40,1,1,128)).scale([11.5,9,1])).rotate([90,0,0])).translate([151,40,105]));
const cheekCut=K(cheekCurve.intersect(crop([30,35,8],[136,0,94])));
let hair=U([K(hair0.subtract(cheekCut)),moustache]);
hair=U([hair,...raw.details.slice(0,4).map(solid)]);
const mouth=solid(raw.details[4]);hair=K(hair.subtract(mouth));
let skin=K(skin0.subtract(K(K(api.Manifold.cube([70,70,84])).translate([120,0,0]))));
skin=U([skin,K(K(api.Manifold.cylinder(9.3,1.5,1.5,64)).translate([151,40,75])),mouth]);
skin=K(skin.subtract(hair));
const union=U([skin,hair]);
const pack=m=>({vertices:Array.from(m.vertProperties).filter((_,i)=>i%m.numProp<3),triangles:Array.from(m.triVerts)});
const box=(s,p)=>K(K(api.Manifold.cube(s)).translate(p));
const cyl=(p,r,h)=>K(K(api.Manifold.cylinder(h,r,r,64)).translate(p));
let robe=U([solid(JSON.parse(await readFile(join(out,'robe-raw.json'),'utf8'))),ell([151,40,80],[8,7,7])]);
console.log('Robe raw',robe.volume());
robe=K(robe.subtract(box([70,30,45],[118,36,0])));
robe=K(robe.subtract(box([45.8,25.2,3.5],[128.2,27.9,38.8])));
robe=U([robe,box([25,10,4.5],[138.5,38,42.2]),cyl([143,43,39.3],1.5,3.2),cyl([159,43,39.3],1.5,3.2)]);
robe=K(robe.subtract(cyl([151,40,74],1.75,11)));
robe=K(robe.subtract(union));
for(const r of assembly.parts.filter(p=>['J03','J04','J05','J06','C01','C02','C04'].includes(p.id)))robe=K(robe.subtract(U(r.components.map(solid))));
const band=K(K(K(api.CrossSection.ofPolygons([[[160,79],[166,79],[154,50],[153,43],[164,19],[157,19],[147,43],[148,50]].reverse()]).extrude(80)).rotate([90,0,0])).translate([0,80,0]));
const sash=K(K(robe.subtract(K(robe.translate([0,2,0])))).intersect(band));
console.log('Robe/Sash',robe.volume(),sash.volume());
robe=K(robe.subtract(sash));
if(robe.volume()<1000||sash.volume()<10)throw Error('Túnica vazia ou volume inválido');
const bodyPart=project.parts.find(p=>p.id==='J01'),bodyRender=assembly.parts.find(p=>p.id==='J01');
const bodyUnion=U([robe,sash]),bodyPrint=K(bodyUnion.rotate(bodyPart.rotation)),bodyBounds=bodyPrint.boundingBox();
bodyPart.offset=bodyBounds.min.map(v=>-v);bodyPart.size=bodyBounds.max.map((v,i)=>v-bodyBounds.min[i]);bodyPart.assemblyBounds=bodyUnion.boundingBox();
bodyRender.offset=bodyPart.offset;bodyRender.components=[{color:'bege',...pack(robe.getMesh())},{color:'amarelo',...pack(sash.getMesh())}];
bodyPart.components=[{color:'bege',volume:robe.volume()},{color:'amarelo',volume:sash.volume()}];
await mkdir(join(out,'stl','J01'),{recursive:true});
for(const [color,s]of [['bege',robe],['amarelo',sash]])await writeFile(join(out,'stl','J01',`J01-${color}.stl`),stl(K(K(s.rotate(bodyPart.rotation)).translate(bodyPart.offset)).getMesh()));
await writeFile(join(out,'stl','J01-completa.stl'),stl(K(bodyPrint.translate(bodyPart.offset)).getMesh()));
const part=project.parts.find(p=>p.id==='J02'),render=assembly.parts.find(p=>p.id==='J02');
part.label='Jesus V4 — rosto sorridente, cabelo ondulado e barba esculpida';
const print=K(union.rotate(part.rotation)),bounds=print.boundingBox();
part.size=bounds.max.map((v,i)=>v-bounds.min[i]);part.offset=bounds.min.map(v=>-v);part.assemblyBounds=union.boundingBox();
part.components=[];render.components=[];
await mkdir(join(out,'stl','J02'),{recursive:true});await mkdir(join(out,'3mf-geometria'),{recursive:true});
const validation=[];
for(const [color,s]of [['pele',skin],['marrom',hair]]){
 const printed=K(K(K(s.rotate(part.rotation)).translate(part.offset)).simplify(.012));
 await writeFile(join(out,'stl','J02',`J02-${color}.stl`),stl(printed.getMesh()));
 part.components.push({color,volume:s.volume(),source:'Escultura V4 referenciada'});
 render.components.push({color,...pack(s.getMesh())});
 validation.push({color,status:s.status(),volume:s.volume(),triangles:s.getMesh().triVerts.length/3});
}
render.label=part.label;render.offset=part.offset;
await writeFile(join(out,'stl','J02-completa.stl'),stl(K(K(print.translate(part.offset)).simplify(.012)).getMesh()));
const collisions=[];
for(const p of assembly.parts.filter(p=>!p.id.startsWith('T')&&p.id!=='J02')){
 const a=U(p.components.map(solid)),ba=a.boundingBox(),bb=union.boundingBox();
 if(ba.min.some((v,k)=>v>=bb.max[k])||bb.min.some((v,k)=>v>=ba.max[k]))continue;
 const volume=K(a.intersect(union)).volume();if(volume>.01)collisions.push({part:p.id,volume});
}
if(collisions.length)throw Error('Colisões: '+JSON.stringify(collisions));
// The existing head plate is rebuilt from the exact print-oriented components.
const plate=project.plates.find(p=>p.parts.includes('J02'));
for(const plate of project.plates.filter(p=>p.parts.includes('J02')||p.parts.includes('J01'))){
const parts=[];
for(const id of plate.parts){
 const p=project.parts.find(p=>p.id===id),r=assembly.parts.find(p=>p.id===id);
 parts.push({...p,components:r.components.map(c=>({color:c.color,mesh:K(K(K(solid(c).rotate(p.rotation)).translate(p.offset)).simplify(.012)).getMesh()}))});
}
await writeFile(join(out,'3mf-geometria',`mesa-${String(plate.number).padStart(2,'0')}.3mf`),encodePlate({...plate,parts},project.palette));
}
project.version='4.0.0-escultura';project.physicalValidation=false;project.reference='1-Foto-1.jpg (referência reenviada pelo usuário)';
await writeFile(join(out,'projeto.json'),JSON.stringify(project,null,2));
await writeFile(join(out,'montagem-malhas.json'),JSON.stringify(assembly));
await writeFile(join(out,'validacao-escultura.json'),JSON.stringify({components:validation,collisions,dimensions:part.size,physicalValidation:false},null,2));
console.log(JSON.stringify({validation,collisions,dimensions:part.size,plate:plate.number},null,2));
for(const s of owned)s.delete();
