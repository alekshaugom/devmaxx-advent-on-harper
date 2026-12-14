import { latLngToCell, gridDisk, cellToBoundary, polygonToCells } from "h3-js";
import { venues } from "./venues.js";
import roster from "./roster.json" with { type: "json" };
import { nodes, segments, bounds, route, snap, distance } from "./roads.js";
// Include empty cells and a one-cell border so coverage reaches every service-area edge.
export const serviceCells = [
  ...new Set(
    polygonToCells(
      [
        [bounds[0], bounds[1]],
        [bounds[2], bounds[1]],
        [bounds[2], bounds[3]],
        [bounds[0], bounds[3]],
      ],
      8,
      true,
    ).flatMap((cell) => gridDisk(cell, 1)),
  ),
].map((cell) => ({ cell, boundary: cellToBoundary(cell, true) }));
export const fail = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};
export const MAX_RIDERS = 35,
  MAX_WAITING = 115,
  MAX_CARS = 18,
  MAX_FLEET = 30;
const riders = roster.slice(0, -8).map((r) => r.name),
  drivers = roster.slice(-8).map((r) => r.name);
const core = nodes.filter(
  (n) =>
    n[0] > bounds[0] + 0.002 &&
    n[0] < bounds[2] - 0.002 &&
    n[1] > bounds[1] + 0.002 &&
    n[1] < bounds[3] - 0.002,
);
function random(s) {
  s.seed = (s.seed * 1664525 + 1013904223) >>> 0;
  return s.seed / 4294967296;
}
function location(s) {
  return core[Math.floor(random(s) * core.length)].slice(0, 2);
}
function log(s, message) {
  s.log.unshift({ at: s.time, message });
  s.log = s.log.slice(0, 16);
}
// Restrict event arrivals to street frontage, never a broad circular neighborhood.
export const venueFrontages = new Map(
  venues.map((v) => {
    const points = [];
    for (const edge of segments) {
      const a = nodes[edge.a],
        b = nodes[edge.b];
      if (!v.streets.includes(a[2]) || !v.streets.includes(b[2])) continue;
      const steps = Math.max(1, Math.ceil(edge.length / 8));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        if (distance(p, v.point) < v.frontageRadius) points.push(p);
      }
    }
    if (points.length < 20)
      throw new Error(`Insufficient connected street frontage for ${v.id}`);
    return [v.id, points];
  }),
);
function crowdPosition(s, venue) {
  const candidates = venueFrontages.get(venue.id);
  let best = null,
    bestSpace = -1;
  for (let i = 0; i < 80; i++) {
    const pos = candidates[Math.floor(random(s) * candidates.length)];
    const space = Math.min(
      100,
      ...s.people
        .filter((r) => !["trip", "done"].includes(r.state))
        .map((r) => distance(r.pos, pos)),
    );
    if (space > bestSpace) {
      best = pos;
      bestSpace = space;
    }
    if (space >= 16) break;
  }
  return best.slice();
}
function spawn(s, hotspot = null) {
  const waiting = s.people.filter((r) => !["trip", "done"].includes(r.state));
  if (waiting.length >= (hotspot ? MAX_WAITING : MAX_RIDERS)) return;
  // Fictional game riders reuse the Harper first-name pool as the crowd grows.
  const counts = new Map(
    riders.map((name) => [
      name,
      s.people.filter((r) => r.name === name && r.state !== "done").length,
    ]),
  );
  const name = riders.reduce(
    (best, name) => (counts.get(name) < counts.get(best) ? name : best),
    riders[0],
  );
  let pos = location(s);
  if (hotspot) pos = crowdPosition(s, hotspot);
  else {
    for (
      let i = 0;
      i < 60 && waiting.some((r) => distance(r.pos, pos) < 100);
      i++
    )
      pos = location(s);
  }
  const rider = {
    id: ++s.serial,
    name,
    pos,
    pickupName: snap(pos).name,
    state: "ready",
    destination: null,
    car: null,
    declined: [],
    fare: 0,
  };
  s.people.push(rider);
  return rider;
}
export function initial(now = Date.now(), seed = 913) {
  const s = {
    version: 1,
    seed,
    serial: 0,
    revision: 0,
    createdAt: now,
    expiresAt: now + 3600000,
    lastTick: now,
    lastSeen: now,
    time: 0,
    nextSpawn: 4,
    nextCarAt: 12,
    earnings: 0,
    completed: 0,
    paused: false,
    speed: 1,
    people: [],
    cars: [],
    log: [],
    receipts: [],
    metrics: { pings: 0, matches: 0, candidates: 0, matchMs: 0 },
  };
  for (let i = 0; i < 20; i++) spawn(s);
  for (let i = 0; i < 8; i++)
    s.cars.push({
      id: i + 1,
      name: drivers[i],
      pos: location(s),
      state: "free",
      rider: null,
      route: null,
      index: 0,
      speed: 0,
      stopUntil: 0,
      idleUntil: 12 + i * 5,
      lastPing: now,
      heading: 0,
    });
  return s;
}
const entryNodes = nodes.filter(
  (n) =>
    n[0] < bounds[0] + 0.002 ||
    n[0] > bounds[2] - 0.002 ||
    n[1] < bounds[1] + 0.002 ||
    n[1] > bounds[3] - 0.002,
);
function addCar(s, now, recruited = false) {
  if (s.cars.length >= (recruited ? MAX_FLEET : MAX_CARS)) return;
  const id = Math.max(...s.cars.map((c) => c.id)) + 1;
  const c = {
    id,
    name: drivers[(id - 1) % drivers.length],
    pos: entryNodes[Math.floor(random(s) * entryNodes.length)].slice(0, 2),
    state: "free",
    rider: null,
    route: null,
    index: 0,
    speed: 0,
    stopUntil: 0,
    idleUntil: 0,
    lastPing: now,
    heading: 0,
  };
  const waiting = s.people.filter((r) =>
    ["ready", "waiting"].includes(r.state),
  );
  plan(
    c,
    waiting.length
      ? waiting[Math.floor(random(s) * waiting.length)].pos
      : location(s),
  );
  if (recruited) c.joinedAt = s.time;
  s.cars.push(c);
  log(
    s,
    `${c.name} joined the shift. ${s.cars.length} cars are now on the map.`,
  );
  return c;
}
function plan(c, to) {
  c.route = route(c.pos, to);
  c.index = 0;
  c.speed = 0;
  c.stopUntil = 0;
}
export function match(s, r, now = Date.now()) {
  const started = performance.now(),
    buckets = new Map();
  for (const c of s.cars.filter(
    (c) =>
      c.state === "free" &&
      now - c.lastPing <= 5000 &&
      !r.declined.includes(c.id),
  )) {
    const cell = latLngToCell(c.pos[1], c.pos[0], 8);
    if (!buckets.has(cell)) buckets.set(cell, []);
    buckets.get(cell).push(c);
  }
  const center = latLngToCell(r.pos[1], r.pos[0], 8);
  let candidates = [];
  for (let radius = 0; radius <= 8; radius++) {
    candidates = gridDisk(center, radius).flatMap(
      (cell) => buckets.get(cell) || [],
    );
    if (
      candidates.length >= 3 ||
      candidates.length === s.cars.filter((c) => c.state === "free").length
    )
      break;
  }
  const ranked = candidates
    .map((c) => ({ c, path: route(c.pos, r.pos) }))
    .sort((a, b) => a.path.metres - b.path.metres || a.c.id - b.c.id);
  s.metrics.candidates = ranked.length;
  s.metrics.matchMs = performance.now() - started;
  s.metrics.matches++;
  if (!ranked.length) {
    r.state = "waiting";
    return;
  }
  const { c, path } = ranked[0];
  c.state = "offer";
  c.rider = r.id;
  c.speed = 0;
  c.route = null;
  r.car = c.id;
  r.state = "offer";
  r.offer = ++s.serial;
  r.pickupMetres = path.metres;
  r.pickupSeconds = Math.ceil(path.metres / 8);
  r.fare = Math.round(
    (5 + route(r.pos, r.destination.pos).metres * 0.003) * 100,
  );
  log(s, `${c.name} received ${r.name}’s request.`);
}
export function supportStatus(s) {
  const demand = s.people.filter((r) =>
      ["ready", "waiting"].includes(r.state),
    ).length,
    free = s.cars.filter((c) => c.state === "free").length;
  const call = s.driverCall,
    pending = !!call && call.joined < call.target,
    cooldown = call ? Math.max(0, Math.ceil(45 - (s.time - call.at))) : 0;
  const highDemand = demand >= 12 && demand > free * 2;
  return {
    demand,
    free,
    highDemand,
    pending,
    cooldown,
    eligible: highDemand && !pending && !cooldown && s.cars.length < MAX_FLEET,
    full: s.cars.length >= MAX_FLEET,
  };
}
export function action(s, input, now = Date.now()) {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    ![
      "request",
      "accept",
      "decline",
      "pause",
      "speed",
      "rush",
      "recruit",
    ].includes(input.action)
  )
    fail("Choose a valid action.");
  const allowed = [
    "id",
    "action",
    "command",
    "rider",
    "offer",
    "destination",
    "value",
    "venue",
  ];
  if (Object.keys(input).some((k) => !allowed.includes(k)))
    fail("Unexpected action fields.");
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(input.command || ""))
    fail("A retry-safe command ID is required.");
  const signature = JSON.stringify(
    Object.fromEntries(
      Object.entries(input)
        .filter(([k]) => k !== "id")
        .sort(([a], [b]) => a.localeCompare(b)),
    ),
  );
  const old = s.receipts.find((x) => x.command === input.command);
  if (old) {
    if (old.signature !== signature)
      fail("Command ID already used for another action.", 409);
    return false;
  }
  const r = s.people.find((r) => r.id === input.rider);
  if (input.action === "request") {
    if (!r || r.state !== "ready")
      fail("This rider already requested a ride.", 409);
    const destination = snap(input.destination);
    if (distance(r.pos, destination.pos) < 30)
      fail("Choose a destination at least 30 metres away.");
    r.destination = destination;
    match(s, r, now);
  } else if (["accept", "decline"].includes(input.action)) {
    const c = s.cars.find((c) => c.id === r?.car);
    if (
      !r ||
      r.state !== "offer" ||
      input.offer !== r.offer ||
      c?.state !== "offer" ||
      c.rider !== r.id
    )
      fail("That offer is no longer available.", 409);
    if (input.action === "accept") {
      plan(c, r.pos);
      c.state = "pickup";
      r.state = "pickup";
      log(s, `${c.name} accepted. Returning to ${r.name}’s phone.`);
    } else {
      c.state = "free";
      c.rider = null;
      c.idleUntil = s.time + 15;
      r.declined.push(c.id);
      r.car = null;
      log(s, `${c.name} declined. Looking for another driver.`);
      match(s, r, now);
    }
  } else if (input.action === "pause") {
    if (typeof input.value !== "boolean") fail("Choose pause or resume.");
    s.paused = input.value;
  } else if (input.action === "speed") {
    if (![1, 3].includes(input.value)) fail("Choose real time or 3×.");
    s.speed = input.value;
  } else if (input.action === "recruit") {
    const support = supportStatus(s);
    if (support.pending || support.cooldown)
      fail("Drivers have been notified. Give them a moment.", 429);
    if (support.full) fail("All off-shift drivers are already here.", 409);
    if (!support.highDemand)
      fail("There are enough available drivers right now.", 409);
    s.driverCall = {
      at: s.time,
      target: Math.min(3, MAX_FLEET - s.cars.length),
      joined: 0,
      carIds: [],
      rewarded: false,
    };
    log(s, "Simulated push sent to off-shift drivers. Help is on the way.");
  } else {
    const venue = venues.find((v) => v.id === (input.venue || "ball"));
    if (!venue) fail("Choose one of the four rush venues.");
    s.rushCooldowns ??= {};
    if (
      s.rushCooldowns[venue.id] !== undefined &&
      s.time - s.rushCooldowns[venue.id] < 60
    )
      fail(
        `${venue.name} is already gathering a crowd. Try again after its countdown.`,
        429,
      );
    const waiting = s.people.filter(
      (r) => !["trip", "done"].includes(r.state),
    ).length;
    const reserved = (s.rushes || []).reduce(
      (n, r) => n + Math.max(0, (r.target || 0) - (r.emitted || 0)),
      0,
    );
    const capacity = MAX_WAITING - waiting - reserved;
    if (capacity < 10)
      fail(
        "The streets are full. Help some riders leave before starting another rush.",
        409,
      );
    const target = Math.min(capacity, 10 + Math.floor(random(s) * 11));
    s.rushCooldowns[venue.id] = s.time;
    s.rushes = [
      ...(s.rushes || []).filter((r) => r.venue !== venue.id),
      {
        venue: venue.id,
        name: venue.name,
        at: s.time,
        until: s.time + 30,
        target,
        emitted: 0,
        riders: [],
      },
    ];
    log(
      s,
      `${venue.name} is letting out: ${target} riders will arrive on adjacent streets over 30 seconds.`,
    );
  }
  s.receipts.push({ command: input.command, signature });
  s.receipts = s.receipts.slice(-100);
  s.lastSeen = now;
  s.revision++;
  return true;
}
function move(s, c, dt) {
  if (!c.route) return false;
  const p = c.route.points;
  if (s.time < c.stopUntil) return false;
  c.speed = Math.min(8, c.speed + dt * 2);
  let budget = dt * c.speed;
  while (budget > 0 && c.index < p.length - 1) {
    const end = p[c.index + 1],
      d = distance(c.pos, end);
    if (d > 0.01)
      c.heading =
        (Math.atan2(
          (end[0] - c.pos[0]) * Math.cos((end[1] * Math.PI) / 180),
          end[1] - c.pos[1],
        ) *
          180) /
        Math.PI;
    if (d <= budget) {
      c.pos = end.slice();
      c.index++;
      budget -= d;
      if (c.index < p.length - 1 && c.route.stops[c.index] && d > 0.1) {
        c.stopUntil = s.time + 1.5;
        c.speed = 0;
        return false;
      }
    } else {
      const f = budget / d;
      c.pos = [
        c.pos[0] + (end[0] - c.pos[0]) * f,
        c.pos[1] + (end[1] - c.pos[1]) * f,
      ];
      budget = 0;
    }
  }
  return c.index >= p.length - 1;
}
export function tick(s, now = Date.now()) {
  if (now - s.lastTick < 450) return false;
  const dt = Math.min(1, (now - s.lastTick) / 1000) * s.speed;
  s.lastTick = now;
  // Short outages resume from saved positions; no teleporting to catch up.
  for (const c of s.cars) {
    c.lastPing = now;
    s.metrics.pings++;
  }
  if (s.paused) {
    s.revision++;
    return true;
  }
  s.time += dt;
  const call = s.driverCall;
  if (call && call.joined < call.target) {
    const due = Math.min(
      call.target,
      Math.floor((s.time - call.at + 1e-7) / 3),
    );
    while (call.joined < due) {
      const car = addCar(s, now, true);
      if (!car) break;
      call.carIds.push(car.id);
      call.joined++;
    }
    if (call.joined === call.target && !call.rewarded) {
      call.rewarded = true;
      call.completedAt = s.time;
      call.bonus = call.joined * 500;
      s.earnings += call.bonus;
      s.dispatchBonus = (s.dispatchBonus || 0) + call.bonus;
      log(
        s,
        `Nice work! ${call.joined} drivers joined. +$${call.bonus / 100} dispatch bonus.`,
      );
    }
  }
  for (const rush of s.rushes || []) {
    if (!rush.target || rush.emitted >= rush.target) continue;
    const venue = venues.find((v) => v.id === rush.venue);
    const due = Math.min(
      rush.target,
      Math.floor(((s.time - rush.at + 1e-7) / 30) * rush.target),
    );
    while (rush.emitted < due) {
      const rider = spawn(s, venue);
      if (!rider) break;
      rider.rushVenue = venue.id;
      rider.arrivedAt = s.time;
      rider.rushUntil = s.time + 5;
      rush.riders.push(rider.id);
      rush.emitted++;
    }
    if (rush.emitted === rush.target)
      log(
        s,
        `${rush.target} riders have come out of ${venue.name}. Help them get home.`,
      );
  }
  s.nextCarAt ??= s.time + 12;
  if (s.time >= s.nextCarAt) {
    const demand = s.people.filter((r) => r.state !== "done").length;
    if (
      !supportStatus(s).pending &&
      s.cars.length < Math.min(MAX_CARS, Math.ceil(demand / 2))
    )
      addCar(s, now);
    s.nextCarAt = s.time + 12;
  }
  for (const c of s.cars) {
    const r = s.people.find((r) => r.id === c.rider);
    if (c.state === "offer") continue;
    if (c.state === "boarding") {
      if (s.time >= c.stopUntil) {
        plan(c, r.destination.pos);
        c.state = "trip";
        r.state = "trip";
      }
      continue;
    }
    if (c.state === "free" && !c.route) {
      if (s.time < c.idleUntil) continue;
      plan(c, location(s));
    }
    if (move(s, c, dt)) {
      c.route = null;
      c.speed = 0;
      if (c.state === "pickup") {
        c.state = "boarding";
        r.state = "boarding";
        c.stopUntil = s.time + 3;
      } else if (c.state === "trip") {
        r.state = "done";
        r.completedAt = s.time;
        s.completed++;
        s.earnings += r.fare + 200;
        c.state = "free";
        c.rider = null;
        c.idleUntil = s.time + 20 + random(s) * 20;
        log(
          s,
          `${r.name} arrived. $${((r.fare + 200) / 100).toFixed(2)} earned.`,
        );
      } else c.idleUntil = s.time + 20 + random(s) * 30;
    }
  }
  for (const r of s.people.filter((r) => r.state === "waiting"))
    match(s, r, now);
  if (s.time >= s.nextSpawn) {
    spawn(s);
    s.nextSpawn = s.time + 4;
  }
  while (
    s.people.filter((r) => !["trip", "done"].includes(r.state)).length < 5
  ) {
    const n = s.people.length;
    spawn(s);
    if (n === s.people.length) break;
  }
  s.people = s.people.filter(
    (r) => r.state !== "done" || s.time - r.completedAt < 60,
  );
  s.revision++;
  return true;
}
export function snapshot(s, now = Date.now()) {
  const { ownerHash, receipts, seed, ...visible } = s;
  return {
    ...visible,
    people: s.people.map((r) => ({ ...r, name: r.name.split(" ")[0] })),
    log: s.log.map((entry) => ({
      ...entry,
      message: roster.reduce(
        (message, person) =>
          message.replaceAll(person.name, person.name.split(" ")[0]),
        entry.message,
      ),
    })),
    support: supportStatus(s),
    serverTime: now,
    bounds,
    cells: serviceCells,
    cars: s.cars.map((c) => ({
      ...c,
      name: c.name.split(" ")[0],
      route: c.route
        ? { ...c.route, points: [c.pos, ...c.route.points.slice(c.index + 1)] }
        : null,
      index: undefined,
    })),
  };
}
