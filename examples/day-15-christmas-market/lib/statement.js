import { randomUUID } from "node:crypto";
import { CATALOG } from "./domain.js";

const labels = {
  welcome: "Santa’s welcome gift",
  village: "North Pole Live",
  game: "Chimney Drop earnings",
  lodge: "North Pole Lodge",
  lodgeRefund: "Lodge refund",
  commons: "North Pole Commons",
  exchange: "Exchange balance",
  purchased: "Gift purchased",
  refunded: "Gift returned",
};
const delta = (j) => j?.entries.find((e) => e.account === "wallet")?.delta ?? 0;
const key = (j) => j.kind + "/" + j.id;
// Only server-selected labels, dates and amounts are visible to the operator.
// Neither account identifiers nor order IDs, guest names or cookies are copied.
export function movements(before, w) {
  const previous = new Map((before?.ledger || []).map((j) => [key(j), j]));
  const changes = [];
  for (const j of w.ledger) {
    const old = previous.get(key(j));
    if (
      before &&
      j.kind === "exchange" &&
      j.flows &&
      JSON.stringify(old) !== JSON.stringify(j)
    ) {
      for (const f of j.flows)
        changes.push({
          at: j.at,
          label: f.label,
          delta: f.delta,
          account: "exchange",
        });
      continue;
    }
    const amount = delta(j) - delta(old);
    if (!amount) continue;
    const product = j.order && w.orders.find((o) => o.id === j.order)?.product;
    const name = j.kind === "village" ? j.name : product && CATALOG.find((p) => p.id === product)?.name;
    changes.push({
      at: j.at,
      label: (labels[j.kind] || "Payment") + (name ? " · " + name : ""),
      delta: amount,
      account: j.entries.find((e) => e.account !== "wallet")?.account || "bank",
    });
  }
  if (
    changes.reduce((n, r) => n + r.delta, 0) !==
    w.balance - (before?.balance || 0)
  )
    throw Error("Wallet activity does not reconcile");
  return changes;
}
// The bank's writers already lock and save a complete wallet inside their
// transaction. Append one anonymous batch in that same transaction.
export function trackedWallet(Wallet, Movements) {
  return {
    get: (id) => Wallet.get(id),
    async lock(id, options) {
      const row = await Wallet.lock(id, options);
      const before = row.payload && JSON.parse(row.payload);
      let next;
      return {
        payload: row.payload,
        update({ payload }) {
          this.payload = payload;
          next = JSON.parse(payload);
        },
        async save() {
          const changes = movements(before, next);
          if (changes.length) {
            const prior =
              before?.statement ??
              (before
                ? movements(null, before).sort((a, b) => b.at - a.at)
                : []);
            next.statement = [...changes].reverse().concat(prior).slice(0, 64);
            const batch = randomUUID();
            await Movements.put(batch, {
              id: batch,
              at: Date.now(),
              payload: JSON.stringify(changes),
            });
          }
          row.update({ payload: JSON.stringify(next) });
          await row.save();
        },
      };
    },
  };
}
// Public, read-only feed. Project even older batches onto fixed categories.
// Never forward a stored free-text label, wallet identifier or receipt.
function publicMovement({ at, account, label, delta }) {
  const categories = {
    "santa-fund": labels.welcome,
    village: labels.village,
    arcade: labels.game,
    commons: labels.commons,
    market: delta > 0 ? labels.refunded : labels.purchased,
    lodge: delta > 0 ? labels.lodgeRefund : labels.lodge,
    exchange: labels.exchange,
  };
  const category = typeof account === "string" && Object.hasOwn(categories, account)
    ? account : "bank";
  let activity = categories[category] ?? "Payment";
  if (category === "exchange" && typeof label === "string") {
    if (label.startsWith("Bought ")) activity = "Stock purchase";
    else if (label.startsWith("Sold ")) activity = "Stock sale";
    else if (label.startsWith("Bid reserved")) activity = "Bid reserved";
    else if (label.startsWith("Bid released")) activity = "Bid released";
  }
  return { at, account: category, label: activity, delta };
}
export async function operatorRows(table, now = Date.now()) {
  const rows = [];
  for await (const batch of table.search({
    conditions: [
      {
        attribute: "at",
        comparator: "greater_than_equal",
        value: now - 86400000,
      },
    ],
    sort: { attribute: "at", descending: true },
    limit: 100,
  })) {
    for (const item of JSON.parse(batch.payload).reverse()) {
      if (!Number.isSafeInteger(item?.at) || !Number.isSafeInteger(item.delta)) continue;
      rows.push(publicMovement(item));
      if (rows.length === 100) return rows;
    }
  }
  return rows;
}
