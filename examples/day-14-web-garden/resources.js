import { Resource, databases, transaction, server } from 'harper';
import { createEngine } from './lib/engine.js';
import { fail } from './lib/crawler.js';
import { explorerNode } from './lib/routing.js';
const {ExplorerRun:Run,ExplorerControl:Control}=databases.advent_day14;
const engine=createEngine({Run,Control,transaction});
function authoritative(){if(!['local','primary'].includes(explorerNode(server.hostname)))fail('The explorer is reconnecting to its crawl coordinator. Try again shortly.',503);}
const json=data=>({data,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive'}});
function key(ctx){const value=ctx.headers?.get?.('x-explorer-key');if(!/^[a-f0-9]{48}$/.test(value||''))fail('Open your own explorer session.',403);return value;}
function id(value){if(!/^[a-f0-9]{24}$/.test(value||''))fail('Invalid crawl identifier.');return value;}
export class ExplorerStart extends Resource {
  static path='/day/14/api/start';allowCreate(){return true;}
  async post(body){authoritative();const input=await body;if(typeof input?.url!=='string')fail('Paste a public URL.');return json(await engine.start(input,this.getContext().ip));}
}
export class ExplorerState extends Resource {
  static path='/day/14/api/state/:id';allowRead(){return true;}
  async get(){authoritative();return json(await engine.state(id(this.getId()),key(this.getContext())));}
}
export class ExplorerAction extends Resource {
  static path='/day/14/api/action';allowCreate(){return true;}
  async post(body){authoritative();const input=await body;id(input?.id);return json(await engine.action(input,key(this.getContext())));}
}
let busy=false;
const timer=setInterval(async()=>{if(busy||!['local','primary'].includes(explorerNode(server.hostname)))return;busy=true;try{await engine.tick();}catch(error){console.error('Explorer scheduler:',error.message);}finally{busy=false;}},500);
timer.unref();
