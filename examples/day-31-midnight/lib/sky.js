export function initial() {
  return { total: 0, recent: [] };
}
const valid = (value) =>
  typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
export function update(room, q, now) {
  if (
    !valid(q.viewer) ||
    Object.keys(q).some((k) => !["viewer", "launch"].includes(k))
  )
    throw new RangeError("Invalid viewer or request.");
  room.recent = room.recent.filter((f) => now - f.at < 30000);
  if (q.launch !== undefined) {
    if (!valid(q.launch)) throw new RangeError("Invalid launch.");
    if (!room.recent.some((f) => f.viewer === q.viewer && f.id === q.launch)) {
      if (room.recent.some((f) => f.viewer === q.viewer && now - f.at < 2000))
        throw new RangeError("Wait two seconds between launches.");
      if (room.recent.length >= 150)
        throw new RangeError("The sky is full. Try again shortly.");
      room.recent.push({
        id: q.launch,
        viewer: q.viewer,
        at: now,
        seq: ++room.total,
      });
    }
  }
  return {
    now,
    total: room.total,
    flashes: room.recent
      .filter((f) => now - f.at < 3500)
      .map(({ seq, at }) => ({ seq, at })),
  };
}
