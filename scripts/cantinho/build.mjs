import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ManifoldModule from 'manifold-3d/manifold';
import opentype from 'opentype.js';
import { zipSync, strToU8 } from 'fflate';
import { buildCantinho, PALETTE } from './model.mjs';
import { stl, xml } from '../../site/exports.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const out=resolve(process.argv[2]||'E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/producao-v2');
await mkdir(out,{recursive:true});
const api=await ManifoldModule();api.setup();
const fontFile=join(root,'node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal.woff');
const b=await readFile(fontFile),font=opentype.parse(Uint8Array.from(b).buffer);
const model=buildCantinho(api,font,{scale:Number(process.argv[3]||1),fit:Number(process.argv[4]||0.25)});
if(model.interferences.length)throw new Error('Há colisões na montagem: '+JSON.stringify(model.interferences));
const json=(path,obj)=>writeFile(join(out,path),JSON.stringify(obj,null,2));
const encodeMesh=m=>({vertices:Array.from(m.vertProperties).filter((_,i)=>i%m.numProp<3),triangles:Array.from(m.triVerts)});
const hash=v=>v;

function topology(mesh){
  const {triVerts:t,vertProperties:v,numProp:n}=mesh,edges=new Map();let degenerate=0;
  // MeshGL carries explicit seam equivalences. Position welding can incorrectly
  // join distinct manifold shells that happen to touch at a single vertex.
  const ids=Array.from({length:v.length/n},(_,i)=>i);
  const find=i=>ids[i]===i?i:(ids[i]=find(ids[i]));
  for(let i=0;i<(mesh.mergeFromVert?.length||0);i++)ids[find(mesh.mergeFromVert[i])]=find(mesh.mergeToVert[i]);
  for(let i=0;i<ids.length;i++)ids[i]=find(i);
  for(let i=0;i<t.length;i+=3){const a=ids[t[i]],b=ids[t[i+1]],c=ids[t[i+2]];if(a===b||b===c||a===c)degenerate++;
    for(const [a,b]of [[ids[t[i]],ids[t[i+1]]],[ids[t[i+1]],ids[t[i+2]]],[ids[t[i+2]],ids[t[i]]]]){const k=a<b?`${a}/${b}`:`${b}/${a}`;const e=edges.get(k)||{count:0,balance:0};e.count++;e.balance+=a<b?1:-1;edges.set(k,e);}}
  return {triangles:t.length/3,vertices:new Set(ids).size,boundaryEdges:[...edges.values()].filter(e=>e.count!==2).length,inconsistentEdges:[...edges.values()].filter(e=>e.balance!==0).length,degenerate};
}
const validation=[];
for(const p of model.parts)for(const c of [{color:'completa',mesh:p.mesh},...p.components]){const result=topology(c.mesh);validation.push({part:p.id,color:c.color,...result});if(result.boundaryEdges||result.inconsistentEdges||result.degenerate)throw new Error(`Falha de topologia ${p.id}/${c.color}: ${JSON.stringify(result)}`);}

// Pack by process and material set; all plates reserve the upper right corner for a purge tower.
const plates=[];
for(const batch of [...new Set(model.parts.map(p=>p.batch))]){
  const parts=model.parts.filter(p=>p.batch===batch).sort((a,b)=>b.size[1]-a.size[1]);
  let plate=null,x=10,y=10,row=0;
  for(const p of parts){
    if(!plate||y+p.size[1]>222){plate={number:plates.length+1,batch,nozzle:p.nozzle,layer:p.layer,parts:[],colors:[],support:false};plates.push(plate);x=10;y=10;row=0;}
    if(x+p.size[0]>222){x=10;y+=row+8;row=0;if(y+p.size[1]>222){plate={number:plates.length+1,batch,nozzle:p.nozzle,layer:p.layer,parts:[],colors:[],support:false};plates.push(plate);x=10;y=10;}}
    p.plate=plate.number;p.position=[x,y];plate.parts.push(p);plate.support||=p.support;
    for(const c of p.components)if(!plate.colors.includes(c.color))plate.colors.push(c.color);
    if(plate.colors.length>4)throw new Error('Mais de 4 cores na mesma mesa.');
    x+=p.size[0]+8;row=Math.max(row,p.size[1]);
  }
}

export function make3mf(plate){
  let next=10;const resources=[],configs=[],items=[];
  for(const p of plate.parts){
    const children=[];const sub=[];
    for(const c of p.components){
      const id=next++,{numProp:n,vertProperties:v,triVerts:t}=c.mesh,vs=[],ts=[];
      for(let i=0;i<v.length;i+=n)vs.push(`<vertex x="${v[i]}" y="${v[i+1]}" z="${v[i+2]}"/>`);
      for(let i=0;i<t.length;i+=3)ts.push(`<triangle v1="${t[i]}" v2="${t[i+1]}" v3="${t[i+2]}"/>`);
      const colorIndex=plate.colors.indexOf(c.color);
      resources.push(`<object id="${id}" type="model" name="${xml(p.id+' '+c.color)}" pid="1" pindex="${colorIndex}"><mesh><vertices>${vs.join('')}</vertices><triangles>${ts.join('')}</triangles></mesh></object>`);
      children.push(`<component objectid="${id}"/>`);
      sub.push(`<part id="${id}" subtype="normal_part"><metadata key="name" value="${xml(p.id+' '+c.color)}"/><metadata key="extruder" value="${colorIndex+1}"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/><mesh_stat face_count="${t.length/3}" edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/></part>`);
    }
    const id=next++;
    resources.push(`<object id="${id}" type="model" name="${xml(p.id+' '+p.label)}"><components>${children.join('')}</components></object>`);
    items.push(`<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${p.position[0]} ${p.position[1]} 0"/>`);
    configs.push(`<object id="${id}"><metadata key="name" value="${xml(p.id+' '+p.label)}"/><metadata key="extruder" value="1"/>${sub.join('')}</object>`);
  }
  const bases=plate.colors.map(c=>`<base name="PLA ${c}" displaycolor="${PALETTE[c]}FF"/>`).join('');
  const core=`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="pt-BR" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021"><metadata name="Application">PalavraLume</metadata><metadata name="BambuStudio:3mfVersion">1</metadata><metadata name="Title">Cantinho com Jesus V2 / Mesa ${plate.number}</metadata><resources><basematerials id="1">${bases}</basematerials>${resources.join('')}</resources><build>${items.join('')}</build></model>`;
  return zipSync({
    '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
    '_rels/.rels':strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    '3D/3dmodel.model':strToU8(core),
    'Metadata/model_settings.config':strToU8(`<?xml version="1.0" encoding="UTF-8"?><config>${configs.join('')}<plate><metadata key="plater_id" value="1"/><metadata key="plater_name" value="Mesa ${plate.number} ${plate.batch}"/><metadata key="locked" value="false"/></plate><assemble/></config>`),
    'Metadata/project_settings.config':strToU8(JSON.stringify({printer_model:'Bambu Lab A1',printer_variant:`${plate.nozzle}`,printer_settings_id:`Bambu Lab A1 ${plate.nozzle} nozzle`,nozzle_diameter:[`${plate.nozzle}`],filament_colour:plate.colors.map(c=>PALETTE[c]),extruder_colour:plate.colors.map(c=>PALETTE[c]),filament_type:plate.colors.map(()=>'PLA'),filament_settings_id:plate.colors.map(()=>`Generic PLA @BBL A1${plate.nozzle===0.2?' 0.2 nozzle':''}`)}))
  },{level:4});
}
await mkdir(join(out,'3mf-geometria'),{recursive:true});await mkdir(join(out,'stl'),{recursive:true});
for(const plate of plates){await writeFile(join(out,'3mf-geometria',`mesa-${String(plate.number).padStart(2,'0')}.3mf`),make3mf(plate));}
for(const p of model.parts){await mkdir(join(out,'stl',p.id),{recursive:true});await writeFile(join(out,'stl',`${p.id}-completa.stl`),stl(p.mesh));for(const c of p.components)await writeFile(join(out,'stl',p.id,`${p.id}-${c.color}.stl`),stl(c.mesh));}
const brief={...model,palette:PALETTE,parts:model.parts.map(({components,mesh,...p})=>({...p,components:components.map(({mesh,assemblyMesh,...c})=>c)})),plates:plates.map(({parts,...p})=>({...p,parts:parts.map(p=>p.id)}))};
await json('projeto.json',brief);
await json('validacao-malhas.json',{status:'aprovado-digitalmente',physicalValidation:false,components:validation});
await json('montagem-malhas.json',{parts:model.parts.map(p=>({id:p.id,label:p.label,rotation:p.rotation,offset:p.offset,components:p.components.map(c=>({color:c.color,...encodeMesh(c.assemblyMesh)}))}))});
await writeFile(join(out,'livros.csv'),'numero;nome;prateleira;modulo;altura_letra_mm\n'+model.books.map(b=>`${b.numero};${b.nome};${b.prateleira};${b.modulo};${b.altura_letra_mm.toFixed(3)}`).join('\n'));
await copyFile(fontFile,join(out,'fonte-barlow-semicondensed-bold.woff'));
await mkdir(join(out,'fontes-editaveis'),{recursive:true});
for(const f of ['model.mjs','build.mjs'])await copyFile(join(root,'scripts/cantinho',f),join(out,'fontes-editaveis',f));
console.log(JSON.stringify({out,parts:model.parts.length,books:model.books.length,plates:brief.plates,disconnected:model.parts.filter(p=>p.connectedSolids>1).map(p=>[p.id,p.connectedSolids])},null,2));
