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
 export const databases={advent_day27:{VillageState:{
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
