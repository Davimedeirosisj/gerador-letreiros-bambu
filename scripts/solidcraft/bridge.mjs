import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';

const [requestFile,responseFile,exeArg]=process.argv.slice(2);
if(!requestFile||!responseFile)throw new Error('Uso: node bridge.mjs requests.json responses.json [solidcraft-cli.exe]');
const exe=exeArg||'E:/Codex/Ferramentas/SolidCraft/0.52.0/solidcraft-0.52.0-windows-x64-portable/solidcraft-cli.exe';
const root=resolve('E:/Codex/Entregas/PalavraLume/cantinho-com-jesus');
const p=spawn(exe,['mcp','--headless','--structured','--allow-path',root,'--require-allow-path'],{windowsHide:true,stdio:['pipe','pipe','pipe']});
let id=0;const pending=new Map();const logs=[];
p.stderr.on('data',d=>logs.push(d.toString()));
createInterface({input:p.stdout}).on('line',line=>{try{const obj=JSON.parse(line);if(obj.id!==undefined&&pending.has(obj.id)){const r=pending.get(obj.id);pending.delete(obj.id);obj.error?r.reject(new Error(JSON.stringify(obj.error))):r.resolve(obj.result);}}catch(e){logs.push(line);}});
const request=(method,params)=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});p.stdin.write(JSON.stringify({jsonrpc:'2.0',id:n,method,params})+'\n');});
p.on('exit',code=>{for(const item of pending.values())item.reject(new Error(`SolidCraft saiu: ${code}\n${logs.join('')}`));pending.clear();});
const replies=[];
try{
  const init=await request('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'PalavraLume',version:'1.0.0'}});
  p.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  replies.push({initialize:init});
  const calls=JSON.parse(await readFile(requestFile,'utf8'));
  for(const call of calls){
    const r=await request('tools/call',{name:call.name,arguments:call.arguments||{}});
    const result=r.structuredContent?.result??r.content?.filter(c=>c.type==='text').map(c=>c.text).join('\n');
    replies.push({call,result,isError:r.isError||false});
    console.log(`${call.name}: ${r.isError?'ERRO':'ok'}`);
    if(r.isError){process.exitCode=1;break;}
  }
  await mkdir(dirname(resolve(responseFile)),{recursive:true});
  await writeFile(responseFile,JSON.stringify({replies,logs},null,2));
} finally {p.stdin.end();}
