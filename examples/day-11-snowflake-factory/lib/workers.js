import { fault } from "./generator.js";

// Explicit, permanent assignments: never derive identity from a request Host header,
// a random number, or a hash that can collide. Unknown/replacement nodes fail closed.
// Do not reuse a retired range or clone a node identity into a second live database.
const BASES = new Map([
  ["advent-local", 0],
  ["1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com", 96],
  ["4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com", 99],
]);
export function nodeWorkers(hostname) {
  const base = BASES.get(hostname);
  if (base === undefined)
    throw fault(
      "This server has no assigned ID workers. Generation is paused.",
      "WORKER_UNASSIGNED",
      503,
    );
  return [base, base + 1, base + 2];
}
