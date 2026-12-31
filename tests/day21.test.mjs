import test from "node:test";
import assert from "node:assert/strict";
import {
  start,
  advance,
  command,
  deliver,
  view,
} from "../examples/day-21-north-pole/lib/scheduler.js";
import {
  forwardNight,
  NIGHT_SECONDARY,
  NIGHT_PRIMARY,
} from "../examples/day-13-night-shift/lib/routing.js";
const shift = () => start(1000000);
function run(s, n) {
  for (let i = 0; i < n; i++) advance(s, s.now + 1000);
}
test("Day 21 · Christmas Eve rush recovers both faults, pays staff and dispatches once", () => {
  const s = shift();
  command(s, { action: "rush" });
  run(s, 70);
  assert.equal(s.rush.pass, true);
  assert.equal(s.rush.delivered, 18);
  assert.equal(s.recovered, 2);
  assert.equal(s.blocked, 1);
  assert.equal(s.done.length, 24);
  assert.equal(new Set(s.done.map((j) => j.id)).size, 24);
  assert.equal(s.f.gifts.bear + s.f.gifts.wood, 24);
  assert.ok(
    s.rush.cost <= 360 && s.rush.worst <= 10000 && s.rush.latest <= 65000,
  );
});
test("Day 21 · durable cursor, sorted future work, telemetry and a closed browser", () => {
  let s = shift();
  const id = command(s, {
    action: "order",
    line: "wood",
    count: 1,
    delay: 3600,
  });
  run(s, 25);
  s = JSON.parse(JSON.stringify(s));
  const live = view(s, true);
  assert.equal(live.stored, 24);
  assert.equal(live.pending, 1);
  assert.equal(live.raw.at(-1).readings[8].produced, 6);
  assert.equal(
    live.rollups.find((r) => r.resolution === "hour").machines.wrap.produced
      .count,
    24,
  );
  assert.equal(view(s).metrics, undefined);
  assert.equal(live.jobs, undefined);
  assert.equal(s.jobs[0].attempt, 0);
  advance(s, 4600000);
  assert.equal(s.jobs[0].attempt, 1);
  const marker = JSON.stringify(s);
  advance(s, s.now);
  assert.equal(JSON.stringify(s), marker);
  run(s, 20);
  assert.equal(s.done.find((x) => x.order === id).status, "sent");
});
test("Day 21 · a stale worker cannot dispatch the same kit again", () => {
  const s = shift();
  run(s, 1);
  const first = { ...s.jobs[0] };
  command(s, { action: "freeze", elf: first.owner });
  run(s, 9);
  assert.equal(s.recovered, 1);
  assert.equal(deliver(s, first.id, first.owner, first.attempt), false);
  run(s, 25);
  assert.equal(s.delivered, 6);
  assert.equal(s.done.filter((x) => x.id === first.id).length, 1);
  assert.equal(s.f.gifts.bear, 3);
});
test("Day 21 · bounded commands, breaks, staffing cost and jammed line", () => {
  const s = shift();
  assert.throws(() =>
    command(s, { action: "order", line: "wood", count: 9999, delay: 0 }),
  );
  command(s, { action: "release", elf: 6 });
  assert.throws(() => command(s, { action: "rush" }));
  run(s, 6);
  command(s, { action: "jam" });
  run(s, 3);
  assert.ok(view(s, true).f.machines[2].jammed);
  run(s, 7);
  assert.ok(!s.f.machines[2].jammed);
  command(s, { action: "hire", elf: 6 });
  run(s, 6);
  command(s, { action: "break", elf: 6 });
  run(s, 11);
  assert.equal(s.recovered, 0);
  assert.throws(() => command(s, { action: "abduct", elf: 99 }));
});
test("Day 21 · automatic rush, idle sleep and bounded telemetry", () => {
  const s = shift();
  run(s, 1900);
  assert.ok(s.rush.pass);
  assert.equal(s.orders, 2);
  assert.equal(s.metrics.raw.length, 30);
  assert.ok(Object.keys(s.metrics.receipts).length <= 32);
  assert.equal(s.metrics.accepted, 100);
  assert.ok(s.events.length <= 14);
});
test("Day 21 · only relay on a region mismatch, never create a fallback shift", async () => {
  for (const pathname of [
    "/day/16/api/factory",
    "/day/21/api/state",
    "/day/21/api/command",
  ]) {
    const origin = "https://2026.devmaxx-advent.harperfabric.com";
    for (const [host, region] of [
      [NIGHT_PRIMARY, "central"],
      [NIGHT_SECONDARY, "west"],
    ]) {
      for (const headers of [
        new Headers(),
        new Headers({ "x-workshop": region }),
      ])
        assert.equal(await forwardNight({ pathname, headers }, host), null);
    }
    const west = await forwardNight(
      {
        pathname,
        method: "GET",
        headers: new Headers({ "x-workshop": "west" }),
      },
      NIGHT_PRIMARY,
      async (url, opts) => {
        assert.equal(url, "https://" + NIGHT_SECONDARY + pathname);
        assert.equal(opts.headers.get("x-workshop"), "west");
        assert.equal(opts.headers.get("x-advent-relay"), "1");
        return new Response(null);
      },
    );
    assert.equal(west.status, 200);
    assert.equal(
      (
        await forwardNight(
          {
            pathname,
            headers: new Headers({
              "x-workshop": "west",
              "x-advent-relay": "1",
            }),
          },
          NIGHT_PRIMARY,
        )
      ).status,
      503,
    );
    const r = await forwardNight(
      {
        pathname,
        method: pathname.endsWith("command") ? "POST" : "GET",
        headers: new Headers({
          origin,
          "x-workshop": "central",
          "x-night-key": "private",
        }),
      },
      NIGHT_SECONDARY,
      async (url, opts) => {
        assert.equal(url, "https://" + NIGHT_PRIMARY + pathname);
        assert.equal(opts.headers.get("origin"), origin);
        assert.equal(opts.headers.has("x-night-key"), false);
        return new Response("ok", { status: 200 });
      },
    );
    assert.equal(r.status, 200);
    assert.equal(await new Response(r.body).text(), "ok");
  }
});
import { registerHooks } from "node:module";
test("Day 21 · both resources see the committed row, timers finish work without reads", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 1000000 });
  const fake = `export class Resource {}
 export const server={hostname:'advent-local',workerIndex:0}
 let pending=Promise.resolve(),rows=new Map()
 export const transaction=(_,fn)=>{const work=pending.then(fn); pending=work.catch(()=>{});return work}
 export const databases={advent_day21:{NorthPoleShift:{
 get:key=>rows.get(key),lock:(key,opts)=>{if(opts.scope!=="node")throw Error("expected node scope");return {...rows.get(key),update(data){Object.assign(this,data)},save(){rows.set(key,{payload:this.payload})}}}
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
  const { PoleState, PoleTelemetry, PoleCommand } =
    await import("../examples/day-21-north-pole/resources.js");
  const state = new PoleState(),
    api = new PoleCommand(),
    monitor = new PoleTelemetry();
  assert.equal((await state.get()).data.jobs.length, 6);
  const body = { action: "order", line: "bear", count: 1, delay: 10 };
  const [first, second] = await Promise.allSettled([
    api.post(body),
    api.post(body),
  ]);
  assert.equal(first.value.data.order, 2);
  assert.equal(second.reason.statusCode, 429);
  for (let i = 0; i < 38; i++) {
    t.mock.timers.tick(1000);
    await new Promise((resolve) => setImmediate(resolve));
  }
  const a = (await state.get()).data,
    b = (await monitor.get()).data;
  const west = new PoleState();
  west.getContext = () => ({ headers: new Headers({ "x-workshop": "west" }) });
  assert.equal((await west.get()).data.region, "west");
  assert.equal((await west.get()).data.orders, 1);
  assert.equal((await west.get()).data.delivered, 0);
  assert.equal(a.region, "central");
  assert.equal(b.region, a.region);
  assert.equal(a.delivered, 7);
  assert.equal(b.stored, 37);
  assert.equal(b.delivered, a.delivered);
  assert.deepEqual(a.f, b.f);
  assert.equal(b.raw.at(-1).readings[8].produced, 7);
});
test("Day 21 · long leases miss recovery, slow renewals exhaust the budget", () => {
  const slow = shift();
  command(slow, { action: "rush", lease: 16000, heartbeat: 2000 });
  run(slow, 90);
  assert.ok(slow.rush.worst > 10000);
  assert.equal(slow.rush.pass, false);
  const short = shift();
  command(short, { action: "rush", lease: 4000, heartbeat: 5000 });
  run(short, 115);
  assert.ok(short.recovered > 18 && short.rush.cost > 360);
  assert.equal(short.rush.pass, false);
  assert.equal(short.jobs.length, 0);
});
test("Day 21 · after four expired claims an unfinished toy is held for review", () => {
  const s = shift();
  run(s, 1);
  const j = s.jobs[0];
  j.attempt = 4;
  command(s, { action: "abduct", elf: j.owner });
  run(s, 25);
  assert.equal(s.dead, 1);
  assert.equal(s.delivered, 5);
  assert.equal(s.done.find((x) => x.id === j.id).status, "review");
});

test("Day 21 · machine speed is per station, changes actual work and reaches saved telemetry", () => {
  const fast = shift(),
    slow = shift();
  assert.equal(fast.elves.filter((e) => e.hired).length, 8);
  for (const [s, speed] of [
    [fast, 150],
    [slow, 50],
  ]) {
    command(s, { action: "speed", station: 0, speed });
    run(s, 2);
    assert.equal(s.f.machines[0].speed, speed);
    assert.equal(s.f.machines[4].speed, 100);
    assert.equal(view(s).telemetry.raw.at(-1).readings[0].speed, speed);
  }
  assert.ok(fast.f.machines[0].made > slow.f.machines[0].made);
  for (const [station, speed] of [
    [-1, 100],
    [9, 100],
    [2, 175],
    [1, 0],
    ["2", 125],
  ])
    assert.throws(() => command(fast, { action: "speed", station, speed }));
  fast.f.machines[0].temperature = 70;
  run(fast, 1);
  assert.equal(fast.f.machines[0].speed, 80);
  assert.equal(fast.f.machines[0].targetSpeed, 150);
  command(fast, { action: "speed", station: 0, speed: 100 });
  assert.equal(fast.f.machines[0].targetSpeed, 100);
});
test("An existing six-elf shift gets both boxers once, preserving subsequent clock-outs", () => {
  const s = shift();
  delete s.fullCrew;
  s.elves[6].hired = s.elves[7].hired = false;
  run(s, 1);
  assert.equal(s.elves.filter((e) => e.hired).length, 8);
  command(s, { action: "release", elf: 7 });
  run(s, 1);
  assert.equal(s.elves[7].hired, false);
});

import { encodeShift, decodeShift } from "../examples/day-21-north-pole/lib/snapshot.js";
test("Day 21 · an existing shift keeps its jobs and telemetry in compact snapshots", () => {
  const s = shift();
  command(s, { action: "order", line: "wood", count: 2, delay: 3600 });
  run(s, 90);
  const legacy = JSON.stringify(s);
  const compact = encodeShift(decodeShift(legacy));
  assert.ok(compact.length < legacy.length / 3);
  assert.equal(JSON.stringify(decodeShift(compact)), legacy);
  assert.equal(decodeShift(undefined), null);
  assert.throws(() => decodeShift(compact.slice(0, -50)));
});
