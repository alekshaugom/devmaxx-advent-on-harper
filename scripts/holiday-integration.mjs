import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import {
  origin,
  levels,
  roof,
} from "../examples/day-19-chimney-drop/lib/game.js";
const base = "http://localhost:10426";
let cookie = "";
async function post(path, body = {}) {
  const r = await fetch(base + path, {
    method: "POST",
    headers: { origin: base, cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  assert.equal(r.status, 200, JSON.stringify(data));
  if (r.headers.has("set-cookie")) {
    const header = r.headers.get("set-cookie");
    assert.match(header, /Path=\/day\/;/i);
    cookie = header.split(";")[0];
  }
  return data;
}
const days = await (await fetch(base + "/days.json")).json();
const join = () => post("/day/15/api/join");
const initial = await join();
const key = randomBytes(24).toString("hex");
const play = (input) => post("/day/19/api/play", { ...input, key });
const { seed, start } = await play({
  action: "start",
  level: 0,
  name: "ShopTest",
});
const { x, fall } = roof(0, seed, 0);
const at = Math.round((x - origin) / levels[0].speed - fall);
await new Promise((resolve) => setTimeout(resolve, 1900));
const ack = await play({
  action: "finish",
  start,
  seq: 0,
  elapsed: 1800,
  inputs: [at],
  score: 999999,
});
assert.equal(ack.score, 150);
assert.equal(ack.award, 150);
for (let i = 0; i < 2; i++)
  assert.equal((await join()).balance, initial.balance + 150);
if (days[22].href) {
  const cart = {
    key: randomUUID(),
    items: ["gingerbread", "mittens"],
    wrap: true,
    route: "Denver",
  };
  const purchase = () => post("/day/23/api/checkout", cart);
  const receipt = await purchase();
  assert.equal((await purchase()).number, receipt.number);
  assert.equal((await join()).balance, initial.balance + 150 - 3000);
  if (days[23].href) {
    const track = () => post("/day/24/api/parcels");
    const parcel = (await track()).parcels[0];
    assert.equal(parcel.number, receipt.number);
    const firstWallet = cookie;
    cookie = "";
    await join();
    assert.notEqual(cookie,firstWallet);
    assert.deepEqual((await post("/day/24/api/parcels",{number:receipt.number})).parcels,[]);
    cookie=firstWallet;
    assert.equal(
      parcel.events[0].time,
      (await track()).parcels[0].events[0].time,
    );
  }
}
console.log("Holiday wallet and available commerce routes passed.");
