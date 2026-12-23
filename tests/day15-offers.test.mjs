import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { wishProgress } from "../examples/day-15-christmas-market/web/offers.js";
import { walkthroughData } from "../scripts/code-walkthroughs.mjs";

test("A wish uses spendable cents, with whole qualifying actions and no negative gaps", () => {
  const w = wishProgress(3200, 5500);
  assert.equal(w.points, 2300);
  assert.equal(w.actions, 12);
  assert.equal(w.gap, 2300);
  assert.equal(wishProgress(5499, 5500).actions, 1);
  assert.equal(wishProgress(5300, 5500).actions, 1);
  assert.deepEqual(wishProgress(10000, 5500), {
    points: 0,
    actions: 0,
    gap: 0,
    percent: 100,
  });
});
test("Day 15 shows personal activity before offers and the shared walkthrough after all account tools", async () => {
  const html = await readFile(
    new URL(
      "../examples/day-15-christmas-market/web/index.html",
      import.meta.url,
    ),
    "utf8",
  );
  let prev = -1;
  for (const token of [
    'class="site-header"',
    'class="bank-header"',
    'id="balance"',
    'id="recent-rows"',
    'id="explore"',
    'id="books"',
    'id="sack"',
    'id="mischief"',
    'data-code-walkthrough="15"',
  ]) {
    const i = html.indexOf(token);
    assert.ok(i > prev, token);
    prev = i;
  }
  for (const day of [19, 27, 23, 26, 28, 29])
    assert.ok(html.includes('href="/day/' + day + '/"'));
  for (const view of ["personal", "banking", "stock", "owned", "operator"])
    assert.ok(html.includes('id="' + view + '-tab"'));
  const { sections } = await walkthroughData(15);
  assert.match(
    sections.find((s) => s.id === "statement").code,
    /function movements/,
  );
  assert.match(
    sections.find((s) => s.id === "privacy").code,
    /function publicMovement/,
  );
});
