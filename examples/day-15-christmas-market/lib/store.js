import {
  CATALOG,
  newWallet,
  stockFor,
  inputFor,
  replay,
  apply,
  fail,
  audit,
  nextRestock,
} from "./domain.js";
const unpack = (row) => (row?.payload ? JSON.parse(row.payload) : null);
// Default scope uses Harper cluster record locks on replicated deployments.
// Never fall back to node-local locks if cluster coordination is unavailable.
const LOCK = { timeout: 5000 };
export async function enroll(
  { transaction, Wallet, Registry },
  owner,
  now = Date.now(),
) {
  return transaction({}, async () => {
    const registry = await Registry.lock("wallets", LOCK);
    const row = await Wallet.lock(owner, LOCK);
    if (row.payload) return;
    if ((registry.count || 0) >= 1000)
      fail(
        "Santa’s guest book is full. Existing wallets can keep shopping.",
        429,
      );
    row.update({ payload: JSON.stringify(newWallet(now)) });
    await row.save();
    registry.update({ count: (registry.count || 0) + 1 });
    await registry.save();
  });
}
export async function change(
  { transaction, Wallet, Stock },
  owner,
  raw,
  now = Date.now(),
) {
  const input = inputFor(raw);
  return transaction({}, async () => {
    // Fixed order: wallet, then one product. Enrollment never takes stock locks.
    const row = await Wallet.lock(owner, LOCK);
    const wallet = unpack(row);
    if (!wallet) fail("Open the market to create your wallet.", 401);
    const prior = replay(wallet, input);
    if (prior) return prior;
    const order =
      input.action === "refund"
        ? wallet.orders.find((o) => o.id === input.order)
        : null;
    if (input.action === "refund" && !order)
      fail("That receipt does not belong to this wallet.", 404);
    const product = CATALOG.find(
      (p) => p.id === (order?.product || input.product),
    );
    const inventory = await Stock.lock(product.id, LOCK);
    // Read date after waiting, so a queued operation cannot restock yesterday.
    const at = Math.max(now, Date.now());
    const stock = stockFor(product, unpack(inventory), at);
    const result = apply(wallet, stock, input, product, at);
    row.update({ payload: JSON.stringify(wallet) });
    await row.save();
    inventory.update({ payload: JSON.stringify(stock) });
    await inventory.save();
    return result;
  });
}
export async function snapshot(
  { transaction, Wallet, Stock },
  owner,
  now = Date.now(),
) {
  return transaction({}, async () => {
    const wallet = unpack(await Wallet.get(owner));
    if (!wallet) fail("Open the market to create your wallet.", 401);
    const products = [];
    for (const product of CATALOG)
      products.push({
        ...product,
        ...stockFor(product, unpack(await Stock.get(product.id)), now),
      });
    return {
      balance: wallet.balance,
      revision: wallet.revision,
      orders: wallet.orders,
      statement: wallet.statement?.map(({ at, label, delta, account }) => ({
        at, label, delta, ...(account === "exchange" ? { stock: true } : {}),
      })),
      ledger: wallet.ledger,
      audit: audit(wallet),
      products,
      nextRestock: nextRestock(now),
      commandsLeft: Math.max(0, 120 - wallet.commands.length),
      serverTime: now,
    };
  });
}
