import test from "node:test";
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import {
  CATALOG,
  newWallet,
  stockFor,
  apply,
  audit,
  inputFor,
  dateKey,
} from "../examples/day-15-christmas-market/lib/domain.js";
import {
  enroll,
  change,
} from "../examples/day-15-christmas-market/lib/store.js";
const now = Date.parse("2030-12-15T12:00:00Z");
const key = (n) => `command-key-${String(n).padStart(6, "0")}`;
const buy = (n, product = "gingerbread") => ({
  action: "buy",
  key: key(n),
  product,
});
function storage() {
  const data = new Map(),
    tails = new Map(),
    context = new AsyncLocalStorage();
  let failSave;
  const transaction = async (_, fn) =>
    context.run({ writes: new Map(), release: [] }, async () => {
      const tx = context.getStore();
      try {
        const out = await fn();
        for (const [id, row] of tx.writes) data.set(id, row);
        return out;
      } finally {
        for (const release of tx.release.reverse()) release();
      }
    });
  const table = (name) => ({
    async get(id) {
      return structuredClone(data.get(name + ":" + id));
    },
    async lock(id, options) {
      assert.notEqual(options.scope, "node");
      const tx = context.getStore(),
        full = name + ":" + id,
        previous = tails.get(full) || Promise.resolve();
      let release;
      const tail = new Promise((r) => (release = r));
      tails.set(full, tail);
      await previous;
      tx.release.push(() => {
        release();
        if (tails.get(full) === tail) tails.delete(full);
      });
      const row = structuredClone(data.get(full) || { id });
      return Object.assign(row, {
        update(patch) {
          Object.assign(row, patch);
        },
        async save() {
          if (full === failSave) throw Error("Injected disk error");
          const { update, save, ...values } = row;
          tx.writes.set(full, structuredClone(values));
        },
      });
    },
  });
  return {
    transaction,
    Wallet: table("wallet"),
    Stock: table("stock"),
    Registry: table("registry"),
    data,
    setFailure: (id) => (failSave = id),
  };
}
const wallet = (s, id = "a") => JSON.parse(s.data.get("wallet:" + id).payload);
test("Day 15 concurrent enrollment grants exactly 100 bucks once", async () => {
  const s = storage();
  await Promise.all(Array.from({ length: 20 }, () => enroll(s, "a", now)));
  assert.equal(wallet(s).balance, 10000);
  assert.equal(wallet(s).ledger.length, 1);
  assert.equal(s.data.get("registry:wallets").count, 1);
});
test("Day 15 identical retries charge once; key reuse with changed input is rejected", async () => {
  const s = storage();
  await enroll(s, "a", now);
  const results = await Promise.all(
    Array.from({ length: 20 }, () => change(s, "a", buy(1), now)),
  );
  assert.equal(results.filter((r) => !r.replayed).length, 1);
  assert.equal(wallet(s).balance, 8800);
  assert.equal(wallet(s).orders.length, 1);
  await assert.rejects(() => change(s, "a", buy(1, "mittens"), now), {
    statusCode: 409,
  });
  assert.equal(wallet(s).balance, 8800);
});
test("Day 15 independent simultaneous purchases cannot overdraw", async () => {
  const s = storage();
  await enroll(s, "a", now);
  await Promise.all(
    Array.from({ length: 20 }, (_, i) => change(s, "a", buy(i), now)),
  );
  assert.equal(wallet(s).orders.length, 8);
  assert.equal(wallet(s).balance, 400);
  assert.ok(audit(wallet(s)).walletMatches);
});
test("Day 15 different wallets racing for the last gift have one winner", async () => {
  const s = storage();
  await Promise.all(["a", "b"].map((id) => enroll(s, id, now)));
  const results = await Promise.all(
    ["a", "b"].map((id) => change(s, id, buy(1, "sleigh"), now)),
  );
  assert.equal(results.filter((r) => r.outcome === "purchased").length, 1);
  assert.equal(JSON.parse(s.data.get("stock:sleigh").payload).available, 0);
  assert.equal(wallet(s, "a").balance + wallet(s, "b").balance, 12500);
});
test("Day 15 repeated fresh refund keys restore money and stock once", async () => {
  const s = storage();
  await enroll(s, "a", now);
  await change(s, "a", buy(1), now);
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      change(s, "a", { action: "refund", key: key(i + 2), order: key(1) }, now),
    ),
  );
  assert.equal(results.filter((r) => r.outcome === "refunded").length, 1);
  assert.equal(wallet(s).balance, 10000);
  assert.equal(wallet(s).ledger.length, 3);
  assert.equal(
    JSON.parse(s.data.get("stock:gingerbread").payload).available,
    60,
  );
});
test("Day 15 stock save failure rolls back wallet, receipt, and journal", async () => {
  const s = storage();
  await enroll(s, "a", now);
  s.setFailure("stock:gingerbread");
  await assert.rejects(() => change(s, "a", buy(1), now), /Injected/);
  assert.equal(wallet(s).balance, 10000);
  assert.equal(wallet(s).commands.length, 0);
  assert.equal(wallet(s).ledger.length, 1);
  assert.equal(s.data.has("stock:gingerbread"), false);
  s.setFailure(null);
  assert.equal((await change(s, "a", buy(1), now)).outcome, "purchased");
});
test("Day 15 refunds are owner-bound and concurrent buy/refund preserves the ledger", async () => {
  const s = storage();
  await Promise.all(["a", "b"].map((id) => enroll(s, id, now)));
  await change(s, "a", buy(1), now);
  await assert.rejects(
    () => change(s, "b", { action: "refund", key: key(2), order: key(1) }, now),
    { statusCode: 404 },
  );
  await Promise.all([
    change(s, "a", buy(3), now),
    change(s, "a", { action: "refund", key: key(4), order: key(1) }, now),
  ]);
  assert.equal(wallet(s).balance, 8800);
  assert.deepEqual(audit(wallet(s)), {
    balanced: true,
    walletMatches: true,
    giftsMatch: true,
    walletTotal: 8800,
    entries: 4,
  });
});
test("Day 15 daily stock rolls once; old returns join today without refilling wallet grants", () => {
  const p = CATALOG[0],
    w = newWallet(now);
  const stock = stockFor(p, null, now);
  apply(w, stock, buy(1), p, now);
  assert.equal(stock.available, 59);
  const tomorrow = now + 86400000;
  const next = stockFor(p, stock, tomorrow);
  assert.equal(next.available, 60);
  apply(w, next, { action: "refund", key: key(2), order: key(1) }, p, tomorrow);
  assert.equal(next.available, 61);
  assert.equal(w.balance, 10000);
  assert.equal(w.ledger.filter((j) => j.kind === "welcome").length, 1);
  assert.equal(stockFor(p, next, tomorrow).available, 61);
  assert.equal(next.day, dateKey(tomorrow));
});
test("Day 15 rejected purchase receipts replay even when later funds are available", () => {
  const w = newWallet(now),
    p = CATALOG[4],
    s = stockFor(p, null, now);
  apply(w, s, buy(1, p.id), p, now);
  assert.equal(apply(w, s, buy(2, p.id), p, now).outcome, "insufficient");
  apply(w, s, { action: "refund", key: key(3), order: key(1) }, p, now);
  assert.equal(apply(w, s, buy(2, p.id), p, now).outcome, "insufficient");
  assert.equal(w.balance, 10000);
});
test("Day 15 refuses malformed requests and preserves refund access at the command limit", () => {
  for (const value of [
    null,
    {},
    { action: "buy", key: key(1), product: "fake" },
    { action: "refund", key: "short", order: key(1) },
  ])
    assert.throws(() => inputFor(value));
  const w = newWallet(now),
    p = CATALOG[0],
    s = stockFor(p, null, now);
  apply(w, s, buy(1), p, now);
  for (let n = 2; n <= 120; n++) apply(w, s, buy(n), p, now);
  assert.throws(() => apply(w, s, buy(121), p, now), { statusCode: 429 });
  assert.equal(
    apply(w, s, { action: "refund", key: key(122), order: key(1) }, p, now)
      .outcome,
    "refunded",
  );
  assert.ok(audit(w).giftsMatch);
});
