import { calendarDays } from '../hub/calendar.js';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
const base = process.env.TEST_BASE_URL || 'http://localhost:10426';
const req = (path, options={}) => fetch(base + path, { ...options, redirect:'manual', signal:options.signal || AbortSignal.timeout(10000) });
const create = (data) => req('/day/1/api/links', {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
const hub = await req('/'); assert.equal(hub.status,200); assert.match(await hub.text(), /One <em>runtime/);
const days = await (await req('/days.json')).json();
assert.equal(days.length,31); assert.equal(days[0].href,'/day/1/');
assert.equal(days[1].href,'/day/2/');
const manifest = JSON.parse(await readFile(new URL('../hub/days.json', import.meta.url), 'utf8'));
const expected = calendarDays(manifest);
for (const day of days) {
  assert.equal(day.status, expected[day.day-1].status);
  if (manifest[day.day - 1].directAccess === true) {
    const page = await req('/day/' + day.day + '/');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /day\/20\/presence.js/);
  } else if (day.opensAt && !day.preview) {
    for (const path of [`/day/${day.day}/`, `/day/${day.day}/app.js`]) {
      const locked = await req(path);
      assert.equal(locked.status,404,path);
      assert.equal(locked.headers.get('cache-control'),'no-store');
    }
  }
  assert.equal(day.href, day.status === 'published' || day.preview === true ? `/day/${day.day}/` : null);
}
if (base === 'http://localhost:10426' && manifest[27].directAccess) {
  await (await import('./day28-integration.mjs')).verifyCommons(req);
}
if (base === 'http://localhost:10426' && manifest[25].directAccess) {
  await import('./day26-integration.mjs');
}
if (base === 'http://localhost:10426' && manifest[26].directAccess) {
  await (await import('./day27-integration.mjs')).verifyVillage(req);
}
if (base === 'http://localhost:10426' && manifest[30].directAccess) {
  await (await import('./day31-integration.mjs')).verifyMidnight(req);
}
if (base === 'http://localhost:10426' && manifest[28].directAccess) {
  await (await import('./day29-integration.mjs')).verifyExchange(req);
}
if (manifest[24].directAccess) {
  const { readRecordings } = await import('../examples/day-25-blackbox/web/cases.js');
  const recordings = await req('/day/25/api/recordings');
  assert.equal(recordings.status, 200);
  readRecordings(await recordings.json());
  for (const file of ['scale.js', 'app.js', 'social-preview-v1.png']) {
    const asset = await req('/day/25/' + file);
    assert.equal(asset.status, 200, file);
    assert.ok((await asset.arrayBuffer()).byteLength);
  }
}
for (const day of days.filter(day => day.preview === true)) assert.equal((await req(day.href)).status,200);
for (const path of ['/day/1/', '/day/1/style.css', '/day/1/app.js', '/assets/harper-white.svg', '/assets/harper-black.svg']) assert.equal((await req(path)).status,200);
// Simulate repeated landing-page loads on one connection without spending write capacity.
if (base.includes('localhost') || base.includes('127.0.0.1')) {
  if (days.find(day => day.day === 22)?.href) {
    const syncDrive = async data => {
      const response = await req('/day/22/api/sync', {method:'POST', headers:{'content-type':'application/json'},body:JSON.stringify(data)});
      assert.equal(response.status,200);
      return response.json();
    };
    const directory = await syncDrive({action:'list'});
    assert.equal(directory.capacity, 5 * 1024 * 1024);
    const list = directory.entries.find(file=>file.id==='list');
    const hashes = list.versions[0].hashes;
    assert.deepEqual((await syncDrive({action:'need',hashes})).missing,[]);
    const {data} = await syncDrive({action:'read',hashes});
    assert.match(Buffer.from(data[hashes[0]],'base64').toString(),/^Name,Status,Reason/);
    assert.ok(directory.entries.some(file=>file.doc==='handbook'));
  }
  if (days.find(day => day.day === 18)?.href) {
    const visitor = {id:crypto.randomUUID(), token:crypto.randomUUID(), join:true, zone:0, rev:-1, meta:-1};
    const sync = async input => {
      const response = await req('/day/18/api/sync', {
        method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(input)
      });
      assert.equal(response.status,200);
      return response.json();
    };
    const first = await sync(visitor);
    assert.equal(first.route.owner,'local');
    assert.equal(first.seat.status,'editing');
    assert.ok(first.seat.count <= 10);
    assert.equal(first.updates.length,1);
    assert.equal(first.history[0].body.type,'doc');
    const next = await sync({...visitor,rev:first.rev,meta:first.meta});
    assert.ok(next.rev >= first.rev);
    if (next.rev === first.rev) assert.deepEqual(next.updates,[]);
    await sync({...visitor,join:false,leave:true});
  }
  for (let batch=0;batch<40;batch++) {
    const pages=await Promise.all(Array.from({length:8},(_,i)=>req(['/','/day/1/','/day/1/style.css','/day/1/app.js'][i%4])));
    for(const page of pages) { assert.equal(page.status,200); await page.arrayBuffer(); }
  }
}
const before = await (await req('/day/1/api/dashboard')).json();
assert.ok(Array.isArray(before.links));
assert.equal((await create({campaign:'Unsafe',destination:'javascript:alert(1)'})).status,400);
assert.equal((await req('/day/1/r/missing-short-code')).status,404);
const result = await create({campaign:'Integration verification',destination:'https://example.com/?from=shortwave'});
assert.ok(result.ok, await result.clone().text());
const link = await result.json(); assert.match(link.id, /^[A-Za-z0-9]{7}$/);
assert.equal(link.shortPath, `/${link.id}`);
const legacy = await req(`/r/${link.id}`); assert.equal(legacy.status,307); assert.equal(legacy.headers.get('location'),`/day/1/r/${link.id}`);
const oldPath = await req(`/day/1/r/${link.id}`, {method:'HEAD'}); assert.equal(oldPath.status,302);
assert.equal((await req(link.shortPath, {method:'HEAD'})).status,302);
for (const old of before.links.filter(item=>item.id.length===22)) assert.equal((await req(`/day/1/r/${old.id}`,{method:'HEAD'})).status,302);
const control = new AbortController();
const streamPromise = req('/day/1/api/click-events', {headers:{Accept:'text/event-stream'},signal:control.signal});
// A stream may not flush headers until its first event; begin reading before the writes.
const eventPromise = (async () => {
 const response = await streamPromise; assert.equal(response.status,200);
 const reader = response.body.getReader(); const decoder = new TextDecoder(); let body='';
 while (!body.includes('changed')) { const {value,done} = await reader.read(); if(done) throw new Error('SSE ended before a click'); body += decoder.decode(value); }
 return true;
})();
const timeout = setTimeout(() => control.abort(), 15000);
await new Promise(resolve => setTimeout(resolve, 500));
const responses = await Promise.all(Array.from({length:40}, () => req(link.shortPath)));
for (const response of responses) { assert.equal(response.status,302); assert.equal(response.headers.get('location'),'https://example.com/?from=shortwave'); assert.equal(response.headers.get('cache-control'),'no-store'); }
assert.equal(await eventPromise,true); clearTimeout(timeout); control.abort();
// Shared snapshots may lag writes by up to five seconds.
await new Promise(resolve => setTimeout(resolve, 5100));
const after = await (await req('/day/1/api/dashboard')).json();
assert.equal(after.links.find(item => item.id === link.id)?.clicks,40);
assert.equal(after.links.find(item => item.id === link.id)?.totalClicks,40);
assert.equal(after.links.find(item => item.id === link.id)?.createdAt,link.createdAt);
assert.equal(after.count-before.count,40);
for (const path of ['/ShortLink/', '/ClickEvent/', '/ClickTotal/', '/CreationQuota/']) assert.ok([401,403,404].includes((await req(path)).status), `${path} should not expose raw tables`);
await writeFile(new URL('../.harper/verified-link.json', import.meta.url),JSON.stringify(link));
console.log('PASS: hub calendar, namespaced routes/assets, legacy links, public creation, URL validation, unknown link, 40 concurrent redirects, exact recorded count, live SSE, private raw tables.');

// Exercise Day 7 only when explicitly included in this local build.
if (days.some(day => day.day === 7 && (day.status === "published" || day.preview))) await import("./day07-integration.mjs");

if (days.some(day => day.day === 8 && (day.status === 'published' || day.preview))) await import('./day08-integration.mjs');

if (days.some(day => day.day === 9 && (day.status === 'published' || day.preview))) await import('./day09-integration.mjs');

// The river pilot is a local preview until explicitly published.
if (days.some(day => day.day === 10 && day.href)) {
  const { spawn } = await import('node:child_process');
  // Keep the parent event loop alive so fetch can retire idle sockets while the
  // river child runs. Blocking here left a stale pooled connection for Day 11.
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [new URL('./day10-integration.mjs', import.meta.url).pathname], { stdio: 'inherit', env: process.env });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`River integration exited ${code}`)));
  });
}

if (days.some(day => day.day === 11 && day.href)) await import('./day11-integration.mjs');

if (days.some(day => day.day === 12 && day.href)) await import('./day12-integration.mjs');

if (days.some(day => day.day === 13 && day.href)) await import("./day13-integration.mjs");

if (days.some(day => day.day === 14 && day.href)) await import('./day14-integration.mjs');

if (days.some(day => day.day === 15 && day.href)) await import('./day15-integration.mjs');

if (days.some(day => day.day === 16 && day.href)) await import('./day16-integration.mjs');

if (base === 'http://localhost:10426' && days.some(day => day.day === 17 && day.href)) await import('./day17-integration.mjs');
if (base === 'http://localhost:10426' && days.some(day => day.day === 19 && day.href)) await import('./day19-integration.mjs');

if (base === 'http://localhost:10426' && days.some(day => day.day === 21 && day.href)) await import('./day21-integration.mjs');
if (base === 'http://localhost:10426' && days[18].href) await import('./holiday-integration.mjs');
if (base === 'http://localhost:10426' && days[19].href && manifest[30].directAccess) await import('./day20-integration.mjs');
