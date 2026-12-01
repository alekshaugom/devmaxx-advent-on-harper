// Read-only inventory, emitted to private operator logs, never to a public route.
import {createRequire} from 'node:module';
import {logger} from 'harper';
import {dirname,join,parse} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile,readdir} from 'node:fs/promises';
const wanted=new Set(['harper','harperdb','@harperfast/harper-pro','node-forge','fast-uri','find-my-way','brace-expansion','glob','minimatch','picomatch','stream-json','validate.js','ws']);
export async function auditRuntime(extra={}) {
 try {
  let entry;
  try{entry=fileURLToPath(import.meta.resolve('harper'));}catch{entry=process.argv[1];}
  let root=dirname(entry), manifest;
  while(root!==parse(root).root){try{const p=JSON.parse(await readFile(join(root,'package.json'),'utf8'));if(['harper','harperdb','@harperfast/harper-pro'].includes(p.name)){manifest=p;break;}}catch{}root=dirname(root);}
  if(!manifest)throw new Error('Runtime package could not be identified');
  const packages=[];let visited=0;
  async function walk(folder){let names;try{names=await readdir(folder,{withFileTypes:true});}catch{return;}
   for(const item of names){if(++visited>5000)throw new Error('Inventory bound exceeded');if(!item.isDirectory()||item.name.startsWith('.'))continue;
    if(item.name.startsWith('@')){await walk(join(folder,item.name));continue;}
    const directory=join(folder,item.name);try{const p=JSON.parse(await readFile(join(directory,'package.json'),'utf8'));if(wanted.has(p.name))packages.push({name:p.name,version:p.version});}catch{}
    await walk(join(directory,'node_modules'));
   }
  }
  await walk(join(root,'node_modules'));
  const resolver=createRequire(join(root,'package.json'));
  for(const name of wanted){if(name!==manifest.name && !manifest.dependencies?.[name] && !manifest.optionalDependencies?.[name])continue;try{let dir=dirname(resolver.resolve(name));while(dir!==parse(dir).root){try{const p=JSON.parse(await readFile(join(dir,'package.json'),'utf8'));if(p.name===name){if(!packages.some(v=>v.name===name&&v.version===p.version))packages.push({name,version:p.version});break;}}catch{}dir=dirname(dir);}}catch{}}
  logger.info('ADVENT_RUNTIME_AUDIT '+JSON.stringify({runtime:manifest.name,version:manifest.version,node:process.version,...extra,packages}));
 }catch(error){logger.info('ADVENT_RUNTIME_AUDIT '+JSON.stringify({error:error.message}));}
}
