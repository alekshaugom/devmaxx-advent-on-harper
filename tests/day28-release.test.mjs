import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { releaseSchedule, releaseTime } from "../hub/calendar.js";
import { classify, hop } from "../examples/day-20-pulse/lib/model.js";
import { tools } from "../examples/day-28-commons/lib/mcp.js";

test("Commons opens directly before its tile unlocks at Denver midnight", async () => {
  const days = JSON.parse(
    await readFile(new URL("../hub/days.json", import.meta.url), "utf8"),
  );
  let now = releaseTime(28) - 1;
  const schedule = releaseSchedule(days, false, () => now);
  for (const tail of ["", "social-preview-v1.jpg", "api/town", "mcp"])
    assert.ok(schedule.allows("/day/28/" + tail));
  assert.equal(schedule.snapshot().calendar[27].href, null);
  now++;
  assert.equal(schedule.snapshot().calendar[27].href, "/day/28/");
});
test("Pulse distinguishes village and MCP actions and ignores polling", () => {
  const town = "/day/28/api/town",
    mcp = "/day/28/mcp";
  for (const action of [
    "commit",
    "preview",
    "cancel",
    "pair",
    "revoke",
    "replay",
  ])
    assert.equal(classify(town, "POST", action)[0], 28);
  for (const tool of tools)
    assert.equal(classify(mcp, "POST", tool.name)[0], 28);
  assert.equal(classify(town, "POST", "state"), undefined);
  assert.equal(classify(mcp, "POST", "unknown"), undefined);
  assert.deepEqual(hop("west", "central"), { peer: "central" });
});
