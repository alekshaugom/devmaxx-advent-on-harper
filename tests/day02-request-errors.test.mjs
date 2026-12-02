import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../examples/day-02-rate-limiter/web/app.js',import.meta.url),'utf8');
function client(response){const context=vm.createContext({fetch:async()=>response,AbortSignal,Date,JSON,Math,Number,Error,session:'test',blockedUntil:0,buttons(){},sessionStorage:{removeItem(){}},$:()=>({hidden:true})});vm.runInContext(source.slice(source.indexOf('async function api('),source.indexOf('function apply(')),context);return context;}
function reply(status,body,retry='12'){return {status,ok:status<400,headers:{get:()=>retry},json:async()=>body};}
test('ordinary bucket rejection remains a normal decision without a global cooldown',async()=>{const c=client(reply(429,{allowed:false,remaining:0}));const result=await c.api('request',{});assert.equal(result.body.allowed,false);assert.equal(c.blockedUntil,0);});
test('outer demo guard preserves explanation and retry cooldown',async()=>{const c=client(reply(429,{title:'A short pause.',message:'300 requests used. Window resets shortly.'}));await assert.rejects(c.api('request',{}),e=>e.httpStatus===429&&e.kind==='demo-pause'&&e.message.includes('300 requests'));assert.ok(c.blockedUntil>Date.now()+11000);});
test('expired sandbox is distinguished from a network failure',async()=>{const c=client(reply(410,{title:'Sandbox expired.'}));await assert.rejects(c.api('request',{}),e=>e.kind==='expired'&&e.httpStatus===410);assert.equal(c.session,null);});
