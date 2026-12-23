// The same server timestamp produces the same hotel on every worker. No
// per-client timers, simulated wallets or periodic writes to the ledger.
const day = 86400000;
const rotation = [112, 204, 303, 119, 402, 211, 108, 501, 309, 122, 215, 105];
const interval = 40000;
const period = interval * rotation.length;
const stages = [
  [0, "Reserved", "R"],
  [50000, "Checked in", "O"],
  [260000, "Checked out", "C"],
  [350000, "Ready for guests", "-"],
];
const mod = (n, m) => ((n % m) + m) % m;

// Only these twelve rooms turn over quickly. Stagger their transitions so
// one thing happens every ten seconds and a clean room stays open for 130s.
function liveRoom(room, index, now, cleaned, resumed) {
  const base = now - mod(now - index * interval, period);
  if (base < resumed) return { state: "-", events: [] };
  const stage = stages.findLastIndex(([offset]) => base + offset <= now);
  const until = base + stages[3][0];
  const early = cleaned === until;
  const events = stages.flatMap(([offset, label], i) => {
    const at = base + offset - (i > stage ? period : 0);
    if (
      at < resumed ||
      now - at >= 120000 ||
      (i === 3 && early && at === until)
    )
      return [];
    return [{ room, at, label, simulated: true }];
  });
  const state = stage === 2 && early ? "-" : stages[stage][2];
  return { state, events, until };
}

// Advance a few rooms each night. Longer runs of the same rank leave gaps
// for multi-night bookings. A slow demand curve varies the nightly total.
function rank(index, night, size) {
  return mod(index * 19 + night * (size === rotation.length ? 1 : 3), size);
}
export function simulation(h, rooms, now) {
  const today = Math.floor(now / day);
  // Cover all local dates from UTC-12 through UTC+14 plus 60 days and 7 nights.
  const first = today - 1,
    length = 69;
  const nights = Object.fromEntries(rooms.map((r) => [r.number, ""]));
  const dirty = {},
    events = [];
  const stays = h.stays || [];
  const real = Array.from({ length }, () => new Set());
  for (const s of stays) {
    for (
      let i = Math.max(0, s.start - first);
      i < Math.min(length, s.end - first);
      i++
    )
      real[i].add(s.room);
  }
  const steady = rooms
    .map((r) => r.number)
    .filter((n) => !rotation.includes(n));
  const released = (room, night) =>
    h.released?.[room]?.some(([a, b]) => a <= night && night < b);
  const live = rotation.map((room, index) => {
    if (
      released(room, today) ||
      h.dirty?.[room] ||
      real[0].has(room) ||
      real[1].has(room) ||
      real[2].has(room)
    )
      return "-";
    const result = liveRoom(
      room,
      index,
      now,
      h.cleaned?.[room],
      h.resumed?.[room],
    );
    events.push(...result.events);
    if (result.state === "C") dirty[room] = result.until;
    return result.state;
  });
  for (let i = 0; i < length; i++) {
    const night = first + i,
      near = i < 3;
    const demand = Math.round(
      24 + 4 * Math.sin(night / 4) + 2 * Math.cos(night / 9),
    );
    const occupied = new Map();
    rotation.forEach((room, index) => {
      if (real[i].has(room) || released(room, night)) return;
      const state = near
        ? live[index]
        : rank(index, night, rotation.length) < 6
          ? "R"
          : "-";
      if (state === "R" || state === "O") occupied.set(room, state);
    });
    // Keep real stays even if visitors alone exceed the target.
    const limit = Math.max(0, 42 - real[i].size);
    for (const room of occupied.keys())
      if (occupied.size > limit) occupied.delete(room);
    for (let j = 0; j < steady.length && occupied.size < limit; j++) {
      const room = steady[j];
      if (
        released(room, night) ||
        real[i].has(room) ||
        (near && h.dirty?.[room])
      )
        continue;
      if (rank(j, night, steady.length) < demand)
        occupied.set(room, near ? "O" : "R");
    }
    for (const room of rooms)
      nights[room.number] += occupied.get(room.number) || "-";
  }
  return { first, nights, dirty, events };
}

export function unavailable(schedule, room, start, end) {
  const row = schedule.nights[room];
  return /[OR]/.test(row.slice(start - schedule.first, end - schedule.first));
}
