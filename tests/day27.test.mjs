import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, update } from "../examples/day-27-live/lib/room.js";
import { elfPose } from "../examples/day-27-live/lib/motion.js";
import { walkthroughData } from "../scripts/code-walkthroughs.mjs";
import { releaseTime, releaseSchedule, includedDay } from "../hub/calendar.js";
import days from "../hub/days.json" with { type: "json" };
const viewer = "a".repeat(32),
  other = "b".repeat(32);
test("controls take effect immediately and stack across viewers", () => {
  const room = initial();
  const storm = update(room, { viewer, text: "Blizzard hard" }, 1000);
  assert.equal(storm.effects.blizzard, 1000);
  const boost = update(room, { viewer: other, text: "Boost" }, 1001);
  assert.deepEqual(boost.effects, { blizzard: 1000, boost: 1001 });
  assert.ok(!JSON.stringify(boost).includes(viewer));
  const next = update(room, { viewer, text: "left" }, 1002);
  assert.equal(next.direction, -1);
  assert.equal(next.messages.length, 3);
  assert.equal(
    update(room, { viewer, text: "!snow" }, 1003).last.key,
    "blizzard",
  );
});
test("chat is validated, throttled, bounded and expires from reads", () => {
  const r = initial(0);
  for (const text of [
    "!unknown",
    "<img>",
    " ",
    "https://example.org",
    "a".repeat(141),
    5,
  ])
    assert.throws(() => update(r, { viewer, text }, 0), RangeError);
  update(r, { viewer, text: "hello" }, 0);
  assert.throws(
    () => update(r, { viewer, text: "hello" }, 700),
    /Give chat a moment/,
  );
  for (let i = 1; i <= 62; i++) update(r, { viewer, text: "🎄" }, 1000 * i);
  const { messages } = update(r, { viewer }, 63000);
  assert.equal(messages.length, 60);
  assert.equal(messages[0].seq, 4);
  assert.equal(update(r, { viewer }, 662000).messages.length, 0);
});
test("a throw affects one elf, bounces and returns to its path", () => {
  const room = initial();
  update(room, { viewer, text: "throw 3 80 145 220 -230" }, 1000);
  const { effects } = update(room, { viewer: other }, 1001);
  assert.equal(elfPose(2, 1000, effects).x, 80);
  assert.ok(elfPose(2, 1350, effects).y < 145);
  assert.deepEqual(elfPose(1, 1200, effects), elfPose(1, 1200));
  for (let t = 1000; t < 6000; t += 16) {
    const { x, y } = elfPose(2, t, effects);
    assert.ok(x >= 5 && x <= 395 && y >= 17 && y <= 186);
  }
  assert.deepEqual(elfPose(2, 6000, effects), elfPose(2, 6000));
  for (const text of ["throw 6", "throw 1 20 70 5000", "throw 1 20 foo"])
    assert.throws(() => update(room, { viewer, text }, 7000), RangeError);
});
test("doors and panes toggle individually and repairs leave weather alone", () => {
  const room = initial();
  for (const text of ["window 2", "door 1", "derail", "blizzard"])
    update(room, { viewer, text }, 1000);
  update(room, { viewer: other, text: "door 1" }, 1010);
  assert.deepEqual(room.effects, {
    "window 2": 1000,
    derail: 1000,
    blizzard: 1000,
  });
  update(room, { viewer, text: "repair" }, 1020);
  assert.deepEqual(room.effects, { blizzard: 1000 });
});
test("walkthrough resolves and direct access precedes the calendar release", async () => {
  const at = releaseTime(27);
  let now = at - 1;
  const schedule = releaseSchedule(days, false, () => now);
  assert.equal(includedDay(days[26]), true);
  for (const path of [
    "",
    "api/room",
    "api/events/live",
    "social-preview-v1.jpg",
    "motion.js",
  ])
    assert.ok(schedule.allows("/day/27/" + path));
  assert.equal(schedule.snapshot().calendar[26].href, null);
  assert.equal(schedule.snapshot().calendar[26].opensAt, at);
  assert.equal(schedule.snapshot().refreshAfter, 1);
  now++;
  assert.equal(schedule.snapshot().calendar[26].href, "/day/27/");
  assert.equal(includedDay(days[26], true), true);
  assert.equal((await walkthroughData(27)).sections.length, 5);
});
import { registerHooks } from "node:module";
import { position } from "../examples/day-27-live/lib/motion.js";
test("sleigh position stays continuous across boosts and reversals", () => {
  const room = initial(0);
  const boost = update(room, { viewer, text: "boost" }, 1000);
  assert.equal(position(boost, 1000), 1000);
  assert.equal(position(boost, 2000), 4000);
  const reverse = update(room, { viewer, text: "left" }, 2000);
  assert.equal(position(reverse, 2000), 4000);
  assert.equal(position(reverse, 3000), 1000);
  assert.equal(position(reverse, 10000), 10000);
});
test("room resource commits simultaneous effects with a serialized table double", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 100 });
  const fake = `export class Resource {}
 export const server={hostname:'advent-local'}
 let pending=Promise.resolve(),row
 export const transaction=(_,fn)=>{const work=pending.then(fn);pending=work.catch(()=>{});return work}
 export const databases={advent_day15:{},advent_day27:{VillageState:{
 get:()=>row,lock:(key,opts)=>{if(key!=='live'||opts.scope!=='node')throw Error();return {...row,update(data){Object.assign(this,data)},save(){row={payload:this.payload}}}}
 }}}`;
  const hook = registerHooks({
    resolve(spec, ctx, next) {
      return spec === "harper"
        ? {
            shortCircuit: true,
            url: "data:text/javascript," + encodeURIComponent(fake),
          }
        : next(spec, ctx);
    },
  });
  t.after(() => hook.deregister());
  const { VillageRoom } = await import("../examples/day-27-live/resources.js");
  const api = new VillageRoom();
  const results = await Promise.all([
    api.post({ viewer, text: "blizzard" }),
    api.post({ viewer: other, text: "drop" }),
  ]);
  assert.deepEqual(
    results.map((r) => r.data.messages.length),
    [1, 2],
  );
  t.mock.timers.tick(100);
  const fresh = await api.post({ viewer });
  assert.deepEqual(fresh.data.effects, { blizzard: 100, drop: 100 });
  assert.equal((await api.post({ viewer, text: "!unknown" })).status, 422);
  assert.equal((await api.post({ viewer })).data.messages.length, 2);
});

import { launch } from "../examples/day-27-live/web/interact.js";
test("flicks keep momentum through a stationary final event and a slow release still tosses", () => {
  const start = { x: 70, y: 172, time: 10 },
    p = { x: 110, y: 105, time: 65 };
  const flick = launch(start, [start, p], { ...p, time: 76 });
  assert.equal(flick.vx, 350);
  assert.equal(flick.vy, -350);
  assert.ok(launch(start, [start, p], { ...p, time: 500 }).vy < 0);
  assert.ok(launch(start, [start], start).vy < 0);
});

test("all five moving elves, twelve windows and four doors stay clickable across a minute", async (t) => {
  const hook = registerHooks({
    resolve(spec, ctx, next) {
      if (
        spec === "./motion.js" &&
        ctx.parentURL?.endsWith("/day-27-live/web/scene.js")
      )
        return {
          shortCircuit: true,
          url: new URL("../examples/day-27-live/lib/motion.js", import.meta.url)
            .href,
        };
      return next(spec, ctx);
    },
  });
  t.after(() => hook.deregister());
  const { village } = await import("../examples/day-27-live/web/scene.js");
  const context = {
    fillRect() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
  };
  const { draw, hit } = village({ getContext: () => context });
  const room = initial();
  for (let i = 0; i < 120; i++) {
    const ms = 1798057800000 + 500 * i;
    draw(ms, room);
    for (const pad of [0, 5]) {
      for (let j = 0; j < 5; j++) {
        const p = elfPose(j, ms);
        assert.equal(hit(p.x, p.y - 8, pad).key, "elf " + j);
      }
      for (const [j, [x, y, w]] of [
        [40, 165, 44],
        [105, 155, 35],
        [250, 160, 48],
        [320, 169, 41],
      ].entries()) {
        assert.equal(hit(x + 9, y - 12, pad).key, "window " + (2 * j + 1));
        assert.equal(hit(x + w - 10, y - 12, pad).key, "window " + (2 * j + 2));
        assert.equal(hit(x + w / 2, y - 7, pad).key, "door " + (j + 1));
        assert.equal(
          hit(x + w / 2, y - Math.floor(w * 0.56) - 3, pad).key,
          "window " + (9 + j),
        );
      }
    }
  }
  for (let j = 9; j <= 12; j++) {
    const text = "window " + j;
    assert.equal(update(room, { viewer, text }, 100).effects[text], 100);
    assert.equal(update(room, { viewer, text }, 200).effects[text], undefined);
  }
});

import { discover } from "../examples/day-27-live/lib/rewards.js";
import {
  audit,
  newWallet,
} from "../examples/day-15-christmas-market/lib/domain.js";
import { trackedWallet } from "../examples/day-15-christmas-market/lib/statement.js";
import { redeem } from "../examples/day-15-christmas-market/lib/commerce.js";

test("unlimited repeat earnings keep a bounded journal alongside Chimney Drop", async () => {
  const batches = [];
  const row = {
    payload: JSON.stringify(newWallet(1)),
    update(data) {
      Object.assign(this, data);
    },
    async save() {},
  };
  const store = {
    transaction: (_, fn) => fn(),
    Wallet: trackedWallet(
      { lock: () => row, get: () => row },
      { put: (_, batch) => batches.push(...JSON.parse(batch.payload)) },
    ),
  };
  const action = (command) => discover(store, audit, "player", command);
  assert.equal(await action("hello"), undefined);
  for (const cmd of [
    "throw 1",
    "throw 2",
    "throw 3",
    "throw 4",
    "throw 5",
    "window 11",
    "door 4",
    "shake",
    "derail",
    "drop",
  ]) {
    assert.equal((await action(cmd)).points, 200);
    assert.equal((await action(cmd)).points, 200);
  }
  for (const cmd of [
    "dance",
    "blizzard",
    "boost",
    "left",
    "right",
    "blackout",
    "chaos",
    "fireworks",
    "repair",
  ])
    assert.equal((await action(cmd)).points, 200);
  for (let i = 0; i < 100; i++)
    assert.equal((await action("window 2")).points, 200);
  assert.equal((await action("throw 3 55 89 10 -20")).total, 26000);
  assert.equal(batches.length, 130);
  assert.ok(batches.every((b) => b.delta === 200));
  assert.equal(batches[0].label, "North Pole Live · Air mail #1");
  await redeem(store, "player", { get: () => ({ payload: "155" }) });
  const wallet = JSON.parse(row.payload);
  assert.equal(wallet.balance, 36155);
  assert.equal(wallet.statement.length, 64);
  assert.equal(wallet.ledger.length, 3);
  assert.ok(audit(wallet).giftsMatch);
  assert.equal((await action("shake")).total, 26200);
});

import { readFile } from "node:fs/promises";
import { villageShop } from "../scripts/day27-shop.mjs";
import { CATALOG } from "../examples/day-15-christmas-market/lib/domain.js";

test("village shows the earning rate before play and links every illustrated gift to its shop card", async () => {
  const page = (name) =>
    readFile(
      new URL("../examples/" + name + "/web/index.html", import.meta.url),
      "utf8",
    );
  const html = villageShop(
    await page("day-27-live"),
    await page("day-15-christmas-market"),
  );
  assert.match(html, /\+2 Santa Bucks per action/);
  assert.ok(html.includes('<div id="prize">'));
  for (const { id, icon, price, name } of CATALOG) {
    assert.ok(html.includes('href="/day/23/#gift-' + id + '"'));
    assert.ok(html.includes('data-price="' + price + '"'));
    assert.ok(html.includes('id="art-' + icon + '"'));
    assert.ok(html.includes("<strong>" + name + "</strong>"));
  }
});
