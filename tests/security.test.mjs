import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createLimiter,boundedBody,installSecurity,securityHeaders} from '../hub/security.js';
import {validateLink,consumeUsage} from '../examples/day-01-url-shortener/lib/domain.js';
test('demo destinations reject deceptive hostnames, alternate ports, IPs and insecure URLs',()=>{
 for(const destination of ['http://example.com','https://example.com.evil.test','https://example.com@evil.test','https://127.0.0.1','https://[::1]','https://example.com:8443','https://example.com.','https://evil.test/?next=https://example.com']) assert.throws(()=>validateLink({campaign:'Test',destination}),{statusCode:400});
 for(const destination of ['https://example.com','https://www.devmaxx.dev/advent/day/1','https://github.com/alekshaugom/devmaxx-advent-on-harper'])assert.ok(validateLink({campaign:'Test',destination}));
});
test('ingress limiter bounds clients, shared worker traffic and memory, then resets',()=>{
 const admit=createLimiter({clientLimit:2,totalLimit:3,maxClients:2});
 assert.equal(admit('a',1),true);assert.equal(admit('a',1),true);assert.equal(admit('a',1),false);
 assert.equal(admit('b',1),true);assert.equal(admit('c',1),false);assert.equal(admit('a',60000),true);
 const small=createLimiter({clientLimit:10,totalLimit:100,maxClients:1});assert.ok(small('a',1));assert.equal(small('b',1),false);
});
test('body reader enforces streamed byte limit and deadline',async()=>{
 assert.equal((await boundedBody(Readable.from(['{"a":1}']))).toString(),'{"a":1}');
 await assert.rejects(boundedBody(Readable.from(['1234','5678']),7),{statusCode:413});
 const never={ [Symbol.asyncIterator](){return {next(){return new Promise(()=>{});}};}};
 await assert.rejects(boundedBody(never,8192,20),{statusCode:408});
});
test('middleware adds headers to static responses, guards malformed/large input and preserves status',async()=>{
 let handler;installSecurity({http(fn){handler=fn;}});
 const req=(body,headers={})=>({pathname:'/day/1/api/links',method:'POST',ip:'test',headers:new Headers({'content-type':'application/json',...headers}),body:Readable.from([body])});
 assert.equal((await handler(req('{'),()=>{throw new Error('must not parse downstream');})).status,400);
 assert.equal((await handler(req('x'.repeat(8193)),()=>{})).status,413);
 assert.equal((await handler(req('{}',{'content-type':'text/plain'}),()=>{})).status,415);
 const normalized=await handler(req('{"campaign":"Safe","destination":"https://example.com","__proto__":{"polluted":true},"nested":{"x":1}}'),async request=>({status:200,body:(await boundedBody(request.body)).toString()}));
 assert.deepEqual(JSON.parse(normalized.body),{campaign:'Safe',destination:'https://example.com'});
 assert.equal((await handler({pathname:'/anything',method:'DELETE'},()=>{})).status,405);
 let hook;await handler({pathname:'/',ip:'test',method:'GET'},()=>({handlesHeaders:true,body:{on(name,fn){assert.equal(name,'headers');hook=fn;}}}));
 const headers={};hook({setHeader(k,v){headers[k]=v;}});assert.equal(headers['X-Frame-Options'],'DENY');assert.match(headers['Content-Security-Policy'],/frame-ancestors 'none'/);
 const status={status:200};assert.equal(await handler({pathname:'/status'},()=>status),status);
});
test('persistent usage counters enforce minute and day budgets',()=>{
 assert.equal(consumeUsage({minuteStart:0,minuteCount:2},[['minute',60000,2]],1000).allowed,false);
 assert.equal(consumeUsage({dayStart:0,dayCount:3},[['day',86400000,3]],60000).allowed,false);
 assert.equal(consumeUsage({minuteStart:0,minuteCount:2},[['minute',60000,2]],60000).allowed,true);
});
test('WebSocket upgrade permits only the read-only totals route and trusted origins',()=>{
 let upgrade;installSecurity({http(){},upgrade(fn){upgrade=fn;}});
 const request=(pathname,origin,protocol)=>({pathname,ip:'test',headers:new Headers({origin,...(protocol?{'sec-websocket-protocol':protocol}:{})})});
 for(const [path,origin,protocol] of [['/ShortLink/','http://localhost:10426'],['/day/1/api/live-totals','https://evil.test'],['/day/1/api/live-totals','http://localhost:10426','mqtt']]){
  let rejected=false;upgrade(request(path,origin,protocol),{end(value){rejected=value.includes('403');}},null,()=>assert.fail('must reject'));assert.ok(rejected);
 }
 let allowed=false;upgrade(request('/day/1/api/live-totals','http://localhost:10426'),{end(){assert.fail('must allow');}},null,()=>{allowed=true;});assert.ok(allowed);
});
test('Day 2 traffic is isolated and its bodies are sanitized without link-only validation',async()=>{
 let handler;installSecurity({hostname:"advent-local",http(fn){handler=fn;}});
 const req=(path,body)=>({pathname:path,method:'POST',ip:'day2',headers:new Headers({'content-type':'application/json'}),body:Readable.from([JSON.stringify(body)])});
 const cleaned=await handler(req('/day/2/api/request',{session:'a'.repeat(48),key:'paid',tokens:999,nested:{x:1}}),async r=>({body:(await boundedBody(r.body)).toString()}));
 assert.deepEqual(JSON.parse(cleaned.body),{session:'a'.repeat(48),key:'paid'});
 assert.equal((await handler(req('/day/2/api/request',{session:'a'.repeat(48),key:'admin'}),()=>{})).status,400);
 const response=await handler(req('/day/2/api/session',{}),async r=>({body:(await boundedBody(r.body)).toString()}));assert.equal(response.body,'{}');
});
