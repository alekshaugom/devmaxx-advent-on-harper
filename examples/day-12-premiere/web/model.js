// DevMax Day 12's published exercise assumptions, not a provider quote or load test.
export const LADDER = [0.5, 1, 1.5, 3, 6];
export function deliveryCost(gb, cdn = true) {
  const tiers = cdn
    ? [
        [10000, 0.085],
        [40000, 0.08],
        [100000, 0.06],
        [350000, 0.04],
        [524000, 0.03],
        [4096000, 0.025],
        [Infinity, 0.02],
      ]
    : [
        [10000, 0.09],
        [40000, 0.085],
        [100000, 0.07],
        [Infinity, 0.05],
      ];
  let total = 0;
  for (const [cap, rate] of tiers) {
    const used = Math.min(gb, cap);
    total += used * rate;
    gb -= used;
    if (gb <= 0) break;
  }
  return total;
}
export function premiereModel({
  delivery = "shield",
  ladder = "all",
  segment = 6,
  viewers = 2000000,
  budget = 120000,
} = {}) {
  if (
    !["origin", "edge", "shield"].includes(delivery) ||
    !["all", "two", "one"].includes(ladder) ||
    ![2, 6, 10].includes(segment) ||
    !Number.isFinite(viewers) ||
    viewers < 6000 ||
    viewers > 2000000 ||
    !Number.isFinite(budget) ||
    budget < 0
  )
    throw Error("Invalid scenario");
  const levels = ladder === "all" ? LADDER : ladder === "two" ? [3, 6] : [6];
  const groups = [
    { name: "Wi-Fi", mbps: 20, share: 0.5 },
    { name: "Broadband", mbps: 5, share: 0.3 },
    { name: "Phone", mbps: 2, share: 0.2 },
  ].map((g) => ({
    ...g,
    quality: levels.filter((n) => n <= g.mbps * 0.8).at(-1) || levels[0],
  }));
  const average = groups.reduce((n, g) => n + g.quality * g.share, 0),
    sum = levels.reduce((a, b) => a + b, 0);
  const peakOrigin =
    delivery === "origin"
      ? (viewers * average * 2) / 1000
      : delivery === "edge"
        ? (3000 * sum * 2) / 1000
        : (sum * 2) / 1000;
  const slowdown = Math.min(1, 40 / peakOrigin);
  const stall =
    groups.reduce(
      (n, g) => n + g.share * Math.max(0, 1 - (g.mbps * slowdown) / g.quality),
      0,
    ) * 100;
  const startup = 1 + (levels[0] * segment) / (2 * slowdown);
  const egress = deliveryCost(2000000 * 0.45 * average, delivery !== "origin");
  const storage = (2484 * sum) / 12,
    requests = ((2000000 * 3600) / segment / 10000) * 0.01,
    shield = delivery === "shield" ? 18 : 0;
  const cost = egress + storage + requests + shield;
  return {
    groups,
    average,
    peakOrigin,
    stall,
    startup,
    cost,
    egress,
    storage,
    requests,
    shield,
    budget,
    checks: [stall < 1, startup <= 3, peakOrigin < 40, cost <= budget],
  };
}
