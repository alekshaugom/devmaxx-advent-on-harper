// Only this node can mutate session data, including scheduled work.
// A disconnected or newly provisioned replica must never elect itself.
export const primary =
  "1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com";
export const secondary =
  "4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com";
export const ownsSessions = (host) =>
  host === "advent-local" || host === primary;
export function sessionLock(host, timeout) {
  if (!ownsSessions(host))
    throw Object.assign(Error("Session service unavailable."), {
      statusCode: 503,
    });
  return { scope: "node", timeout };
}
