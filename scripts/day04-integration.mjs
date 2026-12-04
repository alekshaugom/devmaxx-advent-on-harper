import assert from "node:assert/strict";
const base = "http://localhost:10426";
const post = async (action, body, expected = 200) => {
  const r = await fetch(`${base}/day/4/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  assert.equal(r.status, expected, JSON.stringify(data));
  return data;
};
const read = async (id, expected = 200) => {
  const r = await fetch(`${base}/day/4/api/paste/${id}`);
  const data = await r.json();
  assert.equal(r.status, expected, JSON.stringify(data));
  assert.equal(r.headers.get("cache-control"), "no-store");
  return data;
};
const text = "<script>window.papertrailExecuted=true</script>\nHello 😀";
const [a, b] = await Promise.all(
  [1, 2].map(() =>
    post("create", { text, title: "Integration sample", ttl: 3600 }, 201),
  ),
);
assert.notEqual(a.id, b.id);
assert.equal(a.key.length, 48);
const listing=await post('list',{links:[{id:a.id,key:a.key},{id:b.id,key:b.key}]});
assert.equal(listing.pastes.length,2);assert.ok(listing.pastes.every(p=>p.state==='active'&&p.expiresAt&&p.title==='Integration sample'));
assert.ok(listing.pastes.every(p=>p.text===undefined&&p.key===undefined&&p.deleteHash===undefined));
const denied=await post('list',{links:[{id:a.id,key:b.key}]});assert.deepEqual(denied.pastes,[{id:a.id,state:'unavailable'}]);
await post('list',{links:Array.from({length:101},()=>({id:a.id,key:a.key}))},400);
const first = await read(a.id);
assert.equal(first.text, text);
assert.equal(first.disposition, "storage → cache");
assert.equal(first.key, undefined);
assert.equal(first.deleteHash, undefined);
assert.equal((await read(a.id)).disposition, "cache hit");
const burst = await Promise.all(Array.from({ length: 10 }, () => read(a.id)));
assert.ok(burst.every((x) => x.text === text));
const raw = await fetch(base + "/day/4/raw/" + a.id);
assert.match(raw.headers.get("content-type"), /^text\/plain/);
assert.equal(raw.headers.get("x-content-type-options"), "nosniff");
assert.equal(await raw.text(), text);
await post("delete", { id: a.id, key: b.key }, 403);
assert.equal((await read(a.id)).text, text);
await post("delete", { id: a.id, key: a.key });
await read(a.id, 404);
assert.equal((await post('list',{links:[{id:a.id,key:a.key}]})).pastes[0].state,'unavailable');
await read(b.id);
assert.equal((await fetch(base + "/day/4/raw/" + a.id)).status, 404);
const max = await post(
  "create",
  { text: "x".repeat(65536), title: "Byte boundary", ttl: 3600 },
  201,
);
assert.equal((await read(max.id)).bytes, 65536);
const sample = await post("sample", {}, 201);
await read(sample.id);
await post(
  "create",
  { text: "x".repeat(65537), title: "Too large", ttl: 3600 },
  413,
);
for (const path of [
  "/PasteMeta/",
  "/PasteText/",
  "/PasteCopy/",
  "/PasteBudget/",
  "/PasteAdmission/",
  "/advent_day04/PasteText/",
])
  assert.notEqual((await fetch(base + path)).status, 200, path);
for (const path of [
  "/day/4/",
  "/day/4/app.js",
  "/day/4/style.css",
  "/day/4/input.js",
  "/day/4/code.json",
])
  assert.equal((await fetch(base + path)).status, 200, path);
await post("delete", { id: b.id, key: b.key });
await post("delete", { id: max.id, key: max.key });
console.log(
  "PASS: concurrent creation, safe raw content, warm cache, 10 parallel reads, unauthorized deletion, deletion/purge, 64 KiB boundary, private tables and assets.",
);
const wait = Math.max(0, sample.expiresAt - Date.now() + 100);
console.log(
  `Waiting ${Math.ceil(wait / 1000)} seconds for real sample expiration…`,
);
await new Promise((resolve) => setTimeout(resolve, wait));
const expired = await fetch(base + "/day/4/api/paste/" + sample.id);
assert.ok([404, 410].includes(expired.status));
assert.ok(!(await expired.text()).includes("Hello, tomorrow"));
console.log(
  "PASS: expired content is unavailable after a previously warm cache.",
);
