import test from "node:test";
import assert from "node:assert/strict";
import {
  newWallet,
  audit,
} from "../examples/day-15-christmas-market/lib/domain.js";
import {
  movements,
  trackedWallet,
  operatorRows,
} from "../examples/day-15-christmas-market/lib/statement.js";
import { postCash } from "../examples/day-29-exchange/lib/settle.js";

test("One bank statement reconciles purchases, holds, settlement and credits", async () => {
  const w = newWallet(1);
  const events = [];
  let saved;
  const wallets = trackedWallet(
    {
      lock: () => ({
        payload: saved,
        update({ payload }) {
          saved = payload;
        },
        save() {},
      }),
    },
    { put: (id, row) => events.push(row) },
  );
  async function save() {
    const row = await wallets.lock("private");
    row.update({ payload: JSON.stringify(w) });
    await row.save();
    Object.assign(w, JSON.parse(saved));
  }
  await save();
  postCash(
    w,
    -3000,
    4,
    audit,
    [{ side: "buy", qty: 1, price: 1500, symbol: "ELF" }],
    "ELF",
  );
  await save();
  postCash(w, 0, 5, audit, [
    { side: "buy", qty: 1, price: 1500, symbol: "ELF", held: true },
  ]);
  await save();
  postCash(w, 1580, 6, audit, [
    { side: "sell", qty: 1, price: 1580, symbol: "ELF" },
  ]);
  await save();
  await save();
  assert.deepEqual(
    w.statement.map((r) => r.delta),
    [1580, 0, -1500, -1500, 10000],
  );
  assert.equal(
    w.statement.reduce((n, r) => n + r.delta, 0),
    w.balance,
  );
  const rows = await operatorRows({ search: () => events.reverse() });
  assert.deepEqual(rows.map(r => r.delta), w.statement.map(r => r.delta));
  assert.equal(rows[0].label, "Stock sale");
  assert.ok(!JSON.stringify(rows).includes("private"));
  assert.ok(
    rows.every(
      (r) => Object.keys(r).sort().join(",") === "account,at,delta,label",
    ),
  );
});
test("Unexplained balance changes abort the statement write", () => {
  const w = newWallet(1);
  assert.throws(() => movements(w, { ...w, balance: 2 }), /reconcile/);
});

test("public movements are capped, newest first, and exclude private fields and free text", async () => {
  const now = Date.now();
  const payload = JSON.stringify(Array.from({ length: 110 }, (_, i) => ({
    at: now - 110 + i, delta: i, label: "private name", wallet: "private wallet",
    account: i === 109 ? "village" : "private account", order: "private order"
  })));
  const rows = await operatorRows({ search(options) {
    assert.equal(options.limit, 100);
    assert.equal(options.conditions[0].value, now - 86400000);
    assert.equal(options.sort.descending, true);
    return [{ payload }];
  } }, now);
  assert.equal(rows.length, 100);
  assert.equal(rows[0].label, "North Pole Live");
  assert.equal(rows[0].delta, 109);
  assert.equal(rows.at(-1).delta, 10);
  assert.equal(rows[1].account, "bank");
  assert.ok(!JSON.stringify(rows).includes("private"));
});
