import {execFileSync} from 'node:child_process';
import {readFile,writeFile,readdir,stat,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const label=process.argv[2]||'snapshot';
const report=resolve(root,'.harper/river-measurements.json');
const ids=execFileSync('lsof',['-tiTCP:10426','-sTCP:LISTEN'],{encoding:'utf8'}).trim().split(/\s+/);
if(ids.length!==1)throw Error('Expected exactly one local app listener.');
const pid=ids[0];const command=execFileSync('ps',['-p',pid,'-o','command='],{encoding:'utf8'}).trim();
const cwd=execFileSync('lsof',['-a','-p',pid,'-d','cwd','-Fn'],{encoding:'utf8'});
if(!command.includes(root+'/dist/advent-hub')||!cwd.includes('n'+root))throw Error('Listener does not belong to this repository.');
const samples=[];
for(let i=0;i<5;i++){samples.push(Number(execFileSync('ps',['-p',pid,'-o','rss='],{encoding:'utf8'}).trim())*1024);await new Promise(r=>setTimeout(r,1000));}
async function size(path){let logical=0,allocated=0,files=0;try{for(const entry of await readdir(path,{withFileTypes:true})){const p=join(path,entry.name);if(entry.isDirectory()){const x=await size(p);logical+=x.logical;allocated+=x.allocated;files+=x.files;}else if(entry.isFile()){const s=await stat(p);logical+=s.size;allocated+=s.blocks*512;files++;}}}catch(e){if(e.code!=='ENOENT')throw e;}return{logical,allocated,files};}
const day10=await size(resolve(root,'.harper/database/advent_day10'));
const dataRoot=await size(resolve(root,'.harper/database'));
let prior=[];try{prior=JSON.parse(await readFile(report,'utf8'));}catch{}
const snapshot={label,at:new Date().toISOString(),pid,harper:'5.4.3',workers:2,rssMedian:samples.sort((a,b)=>a-b)[2],rssSamples:samples,day10,allDatabases:dataRoot};
prior.push(snapshot);await mkdir(resolve(root,'.harper'),{recursive:true});await writeFile(report,JSON.stringify(prior,null,2));console.log(JSON.stringify(snapshot,null,2));
