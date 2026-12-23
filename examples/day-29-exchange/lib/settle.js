import { averageCosts } from "./basis.js";
import { initial, advance, command, snapshot, refill } from "./market.js";

export function postCash(wallet, delta, now, audit, fills = [], symbol = "") {
  if (!delta && !fills.length) return;
  const flows = fills.map((f) => ({
    label:
      (f.side === "buy" ? "Bought " : "Sold ") +
      f.qty +
      " " +
      f.symbol +
      " at " +
      (f.price / 100).toFixed(2) +
      " SB" +
      (f.held ? " · paid from hold" : ""),
    delta: f.held ? 0 : (f.side === "buy" ? -1 : 1) * f.qty * f.price,
  }));
  const rest = delta - flows.reduce((n, f) => n + f.delta, 0);
  if (rest)
    flows.push({
      label:
        (rest < 0 ? "Bid reserved" : "Bid released") +
        (symbol ? " · " + symbol : ""),
      delta: rest,
    });
  if (
    !Number.isSafeInteger(wallet.balance + delta) ||
    wallet.balance + delta < 0
  )
    throw Error("Invalid cash movement");
  wallet.balance += delta;
  wallet.revision++;
  const net = (wallet.exchangeNet = (wallet.exchangeNet || 0) + delta);
  wallet.ledger = wallet.ledger
    .filter((j) => j.kind !== "exchange")
    .concat({
      kind: "exchange",
      id: "npse",
      at: now,
      amount: Math.abs(net),
      lastDelta: delta,
      flows,
      revision: wallet.revision,
      entries: [
        { account: "wallet", delta: net },
        { account: "exchange", delta: -net },
      ],
    });
  const check = audit(wallet);
  if (!check.walletMatches || !check.giftsMatch || !check.balanced)
    throw Error("Unbalanced wallet");
}
const parse = (row) => row?.payload && JSON.parse(row.payload);
async function save(row, value) {
  row.update({ payload: JSON.stringify(value) });
  await row.save();
}
// The market has one writer. Wallets remain shared across all bank apps.
const lock = { scope: "node", timeout: 5000 };
const walletLock = { timeout: 5000 };
export async function settle(
  { transaction, Wallet, Exchange, audit },
  id,
  q,
  rows,
  now = Date.now(),
) {
  const key = "bank-v1";
  return transaction({}, async () => {
    // Unchanged polls need no record lock or write.
    if (q.action === "view") {
      if (typeof q.rev === "string") {
        const stamp = parse(await Exchange.get("revision"));
        if (
          stamp?.date === rows.at(-1)[0] &&
          stamp.seq === Number(q.rev.split("-")[0])
        ) {
          const wallet = parse(await Wallet.get(id));
          if (wallet && q.rev === stamp.seq + "-" + wallet.revision)
            return { unchanged: true };
        }
      }
      const market = parse(await Exchange.get(key));
      if (q.portfolioOnly && !market?.users[id]) return { holdings: [] };
      if (market?.users[id] && market.date === rows.at(-1)[0]) {
        const wallet = parse(await Wallet.get(id));
        if (!wallet) throw new RangeError("Open Santa’s Bank first.");
        const rev = market.seq + "-" + wallet.revision;
        if (q.rev === rev) return { unchanged: true };
        const prior = parse(await Exchange.get("activity-" + id));
        market.users[id].history = prior?.history || [];
        market.users[id].average = averageCosts(market.users[id].shares, prior);
        market.users[id].cash += wallet.balance;
        return { ...snapshot(market, id, null, rows), rev };
      }
    }
    const row = await Exchange.lock(key, lock);
    const market = parse(row) || initial(now, rows);
    if (market.date > rows.at(-1)[0])
      throw new RangeError("Updating prices. Retry shortly.");
    const walletRow = await Wallet.lock(id, walletLock);
    const wallet = parse(walletRow);
    if (!wallet) throw new RangeError("Open Santa’s Bank first.");
    if (!market.users[id]) command(market, id, { action: "view" }, now);
    // Only reserved cash lives in the book between requests. Borrow a view of
    // the caller's spendable balance while their bank row is locked.
    const trader = market.users[id];
    const activity = await Exchange.lock("activity-" + id, lock);
    const previous = parse(activity);
    Object.assign(trader, previous);
    trader.history = trader.history.slice();
    delete trader.average;
    trader.cash += wallet.balance;
    for (const [owner, user] of Object.entries(market.users))
      if (!owner.startsWith("elf")) user.sessionFills = [];
    const ticker =
      q.action === "cancel"
        ? market.orders.find((o) => o.id === q.order && o.owner === id)?.symbol
        : q.symbol;
    advance(market, now, rows);
    const priorVersion = trader.version;
    const receipt = command(market, id, q, now);
    if (receipt?.canceled && priorVersion !== trader.version) market.seq++;
    const held = new Map();
    for (const o of market.orders)
      if (o.side === "buy")
        held.set(o.owner, (held.get(o.owner) || 0) + o.price * o.qty);
    const personalHistory = trader.history;
    const average = averageCosts(trader.shares, previous, trader.sessionFills);
    for (const [owner, user] of Object.entries(market.users)) {
      if (owner.startsWith("elf")) continue;
      // Keep receipts and trades off the frequently rewritten book. Only the
      // submitter needs its old receipt. Other participants only append fills.
      if (owner === id) {
        const details = {
          average,
          history: user.history,
          key: user.key,
          receipt: user.receipt,
        };
        if (
          (user.key || user.history.length) &&
          JSON.stringify(details) !== activity.payload
        )
          await save(activity, details);
        delete user.key;
        delete user.receipt;
      } else if (user.history.length) {
        const target = await Exchange.lock("activity-" + owner, lock);
        const prior = parse(target) || { history: [] };
        prior.average = averageCosts(user.shares, prior, user.sessionFills);
        prior.history = user.history.concat(prior.history).slice(0, 8);
        await save(target, prior);
      }
      user.history = [];
      const reserved = held.get(owner) || 0;
      const delta = user.cash - reserved - (owner === id ? wallet.balance : 0);
      user.cash = reserved;
      const fills = user.sessionFills;
      delete user.sessionFills;
      if (!delta && !fills.length) continue;
      const target =
        owner === id ? walletRow : await Wallet.lock(owner, walletLock);
      const w = owner === id ? wallet : parse(target);
      postCash(w, delta, now, audit, fills, owner === id ? ticker : "");
      await save(target, w);
    }
    if (receipt && priorVersion !== trader.version) refill(market, rows, now);
    const payload = JSON.stringify(market);
    if (payload !== row.payload) {
      row.update({ payload });
      await row.save();
      await save(await Exchange.lock("revision", lock), {
        seq: market.seq,
        date: market.date,
      });
    }
    trader.history = personalHistory;
    trader.average = average;
    trader.cash += wallet.balance;
    return {
      ...snapshot(market, id, receipt, rows),
      rev: market.seq + "-" + wallet.revision,
    };
  });
}
