// Stable 32-bit scores for Commonroom's ASCII identifiers.
export function hash(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++)
    h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
// Six rounds of seven positions. Each round starts with one spare
// position that belongs to its clockwise neighbor until shard 7 joins.
export const slots = 42;
export const position = (key) => hash(key) % slots;
export function atSlot(slot, n = 6, method = "ring") {
  if (method === "modulo") return slot % n; // 42 is divisible by both 6 and 7
  const offset = slot % 7;
  if (offset === 0 && n === 7) return 6;
  return (Math.floor(slot / 7) + Math.max(0, offset - 1)) % 6;
}
export function owner(key, n = 6, method = "ring") {
  return atSlot(position(key), n, method);
}
export function plan(entries, method) {
  const slices = Array.from({ length: slots }, (_, slot) => ({
    slot,
    from: atSlot(slot, 6, method),
    to: atSlot(slot, 7, method),
    likes: 0,
  }));
  for (const [id, count] of entries) slices[position(id)].likes += count;
  const changes = slices.filter((s) => s.from !== s.to);
  return {
    slices,
    changes,
    total: slices.reduce((a, b) => a + b.likes, 0),
    moving: changes.reduce((a, b) => a + b.likes, 0),
  };
}
export function project(edges) {
  const groups = Array.from({ length: 6 }, () => Object.create(null));
  for (const { kind, target } of edges) {
    if (kind !== "like") continue;
    const group = groups[owner(target)];
    group[target] = (group[target] || 0) + 1;
  }
  return groups;
}
export function workload(key, n, split, burst = true) {
  if (n !== 6 && n !== 7) throw new RangeError("Choose six or seven servers");
  const base = 33600 / n;
  const rates = Array(n).fill(base);
  const streams = split ? 8 : 1;
  const counters = [];
  // Model deliberate placement. Start at the post and take turns by server.
  for (let i = 0; burst && i < streams; i++) {
    const server = (owner(key, n) + i) % n;
    // Each additional counter has its own starting spot on the ring.
    let slot = i === 0 ? position(key) : position(key + ":counter:" + i);
    while (atSlot(slot, n) !== server || counters.some((c) => c.slot === slot))
      slot = (slot + 1) % slots;
    const rate = 10000 / streams;
    counters.push({ slot, server, rate });
    rates[server] += rate;
  }
  const reads = Math.max(1, new Set(counters.map((c) => c.server)).size);
  return {
    base,
    counters,
    rates,
    reads,
    slow: 100 * (0.9 * 0.01 + 0.1 * (1 - 0.99 ** reads)),
  };
}
