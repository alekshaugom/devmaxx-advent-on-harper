import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
const base=process.env.TEST_BASE_URL||'http://localhost:10426';
const req=(path,opts={})=>fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(10000),...opts});
for(const path of ['/','/day/1/','/hub.css','/day/1/app.js','/day/1/api/dashboard']){
 const r=await req(path);assert.equal(r.status,200,path);assert.equal(r.headers.get('x-frame-options'),'DENY',path);
 assert.equal(r.headers.get('x-content-type-options'),'nosniff',path);assert.match(r.headers.get('content-security-policy')||'',/frame-ancestors 'none'/,path);assert.match(r.headers.get('strict-transport-security')||'',/max-age=31536000/);
 await r.arrayBuffer();
}
const post=(body,headers={'content-type':'application/json'})=>req('/day/1/api/links',{method:'POST',headers,body});
assert.equal((await post('{')).status,400);
assert.equal((await post('{}',{'content-type':'text/plain'})).status,415);
assert.equal((await post('x'.repeat(8193))).status,413);
assert.equal((await req('/day/1/api/links',{method:'POST',headers:{'content-type':'application/json'},body:Readable.from(['x'.repeat(4096),'y'.repeat(4098)]),duplex:'half'})).status,413);
for(const destination of ['https://evil.test','https://example.com.evil.test','http://example.com','https://127.0.0.1','https://example.com:8443'])assert.equal((await post(JSON.stringify({campaign:'Rejected security input',destination}))).status,400);
for(const path of ['/ShortLink/','/ClickEvent/','/ClickTotal/','/CreationQuota/','/UsageQuota/','/.env','/resources.js','/security.js','/runtime-audit.js'])assert.ok([401,403,404].includes((await req(path)).status),path);
for(const path of ['//day/1/api/links','/day/%31/api/links','/unknown'])assert.equal((await req(path,{method:'POST',headers:{'content-type':'application/json'},body:'{'})).status,400,path);
assert.equal((await req('/day/1/api/links',{method:'DELETE'})).status,405);
console.log('PASS: security headers, malformed JSON 400, content types, declared/chunked 8 KB body limit, destination allowlist, private tables/source.');
