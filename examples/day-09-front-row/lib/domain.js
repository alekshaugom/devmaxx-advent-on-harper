export const HOLD_MS = 5 * 60 * 1000;
export const TICKET_MS = 60 * 60 * 1000;
export const LIMIT = 4;
export const SEATS = Array.from(
  { length: 120 },
  (_, i) => `${"ABCDEFGHIJ"[Math.floor(i / 12)]}${(i % 12) + 1}`,
);
export function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
export function initial() {
  return { version: 0, seats: {}, activity: [] };
}
// Seed once per shared venue, including existing installations. Never replace visitors.
export function seedGroups(s, now) {
  if (s.seededAt) return false;
  const sizes = [4, 2, 4, 2, 4, 2, 4, 2];
  const rows = [..."BDFHACEGIJ"];
  const groups = [];
  const occupied = new Set(Object.keys(s.seats));
  for (let i = 0; i < sizes.length; i++) {
    const size = sizes[i];
    let chosen;
    for (let offset = 0; offset < rows.length && !chosen; offset++) {
      const row = rows[(i + offset) % rows.length];
      for (const start of [2, 8, 1, 7, 3, 9, 4, 10, 5, 11]) {
        if ((start <= 6 && start + size - 1 > 6) || start + size - 1 > 12)
          continue;
        const ids = Array.from(
          { length: size },
          (_, n) => `${row}${start + n}`,
        );
        if (ids.every((id) => !occupied.has(id))) {
          chosen = ids;
          break;
        }
      }
    }
    // Wait until there is room for all 24; never leave a partially seeded venue.
    if (!chosen) return false;
    chosen.forEach((id) => occupied.add(id));
    groups.push(chosen);
  }
  for (const [i, group] of groups.entries())
    for (const id of group) {
      s.seats[id] = {
        owner: "house",
        status: "sold",
        until: now + TICKET_MS,
        lease: `house-${i}`,
        ticket: `house-${i}`,
        seeded: true,
      };
    }
  s.seededAt = now;
  s.version++;
  log(s, "24 opening reservations added in groups of two and four.", now);
  return true;
}
function log(s, text, now) {
  s.activity.unshift({ text, at: now });
  s.activity.length = Math.min(24, s.activity.length);
}
export function expire(s, now) {
  const ids = Object.keys(s.seats).filter((id) => s.seats[id].until <= now);
  for (const id of ids) delete s.seats[id];
  if (ids.length) {
    s.version++;
    log(s, `${ids.join(", ")} returned to the seating map.`, now);
  }
  return ids.length > 0;
}
export function snapshot(s, owner, now) {
  return {
    version: s.version,
    serverTime: now,
    limit: LIMIT,
    holdMs: HOLD_MS,
    ticketMs: TICKET_MS,
    seats: SEATS.map((id) => {
      const seat = s.seats[id];
      if (!seat || seat.until <= now) return { id, status: "available" };
      const mine = seat.owner === owner;
      return {
        id,
        status: seat.status,
        until: seat.until,
        mine,
        ...(mine ? { lease: seat.lease, ticket: seat.ticket } : {}),
      };
    }),
    activity: s.activity,
  };
}
export function act(s, owner, input, now, nonce) {
  if (!input || !["hold", "confirm", "release", "renew"].includes(input.action))
    fail("Choose a reservation action.");
  if (
    !Array.isArray(input.seats) ||
    input.seats.length < 1 ||
    input.seats.length > LIMIT ||
    new Set(input.seats.map((x) => x?.id)).size !== input.seats.length
  )
    fail("Choose one to four distinct seats.");
  if (input.seats.some((x) => !x || !SEATS.includes(x.id)))
    fail("Choose seats from this venue.");
  const ids = input.seats.map((x) => x.id);
  if (input.action === "hold") {
    if (ids.some((id) => s.seats[id] && s.seats[id].owner !== owner))
      fail("A seat was just taken. Choose another available seat.", 409);
    const owned = Object.values(s.seats).filter(
      (x) => x.owner === owner && x.status === "held",
    ).length;
    const added = ids.filter((id) => !s.seats[id]);
    if (owned + added.length > LIMIT)
      fail(
        "Hold up to four seats per checkout. Confirm or release this selection before choosing more.",
        409,
      );
    if (!added.length) return false;
    for (const id of added)
      s.seats[id] = {
        owner,
        status: "held",
        until: now + HOLD_MS,
        lease: `${nonce}:${id}`,
      };
    log(
      s,
      `${added.join(", ")} ${added.length === 1 ? "is" : "are"} being held for checkout.`,
      now,
    );
  } else {
    // A stale request must never confirm or release a later reservation of the same seat.
    if (
      input.seats.some(
        (x) =>
          !s.seats[x.id] ||
          s.seats[x.id].owner !== owner ||
          s.seats[x.id].lease !== x.lease,
      )
    )
      fail(
        "That reservation has changed or expired. The map has been refreshed.",
        409,
      );
    if (input.action === "renew") {
      if (input.seats.some((x) => s.seats[x.id].status !== "sold" ||
          s.seats[x.id].until <= now || !Number.isFinite(x.until) ||
          s.seats[x.id].until !== x.until))
        fail("That ticket has changed or expired. Check your booklet before renewing.", 409);
      for (const id of ids) s.seats[id].until = Math.max(s.seats[id].until, now + TICKET_MS);
      log(s, `${ids.join(", ")} renewed. Another hour in the room.`, now);
    } else if (input.action === "confirm") {
      const changed = ids.filter((id) => s.seats[id].status === "held");
      if (!changed.length) return false; // Retrying checkout cannot extend the one-hour reservation.
      for (const id of changed)
        Object.assign(s.seats[id], {
          status: "sold",
          until: now + TICKET_MS,
          ticket: nonce,
        });
      log(
        s,
        `${changed.join(", ")} confirmed. Tickets are off the market.`,
        now,
      );
    } else {
      for (const id of ids) delete s.seats[id];
      log(s, `${ids.join(", ")} released back to the seating map.`, now);
    }
  }
  s.version++;
  return true;
}
