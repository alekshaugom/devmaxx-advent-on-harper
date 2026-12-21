import {
  factory,
  step,
  readings,
  initial,
  ingest,
  processBatch,
  fail,
} from "./shared.js";
// Sequence IDs are generated internally. The short receipt is only for these trusted frames.
const hash = (x) => String(JSON.parse(x).seq);
const names = [
  "Pip",
  "Clover",
  "Kevin",
  "Dot",
  "Bernard",
  "Mabel",
  "Fig",
  "Gus",
];
const defaults = { lease: 8000, heartbeat: 2000 };
function note(s, text) {
  s.events.unshift({ at: s.now, text });
  s.events.length = Math.min(14, s.events.length);
}
export function start(now) {
  const f = factory();
  // Run at standard speed with cooling on both hot lines and the shared wrapper.
  for (const i of [1, 6, 8]) f.machines[i].cooling = true;
  const s = {
    now,
    f,
    metrics: initial(now),
    jobs: [],
    done: [],
    events: [],
    serial: 0,
    orders: 0,
    elves: names.map((name, i) => ({
      name,
      hired: true,
      until: 0,
      count: 0,
      beat: 0,
    })),
    delivered: 0,
    late: 0,
    recovered: 0,
    blocked: 0,
    dead: 0,
    nextRush: now + 120000,
    awake: now + 150000,
    fullCrew: true,
    cooldown: 0,
    nextOrder: 0,
  };
  enqueue(s, 6, now, "mix");
  note(s, "Morning shift · six toys due now");
  return s;
}
function enqueue(s, count, due, line, rush = false) {
  const order = ++s.orders;
  for (let i = 0; i < count; i++)
    s.jobs.push({
      id: ++s.serial,
      order,
      due,
      line: line === "mix" ? (i % 2 ? "wood" : "bear") : line,
      attempt: 0,
      rush,
      owner: null,
    });
  s.jobs.sort((a, b) => a.due - b.due || a.id - b.id);
  return order;
}
function fault(s, i, type) {
  const e = s.elves[i];
  e.mode = type;
  e.until = s.now + { freeze: 13000, abduct: 23000, break: 10000 }[type];
  const j = s.jobs.find((j) => j.owner === i);
  if (type === "freeze" && j) e.stale = { id: j.id, token: j.attempt };
  if (j && type !== "break") j.lost = s.now;
  note(
    s,
    e.name +
      {
        abduct: " vanished mid-shift.",
        freeze: " froze. Heartbeats stopped.",
        break: " called a cocoa break.",
      }[type],
  );
}
function rush(s, settings = defaults) {
  const order = enqueue(s, 18, s.now, "mix", true);
  s.rush = {
    ...settings,
    order,
    start: s.now,
    delivered: 0,
    cost: 0,
    worst: 0,
    duplicates: 0,
    failures: 0,
  };
  s.nextRush = s.now + 240000;
  note(s, "Christmas Eve rush · 18 toys just came due");
}
// Upgrade existing shifts once. Subsequent clock-outs are intentional.
function staff(s) {
  if (s.fullCrew) return;
  for (const i of [6, 7]) s.elves[i].hired = true;
  s.fullCrew = true;
}
function applyPace(m) {
  const requested = m.targetSpeed ?? 100;
  // At high speed a blocked line can jam and overheated kits can be lost.
  m.speed = Math.min(
    requested,
    m.temperature >= 68 ? 80 : m.congestion >= 6 ? 125 : 150,
  );
}
export function command(s, b) {
  staff(s);
  if (b.action === "speed") {
    if (
      !Number.isInteger(b.station) ||
      !s.f.machines[b.station] ||
      ![50, 75, 100, 125, 150].includes(b.speed)
    )
      fail("Choose a machine and a listed speed.");
    const m = s.f.machines[b.station];
    m.targetSpeed = b.speed;
    applyPace(m);
    note(s, m.name + " set to " + b.speed + "%.");
    return;
  }
  const now = s.now;
  if (b.action === "order") {
    if (
      ![1, 2, 4, 8].includes(b.count) ||
      !["bear", "wood", "mix"].includes(b.line) ||
      ![0, 10, 30, 60, 300, 3600].includes(b.delay)
    )
      fail("Choose a listed order size, toy and delay.");
    if (now < s.nextOrder || s.jobs.length + b.count > 40)
      fail("The order desk is busy. Try again in a few seconds.", 429);
    const id = enqueue(s, b.count, now + b.delay * 1000, b.line);
    s.nextOrder = now + 2000;
    note(s, "Order #" + id + " · " + b.count + " scheduled");
    return id;
  }
  if (now < s.cooldown) fail("The floor needs a few seconds to recover.", 429);
  const e = Number.isInteger(b.elf) && s.elves[b.elf];
  if (b.action === "rush") {
    if (s.rush && (!s.rush.end || now - s.rush.start < 90000))
      fail("Let the rush finish and the crew reset.", 409);
    const { lease = 8000, heartbeat = 2000 } = b;
    if (
      ![4000, 8000, 16000].includes(lease) ||
      ![1000, 2000, 5000].includes(heartbeat)
    )
      fail("Choose the listed timing options.");
    rush(s, { lease, heartbeat });
  } else if (b.action === "jam") {
    const m = s.f.machines[2];
    m.jammed = true;
    m.repair = 18;
    note(s, "Fluff injector jammed · repairs underway");
  } else if (b.action === "hire" || b.action === "release") {
    if (!e || e.hired === (b.action === "hire") || e.until > now)
      fail("Choose an available elf.", 409);
    if (
      e.hired &&
      (s.elves.filter((x) => x.hired).length <= 3 ||
        s.jobs.some((j) => j.owner === b.elf))
    )
      fail("Keep three elves and release only idle staff.", 409);
    e.hired = !e.hired;
    note(s, e.name + (e.hired ? " clocked in." : " clocked out."));
  } else if (
    ["break", "freeze", "abduct"].includes(b.action) &&
    e?.hired &&
    e.until <= now
  ) {
    if (s.elves.filter((x) => x.hired && x.until <= now).length < 3)
      fail("Keep two elves on duty.", 409);
    fault(s, b.elf, b.action);
  } else fail("Select an elf on duty.");
  s.cooldown = now + 6000;
}
// The receipt and the toy leave the active set in the same Harper transaction.
export function deliver(s, id, i, token) {
  const j = s.jobs.find((x) => x.id === id);
  if (!j || j.owner !== i || j.attempt !== token || j.expires <= s.now) {
    s.blocked++;
    note(s, "Stale claim refused for toy " + id + ".");
    return false;
  }
  if (!j.wrapped) return false;
  s.elves[i].count++;
  s.delivered++;
  const delay = s.now - j.due;
  if (delay > 65000) s.late++;
  if (j.rush) {
    s.rush.delivered++;
    s.rush.latest = Math.max(s.rush.latest || 0, delay);
  }
  finish(s, j, "sent");
  return true;
}
function finish(s, j, status) {
  s.jobs.splice(s.jobs.indexOf(j), 1);
  s.done.unshift({ ...j, status, at: s.now });
  s.done.length = Math.min(90, s.done.length);
  if (!s.jobs.some((x) => x.order === j.order))
    note(
      s,
      "Order #" +
        j.order +
        " closed · " +
        (s.done.some((x) => x.order === j.order && x.status === "review")
          ? "needs review"
          : "at the dock"),
    );
}
function workers(s) {
  const now = s.now;
  for (const [i, e] of s.elves.entries()) {
    if (!e.hired || e.until > now) continue;
    if (e.stale) {
      deliver(s, e.stale.id, i, e.stale.token);
      delete e.stale;
    }
    e.mode = null;
    const j = s.jobs.find((x) => x.owner === i);
    const { heartbeat, lease } = j?.rush ? s.rush : defaults;
    if (now - e.beat >= heartbeat) {
      e.beat = now;
      if (j && j.expires > now) j.expires = now + lease;
    }
  }
  for (const j of [...s.jobs]) {
    if (j.owner === null) continue;
    if (j.expires <= now) {
      const elapsed = now - (j.lost ?? j.expires - j.lease);
      if (j.rush) s.rush.worst = Math.max(s.rush.worst, elapsed);
      if (j.claims?.length) j.claims.at(-1).expired = now;
      j.owner = null;
      delete j.lost;
      s.recovered++;
      if (j.attempt >= 4) {
        s.dead++;
        if (j.rush) s.rush.failures++;
        finish(s, j, "review");
        note(s, "Toy " + j.id + " needs review after four attempts.");
        continue;
      }
      j.retry = now + 1000 * 2 ** (j.attempt - 1) + ((j.id * 317) % 1000);
      note(
        s,
        "Toy " +
          j.id +
          " released after " +
          Math.ceil(elapsed / 1000) +
          "s · retry queued",
      );
    } else if (j.wrapped && s.elves[j.owner].until <= now)
      deliver(s, j.id, j.owner, j.attempt);
  }
  const busy = new Set(s.jobs.map((j) => j.owner));
  for (const [i, e] of s.elves.entries()) {
    if (!e.hired || e.until > now || busy.has(i)) continue;
    const j = s.jobs.find(
      (x) => x.owner === null && x.due <= now && !(x.retry > now),
    );
    if (!j) break;
    j.owner = i;
    (j.claims ??= []).push({ owner: i, at: now });
    j.lease = (j.rush ? s.rush : defaults).lease;
    j.expires = now + j.lease;
    j.attempt++;
    if (j.rush && j.attempt > 1) s.rush.cost += 3;
    e.beat = now;
    if (j.attempt > 1) note(s, e.name + " took over toy " + j.id + ".");
  }
}
function floor(s) {
  // Throttle before the defect threshold so long-running shifts never lose a kit.
  for (const m of s.f.machines) applyPace(m);
  const claim = (line) => {
    const j = s.jobs.find(
      (x) =>
        x.line === line &&
        !x.started &&
        x.owner !== null &&
        s.elves[x.owner].until <= s.now,
    );
    if (!j) return null;
    j.started = true;
    return { id: j.id, line };
  };
  // Two factory seconds per scheduler second. A kit already on a belt survives a handoff.
  for (let k = 0; k < 10; k++) step(s.f, 0.2, claim);
  for (const gift of s.f.dispatched) {
    const j = s.jobs.find((x) => x.id === gift.id);
    if (j) j.wrapped = true;
  }
}
function sample(s) {
  let p = s.metrics;
  processBatch(p, s.now);
  if (p.expiresAt <= s.now || p.accepted >= 1800)
    p = s.metrics = initial(s.now);
  ingest(
    p,
    [{ at: s.now, seq: p.accepted + 1, readings: readings(s.f) }],
    hash,
    s.now,
  );
  p.raw = p.raw.slice(-30);
  // This internal producer has no external retries. Keep only recent receipts.
  delete p.receipts[p.accepted - 32];
  delete p.saved?.[p.accepted - 32];
  for (const [key, row] of Object.entries(p.rollups))
    if (row.at < s.now - (row.resolution === "hour" ? 3600000 : 120000))
      delete p.rollups[key];
}
export function advance(s, to) {
  staff(s);
  // Never replay hours of simulated production after downtime.
  if (to - s.now > 30000) s.now = to - 1000;
  while (s.now + 1000 <= to) {
    s.now += 1000;
    if (s.now >= s.nextRush && s.awake > s.now && (!s.rush || s.rush.end))
      rush(s);
    const r = s.rush;
    workers(s);
    if (r && !r.end) {
      r.cost += s.elves.filter((e) => e.hired).length;
      for (const [after, type] of [
        [3000, "abduct"],
        [7000, "freeze"],
      ]) {
        if (s.now - r.start >= after && !r[type]) {
          const j = s.jobs.find(
            (j) =>
              j.rush && j.owner !== null && s.elves[j.owner].until <= s.now,
          );
          if (j) {
            r[type] = true;
            fault(s, j.owner, type);
          }
        }
      }
      if (r.delivered + r.failures === 18) {
        r.end = s.now;
        const receipts = s.done.filter(
          (j) => j.order === r.order && j.status === "sent",
        );
        r.duplicates =
          receipts.length - new Set(receipts.map((j) => j.id)).size;
        r.pass =
          receipts.length === 18 &&
          r.delivered === 18 &&
          r.latest <= 65000 &&
          r.worst <= 10000 &&
          r.cost <= 360 &&
          r.duplicates === 0;
        note(
          s,
          r.pass
            ? "Rush passed · sleigh cleared for takeoff!"
            : "Rush closed · check the scorecard.",
        );
      }
    }
    floor(s);
    sample(s);
  }
}
export function view(s, monitor = false) {
  const { metrics: p, ...data } = s;
  // One read gives the scheduler and monitor the same simulation instant.
  const telemetry = {
    accepted: p.accepted,
    stored: p.stored,
    pending: p.log.length,
    checkpoint: p.checkpoint,
    raw: p.raw,
    rollups: Object.values(p.rollups).slice(-3),
  };
  if (!monitor) return { ...data, telemetry };
  return {
    now: s.now,
    f: s.f,
    delivered: s.delivered,
    elves: s.elves.map(({ name, hired, mode }) => ({ name, hired, mode })),
    assignments: s.jobs
      .filter((j) => j.owner !== null)
      .map(({ id, owner, line, started, wrapped }) => ({
        id,
        owner,
        line,
        started,
        wrapped,
      })),
    ...telemetry,
  };
}
