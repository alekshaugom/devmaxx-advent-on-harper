import { randomUUID } from "node:crypto";
import { CATALOG, apply, audit, stockFor, fail } from "./domain.js";
const lock = { timeout: 5000 };
function unpack(row) {
  if (!row?.payload) fail("Open Payments to activate this wallet.", 401);
  return JSON.parse(row.payload);
}
async function save(row, value) {
  row.update({ payload: JSON.stringify(value) });
  await row.save();
}
export async function redeem({ transaction, Wallet }, owner, board) {
  const total = Number((await board.get("earned-" + owner))?.payload || 0);
  if (!Number.isSafeInteger(total) || total <= 0) return;
  if (Wallet.get && (unpack(await Wallet.get(owner)).earned || 0) >= total)
    return;
  return transaction({}, async () => {
    const row = await Wallet.lock(owner, lock),
      w = unpack(row);
    const delta = total - (w.earned || 0);
    if (delta <= 0) return;
    w.balance += delta;
    w.earned = total;
    w.revision++;
    // One cumulative journal keeps repeat play bounded.
    const journal = {
      kind: "game",
      id: "chimney",
      at: Date.now(),
      amount: total,
      lastCredit: delta,
      entries: [
        { account: "arcade", delta: -total },
        { account: "wallet", delta: total },
      ],
    };
    w.ledger = w.ledger.filter((j) => j.kind !== "game").concat(journal);
    if (!audit(w).giftsMatch) fail("Could not reconcile winnings.", 500);
    await save(row, w);
  });
}
export async function checkout(
  { transaction, Wallet, Stock },
  owner,
  { items, key, wrap, route },
) {
  const start = performance.now();
  if (
    typeof key !== "string" ||
    !/^[a-f0-9-]{36}$/.test(key) ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 12 ||
    items.some((id) => !CATALOG.some((p) => p.id === id)) ||
    typeof wrap !== "boolean" ||
    !["Denver", "Boston", "Seattle", "Austin"].includes(route)
  )
    fail("Check your cart and destination.");
  const sorted = [...items].sort(),
    signature = JSON.stringify([sorted, wrap, route]);
  const receipt = await transaction({}, async () => {
    const row = await Wallet.lock(owner, lock),
      w = unpack(row);
    const previous = w.parcels?.find((p) => p.key === key);
    if (previous) {
      if (previous.signature !== signature)
        fail("This receipt belongs to a different cart.", 409);
      return { ...previous, replayed: true };
    }
    const locked = performance.now(),
      rows = new Map();
    for (const id of new Set(sorted)) rows.set(id, await Stock.lock(id, lock));
    const now = Date.now(),
      stock = new Map(),
      lines = [];
    for (const [id, r] of rows) {
      const product = CATALOG.find((p) => p.id === id);
      stock.set(
        id,
        stockFor(product, r.payload ? JSON.parse(r.payload) : null, now),
      );
    }
    const ready = performance.now();
    for (const id of sorted) {
      const p = CATALOG.find((p) => p.id === id);
      const order = randomUUID();
      const result = apply(
        w,
        stock.get(id),
        { action: "buy", product: id, key: order },
        p,
        now,
      );
      if (result.outcome !== "purchased") fail(result.message, 409);
      lines.push({ order, name: p.name, price: p.price });
    }
    const paid = performance.now();
    const parcel = {
      key,
      signature,
      number:
        "SC-" + randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase(),
      at: now,
      lines,
      route,
      wrap,
      total: lines.reduce((s, l) => s + l.price, 0),
      timing: {
        wallet: locked - start,
        inventory: ready - locked,
        payment: paid - ready,
      },
    };
    (w.parcels ??= []).push(parcel);
    for (const [id, r] of rows) await save(r, stock.get(id));
    await save(row, w);
    return parcel;
  });
  return { ...receipt, serverMs: performance.now() - start };
}
export function history(w, now) {
  return (w.parcels || [])
    .map(({ number, lines, route, wrap, total, at }) => {
      const contents = lines.map((l) => ({
        ...l,
        returned: !!w.orders.find((o) => o.id === l.order)?.refundedAt,
      }));
      const events = [
        "Order received",
        wrap ? "Gift wrapped" : "Packed",
        "Loaded onto sleigh",
        "Out for delivery",
        "Delivered",
      ].map((name, i) => ({ name, time: at + i * 30000 }));
      return {
        number,
        route,
        wrap,
        total,
        contents,
        events,
        cancelled: contents.every((l) => l.returned),
        stage: events.filter((e) => e.time <= now).length - 1,
      };
    })
    .reverse();
}
