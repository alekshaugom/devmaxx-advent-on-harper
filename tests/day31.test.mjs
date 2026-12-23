import test from "node:test";
import assert from "node:assert/strict";
import {
  stops,
  estimate,
  replay,
  end,
  routeState,
} from "../examples/day-31-midnight/web/time.js";
import { initial, update } from "../examples/day-31-midnight/lib/sky.js";
import { walkthroughData } from "../scripts/code-walkthroughs.mjs";
test("Every crossing is a distinct civil midnight, including quarter hours", () => {
  assert.equal(stops.length, 37);
  for (const [i, s] of stops.entries()) {
    assert.ok(!i || s.at > stops[i - 1].at);
    assert.equal(
      new Intl.DateTimeFormat("sv-SE", {
        timeZone: s.zone,
        dateStyle: "short",
        timeStyle: "medium",
      }).format(s.at),
      "2027-01-01 00:00:00",
      s.zone,
    );
  }
  assert.ok(replay(0) < stops[0].at);
  assert.equal(replay(60000), end);
  assert.equal(replay(60001), end);
});
test("Monotonic offset favors the best RTT and ignores wall clock skew", () => {
  assert.equal(
    estimate([
      { server: 1010, rtt: 20, received: 20 },
      { server: 1500, rtt: 600, received: 700 },
    ]),
    1000,
  );
});
test("Launch retries, pacing, privacy and expiry", () => {
  const room = initial(),
    q = { viewer: "a".repeat(32), launch: "b".repeat(32) };
  assert.throws(() => update(room, { ...q, extra: true }, 0), RangeError);
  assert.equal(update(room, q, 0).total, 1);
  assert.equal(update(room, q, 1000).total, 1);
  const other = { ...q, launch: "c".repeat(32) };
  assert.throws(() => update(room, other, 1999), RangeError);
  assert.equal(update(room, other, 2000).total, 2);
  assert.deepEqual(update(room, { viewer: q.viewer }, 3600).flashes, [
    { seq: 2, at: 2000 },
  ]);
  assert.equal(update(room, { viewer: q.viewer }, 32000).flashes.length, 0);
  assert.equal(room.recent.length, 0);
});
test("Launch log stays bounded under bursts", () => {
  const room = initial();
  for (let i = 0; i < 10000; i++) {
    const q = { viewer: String(i).padStart(32, "0"), launch: "f".repeat(32) };
    if (i < 150) update(room, q, 0);
    else assert.throws(() => update(room, q, 0), /full/);
  }
  assert.equal(room.total, 150);
  assert.equal(room.recent.length, 150);
});
test("Day 31 walkthrough extracts deployed source", async () =>
  assert.equal((await walkthroughData(31)).sections.length, 4));

import land from "../examples/day-31-midnight/web/land.js";
import {
  cities,
  localPlace,
  midnight,
  pointPlace,
} from "../examples/day-31-midnight/web/places.js";
import { unproject } from "../examples/day-31-midnight/web/globe.js";
test("Antimeridian clipping keeps the Greenland Sea clear and Siberia filled", () => {
  for (const lat of [66, 67, 68, 69]) {
    const row = land[lat + 90];
    assert.ok(!row.some((x) => x >= -100 && x <= -20));
    assert.ok(row.filter((x) => x >= 1000 && x <= 1200).length >= 7);
  }
});
test("City picker and map use civil midnight, including summer time and fractional offsets", () => {
  assert.ok(cities.length > 480);
  assert.equal(new Set(cities.map((c) => c.name)).size, cities.length);
  for (const city of cities)
    assert.ok(
      stops.some((s) => s.at === city.at),
      city.name,
    );
  assert.equal(pointPlace(35.68, 139.69).at, Date.parse("2026-12-31T15:00Z"));
  assert.equal(pointPlace(-33.87, 151.21).at, Date.parse("2026-12-31T13:00Z"));
  assert.equal(midnight("Asia/Kathmandu"), Date.parse("2026-12-31T18:15Z"));
  assert.equal(localPlace().at, new Date(2027, 0, 1).getTime());
  assert.equal(
    localPlace("Asia/Calcutta", midnight("Asia/Kolkata")).name,
    "Kolkata",
  );
});
test("Globe click accounts for pitch, wraparound and the horizon", () => {
  assert.equal(unproject(1, 1, 0, 0), null);
  const [lat, lon] = unproject(0, 0, 255, 40);
  assert.ok(Math.abs(lat - 40) < 1e-6);
  assert.equal(lon, -105);
  assert.ok(Math.abs(unproject(0.5, 0, 170, 0)[1] + 160) < 1e-6);
});

import { bandFor } from "../examples/day-31-midnight/web/bands.js";
test("Gold regions cover every named marker and all 37 replay offsets", () => {
  for (const stop of stops)
    assert.ok(bandFor(stop.at)?.edges.length, stop.name);
  for (const city of cities) {
    const region = bandFor(city.at);
    assert.ok(
      region.strips.some(
        ([s, n, w, e]) =>
          city.lat >= s && city.lat < n && city.lon >= w && city.lon < e,
      ),
      city.name,
    );
  }
});
test("The offset overlay groups simultaneous regions and splits across a civil boundary", () => {
  const mountain = bandFor(midnight("America/Denver"));
  assert.equal(mountain, bandFor(midnight("America/Phoenix")));
  const contains = (lat, lon, band = mountain) =>
    band.strips.some(
      ([s, n, w, e]) => lat >= s && lat < n && lon >= w && lon < e,
    );
  // Alberta and Denver differ at New Year in newer IANA data.
  const alberta = bandFor(midnight("America/Edmonton"));
  assert.ok(contains(51.05, -114.07, alberta));
  assert.equal(contains(51.05, -114.07), alberta === mountain);
  assert.ok(contains(39.74, -104.99));
  assert.ok(contains(33.45, -112.07));
  assert.ok(!contains(36.17, -115.14));
  assert.ok(!contains(41.88, -87.63));
  assert.notEqual(
    bandFor(midnight("Asia/Kathmandu")),
    bandFor(midnight("Asia/Kolkata")),
  );
  for (const stop of stops)
    for (const [lat, lon, a, b] of bandFor(stop.at).edges) {
      assert.ok(Math.abs(lat - a) + Math.abs(lon - b) <= 0.25);
    }
});

import { launchPoint } from "../examples/day-31-midnight/web/bands.js";
test("Each midnight stays highlighted for the celebration, then advances through the final six", () => {
  for (const [i, stop] of stops.entries()) {
    for (const replaying of [false, true]) {
      const before = routeState(stop.at - 1, replaying);
      assert.equal(before.current, i);
      assert.equal(before.count, i);
      const at = routeState(stop.at, replaying);
      assert.equal(at.current, i);
      assert.equal(at.celebrating, true);
      assert.equal(at.count, i + 1);
      const later = routeState(
        stop.at + (replaying ? 30 * 60000 : 4000),
        replaying,
      );
      if (!replaying) {
        assert.equal(later.current, Math.min(i + 1, 36));
        assert.equal(later.celebrating, false);
      }
      assert.ok(
        later.current >= later.first &&
          later.current < later.first + 6 &&
          later.first <= 31,
      );
    }
  }
});
test("Manual, shared and scheduled firework origins stay inside the highlighted midnight region", () => {
  for (const city of cities) {
    const band = bandFor(city.at);
    for (let slot = 0; slot < 9; slot++) {
      const [lat, lon] = launchPoint(city, slot);
      assert.ok(
        band.strips.some(
          ([s, n, w, e]) => lat > s && lat < n && lon > w && lon < e,
        ),
        city.name,
      );
    }
  }
  const denver = cities.find((c) => c.name === "Denver");
  assert.ok(
    new Set([0, 1, 2, 3].map((slot) => launchPoint(denver, slot)[0])).size ===
      4,
  );
});

test("Midnight serves direct links and its share card before the calendar opens", async () => {
  const { releaseSchedule } = await import("../hub/calendar.js");
  const { readFile } = await import("node:fs/promises");
  const days = JSON.parse(
    await readFile(new URL("../hub/days.json", import.meta.url), "utf8"),
  );
  const opens = Date.parse("2026-12-31T00:00:00-07:00");
  let now = opens - 1;
  const schedule = releaseSchedule(days, false, () => now);
  for (const path of [
    "",
    "social-preview-v1.jpg",
    "api/room",
    "api/events/live",
    "app.js",
  ])
    assert.equal(schedule.allows("/day/31/" + path), true);
  const before = schedule.snapshot().calendar[30];
  assert.equal(before.status, "planned");
  assert.equal(before.href, null);
  assert.equal(before.opensAt, opens);
  now = opens;
  assert.equal(schedule.snapshot().calendar[30].href, "/day/31/");
});
