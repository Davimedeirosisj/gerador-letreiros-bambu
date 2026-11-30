import {readFile,writeFile,readdir,copyFile,mkdir} from 'node:fs/promises';
import {join,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate';
const out='E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/escultura-v4';
const src='E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/solidcraft-v3';
const check=JSON.parse(await readFile(join(out,'validacao-escultura.json'),'utf8'));
if(check.collisions.length||check.components.length!==4||check.components.some(c=>c.status!=='NoError'||c.volume<=0))throw Error('Validation incomplete');
const reports=JSON.parse(await readFile(join(src,'relatorio-fatiamento.json'),'utf8'));
for(const n of [6,7])reports[n-1]=JSON.parse(await readFile(join(out,`relatorio-fatiamento-mesa-0${n}.json`),'utf8'));
if(reports.length!==10||reports.some(r=>r.avisos))throw Error('Slicer warnings');
for(let n=1;n<=10;n++){
 const bytes=await readFile(join(out,'3mf-a1-fatiado',`mesa-${String(n).padStart(2,'0')}-a1.3mf`));const z=unzipSync(bytes);
 const cfg=JSON.parse(strFromU8(z['Metadata/project_settings.config']));
 if(cfg.printer_model!=='Bambu Lab A1'||!z['Metadata/plate_1.gcode']?.length)throw Error('Invalid plate '+n);
}
await writeFile(join(out,'relatorio-fatiamento.json'),JSON.stringify(reports,null,2));
const recipe=JSON.parse(await readFile(join(out,'cantinho-solidcraft-v4.json'),'utf8'));
for(const c of recipe.commands)if(c.params.path){
 if(c.command==='file.insert_mesh'){
  const name=basename(c.params.path);if(!['J01','J02'].some(id=>name.startsWith(id)))await copyFile(c.params.path,join(out,'malhas-montagem',name));
  c.params.path='malhas-montagem/'+name;
 }else c.params.path=c.params.path.replaceAll('\\','/').replace(out+'/','');
}
await writeFile(join(out,'cantinho-solidcraft-reproduzir.json'),JSON.stringify(recipe,null,2));
const readme=`# Cantinho com Jesus — revisão de escultura V4\n\nRosto e túnica refeitos segundo a referência enviada em 30/11/2026. Revisão visual disponível para avaliação do usuário.\n\nCabeça com olhos fechados, sobrancelhas, sorriso, cabelo repartido ondulado, barba e bigode. Túnica com superfície contínua drapeada e faixa dourada. Estante, 66 títulos, cadeira, base, mãos, Bíblia, sandálias e planta derivados da V3. A composição ainda apresenta diferenças em relação à referência, especialmente no cabeçalho, cadeira e postura.\n\nAbra Cantinho-com-Jesus-SolidCraft.sc. A escultura é uma malha colorida; as sete estruturas mantêm sua história CAD nativa. STL completos fundem as cores; os STL por cor e os 3MF preservam a divisão de filamentos.\n\nDez mesas 3MF da A1, mesas 6 e 7 refatiadas nesta revisão sem avisos; demais mesas preservadas da V3. Mesa 6: bico 0,4 mm. Mesa 7: bico 0,2 mm. AMS Lite: no máximo três cores por trabalho. Conferir materiais e bico antes de imprimir.\n\nNenhuma impressão física realizada. Recomenda-se imprimir a cabeça antes do cenário completo para avaliar traços e acabamento.\n\nO manual incluído foi produzido para V3 e orienta a montagem estrutural; suas imagens e estimativas da figura antecedem esta revisão. Os relatórios JSON desta pasta têm as estimativas atualizadas.\n\nAs imagens PNG são renderizações das malhas entregues. O Blender editável contém os mesmos componentes.\n`;
await writeFile(join(out,'LEIA-ME.md'),readme);
const entries={};
async function collect(dir,prefix){for(const f of await readdir(dir,{withFileTypes:true})){if(f.name.endsWith('.bak'))continue;const p=join(dir,f.name);if(f.isDirectory())await collect(p,prefix+f.name+'/');else entries[prefix+f.name]=new Uint8Array(await readFile(p));}}
for(const dir of ['stl','3mf-geometria','3mf-a1-fatiado','malhas-montagem','CAD'])await collect(join(out,dir),dir+'/');
for(const f of ['Cantinho-com-Jesus-SolidCraft.sc','cantinho-solidcraft-reproduzir.json','cantinho-com-jesus-editavel.blend','projeto.json','livros.csv','gabarito-base-1-para-1.svg','LICENCA-FONTE-BARLOW.txt','manual-de-impressao-e-montagem.pdf','relatorio-fatiamento.json','validacao-escultura.json','LEIA-ME.md','montagem-real-frente.png','rosto-real-detalhe.png','rosto-real-perfil.png'])entries[f]=new Uint8Array(await readFile(join(out,f)));
for(const f of ['sculpt-v4.py','refine-v4.mjs','finish-v4.mjs','check-v4.mjs','package-v4.mjs','render.py'])entries['fontes/'+f]=new Uint8Array(await readFile('scripts/cantinho/'+f));
entries['SHA256SUMS.txt']=strToU8(Object.entries(entries).map(([n,b])=>createHash('sha256').update(b).digest('hex')+'  '+n).join('\n')+'\n');
const bytes=zipSync(entries,{level:6});const path=join(out,'PalavraLume-Cantinho-Escultura-V4.zip');await writeFile(path,bytes);
console.log(JSON.stringify({path,bytes:bytes.length,files:Object.keys(entries).length,plates:reports.length,newPlateWarnings:reports.filter(r=>[6,7].includes(r.mesa)).map(r=>r.avisos)}));
