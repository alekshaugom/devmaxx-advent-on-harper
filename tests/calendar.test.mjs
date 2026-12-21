import test from "node:test";
import assert from "node:assert/strict";
import { calendarDays } from "../hub/calendar.js";
const days = [
  { day: 1, status: "published", example: "day-01-url-shortener" },
  { day: 3, status: "planned", example: "day-03-caching" },
  { day: 4, status: "planned" },
];
test("public calendar excludes draft routes and internal source directories", () => {
  const result = calendarDays(days, false, Date.UTC(2026, 11, 2));
  assert.equal(result[0].href, "/day/1/");
  assert.equal(result[1].href, null);
  assert.equal(result[1].preview, undefined);
  assert.ok(result.every((day) => !("example" in day)));
});
test("local calendar exposes only included drafts without marking them published", () => {
  const result = calendarDays(days, true, Date.UTC(2026, 11, 2));
  assert.deepEqual(result[1], {
    day: 3,
    status: "planned",
    preview: true,
    href: "/day/3/",
  });
  assert.equal(result[2].href, null);
  assert.equal(result[2].preview, undefined);
  assert.equal(days[1].status, "planned");
});

import { releaseSchedule, releaseTime, includedDay } from "../hub/calendar.js";
import { installSecurity } from "../hub/security.js";

test("every December build opens at Denver midnight and remains available into January", () => {
  for (let day = 1; day <= 31; day++) {
    const at = Date.parse(
      `2026-12-${String(day).padStart(2, "0")}T00:00:00-07:00`,
    );
    assert.equal(releaseTime(day), at);
    for (const status of ["scheduled", "published"]) {
      const entries = [{ day, example: "demo", status }];
      assert.equal(calendarDays(entries, false, at - 1)[0].href, null);
      assert.equal(calendarDays(entries, false, at)[0].href, `/day/${day}/`);
      assert.equal(
        calendarDays(entries, false, Date.UTC(2027, 0, 1))[0].status,
        "published",
      );
      assert.equal(calendarDays(entries, true, at - 1)[0].preview, true);
    }
  }
});

test("server clock gates pages, assets, writes and the calendar together without restarting", async () => {
  const entries = [
    { day: 22, status: "scheduled", example: "day-22-drive" },
    { day: 23, status: "planned", example: "day-23-draft" },
    { day: 24, status: "planned" },
  ];
  let now = releaseTime(22) - 1;
  const schedule = releaseSchedule(entries, false, () => now);
  let handler;
  installSecurity(
    {
      http(fn) {
        handler = fn;
      },
    },
    undefined,
    schedule,
  );
  const call = (pathname, method = "GET") =>
    handler({ pathname, method, ip: "clock", headers: new Headers() }, () => ({
      status: 200,
    }));
  const before = await call("/days.json");
  assert.equal(before.headers["Cache-Control"], "no-store");
  assert.equal(before.headers["X-Advent-Refresh-Ms"], "1");
  assert.equal(JSON.parse(before.body)[0].href, null);
  for (const path of [
    "/day/22",
    "/day/22/",
    "/day/22/index.html",
    "/day/22/app.js",
    "/day/22/api/sync",
    "/day/022/",
    "/day/%32%32/",
    "//day/22",
    "/day/1/../22/",
    "/DAY/22/",
  ]) {
    const response = await call(path, path.includes("/api/") ? "POST" : "GET");
    assert.equal(response.status, 404, path);
    assert.equal(response.headers["Cache-Control"], "no-store");
  }
  assert.equal((await call("/status")).status, 200);
  assert.equal((await call("/aB3k9Xq")).status, 200);
  now++;
  assert.equal((await call("/day/22/")).status, 200);
  assert.equal((await call("/day/22/app.js")).status, 200);
  assert.equal(schedule.allows("/day/22/api/sync"), true);
  assert.equal(JSON.parse((await call("/days.json")).body)[0].href, "/day/22/");
  now = Date.UTC(2027, 0, 1);
  assert.equal((await call("/day/23/")).status, 404);
  assert.equal(includedDay(entries[1]), false);
  const preview = releaseSchedule(entries, true, () => 0);
  assert.ok(preview.allows("/day/23/"));
  assert.ok(!preview.allows("/day/24/"));
});

test("a future websocket gets the same time gate as the document editor", () => {
  let upgrade,
    now = releaseTime(18) - 1;
  const schedule = releaseSchedule(
    [{ day: 18, status: "scheduled" }],
    false,
    () => now,
  );
  installSecurity(
    {
      http() {},
      upgrade(fn) {
        upgrade = fn;
      },
    },
    undefined,
    schedule,
  );
  const tryUpgrade = () => {
    let open = false;
    upgrade(
      {
        pathname: "/day/18/api/live",
        headers: new Headers({ origin: "http://localhost:10426" }),
      },
      { end() {} },
      null,
      () => {
        open = true;
      },
    );
    return open;
  };
  assert.equal(tryUpgrade(), false);
  now++;
  assert.equal(tryUpgrade(), true);
});
