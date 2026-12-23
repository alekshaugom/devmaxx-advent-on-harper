import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { releaseSchedule } from "../hub/calendar.js";

test("Bank and Chimney Drop offer Commons before its calendar tile opens", async () => {
  const read = (path) =>
    readFile(new URL("../" + path, import.meta.url), "utf8");
  const schedule = releaseSchedule(
    JSON.parse(await read("hub/days.json")),
    false,
    () => Date.UTC(2026, 11, 23),
  );
  assert.equal(schedule.snapshot().calendar[27].href, null);
  assert.ok(schedule.allows("/day/28/"));
  for (const [day, selector] of [
    ["15-christmas-market", "shelf"],
    ["19-chimney-drop", "places"],
  ]) {
    const page = await read("examples/day-" + day + "/web/index.html");
    const spend = page.split('class="' + selector + '"')[1].split("</section>")[0];
    const link = spend.match(/<a [^>]*href="\/day\/28\/".*?<\/a>/s)?.[0];
    assert.match(link, /North Pole Commons/);
    assert.doesNotMatch(link.split(">")[0], /\bhidden\b/);
  }
});
