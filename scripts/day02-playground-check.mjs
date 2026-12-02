import assert from 'node:assert/strict';
import {WebSocket} from 'ws';
const base=process.env.TEST_BASE_URL||'http://localhost:10426',second=process.env.TEST_SECOND_NODE||base;
const post=async(path,data,host=base)=>{const r=await fetch(host+'/day/2/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json()};};
const {body:{session}}=await post('session',{});
assert.ok(session);
for(const bad of [{capacity:101,rate:1},{capacity:1,rate:0},{capacity:1.5,rate:1}])assert.equal((await post('configure',{session,key:'free',...bad})).status,400);
assert.equal((await post('configure',{session,key:'free',capacity:1,rate:1})).status,200);
const messages=[];
const socket=new WebSocket(base.replace(/^http/,'ws')+'/day/2/api/alerts',{headers:{Origin:new URL(base).origin}});
const ready=new Promise((resolve,reject)=>{socket.on('error',reject);socket.on('open',()=>socket.send(JSON.stringify({session})));socket.on('message',raw=>{const m=JSON.parse(raw);messages.push(m);if(m.ready)resolve();});});
const deadline=setTimeout(()=>{socket.terminate();throw Error('Live alert verification timed out');},20000);
try{
 await ready;
 const other=(await post('session',{})).body.session;
 await post('configure',{session:other,key:'paid',capacity:1,rate:1});
 await Promise.all(Array.from({length:12},()=>post('request',{session:other,key:'paid'},second)));
 await new Promise(r=>setTimeout(r,300));assert.equal(messages.filter(m=>m.type==='pressure').length,0,'other sandbox must stay private');
 const results=await Promise.all(Array.from({length:15},()=>post('request',{session,key:'free'},second)));
 assert.ok(results.filter(r=>r.status===429).length>=5);
 const start=Date.now();while(!messages.some(m=>m.type==='pressure')&&Date.now()-start<10000)await new Promise(r=>setTimeout(r,100));
 assert.ok(messages.some(m=>m.type==='pressure'&&m.key==='free'&&m.threshold===5),'real table event must reach WebSocket');
 assert.ok(messages.filter(m=>m.type==='pressure').every(m=>m.key==='free'),'other client events must not leak');
 assert.ok(messages.every(m=>Object.keys(m).every(k=>['ready','type','key','at','threshold','windowSeconds'].includes(k))),'stream must not leak session identifiers or raw records');
 const configured=await post('configure',{session,key:'free',capacity:100,rate:20},second);assert.equal(configured.status,200);assert.equal(configured.body.tokens,100);
 const next=await post('request',{session,key:'free'},second);assert.equal(next.body.capacity,100);assert.equal(next.body.rate,20);assert.equal(next.body.remaining,99);
 const state=await post('state',{session},second);assert.equal(state.body.buckets.paid.capacity,10);assert.equal(state.body.buckets.free.accepted+state.body.buckets.free.rejected,16);
 console.log('PASS: adjustable 1–100 capacity and 1–20 refill, validation, preserved totals, independent policies, private cross-node WebSocket pressure alert.');
}finally{clearTimeout(deadline);socket.close();}
