import assert from 'node:assert/strict';
import {NIGHT_PRIMARY,NIGHT_SECONDARY} from '../examples/day-13-night-shift/lib/routing.js';
const hosts=['2026.devmaxx-advent.harperfabric.com',NIGHT_PRIMARY,NIGHT_SECONDARY];
async function req(host,path,body,key){
 const r=await fetch(`https://${host}/day/13/${path}`,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(key?{'x-night-key':key}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
 assert.equal(r.status,200,`${host}/${path}: ${r.status}`);return r;
}
for(const host of hosts){
 assert.match(await(await req(host,'')).text(),/Call more drivers/);
 for(const file of ['app.js','style.css','code.json','vendor/maplibre-gl.mjs'])await(await req(host,file)).arrayBuffer();
}
const a=await(await req(NIGHT_PRIMARY,'api/city/join',{})).json();
const b=await(await req(NIGHT_SECONDARY,'api/city/join',{})).json();
assert.equal(a.id,b.id);assert.notEqual(a.state.viewer.id,b.state.viewer.id);assert.equal(b.state.shared,true);
// A join is itself a presence update; respect the server's 200 ms write throttle.
await new Promise(resolve=>setTimeout(resolve,250));
await req(NIGHT_SECONDARY,'api/presence',{cursor:[-104.99,39.75],rider:null,mode:'browsing'},b.key);
for(const host of hosts){
 const s=await(await req(host,'api/state/'+a.id,null,a.key)).json();
 assert.equal(s.shared,true);assert.ok(s.cars.length>=8);assert.ok(s.support);
 assert.deepEqual(s.visitors.find(v=>v.id===b.state.viewer.id).cursor,[-104.99,39.75]);
 assert.ok(s.people.every(p=>!p.name.includes(' ')));
 console.log('PASS: Night Shift assets, shared city and cross-node presence: '+host);
}
const control=new AbortController(),timeout=setTimeout(()=>control.abort(),15000);
try{
 const r=await fetch(`https://${NIGHT_SECONDARY}/day/13/api/events/`+a.id,{headers:{'x-night-key':a.key,accept:'text/event-stream'},signal:control.signal});assert.equal(r.status,200);
 const reader=r.body.getReader(),decoder=new TextDecoder();let text='';
 while((text.match(/"revision":/g)||[]).length<2){const chunk=await reader.read();assert.ok(!chunk.done);text+=decoder.decode(chunk.value);}
 console.log('PASS: Night Shift live snapshots forwarded across nodes.');
}finally{clearTimeout(timeout);control.abort();}
