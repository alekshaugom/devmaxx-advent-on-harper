import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize,publicAddress,resolvePublic,parsePage,robotRules,makeRun,discover,applyResponse,LIMITS } from '../examples/day-14-web-garden/lib/crawler.js';
import { createEngine } from '../examples/day-14-web-garden/lib/engine.js';
test('Day 14 rejects private IP ranges, alternate protocols and credentials',()=>{
  for(const ip of ['127.0.0.1','10.0.0.1','192.168.1.1','172.16.0.1','169.254.169.254','0.0.0.0','100.64.0.1','192.0.0.1','198.18.0.1','224.0.0.1','::1','::','fc00::1','fe80::1','::ffff:127.0.0.1','2001:db8::1'])assert.equal(publicAddress(ip),false,ip);
  for(const ip of ['1.1.1.1','8.8.8.8','2606:4700:4700::1111'])assert.equal(publicAddress(ip),true);
  for(const url of ['http://example.com','https://user:pass@example.com','https://127.1','https://0x7f000001','https://[::1]','https://example.com:10425','file:///etc/passwd','https://localhost','https://foo.internal','https://example.com/?token=private'])assert.throws(()=>normalize(url));
  assert.equal(normalize('/path?q=word&utm_source=x#section','https://example.com'), 'https://example.com/path?q=word');
});
test('Day 14 DNS validation rejects mixed public/private answers and returns a pin target',async()=>{
  await assert.rejects(resolvePublic('example.com',async()=>[{address:'1.1.1.1',family:4},{address:'10.0.0.1',family:4}]));
  const record={address:'1.1.1.1',family:4};assert.deepEqual(await resolvePublic('example.com',async()=>[record]),record);
});
test('Day 14 parser never retains executable markup and honors noindex/nofollow',()=>{
  const html='<title>Hello</title><main><h1>World</h1><p>Readable text</p><script>stealSecrets()</script><a href="/one?utm_source=a">One</a><a href="/one">Again</a><a href="javascript:alert(1)">Bad</a><a rel="nofollow" href="/private">Private</a></main>';
  const p=parsePage(html,'https://example.com/');assert.equal(p.title,'Hello');assert.equal(p.links.length,1);assert.equal(p.links[0].url,'https://example.com/one');assert.ok(!p.text.includes('stealSecrets'));assert.equal(p.blocks[0].tag,'h1');
  const no=parsePage('<meta name="robots" content="noindex,nofollow">'+html,'https://example.com/');assert.equal(no.text,'');assert.equal(no.blocks.length,0);assert.equal(no.links.length,0);
});
test('Day 14 robots rules apply before page and redirect requests',()=>{
  const rules=robotRules('https://example.com','User-agent: *\nDisallow: /private\nCrawl-delay: 4');assert.equal(rules.allowed('https://example.com/private'),false);assert.equal(rules.allowed('https://example.com/public'),true);assert.equal(rules.delay,4000);
  const run=makeRun('https://example.com/');assert.throws(()=>applyResponse(run,{kind:'page',node:0,url:run.url,hops:0},{status:302,headers:{location:'https://internal.local/'},bytes:0}));
});
test('Day 14 graph bounds, duplicate content and domain exits are explicit',()=>{
  const r=makeRun('https://example.com/');discover(r,r.nodes[0],Array.from({length:200},(_,i)=>({url:`https://example.com/${i}`,label:'Page'})));assert.equal(r.nodes.length,LIMITS.nodes);assert.ok(r.edges.length<=LIMITS.edges);
  const run=makeRun('https://example.com/');discover(run,run.nodes[0],[{url:'https://other.example.com/',label:'Other'}]);assert.equal(run.nodes[1].status,'external');
  const response={status:200,headers:{'content-type':'text/html'},body:'<h1>Identical</h1><p>The same page.</p>',bytes:50,ms:10};applyResponse(run,{node:0,url:run.url,kind:'page'},response);applyResponse(run,{node:1,url:run.nodes[1].url,kind:'page'},response);assert.equal(run.nodes[1].status,'duplicate');
});
function harness(fetchOverride){
  const runs=new Map(),controls=new Map();let clock=1700000000000,tail=Promise.resolve(),calls=[];
  const Run={get:async id=>runs.get(id),put:async(id,row)=>runs.set(id,structuredClone(row))};
  const Control={lock:async id=>{let row=structuredClone(controls.get(id)||{});return {get payload(){return row.payload;},update(v){Object.assign(row,v);},async save(){controls.set(id,structuredClone(row));}};}};
  const transaction=(_,fn)=>{const p=tail.then(fn);tail=p.catch(()=>{});return p;};
  const engine=createEngine({Run,Control,transaction,now:()=>clock,resolve:async()=>({address:'1.1.1.1',family:4}),fetcher:async url=>{calls.push(url);if(fetchOverride)return fetchOverride(url);return url.endsWith('/robots.txt')?{status:200,headers:{},body:'User-agent: *\nDisallow: /private',bytes:40,ms:1}:{status:200,headers:{'content-type':'text/html'},body:'<h1>Real fixture</h1><a href="/private">No</a><a href="/next">Next</a>',bytes:100,ms:1};}});
  return {engine,runs,controls,calls,advance:ms=>clock+=ms};
}
test('Day 14 shared coordinator prevents duplicate work and enforces pacing/auth/quotas',async()=>{
  const h=harness();const s=await h.engine.start({url:'https://example.com/'},'visitor');
  await assert.rejects(h.engine.state(s.id,'wrong'),{statusCode:403});
  await assert.rejects(h.engine.start({url:'https://other.example/'},'visitor'),{statusCode:429});
  await Promise.all([h.engine.tick(),h.engine.tick()]);assert.equal(h.calls.length,1);assert.ok(h.calls[0].endsWith('robots.txt'));
  await h.engine.tick();assert.equal(h.calls.length,1);h.advance(2001);await h.engine.tick();assert.equal(h.calls.length,2);
  h.advance(2001);await h.engine.tick();const state=await h.engine.state(s.id,s.owner);assert.equal(state.nodes.find(n=>n.url.endsWith('/private')).status,'blocked');assert.ok(!h.calls.some(u=>u.endsWith('/private')));assert.equal(state.ownerHash,undefined);
  await h.engine.action({id:s.id,action:'stop'},s.owner);h.advance(2001);await h.engine.tick();assert.equal(h.calls.length,3);
  await assert.rejects(h.engine.start({url:'https://example.com/'},'another'),{statusCode:429});
});
test('Day 14 expired in-flight leases recover without repeating the request',async()=>{
  const h=harness();const s=await h.engine.start({url:'https://example.com/'},'visitor');await h.engine.tick();
  let row=h.runs.get(s.id),run=JSON.parse(row.payload);run.lease={node:0,until:1,token:'old'};run.nodes[0].status='fetching';h.runs.set(s.id,{...row,payload:JSON.stringify(run)});h.advance(2100);await h.engine.tick();const state=await h.engine.state(s.id,s.owner);assert.equal(state.status,'complete');assert.equal(state.nodes[0].status,'error');assert.equal(h.calls.length,1);
});
test('Day 14 reader retains long text in generic span/div elements',()=>{
  const text='The world as we have created it is a process of our thinking.';
  const p=parsePage(`<main><div class="quote"><span>${text}</span><span>Author</span></div></main>`,'https://example.com/');assert.ok(p.blocks.some(b=>b.text===text));
});
test('Day 14 missing robots permits crawling, refusals and Retry-After responses stop it',()=>{
  const missing=makeRun('https://example.com/');applyResponse(missing,{kind:'robots',url:missing.url,node:0},{status:404,headers:{},body:'',bytes:0});assert.ok(missing.robots);assert.equal(robotRules(missing.robots.origin,missing.robots.text).allowed(missing.url),true);
  for(const status of [403,503,429]){const r=makeRun('https://example.com/');applyResponse(r,{kind:'robots',url:r.url,node:0},{status,headers:{},body:'',bytes:0});assert.equal(r.status,'blocked');}
});
test('Day 14 pauses without fetching, honors deadline, and does not leak owner hashes',async()=>{
  const h=harness(),s=await h.engine.start({url:'https://example.com/'},'visitor');await h.engine.action({id:s.id,action:'pause'},s.owner);await h.engine.tick();assert.equal(h.calls.length,0);
  await h.engine.action({id:s.id,action:'resume'},s.owner);await h.engine.tick();assert.equal(h.calls.length,1);
  h.advance(LIMITS.duration+1);await h.engine.tick();const state=await h.engine.state(s.id,s.owner);assert.equal(state.status,'complete');assert.equal(state.ownerHash,undefined);assert.equal(state.robots,undefined);
});

test('Day 14 compressed responses finish, with bounds on expanded content',async()=>{
  const {readResponse}=await import('../examples/day-14-web-garden/lib/crawler.js');
  const {Readable}=await import('node:stream');const {EventEmitter}=await import('node:events');
  const {gzipSync,brotliCompressSync}=await import('node:zlib');
  function request(body,encoding){return (_url,_options,callback)=>{
    const req=new EventEmitter();req.destroy=()=>req.emit('close');
    req.end=()=>queueMicrotask(()=>{const res=Readable.from([body]);res.headers={'content-encoding':encoding};res.statusCode=200;res.complete=true;callback(res);});return req;
  };}
  for(const [encoding,compress] of [['gzip',gzipSync],['br',brotliCompressSync]]){
    const body=compress(Buffer.from('<h1>Real page</h1>'));
    const r=await readResponse(new URL('https://example.com/'),{address:'1.1.1.1',family:4},{request:request(body,encoding)});
    assert.equal(r.body,'<h1>Real page</h1>');assert.equal(r.bytes,body.length);
  }
  await assert.rejects(readResponse(new URL('https://example.com/'),{}, {maxBytes:100,request:request(gzipSync(Buffer.from('a'.repeat(1000))),'gzip')}),/expanded content allowance/);
  await assert.rejects(readResponse(new URL('https://example.com/'),{}, {request:request(Buffer.from('x'),'unknown')}),/unsupported content encoding/);
});
test('Day 14 early response closure rejects instead of hanging the scheduler',async()=>{
  const {readResponse}=await import('../examples/day-14-web-garden/lib/crawler.js');
  const {PassThrough}=await import('node:stream');const {EventEmitter}=await import('node:events');
  const request=(_url,_options,callback)=>{const req=new EventEmitter();req.destroy=()=>req.emit('close');req.end=()=>queueMicrotask(()=>{const res=new PassThrough();res.headers={};res.complete=false;callback(res);res.destroy();});return req;};
  await assert.rejects(readResponse(new URL('https://example.com/'),{}, {request,timeout:200}),/closed its response/);
});


test('Day 14 failed startups can retry immediately without using the visitor allowance',async()=>{
  const h=harness(async()=>{throw new Error('Connection interrupted');});
  for(let i=0;i<4;i++){
    const run=await h.engine.start({url:'https://example.com/'},'visitor');
    await h.engine.tick();
    assert.equal((await h.engine.state(run.id,run.owner)).status,'blocked');
    const q=JSON.parse(h.controls.get('coordinator').payload);
    assert.equal(q.active.length,0);assert.equal(q.domains['example.com'].cooldown,0);
    assert.equal(q.starts,i+1);assert.equal(q.requests,i+1);
    h.advance(2001);
  }
});
test('Day 14 retry admission is immediate but domain request pacing still applies',async()=>{
  const h=harness(async()=>{throw new Error('Connection interrupted');});
  await h.engine.start({url:'https://example.com/'},'visitor');await h.engine.tick();
  await h.engine.start({url:'https://example.com/'},'visitor');await h.engine.tick();
  assert.equal(h.calls.length,1);h.advance(2001);await h.engine.tick();assert.equal(h.calls.length,2);
});
test('Day 14 site-requested backoff survives failed crawl cleanup',async()=>{
  for(const status of [429,503]){
    const h=harness(async()=>({status,headers:{'retry-after':'7200'},body:'',bytes:0}));
    await h.engine.start({url:'https://example.com/'},'visitor');await h.engine.tick();
    await assert.rejects(h.engine.start({url:'https://example.com/'},'visitor'),{statusCode:429});
    h.advance(3600001);
    await assert.rejects(h.engine.start({url:'https://example.com/'},'other'),{statusCode:429});
  }
});
test('Day 14 expired unsuccessful startup releases its cooldown before a retry',async()=>{
  const h=harness();await h.engine.start({url:'https://example.com/'},'visitor');h.advance(LIMITS.duration+1);
  const retry=await h.engine.start({url:'https://example.com/'},'visitor');assert.equal(retry.state.status,'running');
});

test('Day 14 ordinary cooldown timestamps never become site-requested backoff',async()=>{
  const h=harness(async()=>{throw new Error('Connection interrupted');});
  await h.engine.start({url:'https://example.com/'},'visitor');
  const q=JSON.parse(h.controls.get('coordinator').payload);q.domains['example.com'].cooldown+=5;
  h.controls.set('coordinator',{payload:JSON.stringify(q)});
  await h.engine.tick();await h.engine.start({url:'https://example.com/'},'visitor');
});

test('Day 14 live routing selects exactly one crawl coordinator',async()=>{
  const {explorerNode,explorerRedirect,EXPLORER_PRIMARY,EXPLORER_SECONDARY,EXPLORER_ORIGINS}=await import('../examples/day-14-web-garden/lib/routing.js');
  assert.equal(explorerNode('advent-local'),'local');assert.equal(explorerNode(EXPLORER_PRIMARY),'primary');assert.equal(explorerNode(EXPLORER_SECONDARY),'secondary');assert.equal(explorerNode('other-node'),'unknown');
  for(const path of ['/day/14/','/day/14/api/start','/day/14/assets/social-preview-v1.png']){
    assert.equal(explorerRedirect(path,EXPLORER_PRIMARY),null);
    assert.equal(explorerRedirect(path,EXPLORER_SECONDARY).headers.Location,`https://${EXPLORER_PRIMARY}${path}`);
  }
  assert.equal(explorerRedirect('/status',EXPLORER_SECONDARY),null);
  assert.equal(explorerRedirect('/day/140/',EXPLORER_SECONDARY),null);
  assert.equal(EXPLORER_ORIGINS.has('https://2026.devmaxx-advent.harperfabric.com'),true);
  assert.equal(EXPLORER_ORIGINS.has('https://attacker.example'),false);
});
