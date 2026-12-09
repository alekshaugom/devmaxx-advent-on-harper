import test from "node:test";
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import {
  changeSeats,
  expireSeat,
} from "../examples/day-09-front-row/lib/store.js";
import { SEATS } from "../examples/day-09-front-row/lib/domain.js";

// Transactional adapter with controlled locks/failures. Production integration
// separately exercises the same orchestration against actual Harper records.
function storage() {
  const data = new Map(
    SEATS.map((id) => [id, { id, payload: null, revision: 1 }]),
  );
  const context = new AsyncLocalStorage(),
    tails = new Map();
  let failSave;
  const transaction = async (_, fn) =>
    context.run({ writes: new Map(), release: [] }, async () => {
      const tx = context.getStore();
      try {
        const value = await fn();
        for (const [id, row] of tx.writes) data.set(id, row);
        return value;
      } finally {
        for (const release of tx.release.reverse()) release();
      }
    });
  async function lock(kind, id) {
    const tx = context.getStore(),
      key = kind + id,
      previous = tails.get(key) || Promise.resolve();
    let release;
    const tail = new Promise((r) => (release = r));
    tails.set(key, tail);
    await previous;
    tx.release.push(() => {
      release();
      if (tails.get(key) === tail) tails.delete(key);
    });
    const row = structuredClone(data.get(id) || { id });
    return Object.assign(row, {
      update(patch) {
        Object.assign(row, patch);
      },
      async save() {
        if (id === failSave) throw Error("Injected save failure");
        const { update, save, ...fields } = row;
        tx.writes.set(id, structuredClone(fields));
      },
    });
  }
  const Seat = {
    lock: (id) => lock("seat:", id),
    async *search() {
      for (const r of data.values()) yield structuredClone(r);
    },
  };
  return {
    transaction,
    Seat,
    Buyer: { lock: (id) => lock("buyer:", id) },
    data,
    setFailure: (id) => (failSave = id),
  };
}
const input = (action, ids) => ({ action, seats: ids.map((id) => ({ id })) });
const gate = () => {
  let release;
  return {
    promise: new Promise((r) => (release = r)),
    release: () => release(),
  };
};

test("Day 9 a locked seat does not block a different visitor booking other seats", async () => {
  const store = storage(),
    acquired = gate(),
    unblock = gate();
  const blocker = store.transaction({}, async () => {
    await store.Seat.lock("A1");
    acquired.release();
    await unblock.promise;
  });
  await acquired.promise;
  let blockedDone = false;
  const blocked = changeSeats(
    store,
    "a",
    input("hold", ["A1", "A2"]),
    "a",
  ).then(() => (blockedDone = true));
  try {
    await changeSeats(store, "b", input("hold", ["B1", "B2"]), "b");
    assert.equal(blockedDone, false);
    assert.ok(store.data.get("B1").payload);
    assert.equal(store.data.get("A2").payload, null);
  } finally {
    unblock.release();
    await blocker;
    await blocked;
  }
});

test("Day 9 overlapping reversed groups produce one whole winner, no partial hold", async () => {
  const store = storage();
  const results = await Promise.allSettled([
    changeSeats(store, "a", input("hold", ["A1", "A2"]), "a"),
    changeSeats(store, "b", input("hold", ["A2", "A1"]), "b"),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    new Set(
      ["A1", "A2"].map((id) => JSON.parse(store.data.get(id).payload).owner),
    ).size,
    1,
  );
});

test("Day 9 a failed second seat save rolls back the complete group", async () => {
  const store = storage();
  store.setFailure("A2");
  await assert.rejects(
    changeSeats(store, "a", input("hold", ["A1", "A2"]), "x"),
    /Injected/,
  );
  assert.equal(store.data.get("A1").payload, null);
  assert.equal(store.data.get("A2").payload, null);
});

test("Day 9 concurrent same-visitor holds cannot bypass the four-seat batch cap", async () => {
  const store = storage();
  const results = await Promise.allSettled(
    SEATS.slice(0, 5).map((id) =>
      changeSeats(store, "a", input("hold", [id]), id),
    ),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 4);
  assert.equal([...store.data.values()].filter((r) => r.payload).length, 4);
});

test("Day 9 an expiry sweep rechecks the locked seat and preserves a newer hold", async () => {
  const store = storage();
  await changeSeats(store, "a", input("hold", ["A1"]), "new");
  assert.equal(await expireSeat(store, "A1", "expiry"), false);
  assert.equal(JSON.parse(store.data.get("A1").payload).lease, "new:A1");
});
