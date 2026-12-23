export const STARTING_BALANCE = 10000;
export const MAX_COMMANDS = 120;
export const MAX_PURCHASES = 40;
export const CATALOG = [
  {
    id: "gingerbread",
    name: "Gingerbread townhouse",
    stall: "Mrs. Claus’s kitchen",
    description: "Three bedrooms. Two gumdrops. No mortgage.",
    price: 1200,
    daily: 60,
    icon: "house",
    color: "ginger",
  },
  {
    id: "mittens",
    name: "Mischief-proof mittens",
    stall: "The woolly workshop",
    description: "Warm hands. Suspiciously sticky fingers.",
    price: 1800,
    daily: 40,
    icon: "mittens",
    color: "red",
  },
  {
    id: "reindeer",
    name: "Pocket reindeer",
    stall: "Rudolph & associates",
    description: "Tiny antlers. Full-sized attitude.",
    price: 2500,
    daily: 30,
    icon: "deer",
    color: "green",
  },
  {
    id: "snowglobe",
    name: "North Pole snow globe",
    stall: "Elf-made wonders",
    description: "A little blizzard, very well contained.",
    price: 3200,
    daily: 24,
    icon: "globe",
    color: "blue",
  },
  {
    id: "train",
    name: "Midnight express",
    stall: "The toy department",
    description: "Next stop: underneath the Christmas tree.",
    price: 5500,
    daily: 12,
    icon: "train",
    color: "plum",
  },
  {
    id: "sleigh",
    name: "The golden sleigh",
    stall: "Santa’s private collection",
    description: "One per day. Several very interested elves.",
    price: 7500,
    daily: 1,
    icon: "sleigh",
    color: "gold",
  },
];
export function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
export const dateKey = (now) => new Date(now).toISOString().slice(0, 10);
export const nextRestock = (now) =>
  Date.parse(dateKey(now) + "T00:00:00Z") + 86400000;
export function stockFor(product, stored, now) {
  return stored?.day === dateKey(now)
    ? structuredClone(stored)
    : { day: dateKey(now), available: product.daily, purchases: 0, returns: 0 };
}
export function newWallet(now) {
  return {
    balance: STARTING_BALANCE,
    revision: 1,
    createdAt: now,
    orders: [],
    commands: [],
    ledger: [
      {
        id: "welcome",
        at: now,
        kind: "welcome",
        amount: STARTING_BALANCE,
        entries: [
          { account: "santa-fund", delta: -STARTING_BALANCE },
          { account: "wallet", delta: STARTING_BALANCE },
        ],
      },
    ],
  };
}
export function inputFor(input) {
  if (
    !input ||
    !["buy", "refund"].includes(input.action) ||
    typeof input.key !== "string" ||
    !/^[a-zA-Z0-9-]{16,64}$/.test(input.key)
  )
    fail("Use a purchase or refund with a checkout key.");
  if (input.action === "buy" && !CATALOG.some((p) => p.id === input.product))
    fail("Choose a gift from the market.");
  if (
    input.action === "refund" &&
    (typeof input.order !== "string" ||
      !/^[a-zA-Z0-9-]{16,64}$/.test(input.order))
  )
    fail("Choose a receipt from your gift sack.");
  return {
    action: input.action,
    key: input.key,
    ...(input.action === "buy"
      ? { product: input.product }
      : { order: input.order }),
  };
}
export const fingerprint = (input) =>
  JSON.stringify([input.action, input.product || input.order]);
export function replay(wallet, input) {
  const command = wallet.commands.find((c) => c.key === input.key);
  if (!command) return null;
  if (command.fingerprint !== fingerprint(input))
    fail("That checkout key belongs to a different request.", 409);
  return { ...command.result, replayed: true };
}
export function audit(wallet) {
  const walletTotal = wallet.ledger.reduce(
    (total, journal) =>
      total +
      journal.entries
        .filter((e) => e.account === "wallet")
        .reduce((sum, entry) => sum + entry.delta, 0),
    0,
  );
  const balanced = wallet.ledger.every(
    (j) => j.entries.reduce((sum, e) => sum + e.delta, 0) === 0,
  );
  const spent = wallet.orders
    .filter((o) => !o.refundedAt)
    .reduce((sum, o) => sum + o.price, 0);
  return {
    balanced,
    walletMatches: walletTotal === wallet.balance,
    giftsMatch: STARTING_BALANCE + wallet.ledger.reduce((sum, j) => sum + (j.kind === "village" ? j.amount : 0), 0) + (wallet.earned || 0) + (wallet.exchangeNet || 0) - spent - (wallet.lodgeSpent || 0) - (wallet.commonsSpent || 0) === wallet.balance,
    walletTotal,
    entries: wallet.ledger.length,
  };
}
// Called only with this wallet and the selected inventory row locked.
export function apply(wallet, stock, input, product, now) {
  const old = replay(wallet, input);
  if (old) return old;
  const order =
    input.action === "refund"
      ? wallet.orders.find((o) => o.id === input.order)
      : null;
  if (input.action === "refund" && !order)
    fail("That receipt does not belong to this wallet.", 404);
  if (order?.refundedAt)
    return {
      outcome: "already-refunded",
      order: order.id,
      message: "Nice try. Mrs. Claus keeps the receipt.",
      replayed: true,
    };
  // Leave room for one refund per purchase even when the command budget is full.
  if (wallet.commands.length >= MAX_COMMANDS && input.action === "buy")
    fail(
      "This wallet has reached its demo checkout limit. You can still refund your gifts.",
      429,
    );
  let outcome, message;
  if (input.action === "buy") {
    if (wallet.orders.length >= MAX_PURCHASES) {
      outcome = "limit";
      message =
        "Your gift sack has reached its lifetime purchase limit. Refunds remain available.";
    } else if (wallet.balance < product.price) {
      outcome = "insufficient";
      message =
        "Nice try. Mrs. Claus keeps the receipt. Your wallet cannot cover that gift.";
    } else if (stock.available < 1) {
      outcome = "sold-out";
      message = "That gift has sold out. The elves restock at midnight UTC.";
    } else {
      wallet.balance -= product.price;
      stock.available--;
      stock.purchases++;
      wallet.orders.push({
        id: input.key,
        product: product.id,
        price: product.price,
        boughtAt: now,
        refundedAt: null,
      });
      outcome = "purchased";
      message = "Wrapped, paid for, and tucked into your gift sack.";
    }
  } else {
    wallet.balance += order.price;
    stock.available++;
    stock.returns++;
    order.refundedAt = now;
    outcome = "refunded";
    message = "Gift returned. Your Santa Bucks are back in your wallet.";
  }
  if (["purchased", "refunded"].includes(outcome)) {
    const amount = outcome === "purchased" ? product.price : order.price;
    const direction = outcome === "purchased" ? -1 : 1;
    wallet.ledger.push({
      id: input.key,
      at: now,
      kind: outcome,
      amount,
      order: order?.id || input.key,
      entries: [
        { account: "wallet", delta: amount * direction },
        { account: "market", delta: -amount * direction },
      ],
    });
  }
  const result = {
    outcome,
    message,
    order: order?.id || (outcome === "purchased" ? input.key : null),
    replayed: false,
  };
  wallet.commands.push({
    key: input.key,
    fingerprint: fingerprint(input),
    result,
  });
  wallet.revision++;
  const proof = audit(wallet);
  if (
    wallet.balance < 0 ||
    stock.available < 0 ||
    !proof.balanced ||
    !proof.walletMatches ||
    !proof.giftsMatch
  )
    fail("The ledger did not balance. No changes were saved.", 500);
  return result;
}
