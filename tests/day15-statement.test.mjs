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
  assert.deepEqual(rows, w.statement);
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
