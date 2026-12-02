import test from 'node:test';import assert from 'node:assert/strict';
import {consume,snapshot,policies,validate,policyFor,validateSettings} from '../examples/day-02-rate-limiter/lib/bucket.js';
test('bucket admits exactly its capacity at one instant and emits Retry-After',()=>{let r={tokens:5,updatedAt:1000};for(let i=0;i<5;i++){r=consume(r,policies.free,1000);assert.equal(r.allowed,true);}r=consume(r,policies.free,1000);assert.equal(r.allowed,false);assert.equal(r.retryAfter,1);assert.equal(r.accepted,5);assert.equal(r.rejected,1);});
test('fractional refill, saturation and backwards clocks never manufacture tokens',()=>{const r={tokens:0,updatedAt:1000};assert.equal(consume(r,policies.free,1999).allowed,false);assert.equal(consume(r,policies.free,2000).allowed,true);assert.equal(snapshot(r,policies.free,999).tokens,0);assert.equal(snapshot(r,policies.free,999999).tokens,5);assert.equal(consume(r,policies.paid,1500).allowed,true);});
test('keys remain independent; malformed session identifiers cannot select arbitrary records',()=>{const r={tokens:0,updatedAt:1000};assert.equal(consume(r,policies.free,1000).allowed,false);assert.equal(consume({},policies.paid,1000).remaining,9);for(const d of [{session:'x',key:'free'},{session:'a'.repeat(48),key:'__proto__'},{session:'a'.repeat(48),key:'other'}])assert.throws(()=>validate(d,true),{statusCode:400});});
test('sustained traffic never admits more than initial capacity plus elapsed refill',()=>{
 let r={tokens:5,updatedAt:1000},now=1000;
 for(let i=0;i<1000;i++){
  now+=(i*73)%131;r=consume(r,policies.free,now);
  assert.ok(r.tokens>=0&&r.tokens<=5);assert.ok(r.accepted<=5+Math.floor((now-1000)/1000));assert.equal(r.accepted+r.rejected,i+1);
 }
});

test('sandbox settings are bounded and saved policies override defaults independently',()=>{
 const session='a'.repeat(48);assert.equal(validateSettings({session,key:'free',capacity:100,rate:20}).capacity,100);
 for(const settings of [{capacity:101,rate:1},{capacity:0,rate:1},{capacity:5,rate:21},{capacity:5,rate:0},{capacity:5.5,rate:1}])assert.throws(()=>validateSettings({session,key:'free',...settings}),{statusCode:400});
 assert.equal(policyFor({capacity:100,rate:20},'free').capacity,100);assert.equal(policyFor({},'paid').capacity,10);
});
