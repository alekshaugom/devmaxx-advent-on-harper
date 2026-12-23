export const duration = 8000;
export const commands = [
  "left",
  "right",
  "boost",
  "drop",
  "blizzard",
  "chaos",
  "fireworks",
  "dance",
  "derail",
  "shake",
  "blackout",
  "repair",
];
export function commandFor(text) {
  const key = text.trim().toLowerCase().replace(/^!/, "");
  if (key === "blizzard hard" || key === "snow") return "blizzard";
  if (/^(door [1-4]|window (?:[1-9]|1[0-2]))$/.test(key)) return key;
  if (key.startsWith("throw ")) {
    const [id, x = 200, y = 115, vx = 90, vy = -150, ...rest] = key
      .slice(6)
      .split(" ")
      .map(Number);
    if (
      rest.length ||
      ![id, x, y, vx, vy].every(Number.isInteger) ||
      id < 1 ||
      id > 5 ||
      x < 5 ||
      x > 395 ||
      y < 18 ||
      y > 185 ||
      Math.abs(vx) > 350 ||
      Math.abs(vy) > 350
    )
      throw new RangeError("Try Throw 1 through Throw 5.");
    return ["throw", id, x, y, vx, vy].join(" ");
  }
  return commands.includes(key) ? key : null;
}
// Position is measured in milliseconds along a 28-second loop.
export function position(room, now) {
  const start = room.movedAt || 0;
  const extra =
    2 *
    Math.max(
      0,
      Math.min(now, (room.effects?.boost ?? -duration) + duration) - start,
    );
  return (
    (((room.origin + room.direction * (now - start + extra)) % 28000) + 28000) %
    28000
  );
}
export function apply(room, key, now) {
  if (key === "left" || key === "right" || key === "boost") {
    room.origin = position(room, now);
    room.movedAt = now;
    if (key !== "boost") room.direction = key === "left" ? -1 : 1;
  }
  const [kind, id, x, y, vx, vy] = key.split(" ");
  if (kind === "repair") {
    for (const name of Object.keys(room.effects)) {
      if (/^(window |door |throw |derail|blackout)/.test(name))
        delete room.effects[name];
    }
  } else if (kind === "throw") {
    room.effects["throw " + id] = { at: now, x: +x, y: +y, vx: +vx, vy: +vy };
  } else if (
    (kind === "door" || kind === "window") &&
    room.effects[key] != null
  ) {
    delete room.effects[key];
  } else if (key !== "left" && key !== "right") room.effects[key] = now;
  room.last = { key, at: now };
}

// Use the same release point and velocity on every screen, independent of frame rate.
export function elfPose(i, ms, effects = {}) {
  const t = ms / 1000;
  const homeX = 60 + i * 70 + 18 * Math.sin(t * 0.7 + i),
    homeY = 183 + 2 * Math.sin(i * 4 + t * 0.3);
  const flight = effects["throw " + (i + 1)];
  const age = (ms - flight?.at) / 1000;
  if (age >= 0 && age < 5) {
    const elapsed = Math.min(age, 2);
    const unbounded =
      flight.x - 6 + (flight.vx * (1 - Math.exp(-elapsed * 1.4))) / 1.4;
    const x = 6 + 388 - Math.abs((((unbounded % 776) + 776) % 776) - 388);
    let y = flight.y,
      v = flight.vy,
      remaining = elapsed;
    // Resolve contacts analytically under constant gravity, losing speed on each bounce.
    for (let j = 0; j < 8; j++) {
      const hit = (Math.sqrt(v * v + 1200 * (185 - y)) - v) / 600;
      if (hit > remaining) {
        y += v * remaining + 300 * remaining * remaining;
        break;
      }
      remaining -= hit;
      v = -(v + 600 * hit) * 0.42;
      y = 185;
      if (Math.abs(v) < 12) break;
    }
    const back = Math.max(0, (age - 2) / 3);
    return {
      x: x + (homeX - x) * back,
      y: Math.max(17, y + (homeY - y) * back),
      angle:
        elapsed < 1.4
          ? (Math.sign(flight.vx || 1) * Math.PI * 2 * elapsed) / 1.4
          : 0,
    };
  }
  const dance = ms - (effects.dance ?? -Infinity) < duration;
  return {
    x: homeX,
    y: homeY - (dance ? Math.abs(Math.sin(t * 6 + i)) * 23 : 0),
    angle: dance ? 0.52 * Math.sin(t * 12 + i) : 0,
  };
}
