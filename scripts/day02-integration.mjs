import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL||'http://localhost:10426',second=process.env.TEST_SECOND_NODE||base;
const post=async(host,path,data)=>{const r=await fetch(host+'/day/2/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});return {status:r.status,headers:r.headers,body:await r.json()};};
const fresh=await post(base,'session',{});assert.equal(fresh.status,200,JSON.stringify(fresh.body));const session=fresh.body.session;assert.match(session,/^[a-f0-9]{48}$/);
const before=Date.now();const results=await Promise.all(Array.from({length:20},(_,i)=>post(i%2?second:base,'request',{session,key:'free'})));const after=Date.now();
const admitted=results.filter(r=>r.status===200),limited=results.filter(r=>r.status===429);
assert.equal(admitted.length+limited.length,20,JSON.stringify(results));assert.ok(admitted.length>=5);assert.ok(admitted.length<=5+Math.floor((after-before)/1000));assert.ok(limited.length>0);
for(const r of limited){assert.equal(r.body.allowed,false);assert.ok(Number(r.headers.get('retry-after'))>=1);assert.ok(r.body.tokens>=0);}
const paid=await post(second,'request',{session,key:'paid'});assert.equal(paid.status,200);assert.equal(paid.body.remaining,9);
await new Promise(r=>setTimeout(r,1100));const refill=await post(second,'request',{session,key:'free'});assert.equal(refill.status,200);
const state=await post(base,'state',{session});assert.equal(state.status,200);assert.equal(state.body.buckets.free.accepted+state.body.buckets.free.rejected,21);assert.equal(state.body.buckets.paid.accepted,1);assert.equal(state.body.buckets.scraper.accepted,0);
assert.equal((await post(base,'request',{session,key:'__proto__'})).status,400);
assert.equal((await post(base,'request',{session:'b'.repeat(48),key:'free'})).status,410);
for(const path of ['/Bucket/','/DemoQuota/','/day/2/resources.js'])assert.ok([401,403,404].includes((await fetch(base+path)).status));
const html=await(await fetch(base+'/day/2/')).text();assert.match(html,/Rate limiter/);
console.log(`PASS: ${admitted.length} admitted, ${limited.length} limited under concurrency; independent paid key; refill; exact persisted totals; private tables; valid UI.`);
