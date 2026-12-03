import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL||'http://localhost:10426';
if(!/^http:\/\/(localhost|127\.0\.0\.1):10426$/.test(base))throw Error('Day 3 verification is local only.');
const post=async(action,body,status=200)=>{const r=await fetch(base+'/day/3/api/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;};
const {session}=await post('session',{ttl:3,delay:250});
const body={session,page:'headphones',mode:'ttl'},state=()=>post('state',{session}),read=()=>post('request',body);
assert.equal((await state()).visits.length,0);
assert.equal((await state()).products[0].cache,null);
const cold=await read();assert.equal(cold.disposition,'fill');assert.equal(cold.product.version,1);
const warm=await read();assert.equal(warm.disposition,'hit');assert.equal(warm.product.fetchId,cold.product.fetchId);
assert.equal((await state()).visits.length,1);
await post('change',body);const old=await read();assert.equal(old.product.price,129);
const direct=await post('request',{...body,mode:'direct'});assert.equal(direct.product.price,124);assert.equal(direct.product.version,2);
await post('invalidate',body);const changed=await read();assert.equal(changed.product.price,124);assert.equal(changed.disposition,'fill');
await post('change',body);
await new Promise(r=>setTimeout(r,3100));
const before=await state();assert.equal(before.products[0].cache.version,2);assert.equal(before.visits.length,3);
const stale=await post('request',{...body,mode:'swr'});assert.equal(stale.disposition,'stale');assert.equal(stale.product.version,2);
await new Promise(r=>setTimeout(r,600));const refreshed=await state();assert.equal(refreshed.products[0].cache.version,3);assert.equal(refreshed.visits.length,4);
const burst=await Promise.all(Array.from({length:12},()=>post('request',{...body,page:'camera'})));
assert.equal(new Set(burst.map(r=>r.product.fetchId)).size,1);assert.equal((await state()).visits.filter(r=>r.page==='camera').length,1);
await new Promise(r=>setTimeout(r,3100));const expired=await post('request',{...body,page:'camera'});assert.equal(expired.disposition,'fill');
const other=await post('session',{});assert.equal((await post('state',other)).visits.length,0);
await post('request',{...body,page:'../camera'},400);await post('session',{ttl:999,delay:0},400);await post('request',{...body,session:'f'.repeat(48)},410);
for(const path of ['/PageCache/','/ProductOrigin/','/advent_day03/PageCache/'])assert.notEqual((await fetch(base+path)).status,200);
for(const path of ['/day/3/','/day/3/app.js','/day/3/style.css'])assert.equal((await fetch(base+path)).status,200);
console.log('Day 3 passed: cold/warm cache, direct reads, origin updates, invalidation, TTL, SWR, 12-request coalescing, page/session isolation, validation and private tables.');
console.log(JSON.stringify({coldServerMs:cold.serverMs,warmServerMs:warm.serverMs,directReadMs:direct.product.readMs,staleServerMs:stale.serverMs}));
for(const active of ['push-update','push-invalidate']){
 const s=await post('session',{active,ttl:3,delay:0}),body={session:s.session,page:'headphones',mode:active};
 await post('request',body);
 await new Promise(r=>setTimeout(r,3200));
 assert.equal((await post('request',body)).disposition,'hit','active copy must outlive the selected freshness TTL');
 await post('change',body);
 let snapshot;
 for(let i=0;i<40;i++){snapshot=await post('state',s);if(snapshot.pushes.length)break;await new Promise(r=>setTimeout(r,50));}
 assert.equal(snapshot.pushes.length,1,'origin subscription must produce a push event');
 assert.equal(snapshot.visits.length,1,'push must not call the origin request adapter');
 if(active==='push-update'){assert.equal(snapshot.products[0].cache.price,124);assert.equal(snapshot.products[0].cacheValid,true);}
 else assert.equal(snapshot.products[0].cacheValid,false);
 const response=await post('request',body);assert.equal(response.product.price,124);assert.equal(response.disposition,active==='push-update'?'hit':'fill');
 const final=await post('state',s);assert.equal(final.visits.length,active==='push-update'?1:2);
 assert.equal(final.products[1].cache,null,'push must not affect other products');
 await post('request',{...body,mode:active==='push-update'?'push-invalidate':'push-update'},400);
 console.log(`PASS: ${active}, no freshness expiry, subscription delivery, correct next-read behavior, no extra origin fetch, mode isolation.`);
}
