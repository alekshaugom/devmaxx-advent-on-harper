import { seed } from "./seed.js";
import { series, sources } from "./prices.js";
export const listings = [
  ["SNTA", "Santa & Co.", 4250],
  ["SLGH", "Sleigh Logistics", 2730],
  ["ELF", "Santa’s Workshop", 1680],
  ["SBNK", "Santa’s Bank", 6110],
  ["RDLF", "Rudolph Transportation", 3520],
  ["NPDR", "North Pole Drive", 2090],
];
const valid = (ok, message) => {
  if (!ok) throw new RangeError(message);
};
const pairs = (fn) => Object.fromEntries(listings.map(([s], i) => [s, fn(i)]));
function account(bot = false) {
  return {
    cash: bot ? 1e12 : 0,
    shares: pairs(() => (bot ? 1e7 : 0)),
    version: 0,
    history: [],
  };
}
export function available(m, id) {
  const { cash, shares } = m.users[id];
  const free = { cash, shares: { ...shares } };
  for (const o of m.orders)
    if (o.owner === id) {
      if (o.side === "buy") free.cash -= o.price * o.qty;
      else free.shares[o.symbol] -= o.qty;
    }
  return free;
}
export function book(m, symbol, side) {
  const direction = side === "buy" ? -1 : 1;
  return m.orders
    .filter((o) => o.symbol === symbol && o.side === side)
    .sort((a, b) => direction * (a.price - b.price) || a.id - b.id);
}
export function match(m, owner, symbol, side, qty, price, at) {
  const buy = side === "buy";
  const incoming = { id: ++m.seq, owner, symbol, side, qty, price };
  const fills = [];
  for (const maker of book(m, symbol, buy ? "sell" : "buy")) {
    if (!incoming.qty || (buy ? maker.price > price : maker.price < price))
      break;
    valid(
      maker.owner !== owner,
      "Cancel your opposite order before crossing it.",
    );
    const count = Math.min(incoming.qty, maker.qty);
    const cost = maker.price * count;
    const buyer = m.users[buy ? owner : maker.owner];
    const seller = m.users[buy ? maker.owner : owner];
    buyer.cash -= cost;
    seller.cash += cost;
    buyer.shares[symbol] += count;
    seller.shares[symbol] -= count;
    incoming.qty -= count;
    maker.qty -= count;
    const trade = {
      at,
      side,
      symbol,
      qty: count,
      price: maker.price,
      maker: maker.id,
      taker: incoming.id,
      elf: maker.owner.startsWith("elf") && owner.startsWith("elf"),
    };
    for (const [user, direction] of [
      [buyer, "buy"],
      [seller, "sell"],
    ]) {
      if (user.sessionFills)
        user.sessionFills.push({
          symbol,
          qty: count,
          price: maker.price,
          side: direction,
          held: direction === "buy" && !buy,
        });
      user.history.unshift({ ...trade, side: direction });
      user.history.length = Math.min(8, user.history.length);
    }
    fills.push(trade);
    m.tape[symbol].push(trade);
    if (m.tape[symbol].length > 8) m.tape[symbol].shift();
  }
  m.orders = m.orders.filter((o) => o.qty);
  if (incoming.qty) m.orders.push(incoming);
  return { id: incoming.id, remaining: incoming.qty, fills };
}
// Two funded sides of the elf desk quote around the latest real close.
export function advance(m, now, rows = seed) {
  if (m.date >= rows.at(-1)[0]) return;
  m.date = rows.at(-1)[0];
  m.referenceSeq = m.seq;
  m.orders = m.orders.filter((o) => !o.owner.startsWith("elf"));
  listings.forEach(([symbol, , base], i) => {
    const mid = series(rows, i, base).at(-1);
    for (let depth = 0; depth < 5; depth++) {
      const offset = 3 + depth * 5;
      const size = 1 + depth;
      match(m, "elfDesk", symbol, "buy", size, mid - offset, now);
      match(m, "elfDesk", symbol, "sell", size, mid + offset, now);
    }
  });
}
// Replace depleted levels only where another participant is not already crossing.
// Replenishment must never execute a trade after wallet settlement.
export function refill(m, rows, now) {
  listings.forEach(([symbol, , base], i) => {
    const mid = series(rows, i, base).at(-1);
    for (const side of ["buy", "sell"]) {
      const buy = side === "buy";
      const opposite = book(m, symbol, buy ? "sell" : "buy")[0];
      const existing = new Set(
        book(m, symbol, side)
          .filter((o) => o.owner === "elfDesk")
          .map((o) => o.price),
      );
      for (let depth = 0; depth < 5; depth++) {
        const price = mid + (buy ? -1 : 1) * (3 + 5 * depth);
        if (
          existing.has(price) ||
          (opposite &&
            (buy ? price >= opposite.price : price <= opposite.price))
        )
          continue;
        match(m, "elfDesk", symbol, side, depth + 1, price, now);
      }
    }
  });
}
export function initial(now, rows = seed) {
  const m = {
    day: Math.floor(now / 86400000),
    seq: 0,
    orders: [],
    users: { elfDesk: account(true) },
    tape: pairs(() => []),
  };
  advance(m, now, rows);
  return m;
}
export function command(m, id, q, now) {
  if (!m.users[id]) {
    valid(q.action === "view", "Refresh your session.");
    valid(Object.keys(m.users).length < 1001, "The exchange is full.");
    m.users[id] = account();
  }
  const user = m.users[id];
  if (q.action === "view") return;
  valid(q.day === m.day, "Refresh your market session.");
  const { action, symbol, side, qty, price, order, version } = q;
  valid(Number.isSafeInteger(version), "Invalid ticket version.");
  valid(
    action === "cancel"
      ? Number.isSafeInteger(order)
      : action === "place" &&
          typeof symbol === "string" &&
          typeof side === "string" &&
          Number.isInteger(price) &&
          Number.isInteger(qty),
    "Invalid order.",
  );
  const key = JSON.stringify(
    action === "cancel"
      ? [action, order, version]
      : [action, symbol, side, qty, price, version],
  );
  if (user.key === key) return user.receipt;
  valid(
    version === user.version,
    "Order ticket changed. Refresh before trying again.",
  );
  let receipt;
  if (action === "cancel") {
    const resting = m.orders.find((o) => o.id === order && o.owner === id);
    valid(resting, "Order already closed or unavailable.");
    m.orders = m.orders.filter((o) => o !== resting);
    receipt = { canceled: resting.qty, id: order };
  } else {
    valid(
      action === "place" &&
        listings.some(([s]) => s === symbol) &&
        ["buy", "sell"].includes(side),
      "Choose a stock and side.",
    );
    valid(
      Number.isInteger(qty) &&
        qty >= 1 &&
        qty <= 100 &&
        Number.isInteger(price) &&
        price >= 1 &&
        price <= 100000,
      "Use 1–100 shares and a price from 0.01 to 1,000.",
    );
    valid(
      m.orders.filter((o) => o.owner === id).length < 12,
      "Cancel an order first. Limit 12 open orders.",
    );
    valid(
      !m.orders.some(
        (o) =>
          o.owner === id &&
          o.symbol === symbol &&
          o.side !== side &&
          (side === "buy" ? price >= o.price : price <= o.price),
      ),
      "Cancel your opposite order before crossing it.",
    );
    const free = available(m, id);
    valid(
      side === "buy" ? free.cash >= qty * price : free.shares[symbol] >= qty,
      "Insufficient available cash or shares.",
    );
    receipt = match(m, id, symbol, side, qty, price, now);
  }
  user.version++;
  user.key = key;
  return (user.receipt = receipt);
}
// Only the current wallet's positions are returned to the bank.
export function bankPositions(data) {
  if (data.unchanged || data.holdings) return data;
  const holdings = data.stocks
    .filter((s) => data.shares[s.symbol])
    .map(({ symbol, name, mark }) => ({
      symbol,
      name,
      mark,
      owned: data.shares[symbol],
      available: data.free.shares[symbol],
      average: data.average[symbol] ?? null,
    }));
  return { holdings, rev: data.rev };
}
export function snapshot(m, id, receipt, rows = seed) {
  const u = m.users[id];
  const lines = listings.map(([, , base], i) => series(rows, i, base));
  const latest = listings.map(([s]) =>
    m.tape[s].findLast((t) => t.taker > (m.referenceSeq ?? 0)),
  );
  const prices = pairs((i) => latest[i]?.price ?? lines[i].at(-1));
  const ranks = Object.entries(m.users)
    .filter(([k]) => !k.startsWith("elf"))
    .map(([k, a], i) => ({
      name: "Trader " + (i + 1),
      me: k === id,
      value: Object.entries(a.shares).reduce(
        (sum, [s, n]) => sum + n * prices[s],
        0,
      ),
    }))
    .sort((a, b) => b.value - a.value);
  return {
    day: m.day,
    dates: rows.map((r) => r[0]),
    version: u.version,
    cash: u.cash,
    shares: u.shares,
    average: u.average ?? {},
    free: available(m, id),
    history: u.history,
    receipt,
    rank: ranks.findIndex((r) => r.me) + 1,
    leaders: ranks.slice(0, 5),
    value: ranks.find((r) => r.me).value,
    stocks: listings.map(([symbol, name], i) => {
      const tape = m.tape[symbol];
      const levels = (side) =>
        book(m, symbol, side)
          .slice(0, 5)
          .map(({ price, qty, id, owner }) => ({
            price,
            qty,
            id,
            bot: owner.startsWith("elf"),
            mine: owner === id,
          }));
      return {
        symbol,
        name,
        base: lines[i].at(-2),
        source: sources[i],

        price: lines[i].at(-1),
        mark: prices[symbol],
        markAt: latest[i]?.at ?? null,
        line: lines[i],
        prints: tape.slice(-8).reverse(),
        buy: levels("buy"),
        sell: levels("sell"),
      };
    }),
    open: m.orders.filter((o) => o.owner === id).map(({ owner, ...o }) => o),
  };
}
