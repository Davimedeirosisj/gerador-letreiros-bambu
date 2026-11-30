import {readFile,writeFile,copyFile,readdir} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {zipSync,strToU8} from 'fflate';
import {createHash} from 'node:crypto';

const out=resolve(process.argv[2]||'E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/solidcraft-v3');
const check=JSON.parse(await readFile(join(out,'verificacao-solidcraft.json'),'utf8'));
if(!check.all_bodies_closed||check.plates_sliced_A1!==10||check.slicer_warnings||check.assembly_collisions)throw new Error('Validação pendente.');
const step=JSON.parse(await readFile(join(out,'CAD/step-relido.json'),'utf8'));
if(step.body_count!==7||step.bodies.some(b=>!b.closed))throw new Error('STEP não preservou os sete sólidos.');
const original=JSON.parse(await readFile(join(out,'cantinho-solidcraft.json'),'utf8'));
const recipe=structuredClone(original);
for(const c of recipe.commands){if(c.params?.path&&c.params.path.startsWith(out))c.params.path=c.params.path.slice(out.length+1).replaceAll('\\','/');}
await writeFile(join(out,'cantinho-solidcraft-reproduzir.json'),JSON.stringify(recipe,null,2));
await copyFile('scripts/solidcraft/LEIA-ME.md',join(out,'LEIA-ME.md'));
const entries={};
async function addDir(dir,prefix){for(const f of await readdir(dir,{withFileTypes:true})){if(f.name.endsWith('.bak'))continue;const path=join(dir,f.name),key=prefix+f.name;if(f.isDirectory())await addDir(path,key+'/');else entries[key]=new Uint8Array(await readFile(path));}}
for(const dir of ['CAD','stl','malhas-montagem','3mf-geometria','3mf-a1-fatiado'])await addDir(join(out,dir),dir+'/');
for(const f of ['Cantinho-com-Jesus-SolidCraft.sc','cantinho-solidcraft-reproduzir.json','projeto.json','livros.csv','gabarito-base-1-para-1.svg','LICENCA-FONTE-BARLOW.txt','manual-de-impressao-e-montagem.pdf','verificacao-solidcraft.json','validacao-malhas-solidcraft.json','relatorio-fatiamento.json','cantinho-solidcraft.png','montagem-real-frente.png','montagem-explodida-real.png','livros-detalhe-real.png','LEIA-ME.md'])entries[f]=new Uint8Array(await readFile(join(out,f)));
for(const f of ['build.mjs','bridge.mjs','three-mf.mjs','manufacture.mjs','verify.mjs','package.mjs'])entries['scripts/'+f]=new Uint8Array(await readFile('scripts/solidcraft/'+f));
entries['SHA256SUMS.txt']=strToU8(Object.entries(entries).map(([n,b])=>createHash('sha256').update(b).digest('hex')+'  '+n).join('\n')+'\n');
const zip=zipSync(entries,{level:6}),path=join(dirname(out),'PalavraLume-Cantinho-SolidCraft-V3-completo.zip');
await writeFile(path,zip);
const sample={};for(const n of [9,10]){const f=`3mf-a1-fatiado/mesa-${String(n).padStart(2,'0')}-a1.3mf`;sample[f]=entries[f];}
for(const f of ['LEIA-ME.md','manual-de-impressao-e-montagem.pdf','verificacao-solidcraft.json','montagem-real-frente.png'])sample[f]=entries[f];
const samplePath=join(dirname(out),'PalavraLume-Cantinho-SolidCraft-V3-amostras.zip');await writeFile(samplePath,zipSync(sample,{level:6}));
console.log(JSON.stringify({path,bytes:zip.length,files:Object.keys(entries).length,samplePath},null,2));
