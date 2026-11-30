import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import ManifoldModule from 'manifold-3d/manifold';
import {stl} from '../../site/exports.js';

const out=resolve(process.argv[2]||'E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/solidcraft-v3');
const v2=resolve('E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/producao-v2');
const exe='E:/Codex/Ferramentas/SolidCraft/0.52.0/solidcraft-0.52.0-windows-x64-portable/solidcraft-cli.exe';
await mkdir(out,{recursive:true});await mkdir(join(out,'malhas-montagem'),{recursive:true});await mkdir(join(out,'CAD'),{recursive:true});
const source=JSON.parse(await readFile(join(v2,'montagem-malhas.json'),'utf8'));
const project=JSON.parse(await readFile(join(v2,'projeto.json'),'utf8'));
const api=await ManifoldModule();api.setup();
const commands=[];
const add=(command,params={})=>commands.push({command,params});
const s=n=>`${Number(n.toFixed(8))} * escala`;
const vec=a=>a.map(s);
const fixed=(points)=>points.map(p=>vec(p));
const sketch=(name,plane='XY',offset)=>add('sketch.create',{name,plane,...(offset===undefined?{}:{offset})});
const finish=()=>{add('sketch.solve',{});add('sketch.finish',{});};
const rr=(name,p0,p1,r,z,h,body,operation='new',targets)=>{
  sketch(name,'XY',s(z));add('sketch.rectangle.rounded',{p0:fixed([p0])[0],p1:fixed([p1])[0],radius:s(r)});finish();
  add('solid.extrude',{distance:s(h),operation,body_name:body,name:name+' extrusão',...(targets?{targets}: {})});
};
const box=(name,size,p,body,operation='new')=>add('solid.box',{name,body_name:body,length:s(size[0]),width:s(size[1]),height:s(size[2]),corner:vec(p),operation,...(operation==='new'?{}:{targets:[body]})});

for(const [name,expression,unit]of [['escala','1',''],['folga','0.25 mm'],['pino','3 mm'],['largura','195 mm*escala'],['profundidade','95 mm*escala'],['altura','175 mm*escala']])add('parameters.add',{name,expression,...(unit!==undefined?{unit}:{})});
// Base outline is driven by width/depth and global scale; all sketches are fixed by expressions.
sketch('B01 Contorno da bandeja','XY');
add('sketch.rectangle.rounded',{p0:['largura*0','profundidade*0'],p1:['largura','profundidade'],radius:'22 mm*escala'});finish();
add('solid.extrude',{distance:'8 mm*escala',operation:'new',body_name:'B01',name:'B01 Espessura de 8 mm'});
add('inspect.measure',{bodies:['B01']});
rr('B01 Cavidade inferior',[7,7],[188,88],15,0,5,'B01','cut',['B01']);
rr('B01 Rebaixo da tampa',[6,6],[189,89],16,0,1.7,'B01','cut',['B01']);
// Blind holes retain their radial fit when the scale changes.
sketch('B01 Furos de registro','XY','8 mm*escala');
for(const [x,y]of [[28,65],[106,65],[133,48],[173,48],[23,22]])add('sketch.circle.center',{center:vec([x,y]),radius:'pino*escala/2+folga'});
finish();add('solid.extrude',{distance:'3.6 mm*escala',direction:'negative',operation:'cut',targets:['B01'],name:'B01 Cortar cinco furos'});
box('B01 Acesso para remover tampa',[12,10,1.7],[91.5,0,0],'B01','cut');
add('appearance.assign',{bodies:['B01'],color:project.palette.terracota});
add('body.print_face',{body:'B01',point:[97.5,47.5,8]});
add('inspect.measure',{bodies:['B01']});
rr('B02 Tampa inferior',[6.25,6.25],[188.75,88.75],15.75,0.1,1.6,'B02');
add('appearance.assign',{bodies:['B02'],color:project.palette.terracota});
add('body.print_face',{body:'B02',point:[97.5,47.5,0.1]});
add('inspect.measure',{bodies:['B01','B02']});
add('file.save',{path:join(out,'CAD/Base-e-tampa-parametricas.sc')});
add('file.export',{path:join(out,'CAD/Base-e-tampa.step'),bodies:['B01','B02']});
for(const id of ['B01','B02'])add('file.export',{path:join(out,`CAD/${id}-solidcraft.stl`),bodies:[id],quality:'finest'});

await writeFile(join(out,'base-parametrica.json'),JSON.stringify({commands},null,2));
const phase=process.argv[3]||'base';
if(phase==='prepare')process.exit(0);
let filename='base-parametrica.json',saved='CAD/Base-e-tampa-parametricas.sc',report='base-resultados.json';
if(phase==='full'){
  const native=['B01','B02','E01','C01','C02','C03','C04'];
  const polygon=(name,plane,rings,distance,body,operation='new')=>{
    sketch(name,plane);
    for(const ring of rings)add('sketch.line',{points:fixed(ring),closed:true,connect:false});
    finish();add('solid.extrude',{distance:s(distance),operation,body_name:body,name:name+' extrusão',...(operation==='new'?{}:{targets:[body]})});
  };
  // Flat panel silhouettes become real sketches with editable extrusion thickness.
  for(const id of ['C01','C02']){
    const part=project.parts.find(p=>p.id===id),x=id==='C01'?128:171;
    const rings=part.outline.map(r=>r.map(([px,py])=>[py-part.offset[1],px-part.offset[0]]));
    polygon(id+' Perfil do balanço',{origin:[s(x),'0*escala','0*escala'],x_dir:[0,1,0],y_dir:[0,0,1]},rings,3.2,id);
    add('appearance.assign',{bodies:[id],color:project.palette.terracota});
    add('body.print_face',{body:id,point:[x,40,57]});
  }
  rr('C03 Assento',[131.2,28],[171,53],1,39,3.2,'C03');
  box('C03 Lingueta esquerda',[3.2,14,3],[128.4,34,39],'C03','join');
  box('C03 Lingueta direita',[3.2,14,3],[170.6,34,39],'C03','join');
  for(const x of [143,159])add('solid.cylinder',{name:`C03 Furo ${x}`,radius:'pino*escala/2+folga',height:s(4),base:vec([x,43,38.8]),operation:'cut',targets:['C03']});
  add('body.print_face',{body:'C03',point:[150,40,39]});
  rr('C04 Encosto',[131.4,54.6],[171,57.8],1.2,40,62,'C04');
  add('body.print_face',{body:'C04',point:[151,57.8,70]});
  for(const id of ['C03','C04'])add('appearance.assign',{bodies:[id],color:project.palette.terracota});
  // Shelf case is native B-rep: a back, sides, five boards, header and two locating pins.
  box('E01 Fundo',[108,3,145],[12,67,8],'E01');
  box('E01 Rodapé',[108,28,3],[12,42,8],'E01','join');
  for(const x of [12,117])box('E01 Lateral '+x,[3,28,145],[x,42,8],'E01','join');
  for(const z of [11,44,77,110,143])box('E01 Prateleira '+z,[102,28,3],[15,42,z],'E01','join');
  const arch=[[10,145],[122,145],[122,155],[119,159],[113,159],[110,164],[100,164],[95,169],[85,169],[80,174.9],[52,174.9],[46,169],[35,169],[30,164],[20,164],[17,159],[10,159]];
  polygon('E01 Cabeçalho',{origin:['0*escala','46*escala','0*escala'],x_dir:[1,0,0],y_dir:[0,0,1]},[arch],4,'E01','join');
  box('E01 União do cabeçalho',[108,8,6],[12,44,144],'E01','join');
  for(const x of [28,106])add('solid.cylinder',{name:'E01 Pino '+x,radius:'pino*escala/2',height:s(3.4),base:vec([x,65,5]),operation:'join',targets:['E01']});
  const textMesh=source.parts.find(p=>p.id==='E01').components.find(c=>c.color==='bege');
  const textSolid=api.Manifold.ofMesh(new api.Mesh({numProp:3,vertProperties:Float32Array.from(textMesh.vertices),triVerts:Uint32Array.from(textMesh.triangles)}));
  const rotated=textSolid.rotate([-90,0,0]),section=rotated.project();const textRings=section.toPolygons();
  polygon('E01 Cavidades das letras JESUS',{origin:['0*escala','42.5*escala','0*escala'],x_dir:[1,0,0],y_dir:[0,0,1]},textRings,0.55,'E01','cut');
  section.delete();rotated.delete();textSolid.delete();
  add('appearance.assign',{bodies:['E01'],color:project.palette.terracota});
  add('body.print_face',{body:'E01',point:[60,70,70]});
  add('inspect.measure',{bodies:native});
  add('file.export',{path:join(out,'CAD/Estruturas-parametricas.step'),bodies:native});
  for(const id of native)add('file.export',{path:join(out,`CAD/${id}-solidcraft.stl`),bodies:[id],quality:'finest'});
  add('file.save',{path:join(out,'CAD/Estruturas-parametricas.sc')});
  // The sculpt and the coloured book modules retain their exact reviewed meshes.
  // Imported mesh bodies are explicitly identified instead of pretending they are B-reps.
  for(const part of source.parts.filter(p=>!p.id.startsWith('T'))){
    for(const c of part.components){
      if(native.includes(part.id)&&!(part.id==='E01'&&c.color==='bege'))continue;
      const id=part.id+'-'+c.color;
      const path=join(out,'malhas-montagem',id+'.stl');
      await writeFile(path,stl({numProp:3,vertProperties:Float32Array.from(c.vertices),triVerts:Uint32Array.from(c.triangles)}));
      add('file.insert_mesh',{path,name:id,units:'mm',origin:false,crease_angle_degrees:35});
      add('appearance.assign',{bodies:[id],color:project.palette[c.color]});
      add('solid.scale',{bodies:[id],factor:'escala',origin:[0,0,0],name:id+' escala proporcional'});
    }
  }
  add('document.metadata.set',{values:{project:'PalavraLume - Cantinho com Jesus',author:'PalavraLume',description:'Estruturas nativas paramétricas e componentes orgânicos importados como malhas. Escala proporcional e folga de encaixe.'}});
  add('document.inspect',{measure:false,sketch_counts:true,timeline:'summary',bodies:'names'});
  add('inspect.measure',{});
  add('file.save',{path:join(out,'Cantinho-com-Jesus-SolidCraft.sc'),cache:true,compression:'compact'});
  filename='cantinho-solidcraft.json';saved='Cantinho-com-Jesus-SolidCraft.sc';report='solidcraft-resultados.json';
  await writeFile(join(out,filename),JSON.stringify({commands},null,2));
}
const args=['run',join(out,filename),'--save',join(out,saved),'--results','--json-out',join(out,report),'--param-check','strict','--quiet'];
console.log('Modelando '+phase+' no SolidCraft 0.52.0...');
const code=await new Promise((yes,no)=>{const p=spawn(exe,args,{windowsHide:true,stdio:'inherit'});p.on('error',no);p.on('close',yes);});
if(code!==0)throw new Error(`SolidCraft retornou ${code}`);
console.log('Base nativa e STEP exportados.');
