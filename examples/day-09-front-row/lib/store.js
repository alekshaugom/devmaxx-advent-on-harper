import { initial, expire, act, fail, SEATS } from "./domain.js";

// Read-only snapshots do not take inventory locks. Revisions are per seat, so
// publishing changes never needs a shared auditorium counter or activity lock.
export async function readSale(Seat) {
  const state = initial(),
    events = new Map();
  for await (const row of Seat.search({ limit: SEATS.length })) {
    if (!SEATS.includes(row.id)) continue;
    state.version += row.revision || 0;
    if (row.payload) state.seats[row.id] = JSON.parse(row.payload);
    if (row.event) {
      const event = JSON.parse(row.event);
      events.set(event.id, { text: event.text, at: event.at });
    }
  }
  state.activity = [...events.values()]
    .sort((a, b) => b.at - a.at)
    .slice(0, 24);
  return state;
}

export async function changeSeats(
  { transaction, Buyer, Seat },
  owner,
  input,
  nonce,
) {
  // Validate before acquiring any locks or reading the venue.
  if (
    !input ||
    !["hold", "confirm", "release", "renew"].includes(input.action) ||
    !Array.isArray(input.seats) ||
    input.seats.length < 1 ||
    input.seats.length > 4 ||
    input.seats.some((s) => !s || !SEATS.includes(s.id)) ||
    new Set(input.seats.map((s) => s.id)).size !== input.seats.length
  )
    fail("Choose one to four distinct seats and a reservation action.");
  return transaction({}, async () => {
    // A coordination-only key: no persistent visitor record is created.
    // Serializes just this visitor's requests, preserving the four-active-hold cap.
    await Buyer.lock(owner, { timeout: 5000 });
    const state = await readSale(Seat),
      locked = [];
    // Every writer takes seat locks in the same order, before staging any writes.
    for (const id of input.seats.map((s) => s.id).sort()) {
      const row = await Seat.lock(id, { timeout: 5000 });
      locked.push(row);
      if (row.payload) state.seats[id] = JSON.parse(row.payload);
      else delete state.seats[id];
    }
    const now = Date.now();
    expire(state, now);
    act(state, owner, input, now, nonce);
    const event = JSON.stringify({
      id: nonce,
      at: now,
      text: state.activity[0]?.text || "Reservation updated.",
    });
    // All validation has succeeded. One transaction commits the whole group;
    // a conflict, timeout or failed save aborts every staged seat change.
    for (const row of locked) {
      const payload = state.seats[row.id]
        ? JSON.stringify(state.seats[row.id])
        : null;
      if ((row.payload || null) === payload) continue;
      row.update({ payload, revision: (row.revision || 0) + 1, event });
      await row.save();
    }
  });
}

export async function expireSeat({ transaction, Seat }, id, nonce) {
  return transaction({}, async () => {
    const row = await Seat.lock(id, { timeout: 5000 });
    const seat = row.payload && JSON.parse(row.payload),
      now = Date.now();
    if (!seat || seat.until > now) return false;
    row.update({
      payload: null,
      revision: (row.revision || 0) + 1,
      event: JSON.stringify({
        id: nonce,
        at: now,
        text: `${id} returned to the seating map.`,
      }),
    });
    await row.save();
    return true;
  });
}
