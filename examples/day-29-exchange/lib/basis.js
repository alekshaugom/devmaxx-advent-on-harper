// Carry the average paid per share in cents, rounding only for display.
// For legacy positions, replay retained trades only if we can find a flat
// position. Never substitute today's market price for an unknown purchase.
export function averageCosts(shares, prior, fills = []) {
  const costs = {};
  const trades = prior?.average
    ? fills
    : [...(prior?.history ?? [])].reverse().concat(fills);
  for (const [symbol, owned] of Object.entries(shares)) {
    if (!owned) continue;
    const changes = trades.filter((t) => t.symbol === symbol);
    let count = changes.reduce(
      (n, t) => n + (t.side === "buy" ? -t.qty : t.qty),
      owned,
    );
    let average = prior?.average?.[symbol] ?? null;
    for (const t of changes) {
      if (t.side === "sell") {
        count -= t.qty;
        if (!count) average = null;
      } else {
        if (!count) average = t.price;
        else if (average !== null)
          average = (average * count + t.price * t.qty) / (count + t.qty);
        count += t.qty;
      }
    }
    costs[symbol] = average;
  }
  return costs;
}
