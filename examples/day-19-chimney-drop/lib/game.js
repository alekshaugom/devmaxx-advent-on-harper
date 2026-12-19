// Dimensions are canvas pixels, time is in milliseconds. A gift keeps
// Santa's horizontal velocity while gravity pulls it toward the street.
export const origin = 104,
  cooldown = 650,
  ground = 620,
  lives = 5;
export const levels = [
  { name: "Snowy Suburbs", speed: 0.073, spacing: 124, radius: 20, jitter: 13 },
  { name: "London", speed: 0.096, spacing: 80, radius: 15, jitter: 6 },
  { name: "Shirakawa-go", speed: 0.121, spacing: 101, radius: 11, jitter: 12 },
];
// Integrate the selected pace in fifths of a millisecond. Both the browser
// and Harper replay the same ordered arrow presses, independent of frame rate.
export const baseGear = 5,
  maxGear = 8;
export const flightClock = () => ({ gear: baseGear, at: 0, ticks: 0 });
const ticksAt = (clock, ms) => clock.ticks + (ms - clock.at) * clock.gear;
export const flightTime = (clock, ms) =>
  Math.floor(ticksAt(clock, ms) / baseGear);
export function shiftGear(clock, at, direction) {
  const gear = clock.gear + direction;
  if (
    !Number.isSafeInteger(at) ||
    at < clock.at ||
    ![1, -1].includes(direction) ||
    gear < baseGear ||
    gear > maxGear
  )
    throw Object.assign(Error("Invalid speed change."), { statusCode: 400 });
  return { gear, at, ticks: ticksAt(clock, at) };
}
export const distance = (level, t) => levels[level].speed * t;
export const height = (age) => 70 + 140 * (age / ground) ** 2;
export function roof(level, seed, i) {
  const { spacing, jitter, radius } = levels[level];
  let n = Math.imul(seed + i, 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b) >>> 0;
  const y =
    level === 0 ? 140 : level === 1 ? 129 + (n % 3) * 6 : 113 + (n % 4) * 7;
  const x = 218 + i * spacing + (i === 0 ? 0 : (n % (2 * jitter + 1)) - jitter);
  return {
    x,
    y,
    i,
    radius,
    fall: Math.round(ground * Math.sqrt((y - 70) / 140)),
  };
}
export function initial() {
  return {
    seq: 0,
    last: -cooldown,
    previous: -2,
    elapsed: 0,
    score: 0,
    streak: 0,
    best: 0,
    misses: 0,
    hits: 0,
  };
}
// Resolve each roof once, when the trailing edge crosses the delivery line.
// A gift on the ground and an empty chimney are the same missed delivery.
export function advance(level, seed, state, elapsed) {
  let next = state;
  while (next.misses < lives) {
    const target = roof(level, seed, next.hits + next.misses);
    if (target.x + target.radius >= origin + distance(level, elapsed)) break;
    next = {
      ...next,
      misses: next.misses + 1,
      streak: 0,
      score: Math.max(0, next.score - 50),
    };
  }
  return { ...next, elapsed };
}
export function drop(level, seed, state, t, gear = baseGear) {
  if (
    state.misses >= lives ||
    !Number.isSafeInteger(t) ||
    t < state.elapsed ||
    t - state.last < cooldown
  )
    throw Object.assign(Error("Invalid drop."), { statusCode: 400 });
  const released = { ...state, last: t, seq: state.seq + 1 };
  const nearest = Math.round(
    (origin + distance(level, t + ground) - 218) / levels[level].spacing,
  );
  for (let i = Math.max(0, nearest - 1); i <= nearest + 1; i++) {
    const target = roof(level, seed, i);
    const error = Math.abs(
      target.x - origin - distance(level, t + target.fall),
    );
    if (error > target.radius) continue;
    const next = advance(level, seed, released, t + target.fall);
    if (next.misses === lives || i !== next.hits + next.misses) break;
    next.streak++;
    next.best = Math.max(next.best, next.streak);
    next.previous = i;
    next.hits++;
    const perfect = error <= target.radius / 3;
    const points =
      ((perfect ? 150 : 100) * Math.min(5, next.streak) * gear) / baseGear;
    next.score += points;
    return { t, next, points, perfect, delay: target.fall, i };
  }
  return {
    t,
    next: advance(level, seed, released, t + ground),
    points: 0,
    delay: ground,
  };
}
