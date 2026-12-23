// The shared wallet stores integer cents. Prices in Commons are whole Santa Bucks.
export function pay(wallet, cost, now) {
  const amount = cost * 100;
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(wallet.balance) ||
    wallet.balance < amount
  )
    throw new RangeError("Insufficient Santa Bucks.");
  wallet.balance -= amount;
  wallet.revision++;
  const total = (wallet.commonsSpent = (wallet.commonsSpent || 0) + amount);
  wallet.ledger = wallet.ledger
    .filter((j) => j.kind !== "commons")
    .concat({
      kind: "commons",
      id: "north-pole-commons",
      at: now,
      amount: total,
      entries: [
        { account: "wallet", delta: -total },
        { account: "commons", delta: total },
      ],
    });
}
