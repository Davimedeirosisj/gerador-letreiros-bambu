import {readFile,writeFile,mkdir,copyFile,readdir} from 'node:fs/promises';
import {join,basename} from 'node:path';
import {spawn} from 'node:child_process';
import {stl} from '../../site/exports.js';
const out='E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/escultura-v4';
const src='E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/solidcraft-v3';
for(const dir of ['stl','3mf-geometria','3mf-a1-fatiado']){
 async function copy(a,b){await mkdir(b,{recursive:true});for(const f of await readdir(a,{withFileTypes:true})){const p=join(a,f.name),q=join(b,f.name);if(f.isDirectory())await copy(p,q);else if(!['J01','J02','mesa-06','mesa-07'].some(s=>f.name.startsWith(s)))await copyFile(p,q);}}
 await copy(join(src,dir),join(out,dir));
}
for(const file of ['livros.csv','gabarito-base-1-para-1.svg','LICENCA-FONTE-BARLOW.txt','manual-de-impressao-e-montagem.pdf'])await copyFile(join(src,file),join(out,file));
await mkdir(join(out,'malhas-montagem'),{recursive:true});await mkdir(join(out,'CAD'),{recursive:true});
const assembly=JSON.parse(await readFile(join(out,'montagem-malhas.json'),'utf8'));
for(const part of assembly.parts.filter(p=>['J01','J02'].includes(p.id)))for(const c of part.components)await writeFile(join(out,'malhas-montagem',part.id+'-'+c.color+'.stl'),stl({numProp:3,vertProperties:Float32Array.from(c.vertices),triVerts:Uint32Array.from(c.triangles)}));
const recipe=JSON.parse(await readFile(join(src,'cantinho-solidcraft.json'),'utf8'));
for(const c of recipe.commands){if(c.params.path){const original=c.params.path;c.params.path=original.replaceAll('\\','/').replace(src,out);if(c.command==='file.insert_mesh'&&!['J01','J02'].some(id=>basename(original).startsWith(id)))c.params.path=original;}}
await writeFile(join(out,'cantinho-solidcraft-v4.json'),JSON.stringify(recipe,null,2));
const exe='E:/Codex/Ferramentas/SolidCraft/0.52.0/solidcraft-0.52.0-windows-x64-portable/solidcraft-cli.exe';
const code=await new Promise((yes,no)=>{const p=spawn(exe,['run',join(out,'cantinho-solidcraft-v4.json'),'--save',join(out,'Cantinho-com-Jesus-SolidCraft.sc'),'--results','--json-out',join(out,'solidcraft-resultados.json'),'--param-check','strict','--quiet'],{windowsHide:true,stdio:'inherit'});p.on('error',no);p.on('close',yes);});
if(code!==0)throw Error('SolidCraft '+code);
console.log('SolidCraft V4 ready');
