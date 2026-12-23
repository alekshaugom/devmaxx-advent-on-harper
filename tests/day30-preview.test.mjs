import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const script = readFileSync(
  new URL("../examples/day-30-cocoa-junction/web/app.js", import.meta.url),
  "utf8",
);

// Run the deployed simulation with a manual clock and inspect the actual SVG commands.
function station(reduced = false) {
  function element() {
    return {
      classList: { add() {}, remove() {}, toggle() {} },
      insertAdjacentHTML() {},
      replaceChildren() {
        this.innerHTML = "";
      },
      focus() {},
      removeAttribute(key) {
        delete this[key];
      },
      setAttribute(key, value) {
        this[key] = String(value);
      },
    };
  }
  const nodes = {
    second: { value: "1" },
    options: { children: Array.from({ length: 3 }, element) },
    conditions: { children: Array.from({ length: 3 }, element) },
  };
  const document = {
    getElementById(id) {
      return (nodes[id] ??= element());
    },
  };
  return runInNewContext(
    script +
      `
    lock(true);
    ({
      toggle: choose,service,
      configure(mask){
        const flags=Array.from({length:6},(_,i)=>!!(mask&(1<<i)))
        ;[pick[0],pick[1],pick[2],storm,batch,express]=flags
        running=false;setup();lock(true)
      },
      runFrame: frame,
      pause: $("pause").onclick, reset: $("reset").onclick,
      status(){return {t,n,q,reserve,paused,running,settings:settings().join(),pending,history:historyRuns.length}},

      advance(){commit();applyChanges()},
      observe(time=.15){
        draw(time)
        return {reserve,flask:$("flask").transform,operator:owner(),step:tick(),angle:$("extra").transform,art:$("motion").innerHTML,visibility:$("extra").visibility}
      }
    })`,
    {
      document,
      matchMedia: () => ({ matches: reduced }),
      cancelAnimationFrame() {},
      requestAnimationFrame() {},
      performance: { now: () => 0 },
    },
  );
}

function checkPour(game, cups, secondPour) {
  const { step, angle, art } = game.observe();
  assert.equal(step.fresh, cups);
  assert.equal(!angle.includes("rotate(0 "), secondPour);
  assert.equal(art.includes('data-spout="extra"'), secondPour);
}

test("Pip joining and leaving changes both the brewing rate and the kettle animation", () => {
  const game = station();
  checkPour(game, 1, false);
  game.toggle(1);
  game.advance();
  checkPour(game, 2, true);
  game.toggle(1);
  game.advance();
  checkPour(game, 1, false);
  assert.equal(game.observe().visibility, "visible");
});

test("removing Pip's kettle leaves a worker who can serve buffered mugs", () => {
  const game = station();
  game.toggle(1);
  game.advance();
  game.toggle(0);
  game.advance();
  checkPour(game, 1, false);
  assert.equal(game.observe().visibility, "hidden");
  assert.equal(game.observe().step.give, 1);
  game.toggle(2);
  game.advance();
  assert.equal(game.observe().step.give, 2);
});

test("a two-cup batch from Maple uses only the left spout", () => {
  const game = station();
  game.toggle(4);
  game.advance();
  checkPour(game, 0, false);
  game.advance();
  checkPour(game, 2, false);
});

test("Maple parks her kettle and hands Pip the partially used flask", () => {
  const game = station();
  game.toggle(0);
  game.toggle(2);
  game.advance();
  const solo = game.observe();
  assert.equal(solo.operator, "Maple");
  assert.equal(solo.step.before, 0);
  assert.equal(solo.step.fresh, 0);
  assert.equal(solo.step.poured, 1);
  assert.match(solo.flask, /rotate\(-111\)/);
  assert.match(solo.art, /flask-stream/);
  game.toggle(1);
  game.advance();
  const pair = game.observe();
  assert.equal(pair.operator, "Pip");
  assert.equal(pair.reserve, 11);
  assert.equal(pair.step.fresh, 1);
  assert.equal(pair.step.poured, 1);
  assert.equal(pair.step.give, 2);
  game.toggle(2);
  game.advance();
  assert.equal(game.observe().step.poured, 0);
  game.toggle(2);
  game.advance();
  assert.equal(game.observe().reserve, 10);
});

test("Pip pours two mugs during the outage and stops when the flask runs dry", () => {
  const game = station();
  game.toggle(0);
  game.toggle(1);
  game.toggle(2);
  game.toggle(3);
  game.advance();
  for (let i = 0; i < 4; i++) {
    const { step, art, reserve } = game.observe(0.1);
    assert.equal(step.fresh, 0);
    assert.equal(step.poured, 2);
    assert.equal(reserve, 12 - 2 * i);
    assert.equal(art.match(/flask-stream/g).length, 1);
    assert.doesNotMatch(game.observe(0.24).art, /flask-stream/);
    assert.match(game.observe(0.35).art, /flask-stream/);
    game.advance();
  }
  for (let i = 0; i < 4; i++) game.advance();
  const empty = game.observe();
  assert.equal(empty.reserve, 0);
  assert.equal(empty.step.poured, 0);
  assert.doesNotMatch(empty.art, /flask-stream/);
  assert.equal(empty.step.give, 1);
});

const configurations = Array.from({ length: 64 }, (_, i) => i).filter(
  (mask) => (mask & 7) !== 7,
);

test("all 56 fixed setups conserve cups, keep one stream per spout and end on time", () => {
  const game = station();
  for (const mask of configurations) {
    game.configure(mask);
    const stop = mask & 32 ? 10 : 12;
    let made = 0;
    while (game.status().t < stop && game.status().n < 20) {
      const { step } = game.observe(0);
      let last = new Set();
      const starts = { pot1: 0, extra: 0, flask: 0 };
      for (let frame = 0; frame < 60; frame++) {
        const { art } = game.observe(frame / 60);
        const names = [...art.matchAll(/data-spout="([^"]+)"/g)].map(
          (match) => match[1],
        );
        const current = new Set(names);
        assert.equal(current.size, names.length);
        for (const name of current) if (!last.has(name)) starts[name]++;
        last = current;
      }
      assert.equal(starts.pot1, step.cups[0]);
      assert.equal(starts.extra, step.cups[1]);
      assert.equal(starts.flask, step.poured);
      game.advance();
      made += step.fresh;
      const { reserve, n, q } = game.status();
      assert.equal(n + q, made + 12 - reserve);
    }
    if (mask < 16)
      assert.equal(
        game.status().n,
        (mask & 8 ? [8, 8, 8, 16, 12, 12, 20] : [12, 12, 12, 20, 12, 12, 20])[
          mask & 7
        ],
      );
  }
});

test("a new operator needs a prep second even if the other kettle is ready", () => {
  const game = station();
  game.configure(17);
  game.toggle(1);
  game.advance();
  assert.deepEqual([...game.observe().step.cups], [2, 0]);
  game.advance();
  assert.deepEqual([...game.observe().step.cups], [0, 2]);
  game.toggle(3);
  game.advance();
  assert.equal(game.observe().step.fresh, 0);
  game.toggle(3);
  game.advance();
  assert.equal(game.observe().step.fresh, 0);
});

test("pause, change, resume and reset do not double count handoffs", () => {
  const game = station();
  game.configure(1);
  game.runFrame(50);
  game.pause();
  game.toggle(1);
  game.runFrame(1000);
  assert.equal(game.status().t, 0);
  game.pause();
  for (let i = 1; i <= 10; i++) game.runFrame(100 * i);
  assert.equal(game.status().n, 1);
  assert.equal(game.observe().step.give, 2);
  game.pause();
  game.reset();
  const state = game.status();
  assert.equal(state.n + state.q + state.t, 0);
  assert.equal(state.running, false);
  assert.equal(state.history, 0);
  assert.equal(state.reserve, 12);
  assert.equal(state.pending, null);
});

test("express can be extended before departure and unfinished runs stay out of history", () => {
  const game = station();
  game.configure(32);
  for (let i = 0; i < 9; i++) game.advance();
  game.toggle(5);
  for (let i = 1; i <= 10; i++) game.runFrame(i * 100);
  assert.equal(game.status().running, true);
  assert.equal(game.status().t, 10);
  for (let i = 11; i <= 30; i++) game.runFrame(i * 100);
  assert.equal(game.status().history, 1);
  assert.equal(game.status().t, 12);
});

test("all reachable one-second decisions, merging histories with identical future behavior", (context) => {
  const { service } = station();
  // At a boundary the player may choose any legal setup. Only the current
  // inventory, batch progress and storm timing carry over into the next step.
  let states = [
    { n: 0, q: 0, reserve: 12, freeze: 0, prep: [false, false], paths: 1n },
  ];
  let transitions = 0,
    finished = 0n,
    count = 0;
  for (let second = 1; second <= 12; second++) {
    const next = new Map();
    count += states.length;
    for (const state of states)
      for (const mask of configurations) {
        const { n, q, reserve, freeze, prep, paths } = state;
        const deadline = mask & 32 ? 10 : 12;
        if (second > deadline) continue;
        const storm = !!(mask & 8),
          batch = !!(mask & 16),
          pip = !!(mask & 2);
        const start = storm ? freeze || (second === 1 ? 5 : second) : 0;
        const flask = mask & 4 ? reserve : 0;
        const step = service(
          second,
          n,
          q,
          mask & 1 ? 2 : 1,
          pip ? 2 : 1,
          storm,
          batch,
          start,
          prep,
          flask,
        );
        const frozen = storm && second >= start && second - start < 4;
        const workers = pip ? 2 : 1;
        let left = 20 - n - q;
        for (let i = 0; i < 2; i++) {
          const active =
            !frozen &&
            left > 0 &&
            (i === 0 ? pip || !flask : pip && !!(mask & 1));
          const brewing = active && batch && !prep[i];
          const filled = active && !brewing ? Math.min(left, batch ? 2 : 1) : 0;
          if (step.brewing[i] !== brewing || step.cups[i] !== filled)
            assert.fail(JSON.stringify({ second, state, mask, step }));
          left -= filled;
        }
        const available = 20 - n - left;
        const served = Math.min(workers, available + flask, 20 - n);
        const used = Math.max(0, served - available);
        if (
          step.frozen !== frozen ||
          step.give !== served ||
          step.poured !== used ||
          step.ready !== available + used - served ||
          step.ready < 0 ||
          n + served + step.ready > 20 ||
          used > reserve ||
          step.fresh !== step.cups[0] + step.cups[1]
        )
          assert.fail(JSON.stringify({ second, state, mask, step }));
        transitions++;
        if (n + served === 20 || second === deadline) finished += paths;
        // A player can turn off Express during second ten. This is a
        // separate branch from departing at ten, with the same inventory.
        if (n + served === 20 || second === 12) continue;
        const key = [
          n + served,
          step.ready,
          reserve - used,
          start,
          ...step.brewing,
        ].join("/");
        const existing = next.get(key);
        if (existing) existing.paths += paths;
        else
          next.set(key, {
            n: n + served,
            q: step.ready,
            reserve: reserve - used,
            freeze: start,
            prep: step.brewing,
            paths,
          });
      }
    states = [...next.values()];
  }
  assert.equal(states.length, 0);
  context.diagnostic(
    count +
      " distinct states, " +
      transitions +
      " transitions, " +
      finished +
      " complete setting sequences",
  );
});

test("every legal live switch keeps the current handoff intact", () => {
  const game = station();
  for (const from of configurations)
    for (const to of configurations) {
      game.configure(from);
      const current = game.observe().step;
      // Return tokens first, then buy the requested upgrades.
      for (const enabled of [false, true])
        for (let i = 0; i < 6; i++) {
          const bit = 1 << i;
          if ((from ^ to) & bit && Boolean(to & bit) === enabled)
            game.toggle(i);
        }
      assert.deepEqual(game.observe().step, current);
      game.advance();
      const { t, n, q, reserve, settings } = game.status();
      assert.equal(t, 1);
      assert.equal(n, current.give);
      assert.equal(q, current.ready);
      assert.equal(reserve, 12 - current.poured);
      assert.equal(
        settings,
        Array.from({ length: 6 }, (_, i) => Boolean(to & (1 << i))).join(),
      );
      const next = game.observe().step;
      assert.equal(next.frozen, Boolean(to & 8 && !(from & 8)));
      assert.equal(next.before, current.ready);
      if (!(to & 4)) assert.equal(next.poured, 0);
      if ((to & 3) !== 3) assert.equal(next.cups[1], 0);
    }
});

test("reduced motion uses the same orders without moving cups", () => {
  const game = station(true);
  for (const mask of configurations) {
    game.configure(mask);
    const before = game.observe();
    assert.equal(before.art, "");
    game.advance();
    assert.equal(game.status().n, before.step.give);
  }
});

test("a rejected last-second upgrade cannot change a pending departure", () => {
  const game = station();
  game.configure(32);
  for (let i = 0; i < 9; i++) game.advance();
  game.toggle(5);
  game.toggle(1);
  game.toggle(5);
  assert.equal(game.status().pending, null);
  for (let i = 1; i <= 10; i++) game.runFrame(i * 100);
  assert.equal(game.status().running, false);
  assert.equal(game.status().t, 10);
});

test("Day 30 opens directly before its tile unlocks and ships real code excerpts", async () => {
  const { releaseSchedule } = await import("../hub/calendar.js");
  const { walkthroughData } = await import("../scripts/code-walkthroughs.mjs");
  const days = JSON.parse(
    readFileSync(new URL("../hub/days.json", import.meta.url)),
  );
  let now = Date.parse("2026-12-30T00:00:00-07:00") - 1;
  const schedule = releaseSchedule(days, false, () => now);
  for (const path of [
    "",
    "app.js",
    "style.css",
    "frame.css",
    "code.js",
    "code.css",
    "code.json",
    "social-preview-v1.jpg",
  ])
    assert.ok(schedule.allows("/day/30/" + path));
  assert.equal(schedule.snapshot().calendar[29].href, null);
  now++;
  assert.equal(schedule.snapshot().calendar[29].href, "/day/30/");
  const { sections } = await walkthroughData(30);
  assert.equal(sections.length, 5);
  for (const section of sections)
    assert.ok(section.code && section.why && section.summary);
});
