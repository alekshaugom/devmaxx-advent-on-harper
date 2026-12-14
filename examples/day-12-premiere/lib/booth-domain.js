export const HOUR = 3600000;
export const LIMITS = {
  seats: 20,
  clips: 3,
  seatMs: 24 * HOUR,
  clipMs: 48 * HOUR,
  sourceBytes: 4_000_000,
  outputBytes: 1_000_000,
  deliveryBytes: 100_000_000,
  maxClips: 180,
  leaseMs: 120000,
};
export function fault(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}
export function fresh() {
  return { seats: [], clips: [], deliveryDay: "", delivered: 0, job: null };
}
export function prune(state, now) {
  state.seats = state.seats.filter((s) => s.expiresAt > now);
  const expired = state.clips.filter((c) => c.expiresAt <= now);
  state.clips = state.clips.filter((c) => c.expiresAt > now);
  if (state.job?.until <= now) state.job = null;
  const day = new Date(now).toISOString().slice(0, 10);
  if (state.deliveryDay !== day) {
    state.deliveryDay = day;
    state.delivered = 0;
  }
  return expired;
}
export function activeClipCount(state, owner, now) {
  return state.clips.filter((c) => c.owner === owner && c.expiresAt > now)
    .length;
}
export function reserve(state, owner, id, now) {
  prune(state, now);
  if (state.job)
    throw fault(
      "The booth is developing another clip. Try again in a moment.",
      429,
    );
  const seat = state.seats.find((s) => s.owner === owner);
  if (!seat && state.seats.length >= LIMITS.seats)
    throw fault("All 20 seats are taken. Come back when a seat opens.", 429);
  if (activeClipCount(state, owner, now) >= LIMITS.clips)
    throw fault(
      "Your seat holds three clips. Delete one of your clips to make room for another.",
      429,
    );
  if (state.clips.length >= LIMITS.maxClips)
    throw fault("The film shelf is full. Please try again later.", 429);
  state.job = {
    id,
    owner,
    until: now + LIMITS.leaseMs,
    seatExpiresAt: seat?.expiresAt ?? null,
  };
}
export function publish(state, owner, id, bytes, now) {
  if (
    state.job?.id !== id ||
    state.job.owner !== owner ||
    state.job.until <= now
  )
    throw fault("This recording session expired. Please try again.", 409);
  if (bytes > LIMITS.outputBytes)
    throw fault("This clip could not fit in the booth’s size limit.", 413);
  let seat = state.seats.find((s) => s.owner === owner && s.expiresAt > now);
  if (state.job.seatExpiresAt && !seat)
    throw fault("Your seat expired while this clip was processing.", 409);
  if (!seat) {
    if (state.seats.filter((s) => s.expiresAt > now).length >= LIMITS.seats)
      throw fault("The booth is full.", 429);
    seat = { owner, claimedAt: now, expiresAt: now + LIMITS.seatMs, used: 0 };
    state.seats.push(seat);
  }
  if (activeClipCount(state, owner, now) >= LIMITS.clips)
    throw fault("Delete a clip to make room for another.", 429);
  seat.used = activeClipCount(state, owner, now) + 1;
  const clip = {
    id,
    owner,
    bytes,
    createdAt: now,
    expiresAt: now + LIMITS.clipMs,
  };
  state.clips.push(clip);
  state.job = null;
  return clip;
}
export function chargeDelivery(state, bytes, now) {
  prune(state, now);
  if (state.delivered + bytes > LIMITS.deliveryBytes)
    throw fault(
      "The booth’s playback allowance is resting until midnight UTC.",
      429,
    );
  state.delivered += bytes;
}
export function view(state, owner, now) {
  const used = activeClipCount(state, owner, now);
  const seat = state.seats.find((s) => s.owner === owner && s.expiresAt > now);
  return {
    seats: state.seats.filter((s) => s.expiresAt > now).length,
    capacity: LIMITS.seats,
    clipLimit: LIMITS.clips,
    slotsRemaining: Math.max(0, LIMITS.clips - used),
    nextSeatAt: state.seats.length
      ? Math.min(...state.seats.map((s) => s.expiresAt))
      : null,
    seat: seat
      ? {
          expiresAt: seat.expiresAt,
          used,
          remaining: Math.max(0, LIMITS.clips - used),
        }
      : null,
    clips: state.clips
      .filter((c) => c.owner === owner && c.expiresAt > now)
      .map(({ owner, ...c }) => c),
    busy: !!state.job,
    storedBytes: state.clips.reduce(
      (n, c) => n + c.bytes + (c.thumbnailBytes || 0),
      0,
    ),
    deliveryRemaining: Math.max(0, LIMITS.deliveryBytes - state.delivered),
  };
}
