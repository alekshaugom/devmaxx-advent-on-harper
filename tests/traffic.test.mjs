import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {installSecurity,requestClass} from '../hub/security.js';
import {sharedSnapshot} from '../examples/day-01-url-shortener/lib/snapshot.js';
test('pages and assets do not consume action allowances, including on a shared connection',async()=>{
 let handler;installSecurity({http(fn){handler=fn;}});
 const next=async()=>({status:200});
 for(let i=0;i<1500;i++)assert.equal((await handler({pathname:['/','/day/1/','/day/1/app.js','/day/1/style.css','/assets/harper-white.svg'][i%5],method:'GET',ip:'shared',headers:new Headers()},next)).status,200);
 const post=()=>({pathname:'/day/1/api/links',method:'POST',ip:'shared',headers:new Headers({'content-type':'application/json'}),body:Readable.from(['{"campaign":"Traffic check","destination":"https://example.com"}'])});
 for(let i=0;i<120;i++)assert.equal((await handler(post(),next)).status,200);
 assert.equal((await handler(post(),next)).status,429);
 assert.equal((await handler({pathname:'/day/1/',method:'GET',ip:'shared'},next)).status,200);
 assert.equal((await handler({pathname:'/day/1/api/dashboard',method:'GET',ip:'shared'},next)).status,200);
 assert.equal((await handler({...post(),ip:'other'},next)).status,200);
});
test('encoded and unknown paths never gain a static exemption; POST is always a write',()=>{
 for(const pathname of ['//day/1/','/day/%31/','/unknown','/day/1/api/links','/Seven77'])assert.equal(requestClass({pathname,method:'GET'}),'action');
 assert.equal(requestClass({pathname:'/day/1/',method:'POST'}),'write');
 assert.equal(requestClass({pathname:'/day/1/api/dashboard',method:'GET'}),'read');
});
test('read concurrency cannot consume submission or static capacity',async()=>{
 let handler;installSecurity({http(fn){handler=fn;}});let release;
 const wait=new Promise(resolve=>release=resolve);
 const reads=Array.from({length:128},()=>handler({pathname:'/day/1/api/dashboard',method:'GET',ip:'a'},async()=>{await wait;return {status:200};}));
 assert.equal((await handler({pathname:'/day/1/api/dashboard',method:'GET',ip:'a'},()=>({status:200}))).status,429);
 assert.equal((await handler({pathname:'/day/1/',method:'GET',ip:'a'},()=>({status:200}))).status,200);
 assert.equal((await handler({pathname:'/day/1/api/links',method:'POST',ip:'a',headers:new Headers({'content-type':'application/json'}),body:Readable.from(['{"campaign":"Safe","destination":"https://example.com"}'])},()=>({status:200}))).status,200);
 release();await Promise.all(reads);
});
test('dashboard cache coalesces simultaneous reads, expires, and recovers after errors',async()=>{
 let calls=0,time=0;
 const snapshot=sharedSnapshot(async()=>++calls,5000,()=>time);
 assert.deepEqual(await Promise.all(Array.from({length:100},()=>snapshot.get())),Array(100).fill(1));
 time=4999;assert.equal(await snapshot.get(),1);time=5000;assert.equal(await snapshot.get(),2);
 snapshot.clear();assert.equal(await snapshot.get(),3);
 let fail=true;const recovery=sharedSnapshot(async()=>{if(fail)throw Error('temporary');return 'ok';});
 await assert.rejects(recovery.get());fail=false;assert.equal(await recovery.get(),'ok');
});
