import { digest } from "../examples/day-22-drive/lib/bytes.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialize,
  operate,
  collect,
  block,
  capacity,
  seed,
} from "../examples/day-22-drive/lib/drive.js";
import { createRoom } from "../examples/day-18-folio/lib/room.js";
import { validRoom } from "../examples/day-18-folio/lib/catalog.js";
import { walkthroughData } from "../scripts/code-walkthroughs.mjs";
async function setup() {
  const rows = new Map(),
    store = {
      put: (k, x) => rows.set(k, x),
      get: (k) => rows.get(k),
      delete: (k) => rows.delete(k),
    };
  let s = await initialize(store, 1);
  const call = async (action, params = {}) => {
    const tx = structuredClone(s);
    const result = await operate(tx, store, { action, ...params }, 2);
    s = tx;
    return result;
  };
  const stage = async (b) => {
    const hash = await digest(b);
    await call("stage", { hash, data: b.toString("base64") });
    return hash;
  };
  return { call, stage, rows, sweep: (now) => collect(s, store, now) };
}
test("Day 22 changes one verdict, reuses unchanged blocks, detects a stale save and restores", async () => {
  const { call, stage } = await setup();
  const list = (await call("list")).entries.find((f) => f.id === "list");
  const original = list.versions[0].hashes;
  const b = Buffer.from(
    seed("list").replace(
      /Aleks,Naughty,([^\n]+)/,
      (_, reason) => "Aleks,Nice," + reason + "   ",
    ),
  );
  const hashes = [];
  for (let i = 0; i < b.length; i += block)
    hashes.push(await digest(b.subarray(i, i + block)));
  assert.deepEqual((await call("need", { hashes })).missing, [hashes[0]]);
  const save = { hashes, id: "list", base: 1 };
  await assert.rejects(call("save", save), /missing/);
  await stage(b.subarray(0, block));
  assert.deepEqual((await call("need", { hashes })).missing, []);
  assert.equal((await call("save", save)).file.versions[0].number, 2);
  assert.equal((await call("save", save)).conflict.versions[0].number, 2);
  const used = (await call("list")).used;
  await call("copy", { id: "list" });
  assert.equal((await call("list")).used, used);
  assert.deepEqual(
    (await call("restore", { id: "list", number: 1, base: 2 })).file.versions[0]
      .hashes,
    original,
  );
});
test("Day 22 rejects corrupt blocks, expires uploads and preserves live references", async () => {
  const { call, stage, rows, sweep } = await setup();
  const initial = rows.size;
  await assert.rejects(call("stage", { hash: "bogus", data: "eA==" }));
  const h = await stage(Buffer.from("merry"));
  await assert.rejects(
    call("save", { name: "bad.html", parent: "", hashes: [h] }),
  );
  const { file } = await call("save", {
    name: "carols.txt",
    parent: "",
    hashes: [h],
  });
  const folder = (await call("folder", { name: "Carols" })).file;
  await call("move", { id: file.id, parent: folder.id });
  await assert.rejects(call("trash", { id: folder.id }));
  await call("trash", { id: file.id });
  await call("trash", { id: file.id });
  await sweep(901000);
  assert.equal(rows.size, initial + 1);
  await sweep(86401000);
  assert.equal(rows.size, initial);
});
test("Day 22 connects only bounded, distinct Folio rooms", async () => {
  const { call } = await setup();
  const docs = (await call("list")).entries.filter((f) => f.doc);
  assert.ok(docs.every((f) => validRoom(f.doc)));
  assert.equal(
    new Set(docs.map((f) => createRoom(f.doc).snapshot)).size,
    docs.length,
  );
  assert.equal(validRoom("seats"), false);
  assert.equal(validRoom("constructor"), false);
  for (let i = 1; i <= 12; i++)
    assert.equal(
      (await call("doc", { name: "Note", parent: "" })).file.doc,
      "note-" + i,
    );
  await assert.rejects(call("doc", { name: "Extra", parent: "" }));
  assert.equal((await walkthroughData(22)).sections.length, 4);
});

test("Day 22 browser transfer retries interrupted blocks through the resource and keeps competing copies", async (t) => {
  const { registerHooks } = await import("node:module");
  const fake = `export class Resource {}
 export const server={hostname:"advent-local"},transaction=(_,fn)=>fn()
 const rows=new Map(), chunks=new Map()
 export const databases={advent_day22:{
 PoleDirectory:{get:key=>rows.get(key),lock:key=>rows.get(key)||{update(data){Object.assign(this,data)},save(){rows.set(key,this)}}},
 PoleChunk:{get:h=>chunks.get(h),put:(h,v)=>chunks.set(h,v),delete:h=>chunks.delete(h)}
 }}`;
  const hook = registerHooks({
    resolve(spec, ctx, next) {
      if (spec === "harper")
        return {
          shortCircuit: true,
          url: "data:text/javascript," + encodeURIComponent(fake),
        };
      if (
        spec === "./bytes.js" &&
        ctx.parentURL?.endsWith("/day-22-drive/web/sync.js")
      )
        return {
          shortCircuit: true,
          url: new URL("../lib/bytes.js", ctx.parentURL).href,
        };
      return next(spec, ctx);
    },
  });
  t.after(() => hook.deregister());
  const { PoleDrive } = await import("../examples/day-22-drive/resources.js");
  const { api, download, upload } =
    await import("../examples/day-22-drive/web/sync.js");
  const drive = new PoleDrive();
  let staged = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, PoleDrive.path);
    const input = JSON.parse(opts.body);
    if (input.action === "stage" && ++staged === 2) throw Error("Disconnected");
    const { status, data } = await drive.post(input);
    return Response.json(data, { status });
  });
  const directory = await api("list");
  const v = directory.entries.find((f) => f.id === "list").versions[0];
  const { bytes } = await download(v);
  assert.equal(new TextDecoder().decode(bytes), seed("list"));
  assert.equal((await download(v)).missing.length, 0);
  const body = new TextEncoder().encode("a".repeat(block) + "end");
  const params = { name: "Test.txt", parent: "" };
  await assert.rejects(
    upload(body, params, () => {}),
    /Disconnected/,
  );
  const result = await upload(body, params, () => {});
  assert.equal(result.sent, 3);
  const id = result.file.id;
  await upload(encode("One"), { id, base: 1 }, () => {});
  const stale = await upload(encode("Two"), { id, base: 1 }, () => {});
  assert.equal(stale.conflict.versions[0].number, 2);
  const copy = await upload(
    encode("Two"),
    { name: "Conflict Test.txt", parent: "" },
    () => {},
  );
  assert.notEqual(copy.file.id, id);
  assert.equal(copy.sent, 0);
  function encode(x) {
    return new TextEncoder().encode(x);
  }
});

import {
  parseCSV,
  serialize,
  calculate,
  patch,
  address,
  coordinates,
} from "../examples/day-22-drive/web/csv.js";
test("Sheets preserves quoted values, newlines and escaped quotes and computes ranges", () => {
  const rows = parseCSV(
    'Gift,Count,Note\r\n"Bell, brass",3,"first\nsecond"\r\n"12"" train",7,\r\n',
  );
  assert.deepEqual(rows[1], ["Bell, brass", "3", "first\nsecond"]);
  assert.deepEqual(rows[2], ['12" train', "7", ""]);
  assert.deepEqual(parseCSV(serialize(rows)), rows);
  assert.equal(calculate("=SUM(B2:B3)", rows), "10");
  assert.equal(calculate("=AVERAGE(B2:B3)", rows), "5");
  assert.deepEqual(coordinates(address(102, 100)), [102, 100]);
});
test("Sheets rebases independent cell changes and catches a same-cell conflict", () => {
  const rows = [["a", "b"]];
  const first = patch(rows, { r: 0, c: 0, before: "a", after: "new" });
  assert.deepEqual(patch(first, { r: 0, c: 1, before: "b", after: "next" }), [
    ["new", "next"],
  ]);
  assert.equal(patch(first, { r: 0, c: 0, before: "a", after: "other" }), null);
});
test("Sheets threads stay with the sheet across version changes and support replies and resolution", async () => {
  const { call } = await setup();
  const q = {
    id: "budget",
    viewer: crypto.randomUUID(),
    cell: "C5",
    text: "More cookies?",
  };
  const { comments } = await call("comment", q);
  const thread = comments[0].id;
  await call("comment", { ...q, thread, text: "Approved" });
  await call("resolve", { id: q.id, thread });
  await call("restore", { id: q.id, number: 1, base: 1 });
  const result = await call("list", { sheet: q.id });
  assert.equal(result.comments[0].resolved, true);
  assert.equal(result.comments[0].notes.length, 2);
  assert.equal(result.comments[0].cell, "C5");
  assert.deepEqual((await call("list", { sheet: "list" })).comments, []);
  await assert.rejects(call("comment", { ...q, cell: "invalid" }));
  await assert.rejects(call("comment", { ...q, text: "a".repeat(501) }));
});
import {
  nextReason,
  refreshLegacy,
} from "../examples/day-22-drive/lib/reasons.js";
test("Every North Pole record has a unique reason, including upgraded and new records", () => {
  const rows = parseCSV(seed("list"));
  const reasons = rows.slice(1).map(([, , v]) => v.trim());
  assert.equal(reasons.length, 6500);
  assert.equal(new Set(reasons.map((v) => v.toLowerCase())).size, 6500);
  assert.ok(
    rows
      .slice(1)
      .every(([, , v]) => /^[a-zA-Z][a-zA-Z0-9 '.!?_-]{0,78}$/.test(v)),
  );
  const old = rows.map(([name, status], i) => [
    name,
    status,
    i === 2 ? "Kept my original edit" : "Shared the last cookie",
  ]);
  old[0] = rows[0];
  const upgraded = refreshLegacy(old);
  assert.equal(upgraded[2][2], "Kept my original edit");
  assert.equal(new Set(upgraded.slice(1).map((row) => row[2])).size, 6500);
  assert.equal(refreshLegacy(upgraded), null);
  for (const status of ["Nice", "Naughty"])
    assert.ok(!reasons.includes(nextReason(rows, 10, status)));
});

import { nameFor, replaceNumbers } from "../examples/day-22-drive/lib/names.js";
test("All 6500 names are distinct and saved edits survive replacing legacy elf numbers", () => {
  const rows = parseCSV(seed("list"));
  const names = rows.slice(1).map(([name]) => name.toLowerCase());
  assert.equal(new Set(names).size, 6500);
  assert.ok(names.every((n) => /^[a-z ]{1,36}$/.test(n)));
  assert.ok(
    rows
      .slice(1)
      .every(
        ([name, status, reason]) =>
          reason.length <= 79 &&
          name.length <= 36 &&
          ["Naughty", "Nice"].includes(status),
      ),
  );
  const prior = rows.map(([name, ...rest], i) => [
    i >= 9 ? "Elf " + String(i - 1).padStart(4, "0") : name,
    ...rest,
  ]);
  prior[10] = [nameFor(8), "Nice", "A custom entry"];
  const updated = replaceNumbers(prior);
  assert.equal(new Set(updated.slice(1).map(([name]) => name)).size, 6500);
  assert.deepEqual(updated[10], prior[10]);
  assert.deepEqual(
    updated.map((row) => row.slice(1)),
    prior.map((row) => row.slice(1)),
  );
  assert.equal(replaceNumbers(updated), null);
});

test("Drive enforces 5 MB of distinct chunks and accepts duplicates at capacity", async () => {
  const { call, stage } = await setup();
  const { used, capacity: limit } = await call("list");
  assert.equal(limit, 5 * 1024 * 1024);
  assert.equal(limit, capacity);
  let remaining = limit - used;
  for (let i = 0; remaining > 0; i++) {
    const bytes = Buffer.alloc(Math.min(remaining, block), i);
    await stage(bytes);
    remaining -= bytes.length;
  }
  await stage(Buffer.alloc(block));
  assert.equal((await call("list")).used, limit);
  await assert.rejects(stage(Buffer.from("extra")), /Storage limit/);
});
