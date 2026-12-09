import { Resource, databases, transaction } from "harper";
import { createHash, randomBytes } from "node:crypto";
import {
  initial,
  expire,
  snapshot,
  fail,
  seedGroups,
  SEATS,
} from "./lib/domain.js";
import { readSale, changeSeats, expireSeat } from "./lib/store.js";
const {
  FrontRowSale: Sale,
  FrontRowSeat: Seat,
  FrontRowBuyer: Buyer,
} = databases.advent_day09;
const store = { transaction, Seat, Buyer };
const nonce = () => randomBytes(12).toString("hex");
const ID = "front-row";
const unpack = (row) => (row?.payload ? JSON.parse(row.payload) : initial());
const json = (data) => ({ data, headers: { "Cache-Control": "no-store" } });
function identity(key) {
  if (typeof key !== "string" || !/^[a-f0-9]{48}$/.test(key))
    fail("Enable browser storage to reserve seats.", 401);
  return createHash("sha256").update(key).digest("hex");
}
function credential(ctx) {
  return identity(
    ctx.headers?.get?.("x-front-row-key") ?? ctx.headers?.["x-front-row-key"],
  );
}
let initialization;
function ensureInitialized() {
  return (initialization ||= transaction({}, async () => {
    // Only startup/migration takes this lock. Reservation traffic never does.
    const legacy = await Sale.lock(ID, { timeout: 10000 });
    const state = unpack(legacy);
    if (state.layoutVersion === 2) return;
    expire(state, Date.now());
    seedGroups(state, Date.now());
    for (const [index, id] of SEATS.entries()) {
      await Seat.put(id, {
        id,
        payload: state.seats[id] ? JSON.stringify(state.seats[id]) : null,
        revision: index === 0 ? state.version + 1 : 1,
      });
    }
    // The seats and marker commit together; restarting never overwrites seats.
    legacy.update({
      payload: JSON.stringify({ layoutVersion: 2, seededAt: state.seededAt }),
    });
    await legacy.save();
  }).catch((error) => {
    initialization = undefined;
    throw error;
  }));
}
async function current(owner) {
  await ensureInitialized();
  return transaction({}, async () =>
    snapshot(await readSale(Seat), owner, Date.now()),
  );
}
async function change(owner, input) {
  await ensureInitialized();
  await changeSeats(store, owner, input, nonce());
  return current(owner);
}
export class FrontRowState extends Resource {
  static path = "/day/9/api/state";
  allowRead() {
    return true;
  }
  async get() {
    return json(await current(credential(this.getContext())));
  }
}
export class FrontRowAction extends Resource {
  static path = "/day/9/api/action";
  allowCreate() {
    return true;
  }
  async post(body) {
    return json(await change(credential(this.getContext()), await body));
  }
}
let streams = 0;
export class FrontRowLive extends Resource {
  static path = "/day/9/api/live";
  allowRead() {
    return true;
  }
  connect(incoming) {
    if (streams >= 48)
      fail("Live connections are busy. Please reconnect shortly.", 429);
    const ctx = this.getContext();
    streams++;
    return (async function* () {
      let iterator, authTimer, lifetime;
      const close = () => iterator?.return?.();
      try {
        const auth = await Promise.race([
          incoming[Symbol.asyncIterator]().next(),
          new Promise((_, reject) => {
            authTimer = setTimeout(
              () => reject(Error("Handshake timed out.")),
              5000,
            );
          }),
        ]);
        clearTimeout(authTimer);
        const owner = identity(auth.value?.key);
        await ensureInitialized();
        // Subscribe before reading so changes during connection setup are not missed.
        iterator = (await Seat.subscribe({ omitCurrent: true }))[
          Symbol.asyncIterator
        ]();
        incoming.on("data", close);
        incoming.on("close", close);
        ctx.signal?.addEventListener("abort", close, { once: true });
        lifetime = setTimeout(close, 60000);
        lifetime.unref?.();
        yield await current(owner);
        while (!(await iterator.next()).done) yield await current(owner);
      } finally {
        clearTimeout(authTimer);
        clearTimeout(lifetime);
        incoming.off?.("data", close);
        incoming.off?.("close", close);
        ctx.signal?.removeEventListener("abort", close);
        await close();
        streams--;
      }
    })();
  }
}
// Expiry runs without a browser. Every write also enforces the deadline under the lock.
let running = false;
async function sweep() {
  if (running) return;
  running = true;
  try {
    await ensureInitialized();
    const state = await readSale(Seat);
    for (const [id, seat] of Object.entries(state.seats)) {
      if (seat.until <= Date.now()) await expireSeat(store, id, nonce());
    }
  } catch (error) {
    console.error("Day 9 expiry:", error.statusCode || "storage error");
  } finally {
    running = false;
  }
}
const timer = setInterval(sweep, 1000);
timer.unref();
void sweep();
