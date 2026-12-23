import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  available,
  command,
  advance,
  snapshot,
  book,
  listings,
} from "../examples/day-29-exchange/lib/market.js";
const now = Date.UTC(2026, 11, 29, 8);
function setup() {
  const m = initial(now);
  m.orders = [];
  for (const id of ["a", "b", "c", "d"])
    command(m, id, { action: "view" }, now);
  for (const u of Object.values(m.users)) {
    u.cash = 125000;
    u.shares.SNTA = 3;
  }
  return m;
}
const place = (m, id, side, qty, price, version = m.users[id].version) =>
  command(
    m,
    id,
    { action: "place", symbol: "SNTA", side, qty, price, version, day: m.day },
    now,
  );
const cancel = (m, id, order) =>
  command(
    m,
    id,
    { action: "cancel", order, version: m.users[id].version, day: m.day },
    now,
  );
test("best price then arrival, multiple fills, remaining sell hold", () => {
  const m = setup();
  place(m, "a", "sell", 3, 1100);
  place(m, "b", "sell", 3, 1100);
  place(m, "c", "sell", 2, 1000);
  const r = place(m, "d", "buy", 7, 1200);
  assert.deepEqual(
    r.fills.map((t) => [t.price, t.qty]),
    [
      [1000, 2],
      [1100, 3],
      [1100, 2],
    ],
  );
  assert.equal(m.users.d.cash, 117500);
  assert.equal(m.users.b.shares.SNTA, 1);
  assert.equal(available(m, "b").shares.SNTA, 0);
  assert.throws(() => cancel(m, "c", m.orders[0].id));
  cancel(m, "b", m.orders[0].id);
  assert.equal(available(m, "b").shares.SNTA, 1);
});
test("buy hold, better bid, retry, ownership and stale request protections", () => {
  const m = setup();
  const r = place(m, "a", "buy", 2, 4500);
  assert.deepEqual(place(m, "a", "buy", 2, 4500, 0), r);
  assert.throws(() => place(m, "a", "buy", 3, 4500, 0));
  assert.equal(available(m, "a").cash, 116000);
  assert.throws(() => place(m, "a", "buy", 12, 10000));
  assert.throws(() => place(m, "a", "sell", 1, 4400));
  place(m, "b", "buy", 1, 4600);
  const sale = place(m, "c", "sell", 2, 4400);
  assert.deepEqual(
    sale.fills.map((t) => t.price),
    [4600, 4500],
  );
  cancel(m, "a", r.id);
  assert.equal(available(m, "a").cash, 120500);
  assert.throws(() => place(m, "a", "buy", 2, 4500, 0));
  assert.throws(() => cancel(m, "a", r.id));
});
test("only one buyer takes the last share, replay survives serialization", () => {
  const m = setup();
  place(m, "a", "sell", 1, 3100);
  const r = place(m, "b", "buy", 1, 3100);
  assert.equal(place(m, "c", "buy", 1, 3100).remaining, 1);
  assert.deepEqual(
    place(JSON.parse(JSON.stringify(m)), "b", "buy", 1, 3100, 0),
    r,
  );
  assert.equal(m.users.a.shares.SNTA, 2);
  for (const n of [0, -1, 1.5, 101, NaN, "1"])
    assert.throws(() => place(m, "d", "buy", n, 100));
  assert.throws(() => place(m, "d", "sell", 4, 3500));
});
test("elf market conserves balances, hides keys and keeps books uncrossed", () => {
  const m = initial(now);
  const id = "private-credential";
  command(m, id, { action: "view" }, now);
  m.users[id].cash = 125000;
  const totals = () =>
    Object.values(m.users).reduce(
      (v, u) => [
        v[0] + u.cash,
        ...listings.map(([s], i) => v[i + 1] + u.shares[s]),
      ],
      Array(7).fill(0),
    );
  const start = totals();
  place(m, id, "buy", 20, 5000);
  assert.equal(book(m, "SNTA", "sell").length, 0);
  advance(
    m,
    now + 86400000,
    append(seed, ["2026-12-23", ...seed.at(-1).slice(1)]),
  );
  assert.deepEqual(totals(), start);
  for (const [s] of listings) {
    assert.ok(book(m, s, "buy")[0].price < book(m, s, "sell")[0].price);
    assert.ok(m.tape[s].length <= 8);
  }
  assert.ok(!JSON.stringify(snapshot(m, id)).includes(id));
});
test("crossing your own order rejects before any other trade, and stale market sessions reject tickets", () => {
  const m = setup();
  place(m, "a", "sell", 1, 4000);
  place(m, "b", "sell", 1, 4100);
  const before = structuredClone(m);
  assert.throws(() => place(m, "b", "buy", 2, 4200));
  assert.deepEqual(before, m);
  assert.throws(() =>
    command(
      m,
      "b",
      { action: "cancel", version: 1, day: m.day - 1, order: m.orders[1].id },
      now,
    ),
  );
});

import { seed } from "../examples/day-29-exchange/lib/seed.js";
import { settle } from "../examples/day-29-exchange/lib/settle.js";
import {
  parseCloses,
  sources,
  append,
  prices,
} from "../examples/day-29-exchange/lib/prices.js";
import {
  newWallet,
  audit,
} from "../examples/day-15-christmas-market/lib/domain.js";
function table() {
  const data = new Map();
  return {
    data,
    get: (k) => data.get(k),
    writes: 0,
    lock(k) {
      const self = this;
      return {
        ...data.get(k),
        update(v) {
          Object.assign(this, v);
        },
        save() {
          self.writes++;
          data.set(k, { payload: this.payload });
        },
      };
    },
  };
}
function fixture() {
  const Wallet = table(),
    Exchange = table();
  for (const owner of ["alice", "bob"])
    Wallet.data.set(owner, { payload: JSON.stringify(newWallet(now)) });
  const wallet = (id) => JSON.parse(Wallet.get(id).payload);
  const call = (id, fields = {}, rows = seed) =>
    settle(
      { transaction: (_, fn) => fn(), Wallet, Exchange, audit },
      id,
      {
        action: "view",
        day: Math.floor(now / 86400000),
        version: 0,
        ...fields,
      },
      rows,
      now,
    );
  return { call, wallet, Exchange, Wallet };
}
test("bank holds prevent reuse, fill credits seller, cancellation releases only unfilled cash", async () => {
  const { call, wallet, Exchange } = fixture();
  const alice = await call("alice");
  assert.equal(alice.shares.SNTA, 0);
  assert.equal(alice.free.cash, 10000);
  const buy = {
    action: "place",
    symbol: "SNTA",
    side: "buy",
    qty: 1,
    price: 4253,
  };
  const filled = await call("alice", buy);
  assert.equal(wallet("alice").balance, 5747);
  assert.deepEqual((await call("alice", buy)).receipt, filled.receipt);
  const bid = { ...buy, price: 4250, qty: 2 };
  const waiting = await call("bob", bid);
  assert.equal(wallet("bob").balance, 1500);
  await assert.rejects(call("bob", { ...buy, version: 1 }), /Insufficient/);
  await call("alice", { ...buy, side: "sell", price: 4250, version: 1 });
  assert.equal(wallet("alice").balance, 9997);
  assert.equal(wallet("bob").balance, 1500);
  const cancel = { action: "cancel", order: waiting.receipt.id, version: 1 };
  const done = await call("bob", cancel);
  await call("bob", cancel);
  assert.equal(wallet("bob").balance, 5750);
  assert.equal(done.shares.SNTA, 1);
  assert.equal(done.average.SNTA, 4250);
  assert.equal(done.history[0].price, 4250);
  assert.equal((await call("bob")).history.length, 1);
  assert.deepEqual(
    JSON.parse(Exchange.get("bank-v1").payload).users.bob.history,
    [],
  );
  assert.ok(!Exchange.get("bank-v1").payload.includes("receipt"));
  assert.equal(
    wallet("bob").ledger.filter((j) => j.kind === "exchange").length,
    1,
  );
  for (const id of ["alice", "bob"]) {
    const a = audit(wallet(id));
    assert.ok(a.walletMatches && a.giftsMatch && a.balanced);
  }
  const writes = Exchange.writes;
  assert.deepEqual(await call("bob", { rev: done.rev }), { unchanged: true });
  assert.equal(Exchange.writes, writes);
});
test("a new close can fill a held bid while the owner is away without a daily reset", async () => {
  const { call, wallet } = fixture();
  await call("alice", {
    action: "place",
    symbol: "SNTA",
    side: "buy",
    qty: 1,
    price: 4200,
  });
  const next = append(seed, ["2026-12-23", 19000, ...seed.at(-1).slice(2)]);
  await call("bob", {}, next);
  const view = await call("alice", {}, next);
  assert.equal(view.shares.SNTA, 1);
  assert.equal(view.open.length, 0);
  assert.equal(wallet("alice").balance, 5800);
});
test("TWSE date validation, one fetch per interval, 31 rows max and stale fallback", async () => {
  const raw = sources.map(([Code]) => ({
    Code,
    Date: "1151223",
    ClosingPrice: "123.45",
  }));
  assert.throws(() => parseCloses(raw.slice(1), now));
  assert.throws(() =>
    parseCloses([...raw.slice(0, 5), { ...raw[5], Date: "1151224" }], now),
  );
  const store = table(),
    tx = (_, f) => f();
  let requests = 0;
  const fetcher = async () => {
    requests++;
    return { ok: true, json: async () => raw };
  };
  const data = await prices(store, tx, now, fetcher);
  assert.equal(data.length, 31);
  assert.deepEqual(data.at(-1), [
    "2026-12-23",
    12345,
    12345,
    12345,
    12345,
    12345,
    12345,
  ]);
  await prices(store, tx, now, fetcher);
  assert.equal(requests, 1);
  assert.deepEqual(
    await prices(store, tx, now + 86400000, async () => ({ ok: false })),
    data,
  );
});
test("portfolio uses the most recent trade until a newer reference close arrives", () => {
  const m = setup();
  place(m, "a", "sell", 1, 4249);
  place(m, "b", "buy", 1, 4249);
  place(m, "c", "sell", 1, 4253);
  place(m, "d", "buy", 1, 4253);
  const portfolio = snapshot(m, "b");
  assert.equal(portfolio.stocks[0].mark, 4253);
  assert.equal(portfolio.stocks[0].price, 4250);
  assert.equal(portfolio.stocks[0].markAt, now);
  assert.equal(portfolio.value, 4 * 4253);
  const next = append(seed, ["2026-12-23", 19000, ...seed.at(-1).slice(2)]);
  advance(m, now + 10000, next);
  const refreshed = snapshot(m, "b", null, next).stocks[0];
  assert.equal(refreshed.markAt, null);
  assert.equal(refreshed.mark, refreshed.price);
});

test("Day 29 opens directly, then joins the calendar at Denver midnight", async () => {
  const { readFile } = await import("node:fs/promises");
  const { calendarDays, releaseSchedule } = await import("../hub/calendar.js");
  const days = JSON.parse(
    await readFile(new URL("../hub/days.json", import.meta.url)),
  );
  const opens = Date.UTC(2026, 11, 29, 7);
  const early = releaseSchedule(days, false, () => opens - 1);
  assert.equal(early.allows("/day/29/"), true);
  assert.equal(early.allows("/day/29/social-preview-v1.jpg"), true);
  assert.equal(early.snapshot().calendar[28].href, null);
  assert.equal(calendarDays(days, false, opens)[28].href, "/day/29/");
  const dir = new URL("../examples/day-29-exchange/web/", import.meta.url);
  const html = await readFile(new URL("index.html", dir), "utf8");
  const image = await readFile(new URL("social-preview-v1.jpg", dir));
  assert.ok(image.length <= 200000);
  assert.equal(image.readUInt16BE(), 0xffd8);
  for (const tag of ["og:image", "twitter:image"])
    assert.ok(
      html.includes(
        `"${tag}" content="https://2026.devmaxx-advent.harperfabric.com/day/29/social-preview-v1.jpg"`,
      ),
    );
});

test("Only Central owns the Fabric book and West relays only the wallet cookie", async () => {
  const { routeMarket } =
    await import("../examples/day-29-exchange/lib/routing.js");
  const { primary, secondary } = await import("../shared/session-owner.js");
  const cookie = "christmas_wallet=" + "a".repeat(48);
  const headers = new Headers({
    cookie: "unrelated=abc; " + cookie + "; extra=private",
  });
  const q = { action: "view" };
  assert.equal(await routeMarket(primary, headers, q), null);
  assert.equal(await routeMarket("advent-local", headers, q), null);
  let calls = 0;
  const relay = async (url, options) => {
    calls++;
    assert.equal(url, "https://" + primary + "/day/29/api/market");
    assert.equal(options.headers.cookie, cookie);
    assert.equal(options.headers.origin, "https://" + primary);
    assert.equal(options.redirect, "error");
    assert.deepEqual(JSON.parse(options.body), q);
    return Response.json({ unchanged: true });
  };
  const result = await routeMarket(secondary, headers, q, relay);
  assert.equal(result.headers["x-pulse-peer"], primary);
  assert.equal(result.data.unchanged, true);
  await assert.rejects(routeMarket("unknown", headers, q, relay));
  headers.set("x-advent-relay", "1");
  await assert.rejects(routeMarket(secondary, headers, q, relay));
  assert.equal(calls, 1);
});

test("An unavailable daily refresh lock keeps the cached price series", async () => {
  const store = table();
  store.lock = (_, options) => {
    assert.equal(options.scope, "node");
    throw Error("busy");
  };
  const data = await prices(
    store,
    (_, f) => f(),
    Date.now(),
    () => assert.fail("no claim"),
  );
  assert.deepEqual(data, seed);
});

test("multi-level fills, sell reservations and partial sales keep a private weighted cost", async () => {
  const { call, Exchange } = fixture();
  const { bankPositions } =
    await import("../examples/day-29-exchange/lib/market.js");
  const purchase = {
    action: "place",
    symbol: "ELF",
    side: "buy",
    qty: 3,
    price: 1688,
  };
  const owned = await call("alice", purchase);
  assert.deepEqual(
    owned.receipt.fills.map((t) => t.qty),
    [1, 2],
  );
  assert.equal(owned.shares.ELF, 3);
  assert.equal(owned.free.shares.ELF, 3);
  assert.equal(owned.average.ELF, (1683 + 1688 * 2) / 3);
  assert.deepEqual((await call("alice", purchase)).average, owned.average);
  const writes = Exchange.writes;
  assert.deepEqual(await call("bob", { portfolioOnly: true }), {
    holdings: [],
  });
  assert.equal(Exchange.writes, writes);
  const bank = bankPositions(await call("alice", { portfolioOnly: true }));
  assert.deepEqual(Object.keys(bank).sort(), ["holdings", "rev"]);
  assert.equal(bank.holdings.length, 1);
  assert.equal(bank.holdings[0].owned, 3);
  assert.equal(bank.holdings[0].average, owned.average.ELF);
  const waiting = await call("alice", {
    ...purchase,
    side: "sell",
    price: 1800,
    qty: 2,
    version: 1,
  });
  assert.equal(waiting.shares.ELF, 3);
  assert.equal(waiting.free.shares.ELF, 1);
  await call("alice", {
    action: "cancel",
    order: waiting.receipt.id,
    version: 2,
  });
  const sold = await call("alice", {
    ...purchase,
    side: "sell",
    price: 1600,
    qty: 2,
    version: 3,
  });
  assert.equal(sold.shares.ELF, 1);
  assert.deepEqual(sold.average, owned.average);
  assert.deepEqual((await call("alice")).average, owned.average);
  const flat = await call("alice", {
    ...purchase,
    side: "sell",
    price: 1600,
    qty: 1,
    version: 4,
  });
  assert.deepEqual(flat.average, {});
  assert.deepEqual(bankPositions(flat).holdings, []);
});
test("manual limit fills only one share and cost includes only purchased shares", async () => {
  const { call } = fixture();
  const result = await call("alice", {
    action: "place",
    side: "buy",
    symbol: "SNTA",
    price: 4253,
    qty: 2,
  });
  assert.equal(result.shares.SNTA, 1);
  assert.equal(result.open[0].qty, 1);
  assert.equal(result.average.SNTA, 4253);
});
test("legacy costs require a complete position and survive history rotation", async () => {
  const { averageCosts } =
    await import("../examples/day-29-exchange/lib/basis.js");
  const buy = { symbol: "ELF", side: "buy", qty: 2, price: 1700 };
  assert.deepEqual(averageCosts({ ELF: 2 }, { history: [buy] }), { ELF: 1700 });
  assert.deepEqual(averageCosts({ ELF: 4 }, { history: [buy] }), { ELF: null });
  const prior = { average: { ELF: null }, history: [] };
  assert.deepEqual(
    averageCosts({ ELF: 2 }, prior, [{ ...buy, side: "sell", qty: 4 }, buy]),
    { ELF: 1700 },
  );
  assert.deepEqual(
    averageCosts({ ELF: 22 }, { average: { ELF: 1800 } }, Array(10).fill(buy)),
    { ELF: (3600 + 34000) / 22 },
  );
});
