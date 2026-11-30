import {readFile,writeFile,mkdir,readdir,copyFile} from 'node:fs/promises';
import {join,resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const folder=resolve(process.argv[2]||'E:/Codex/Entregas/PalavraLume/cantinho-com-jesus/producao-v2');
const project=JSON.parse(await readFile(join(folder,'projeto.json'),'utf8'));
const reports=JSON.parse(await readFile(join(folder,'relatorio-fatiamento.json'),'utf8'));
const topology=JSON.parse(await readFile(join(folder,'validacao-malhas.json'),'utf8'));
if(project.interferences.length||reports.length!==project.plates.length||reports.some(r=>r.avisos)||topology.components.some(c=>c.boundaryEdges||c.inconsistentEdges||c.degenerate))throw new Error('Há verificações pendentes ou avisos.');
const production=reports.filter(r=>r.mesa<=8),samples=reports.filter(r=>r.mesa>8);
const totals=rs=>({horas_estimadas:rs.reduce((s,r)=>s+r.tempo_segundos,0)/3600,gramas_estimados:rs.flatMap(r=>r.filamentos).reduce((s,f)=>s+f.total_used_g,0)});
for(const plate of project.plates){
  const path=join(folder,'3mf-a1-fatiado',`mesa-${String(plate.number).padStart(2,'0')}-a1.3mf`);
  const z=unzipSync(await readFile(path)),cfg=JSON.parse(strFromU8(z['Metadata/project_settings.config']));
  if(cfg.printer_model!=='Bambu Lab A1'||Number(cfg.nozzle_diameter[0])!==plate.nozzle||!cfg.printable_area.includes('256x256'))throw new Error('Perfil inválido '+path);
  const actual=cfg.filament_colour.map(c=>c.toUpperCase()),expected=plate.colors.map(c=>project.palette[c].toUpperCase());
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error('Cores inválidas '+path);
  if(!z['Metadata/plate_1.gcode']?.length)throw new Error('G-code ausente '+path);
}
const source=join(folder,'fontes-editaveis');await mkdir(join(source,'scripts/cantinho'),{recursive:true});await mkdir(join(source,'site'),{recursive:true});
for(const f of await readdir(join(root,'scripts/cantinho')))await copyFile(join(root,'scripts/cantinho',f),join(source,'scripts/cantinho',f));
for(const f of ['outlines.js','exports.js','geometry.js'])await copyFile(join(root,'site',f),join(source,'site',f));
await mkdir(join(source,'test'),{recursive:true});await copyFile(join(root,'test/cantinho.test.js'),join(source,'test/cantinho.test.js'));
const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
await writeFile(join(source,'package.json'),JSON.stringify({name:'palavralume-cantinho-com-jesus',version:'2.0.0',private:true,type:'module',scripts:{gerar:'node scripts/cantinho/build.mjs',test:'node --test test/cantinho.test.js'},dependencies:pkg.dependencies},null,2));
await copyFile(join(root,'scripts/cantinho/LEIA-ME.md'),join(folder,'LEIA-ME.md'));
await copyFile(join(root,'node_modules/@fontsource/barlow-semi-condensed/LICENSE'),join(folder,'LICENCA-FONTE-BARLOW.txt'));
const validation={versao:'2.0.0',data:new Date().toISOString(),nomes:project.books.length,nomes_unicos:new Set(project.books.map(b=>b.nome)).size,
  conjuntos_producao:project.parts.filter(p=>!p.sample).length,conjuntos_amostras:project.parts.filter(p=>p.sample).length,
  malhas_verificadas:topology.components.length,arestas_abertas:0,arestas_invertidas:0,triangulos_degenerados:0,colisoes_entre_pecas:0,
  mesas_fatiadas:reports.length,mesas_com_avisos:0,impressora:'Bambu Lab A1',bicos_mm:[0.4,0.2],producao:totals(production),amostras:totals(samples),
  validacao_fisica:'Pendente: imprimir amostras de encaixe e texto; depois imprimir e montar um conjunto completo.'};
await writeFile(join(folder,'verificacao-final.json'),JSON.stringify(validation,null,2));
const locators=[[28,65,'Estante'],[106,65,'Estante'],[133,48,'Cadeira'],[173,48,'Cadeira'],[23,22,'Vaso']];
const guide=`<svg xmlns="http://www.w3.org/2000/svg" width="230mm" height="140mm" viewBox="0 0 230 140"><rect width="230" height="140" fill="white"/><g font-family="sans-serif" fill="#163c36"><rect x="10" y="10" width="195" height="95" rx="22" fill="none" stroke="#163c36" stroke-width=".3"/>${locators.map(([x,y,label])=>`<circle cx="${10+x}" cy="${10+95-y}" r="1.75" fill="none" stroke="#a94e2b" stroke-width=".25"/><text x="${10+x}" y="${7+95-y}" font-size="2.6" text-anchor="middle">${label}</text>`).join('')}<path d="M10 120h50m-50 -2v4m50 -4v4" stroke="#163c36" stroke-width=".3"/><text x="10" y="127" font-size="3">Esta linha deve medir 50 mm. Imprimir em 100%, sem ajustar à página.</text><text x="10" y="135" font-size="3">PalavraLume - referência de montagem da base, vista superior.</text></g></svg>`;
await writeFile(join(folder,'gabarito-base-1-para-1.svg'),guide);
const entries={};
async function collect(dir,prefix=''){
  for(const item of await readdir(dir,{withFileTypes:true})){const key=prefix+item.name,path=join(dir,item.name);if(item.isDirectory())await collect(path,key+'/');else entries[key]=new Uint8Array(await readFile(path));}
}
for(const dir of ['3mf-a1-fatiado','3mf-geometria','stl','fontes-editaveis'])await collect(join(folder,dir),dir+'/');
for(const file of ['LEIA-ME.md','LICENCA-FONTE-BARLOW.txt','projeto.json','livros.csv','validacao-malhas.json','relatorio-fatiamento.json','verificacao-final.json','gabarito-base-1-para-1.svg','manual-de-impressao-e-montagem.pdf','cantinho-com-jesus-editavel.blend','montagem-real-frente.png','livros-detalhe-real.png','montagem-explodida-real.png'])entries[file]=new Uint8Array(await readFile(join(folder,file)));
const checksum=Object.entries(entries).map(([name,bytes])=>createHash('sha256').update(bytes).digest('hex')+'  '+name).join('\n');entries['SHA256SUMS.txt']=strToU8(checksum+'\n');
const zip=zipSync(entries,{level:6});
const filename=join(dirname(folder),'PalavraLume-Cantinho-com-Jesus-V2-completo.zip');await writeFile(filename,zip);
const sampleEntries={};
for(const n of [9,10]){const file=`3mf-a1-fatiado/mesa-${String(n).padStart(2,'0')}-a1.3mf`;sampleEntries[file]=entries[file];}
for(const f of ['LEIA-ME.md','manual-de-impressao-e-montagem.pdf','montagem-real-frente.png','verificacao-final.json'])sampleEntries[f]=entries[f];
const sample=join(dirname(folder),'PalavraLume-Cantinho-com-Jesus-V2-amostras.zip');await writeFile(sample,zipSync(sampleEntries,{level:6}));
console.log(JSON.stringify({filename,bytes:zip.length,sample,files:Object.keys(entries).length,validation},null,2));
