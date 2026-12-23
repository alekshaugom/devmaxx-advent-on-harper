import test from "node:test";
import assert from "node:assert/strict";
import { change, snapshot } from "../examples/day-19-chimney-drop/lib/board.js";
import {
  origin,
  roof,
  levels,
} from "../examples/day-19-chimney-drop/lib/game.js";
import {
  newWallet,
  audit,
} from "../examples/day-15-christmas-market/lib/domain.js";
import {
  checkout,
  redeem,
  history,
} from "../examples/day-15-christmas-market/lib/commerce.js";
import { change as refund } from "../examples/day-15-christmas-market/lib/store.js";
import { randomUUID } from "node:crypto";
function fixture() {
  let records = { me: JSON.stringify(newWallet(0)) },
    tail = Promise.resolve();
  const table = {
    async lock(k) {
      return {
        payload: records[k],
        update(v) {
          this.payload = v.payload;
        },
        async save() {
          records[k] = this.payload;
        },
      };
    },
  };
  return {
    wallet: () => JSON.parse(records.me),
    store: {
      Wallet: table,
      Stock: table,
      transaction(_, fn) {
        const task = tail.then(fn);
        tail = task.catch(() => {});
        return task;
      },
    },
  };
}
test("Chimney Drop pays the final score once per run, including equal scores", async () => {
  const b = { active: [], bests: [] },
    payouts = [],
    { wallet, store } = fixture();
  const { x, fall } = roof(0, 1, 0),
    hit = Math.round((x - origin) / levels[0].speed - fall);
  for (const start of [0, 3000]) {
    change(b, { action: "start", level: 0, name: "Fox" }, "a", start, 1, "me");
    const input = {
      action: "finish",
      score: 999999,
      start,
      seq: 0,
      drops: [hit],
      elapsed: 1800,
    };
    change(b, input, "a", start + 2000, 1, "other", payouts);
    assert.throws(() =>
      change(b, input, "a", start + 2100, 1, "other", payouts),
    );
  }
  assert.deepEqual(payouts, [
    { wallet: "me", cents: 150 },
    { wallet: "me", cents: 150 },
  ]);
  assert(!JSON.stringify(snapshot(b, 6000)).includes('"wallet"'));
  for (const total of [150, 300, 300, 150])
    await redeem(store, "me", {
      get: async () => ({ payload: String(total) }),
    });
  assert.equal(wallet().balance, 10300);
  assert.equal(wallet().ledger.find((j) => j.kind === "game").lastCredit, 150);
  assert(audit(wallet()).walletMatches);
  assert(audit(wallet()).giftsMatch);
});
const cart = () => ({
  key: randomUUID(),
  items: ["gingerbread", "mittens"],
  wrap: true,
  route: "Denver",
});
test("Atomic bag, concurrent retry, tracking and Day 15 refunds", async () => {
  const { wallet, store } = fixture(),
    order = cart();
  const [a, b] = await Promise.all([
    checkout(store, "me", order),
    checkout(store, "me", order),
  ]);
  assert.equal(a.number, b.number);
  assert.equal(wallet().balance, 7000);
  assert.equal(history(wallet(), a.at)[0].stage, 0);
  assert.equal(history(wallet(), a.at + 120000)[0].stage, 4);
  await assert.rejects(checkout(store, "me", { ...order, route: "Austin" }));
  for (const line of a.lines)
    await refund(store, "me", {
      key: randomUUID(),
      action: "refund",
      order: line.order,
    });
  assert.equal(wallet().balance, 10000);
  assert(history(wallet(), Date.now())[0].cancelled);
});
test("No partial payment on sold-out or unaffordable carts", async () => {
  const { wallet, store } = fixture();
  await assert.rejects(
    checkout(store, "me", { ...cart(), items: ["sleigh", "sleigh"] }),
  );
  await assert.rejects(
    checkout(store, "me", { ...cart(), items: ["train", "train"] }),
  );
  assert.equal(wallet().balance, 10000);
  assert.equal(wallet().orders.length, 0);
  await checkout(store, "me", { ...cart(), items: ["sleigh"] });
  await redeem(store, "me", { get: async () => ({ payload: "10000" }) });
  await assert.rejects(
    checkout(store, "me", { ...cart(), items: ["gingerbread", "sleigh"] }),
  );
  assert.equal(wallet().balance, 12500);
  assert.equal(wallet().orders.length, 1);
});

import { readFileSync } from "node:fs";
import { releaseSchedule, releaseTime } from "../hub/calendar.js";
test("one non-preview deployment opens all commerce pages, assets and APIs without releasing other days", () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../hub/days.json", import.meta.url), "utf8"),
  );
  const selected = [15, 19, 23, 24];
  assert.deepEqual(
    manifest.filter((d) => d.releaseOnDeploy).map((d) => d.day),
    selected,
  );
  const entries = structuredClone(manifest);
  entries[25] = { day: 26, status: "planned", example: "day-26-test" };
  entries[24] = { day: 25, status: "scheduled", example: "day-25-test" };
  for (const now of [
    releaseTime(22),
    releaseTime(23),
    releaseTime(24),
    releaseTime(25),
    Date.UTC(2027, 0, 1),
  ]) {
    const schedule = releaseSchedule(entries, false, () => now);
    const { calendar } = schedule.snapshot();
    for (const n of selected) {
      assert.equal(calendar[n - 1].href, "/day/" + n + "/");
      assert.equal(calendar[n - 1].status, "published");
      assert.equal(calendar[n - 1].preview, undefined);
      assert.equal(calendar[n - 1].opensAt, undefined);
      assert(schedule.allows("/day/" + n + "/"));
      assert(schedule.allows("/day/" + n + "/app.js"));
    }
    for (const path of [
      "15/api/join",
      "19/api/play",
      "23/api/checkout",
      "24/api/parcels",
    ])
      assert(schedule.allows("/day/" + path));
    assert.equal(schedule.allows("/day/25/"), now >= releaseTime(25));
    assert.equal(schedule.allows("/day/26/"), false);
  }
});
