import assert from 'node:assert/strict';
const base=process.env.BASE_URL||'http://localhost:10426';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw new Error('Day 14 integration is local only.');
const post=(path,body,origin=base)=>fetch(base+'/day/14/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
for(const path of ['/day/14/','/day/14/app.js','/day/14/style.css','/day/14/assets/social-preview-v1.png','/day/14/graph3d.js','/day/14/frame.css','/day/14/theme.css','/day/14/code.js','/day/14/code.css','/day/14/code.json']){const r=await fetch(base+path);assert.equal(r.status,200);assert.ok(r.headers.get('content-security-policy'));}
for(const url of ['https://127.0.0.1/','https://[::1]/','https://localhost/','http://example.com/','https://example.com:10425/','https://user:password@example.com/'])assert.equal((await post('start',{url})).status,400,url);
assert.equal((await post('start',{url:'https://example.com/'},'https://attacker.example')).status,403);
assert.equal((await post('start',{})).status,400);
assert.equal((await fetch(base+'/day/14/api/state/'+'a'.repeat(24))).status,403);
for(const path of ['/ExplorerRun/','/ExplorerControl/'])assert.ok([401,403,404].includes((await fetch(base+path)).status),path);
const days=await(await fetch(base+'/days.json')).json();const day=days.find(d=>d.day===14);assert.ok(['planned','published'].includes(day.status));assert.equal(day.href,'/day/14/');if(day.status==='planned')assert.equal(day.preview,true);
console.log('PASS: Day 14 assets, calendar status, private tables, origin checks, credential requirements and rejection of non-public URLs. External crawling verified separately.');

const walkthrough=await(await fetch(base+'/day/14/code.json')).json();assert.equal(walkthrough.day,14);assert.ok(walkthrough.sections.some(s=>s.file==='web/graph3d.js'));
