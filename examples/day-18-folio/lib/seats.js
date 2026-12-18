export const capacity = 10,
  idleMs = 300000,
  warningMs = 60000,
  leaseMs = 85000;
// The ordered list lives under one Harper row lock. Only its first ten entries
// may write. A promoted visitor gets a new activity window.
export function admit(list, input, now) {
  const { id, token, join, active, leave } = input;
  if (!/^[a-f0-9-]{36}$/.test(token) || typeof token !== "string")
    throw Error("Invalid session");
  const removed = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (
      p.until <= now ||
      (p.deadline && p.deadline <= now) ||
      (leave && p.id === id && p.token === token)
    ) {
      removed.push(p.id);
      list.splice(i, 1);
    }
  }
  let index = list.findIndex((p) => p.id === id);
  if (index !== -1 && list[index].token !== token)
    throw Error("Invalid session");
  if (index === -1 && join && !leave && list.length < 110) {
    index = list.length;
    list.push({ id, token, until: now + leaseMs });
  }
  for (const p of list.slice(0, capacity))
    p.deadline ??= now + idleMs + warningMs;
  const p = list[index];
  if (p) {
    p.until = now + leaseMs;
    if (active && p.deadline) p.deadline = now + idleMs + warningMs;
  }
  const status =
    index < 0
      ? join && !leave
        ? "full"
        : "expired"
      : index >= capacity
        ? "waiting"
        : "editing";
  return {
    removed,
    seat: {
      status,
      position: status === "waiting" ? index - capacity + 1 : 0,
      remaining: p?.deadline ? p.deadline - now : 0,
      count: Math.min(capacity, list.length),
    },
  };
}
