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
    rows.push(...JSON.parse(batch.payload).reverse());
    if (rows.length >= 100) break;
  }
  return rows.slice(0, 100);
}
