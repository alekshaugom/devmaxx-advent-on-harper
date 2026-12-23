import { test } from "node:test";
import assert from "node:assert/strict";
import { recordings } from "../examples/day-25-blackbox/lib/recorder.js";
import { cases, simulate } from "../examples/day-25-blackbox/web/cases.js";
import { draw } from "../examples/day-25-blackbox/web/map.js";
const archive = recordings();
test("six accessible map stations and stable recordings", () => {
  const config = { mode: "standby", signal: "pulse" };
  assert.equal(
    (
      draw(0, simulate(0, config, archive[0][0].orders)[0], config).match(
        /data-site=/g,
      ) || []
    ).length,
    6,
  );
  assert.deepEqual(archive, recordings());
});
for (const [k, [original, fixed]] of archive.entries())
  test(cases[k].title, () => {
    assert.ok(cases[k].fix[cases[k].best]);
    assert.ok(cases[k].cause[cases[k].answer]);
    for (const run of [original, fixed]) {
      assert.equal(run.orders.length, 750);
      assert.equal(new Set(run.orders.map((o) => o.id)).size, 750);
      for (const o of run.orders)
        assert.ok(
          o.lost
            ? o.ready === null && o.sent === undefined
            : o.sent >= o.ready && o.ready >= o.start,
        );
      for (const f of run.frames) {
        assert.equal(
          f.failed + f.shipped + f.queue,
          Math.min(f.t + 1, 75) * 10,
        );
        assert.equal(f.shipped, run.orders.filter((o) => o.sent <= f.t).length);
        assert.ok(f.held <= f.queue);
      }
    }
    assert.deepEqual(original.frames.slice(0, 15), fixed.frames.slice(0, 15));
    assert.equal(original.frames.at(-1).failed, [135, 0, 0][k]);
    assert.equal(original.frames.at(-1).late, [0, 564, 340][k]);
    assert.equal(fixed.frames.at(-1).shipped, 750);
    assert.equal(fixed.frames.at(-1).late, 0);
  });
import { requestClass } from "../hub/security.js";
test("replay traffic uses read and static limits", () => {
  for (const [path, group] of [
    ["app.js", "static"],
    ["api/recordings", "read"],
  ])
    assert.equal(
      requestClass({ method: "GET", pathname: "/day/25/" + path }),
      group,
    );
});
import { readRecordings } from "../examples/day-25-blackbox/web/cases.js";
test("browser and startup read all three cases from the Harper envelope and direct preview", () => {
  const response = JSON.parse(JSON.stringify({ data: archive }));
  assert.deepEqual(readRecordings(response), archive);
  assert.equal(readRecordings(archive), archive);
  for (const input of [
    null,
    {},
    { data: archive.slice(1) },
    { data: archive.map(([run]) => [run]) },
  ])
    assert.throws(() => readRecordings(input), /Incomplete/);
});
const lab = (i, c) => simulate(i, c, archive[i][0].orders);
test("Payment monitoring diverts after the first failed batch", () => {
  for (const mode of ["standby", "both", "single"]) {
    for (const signal of ["pulse", "purchases"]) {
      const frames = lab(0, { mode, signal });
      assert.equal(
        frames[90].failed,
        mode === "single"
          ? 135
          : mode === "both"
            ? signal === "pulse"
              ? 90
              : 2
            : signal === "pulse"
              ? 135
              : 3,
      );
      for (const f of frames)
        assert.equal(f.paid + f.failed, Math.min(75, f.t + 1) * 10);
    }
  }
});
test("Closed lanes have no flow and the backlog outlasts the outage", () => {
  for (const rate of [6, 10, 14, 18]) {
    const frames = lab(1, { rate, floor: 0, limit: 10 });
    assert.equal(frames[59].queue, 45 * (rate - 4));
    assert.ok(frames[60].queue > 0);
    assert.equal(
      frames[90].queue,
      Math.max(0, 45 * (rate - 4) - 15 * (20 - rate) - 16 * 20),
    );
    for (const f of frames)
      assert.equal(f.completed + f.queue, Math.min(75, f.t + 1) * rate);
    assert.equal(lab(1, { rate, floor: 5, limit: 10 })[90].peak, 0);
    assert.equal(lab(1, { rate, floor: 0, limit: 1 })[90].peak, 0);
  }
});
test("One physical toy across two regions", () => {
  for (const [policy, sales, blocked, conflict] of [
    ["local", 2, 0, 1],
    ["quorum", 0, 2, 0],
    ["owner", 1, 1, 0],
  ]) {
    const frames = lab(2, { policy });
    assert.equal(frames[24].stock.Central, 1);
    assert.equal(frames[60].sales.length, sales);
    assert.equal(frames[60].blocked, blocked);
    assert.equal(frames[60].conflict, conflict);
    assert.equal(frames[60].stock.West, frames[60].stock.Central);
  }
});
test("At 16s a healthy heartbeat leaves standby idle, purchase checks redirect, and active-active splits", () => {
  for (const [mode, signal, primary, backup, errors] of [
    ["standby", "pulse", 7, 0, 3],
    ["standby", "purchases", 0, 10, 0],
    ["both", "pulse", 3, 5, 2],
    ["both", "purchases", 0, 10, 0],
    ["single", "pulse", 7, 0, 3],
  ]) {
    const frames = lab(0, { mode, signal });
    const f = frames[16];
    assert.deepEqual(
      [f.primary, f.backup, f.errors],
      [primary, backup, errors],
    );
    assert.equal(f.health.successRate, mode === "both" ? 0.6 : 0.7);
    assert.equal(frames[60].backup, mode === "both" ? 5 : 0);
  }
});
test("A heartbeat catches a complete outage after one sample but misses a partial failure", () => {
  for (const mode of ["single", "standby", "both"])
    for (const signal of ["pulse", "purchases"])
      for (const fault of ["partial", "offline"]) {
        const f = lab(0, { mode, signal, fault });
        const switchable =
          mode !== "single" && (signal === "purchases" || fault === "offline");
        const seen = new Set();
        for (const frame of f) {
          for (const o of frame.trace) {
            assert.ok(!seen.has(o.id));
            seen.add(o.id);
            assert.ok(!o.lost || o.path === "primary");
          }
          assert.equal(frame.paid + frame.failed, seen.size);
        }
        assert.equal(seen.size, 750);
        assert.equal(f[15].trace[0].id, 2650);
        assert.equal(f[15].trace[0].lost, true);
        assert.equal(f[16].trace[0].id, 2660);
        assert.equal(f[16].backup, switchable ? 10 : mode === "both" ? 5 : 0);
        assert.equal(f[90].failed, f[15].errors * (switchable ? 1 : 45));
        assert.equal(f[60].errors, 0);
      }
});
test("Manual isolation clears sync work without retrying failed payments", () => {
  const config = {
    mode: "standby",
    signal: "pulse",
    fault: "partial",
    isolateAt: 35,
  };
  const a = lab(0, config),
    b = lab(0, { ...config, signal: "purchases" });
  assert.equal(a[14].pending, 0);
  assert.equal(a[15].errors, 3);
  assert.equal(a[34].pending, 40);
  assert.equal(a[35].pending, 38);
  assert.equal(a[35].backup, 10);
  assert.equal(a[54].pending, 0);
  assert.equal(a[59].backup, 10);
  assert.equal(a[60].primary, 10);
  assert.deepEqual([a[90].failed, b[90].failed], [60, 3]);
  assert.deepEqual([a[90].peakPending, b[90].peakPending], [40, 2]);
  assert.equal(b[16].pending, 0);
  for (const run of [a, b])
    for (const f of run)
      assert.equal(f.paid + f.failed, Math.min(750, (f.t + 1) * 10));
  assert.match(draw(0, a[34], config), /Primary switch, 3 dropped/);
  assert.match(draw(0, a[35], config), /Primary switch, Isolated/);
  assert.match(draw(0, a[35], config), /38 sync messages/);
});

import { readFileSync } from "node:fs";
import { releaseSchedule, releaseTime } from "../hub/calendar.js";

test("Day 25 direct links work before the calendar opens at Denver midnight", () => {
  const days = JSON.parse(readFileSync(new URL("../hub/days.json", import.meta.url)));
  let now = releaseTime(25) - 1;
  const release = releaseSchedule(days, false, () => now);
  const paths = ["", "api/recordings", "social-preview-v1.png", "scale.js"];
  assert.equal(release.snapshot().calendar[24].href, null);
  assert.equal(release.snapshot().calendar[24].opensAt, releaseTime(25));
  assert.equal(release.snapshot().refreshAfter, 1);
  assert.equal(release.snapshot().calendar[24].directAccess, undefined);
  assert.equal(release.snapshot().calendar[24].preview, undefined);
  assert.equal(release.snapshot().calendar[25].href, null);
  assert.equal(release.allows("/day/26/"), true);
  for (const path of paths) assert.equal(release.allows("/day/25/" + path), true);
  now++;
  assert.equal(release.snapshot().calendar[24].href, "/day/25/");
  for (const path of paths) assert.equal(release.allows("/day/25/" + path), true);
});
