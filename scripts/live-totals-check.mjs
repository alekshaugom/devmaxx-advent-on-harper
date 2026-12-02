import assert from 'node:assert/strict';
import {WebSocket} from 'ws';
import {writeFile} from 'node:fs/promises';
const base=process.env.TEST_BASE_URL||'http://localhost:10426';
const second=process.env.TEST_SECOND_NODE||base;
const json=async(path,options={})=>{const r=await fetch(base+path,options);assert.equal(r.status,200,await r.clone().text());return r.json();};
const link=await json('/day/1/api/links',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({campaign:'Live totals verification',destination:'https://example.com/?live-totals'})});
await writeFile(new URL('../.harper/live-totals-verification.json',import.meta.url),JSON.stringify(link));
const messages=[];const socket=new WebSocket(base.replace(/^http/,'ws')+'/day/1/api/live-totals',{headers:{Origin:new URL(base).origin}});
const ready=new Promise((resolve,reject)=>{socket.on('error',reject);socket.on('message',data=>{const m=JSON.parse(data);messages.push(m);if(m.ready)resolve();});});
const deadline=setTimeout(()=>{socket.terminate();throw Error('WebSocket update deadline exceeded');},15000);
try{
 await ready;
 const redirects=await Promise.all([base,second].map(host=>fetch(host+link.shortPath,{redirect:'manual'})));
 for(const response of redirects)assert.equal(response.status,302);
 const start=Date.now();
 while(!messages.some(m=>m.id===link.id&&m.totalClicks===2)&&Date.now()-start<10000)await new Promise(r=>setTimeout(r,100));
 assert.ok(messages.some(m=>m.id===link.id&&m.totalClicks===2),'stream should publish the merged absolute total');
 const totals=await json('/day/1/api/totals');assert.equal(totals.totals.find(t=>t.id===link.id).totalClicks,2);
 assert.ok(messages.every(m=>Object.keys(m).every(k=>['id','totalClicks','ready'].includes(k))),'no raw private data in stream');
 console.log('PASS: WebSocket stream delivered absolute CRDT total 2; uncached reconciliation agrees; no raw fields. Link:',link.id);
}finally{clearTimeout(deadline);socket.close();}
