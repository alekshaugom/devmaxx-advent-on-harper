import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  newWallet,
  audit,
} from "../examples/day-15-christmas-market/lib/domain.js";
import { redeem } from "../examples/day-15-christmas-market/lib/commerce.js";
import { view, change, rooms } from "../examples/day-26-lodge/lib/lodge.js";
const now = Date.UTC(2026, 11, 26),
  today = now / 86400000;
const hold = () => ({
  action: "hold",
  room: 102,
  start: today,
  end: today + 3,
  guests: 2,
  guestName: "Snow Guest",
  arrival: "Evening",
  key: randomUUID(),
});
test("Day 26 overlap, adjacent arrivals, privacy and expired leases", () => {
  const h = {},
    a = hold(),
    b = hold(),
    w = newWallet(now);
  assert.equal(rooms.length, 61);
  change(h, "a", w, a, now);
  assert.throws(
    () => change(h, "b", w, { ...b, start: today + 2, end: today + 4 }, now),
    /unavailable/,
  );
  change(h, "b", w, { ...b, start: today + 3, end: today + 4 }, now);
  assert.equal(view(structuredClone(h), "a", w, now).stays[0].key, a.key);
  assert.equal(view(structuredClone(h), "b", w, now).stays[0].key, undefined);
  assert.throws(
    () => change(h, "a", w, { ...a, action: "pay" }, now + 300000),
    /expired/,
  );
  assert.equal(w.balance, 10000);
});
test("Day 26 shared game winnings, hotel payment and reversal balance", async () => {
  let w = newWallet(now);
  const row = {
    payload: JSON.stringify(w),
    update({ payload }) {
      w = JSON.parse(payload);
    },
    async save() {},
  };
  await redeem(
    { transaction: (_, f) => f(), Wallet: { lock: () => row } },
    "a",
    { get: () => ({ payload: "10000" }) },
  );
  assert.equal(w.balance, 20000);
  const h = {},
    a = hold();
  for (const action of ["hold", "pay", "cancel"]) {
    change(h, "a", w, { ...a, action }, now);
    assert.equal(w.balance, action === "pay" ? 15500 : 20000);
    assert.ok(
      audit(w).walletMatches && audit(w).giftsMatch && audit(w).balanced,
    );
    assert.throws(() => change(h, "b", w, { ...a, action: "cancel" }, now));
  }
});
test("Day 26 duplicate payment and checkout turnover", () => {
  const h = {},
    w = newWallet(now),
    a = hold();
  for (const action of ["hold", "pay", "arrive", "leave"])
    change(h, "a", w, { ...a, action }, now);
  assert.throws(() => change(h, "a", w, { ...a, action: "pay" }, now));
  assert.equal(w.balance, 5500);
  assert.throws(() => change(h, "b", w, hold(), now));
  change(h, "b", w, { action: "clean", room: 102 }, now);
  change(h, "b", w, hold(), now);
});
import {
  checkout,
  history,
} from "../examples/day-15-christmas-market/lib/commerce.js";
import { change as refundGift } from "../examples/day-15-christmas-market/lib/store.js";
test("Days 15, 19, 23, 24 and 26 reconcile mixed charges and independent refunds", async () => {
  const records = new Map([["me", JSON.stringify(newWallet(now))]]);
  const table = {
    async lock(k) {
      return {
        payload: records.get(k),
        update(v) {
          this.payload = v.payload;
        },
        async save() {
          records.set(k, this.payload);
        },
      };
    },
  };
  const store = { Wallet: table, Stock: table, transaction: (_, fn) => fn() };
  const wallet = () => JSON.parse(records.get("me"));
  const earnings = { get: () => ({ payload: "10000" }) };
  await redeem(store, "me", earnings);
  const h = {},
    a = hold();
  function book(action) {
    const w = wallet();
    change(h, "me", w, { ...a, action }, now);
    records.set("me", JSON.stringify(w));
  }
  book("hold");
  book("pay");
  const cart = {
    key: randomUUID(),
    items: ["gingerbread"],
    route: "Denver",
    wrap: false,
  };
  const receipt = await checkout(store, "me", cart);
  await checkout(store, "me", cart);
  await redeem(store, "me", earnings);
  assert.equal(wallet().balance, 14300);
  assert.equal(history(wallet(), now).length, 1);
  assert.equal(history(wallet(), now)[0].total, 1200);
  assert.throws(() => book("pay"));
  await refundGift(store, "me", {
    action: "refund",
    order: receipt.lines[0].order,
    key: randomUUID(),
  });
  assert.equal(wallet().balance, 15500);
  assert.equal(history(wallet(), now)[0].cancelled, true);
  book("cancel");
  assert.throws(() => book("cancel"));
  assert.equal(wallet().balance, 20000);
  const proof = audit(wallet());
  assert.ok(proof.balanced && proof.walletMatches && proof.giftsMatch);
});
test("Insufficient funds leave all nights unpaid", () => {
  const h = {},
    w = newWallet(now),
    a = { ...hold(), room: 405 };
  change(h, "me", w, a, now);
  assert.throws(
    () => change(h, "me", w, { ...a, action: "pay" }, now),
    /Insufficient/,
  );
  assert.equal(w.balance, 10000);
  assert.equal(h.stays[0].status, "Held");
  assert.equal(h.revenue, 0);
});

test("Five-minute checkout expires at the boundary without a debit", () => {
  const a = hold(),
    h = {},
    w = newWallet(now);
  change(h, "a", w, a, now);
  assert.equal(view(h, "b", w, now + 299999).stays[0].status, "Held");
  assert.equal(view(h, "b", w, now + 300000).stays.length, 0);
  change(h, "b", w, hold(), now + 300000);
  assert.equal(w.balance, 10000);
});
test("Guest information stays private and dates use the booking zone across DST", () => {
  const t = Date.UTC(2026, 2, 8, 4),
    start = Date.UTC(2026, 2, 7) / 86400000;
  const h = {},
    w = newWallet(t),
    a = { ...hold(), timeZone: "America/New_York", start, end: start + 2 };
  assert.throws(
    () => change(h, "a", w, { ...a, timeZone: "invalid" }, t),
    /zone/,
  );
  change(h, "a", w, a, t);
  assert.throws(
    () => change(h, "a", w, { ...a, action: "pay", guestName: " " }, t),
    /name/,
  );
  change(h, "a", w, { ...a, action: "pay" }, t + 299999);
  assert.equal(view(h, "a", w, t + 300000).stays[0].guestName, a.guestName);
  assert.equal(view(h, "b", w, t + 300000).stays[0].guestName, undefined);
  change(h, "a", w, { action: "arrive", key: a.key }, t + 300000);
  const end = Date.UTC(2026, 2, 9, 4);
  assert.equal(view(h, "b", w, end - 1).stays.length, 1);
  assert.equal(view(h, "b", w, end).dirty[102], end + 90000);
});

test("Shared calendar stays within the target range and leaves week-long gaps", () => {
  const w = newWallet(now);
  for (let d = 0; d < 365; d += 5) {
    const t = now + d * 86400000 + d * 10000;
    const a = view({}, "a", w, t),
      b = view({}, "b", w, t);
    assert.deepEqual(a.simulated, b.simulated);
    const rows = Object.values(a.simulated.nights);
    assert.equal(rows.length, 61);
    for (let i = 0; i < 69; i++) {
      const booked = rows.filter((row) => row[i] !== "-").length;
      assert.ok(booked >= 19 && booked <= 42);
      if (i <= 62)
        assert.ok(rows.some((row) => row.slice(i, i + 7) === "-------"));
    }
    assert.equal(a.revenue, 0);
    assert.equal(a.events[0].simulated, true);
  }
  assert.equal(w.balance, 10000);
});
test("A real checkout wins priority over the next simulated arrival", () => {
  const h = {},
    w = newWallet(now);
  const t = now - 15000,
    room = 112;
  const a = { ...hold(), room, start: today - 1, end: today };
  const before = structuredClone(w);
  change(h, "a", w, a, t);
  const other = view(h, "b", w, now + 51000);
  assert.equal(other.stays[0].status, "Held");
  assert.equal(other.simulated.nights[room][0], "-");
  const after = view(h, "b", w, t + 300000);
  assert.equal(after.stays.length, 0);
  assert.equal(after.simulated.nights[room][0], "-");
  assert.equal(after.dirty[room], undefined);
  assert.deepEqual(w, before);
});
test("Simulated check-in, cleaning, and early turnover share the real inventory lock", () => {
  const h = {},
    w = newWallet(now),
    room = 112;
  const state = (t) => view(h, "b", w, now + t);
  const code = (t) => state(t).simulated.nights[room][1];
  assert.equal(code(0), "R");
  assert.equal(code(50000), "O");
  assert.throws(
    () => change(h, "a", w, { ...hold(), room }, now + 50000),
    /unavailable/,
  );
  assert.equal(state(260000).dirty[room], now + 350000);
  const auto = view(structuredClone(h), "c", w, now + 350000);
  assert.equal(auto.dirty[room], undefined);
  change(h, "a", w, { action: "clean", room }, now + 270000);
  assert.equal(state(270000).dirty[room], undefined);
  change(h, "b", w, { ...hold(), room, end: today + 1 }, now + 271000);
  assert.equal(state(480000).stays[0].status, "Held");
  assert.equal(code(480000), "-");
  assert.equal(w.balance, 10000);
  assert.equal(h.revenue, 0);
});
test("Simulated nights block overlapping multi-night stays even if arrival is open", () => {
  const w = newWallet(now),
    h = {};
  const first = view(h, "a", w, now);
  const room = rooms.find(
    (r) =>
      r.rate === 1500 &&
      /^-+[OR]/.test(first.simulated.nights[r.number].slice(1, 8)) &&
      !first.dirty[r.number],
  ).number;
  assert.throws(
    () => change(h, "a", w, { ...hold(), room, end: today + 7 }, now),
    /unavailable/,
  );
  change(h, "a", w, { ...hold(), room, end: today + 1 }, now);
  assert.equal(h.stays.length, 1);
});

test("Desk preserves charges, blocks other wallets and validates all remaining nights", () => {
  const h = {},
    w = newWallet(now),
    a = hold();
  for (const action of ["hold", "pay", "arrive"])
    change(h, "a", w, { ...a, action }, now);
  const initial = view(h, "a", w, now);
  const available = rooms.filter(
    (r) =>
      r.number !== a.room &&
      initial.simulated.nights[r.number].slice(1, 4) === "---" &&
      !initial.dirty[r.number],
  );
  const destination = available.find((r) => r.rate !== 1500).number;
  const move = { ...a, action: "move", destination };
  const conflict = rooms.find((r) =>
    /^-([OR]|-[OR])/.test(initial.simulated.nights[r.number].slice(1, 4)),
  );
  assert.throws(
    () => change(h, "a", w, { ...move, destination: conflict.number }, now),
    /unavailable/,
  );
  assert.throws(() => change(h, "b", w, move, now), /another guest/);
  assert.throws(
    () => change(h, "b", w, { ...move, action: "evict" }, now),
    /another guest/,
  );
  change(h, "a", w, move, now);
  const state = view(h, "a", w, now);
  assert.equal(state.stays[0].room, destination);
  assert.equal(state.stays[0].rate, 1500);
  assert.equal(state.stays[0].total, 4500);
  assert.equal(state.dirty[a.room], now + 90000);
  change(h, "a", w, { ...a, room: destination, action: "evict" }, now);
  assert.equal(h.stays.length, 0);
  assert.equal(h.dirty[destination], now + 90000);
  assert.equal(w.balance, 5500);
  assert.equal(h.revenue, 4500);
});
test("A desk relocation keeps one projected stay across browsers and rejects stale actions", () => {
  const h = {},
    w = newWallet(now),
    state = view(h, "a", w, now);
  const source = rooms.find(
    (r) => r.capacity === 2 && state.simulated.nights[r.number][1] === "O",
  );
  const row = state.simulated.nights[source.number];
  const start = state.simulated.first + (row[0] === "-" ? 1 : 0),
    end = state.simulated.first + row.indexOf("-", 1);
  const seed = source.number * 71 + start;
  const destination = rooms.find(
    (r) =>
      !state.dirty[r.number] &&
      !/[OR]/.test(
        state.simulated.nights[r.number].slice(1, end - state.simulated.first),
      ),
  ).number;
  const move = {
    room: source.number,
    action: "move",
    reference: seed + "-" + end,
    start: today,
    destination,
  };
  change(h, "a", w, move, now);
  assert.throws(() => change(h, "a", w, move, now));
  const other = view(h, "b", w, now);
  assert.equal(other.stays[0].seed, seed);
  assert.equal(other.stays[0].room, destination);
  assert.equal(other.simulated.nights[source.number][1], "-");
  change(
    h,
    "b",
    w,
    {
      action: "evict",
      room: destination,
      start: today,
      reference: other.stays[0].reference,
    },
    now,
  );
  assert.equal(h.stays.length, 0);
  assert.equal(h.revenue, 0);
  assert.equal(
    view(h, "a", w, now + 91000).simulated.nights[source.number][1],
    "-",
  );
});

import { readFileSync } from "node:fs";
import { releaseSchedule } from "../hub/calendar.js";
test("Day 26 accepts direct visits and opens its homepage tile at Denver midnight", () => {
  const days = JSON.parse(readFileSync(new URL("../hub/days.json", import.meta.url)));
  const at = Date.parse("2026-12-26T00:00:00-07:00");
  let clock = at - 1;
  const schedule = releaseSchedule(days, false, () => clock);
  for (const path of ["", "social-preview-v1.jpg", "app.js", "api/lodge", "code.json"])
    assert.ok(schedule.allows("/day/26/" + path));
  const tile = schedule.snapshot().calendar[25];
  assert.equal(tile.href, null);
  assert.equal(tile.status, "planned");
  assert.equal(tile.opensAt, at);
  assert.equal(schedule.snapshot().refreshAfter, 1);
  clock++;
  assert.equal(schedule.snapshot().calendar[25].href, "/day/26/");
  assert.equal(schedule.snapshot().calendar[26].href, null);
});
