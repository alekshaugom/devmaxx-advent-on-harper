// Shared toy simulation. These are toy-factory dynamics, not Harper benchmarks.
export const MACHINES = [
  {
    id: "cut",
    name: "Fabric cutter",
    short: "Cut",
    line: "bear",
    icon: "cut",
    product: "panels",
    base: 0.34,
  },
  {
    id: "stitch",
    name: "Bear stitcher",
    short: "Stitch",
    line: "bear",
    icon: "stitch",
    product: "shell",
    base: 0.28,
  },
  {
    id: "stuff",
    name: "Fluff injector",
    short: "Stuff",
    line: "bear",
    icon: "stuff",
    product: "bear",
    base: 0.32,
  },
  {
    id: "bearbox",
    name: "Bear boxing",
    short: "Box",
    line: "bear",
    icon: "box",
    product: "box",
    base: 0.36,
  },
  {
    id: "mill",
    name: "Log mill",
    short: "Mill",
    line: "wood",
    icon: "mill",
    product: "plank",
    base: 0.36,
  },
  {
    id: "shape",
    name: "Component cutter",
    short: "Shape",
    line: "wood",
    icon: "shape",
    product: "parts",
    base: 0.3,
  },
  {
    id: "assemble",
    name: "Toy assembler",
    short: "Assemble",
    line: "wood",
    icon: "assemble",
    product: "train",
    base: 0.27,
  },
  {
    id: "toybox",
    name: "Toy boxing",
    short: "Box",
    line: "wood",
    icon: "box",
    product: "box",
    base: 0.36,
  },
  {
    id: "wrap",
    name: "Present wrapper",
    short: "Wrap",
    line: "both",
    icon: "wrap",
    product: "gift",
    base: 0.58,
  },
];
export const QUEUE_MAX = 24;
export const TRAVEL_SECONDS = 1.2;
export function factory() {
  return {
    motionVersion: 2,
    nextItem: 1,
    seconds: 0,
    gifts: { bear: 0, wood: 0 },
    dispatched: [],
    energy: 0,
    turn: "bear",
    priority: "alternate",
    running: true,
    machines: MACHINES.map((m) => ({
      ...m,
      speed: 100,
      temperature: 24,
      cooling: false,
      paused: false,
      jammed: false,
      repair: 0,
      queue: [],
      work: null,
      progress: 0,
      made: 0,
      rejects: 0,
      defect: 0,
      power: 0,
      status: "Ready",
      congestion: 0,
      rejectedAt: -100,
    })),
  };
}
// Preserve existing shifts, counts and unsent telemetry when upgrading the drawing.
export function restoreFactory(f) {
  if (!f) return factory();
  if (f.motionVersion === 2) return f;
  f.nextItem = 1;
  f.dispatched = [];
  f.machines.forEach((m, i) => {
    m.base = MACHINES[i].base;
    m.product = MACHINES[i].product;
    m.queue = m.queue.map((line) => ({
      id: f.nextItem++,
      line,
      from: i === 8 ? (line === "bear" ? 3 : 7) : i - 1,
      sentAt: f.seconds - TRAVEL_SECONDS,
      readyAt: f.seconds,
    }));
    m.work = null;
    m.progress = 0;
    m.rejectedAt = -100;
  });
  f.motionVersion = 2;
  return f;
}
export function step(f, dt, claim) {
  if (!f.running) return;
  f.seconds += dt;
  f.dispatched = f.dispatched.filter((item) => f.seconds - item.sentAt < 2);
  // Items retain their identity through work, transport and downstream queues.
  // An active downstream item remains in its input queue until completion, so
  // made(upstream) = made + rejects + queue(downstream), even while in transit.
  for (let i = 8; i >= 0; i--) {
    const m = f.machines[i],
      source = i === 0 || i === 4;
    const next = f.machines[i === 3 || i === 7 ? 8 : i + 1];
    if (m.repair > 0) {
      m.repair = Math.max(0, m.repair - dt);
      if (!m.repair) {
        m.jammed = false;
        m.temperature = Math.min(60, m.temperature);
        m.congestion = 0;
      }
    }
    const full = !!next && next.queue.length >= QUEUE_MAX;
    if (
      !m.work &&
      !m.paused &&
      !m.jammed &&
      !m.repair &&
      m.speed > 0 &&
      !full
    ) {
      if (source) m.work = claim ? claim(m.line) : { id: f.nextItem++, line: m.line };
      else {
        const arrived = m.queue.filter((item) => item.readyAt <= f.seconds);
        const desired = f.priority === "alternate" ? f.turn : f.priority;
        m.work =
          (i === 8 ? arrived.find((item) => item.line === desired) : null) ||
          arrived[0] ||
          null;
        if (m.work && i === 8)
          f.turn = m.work.line === "bear" ? "wood" : "bear";
      }
      if (m.work) m.progress = 0;
    }
    const blocked = full && (!m.work || m.progress >= 1);
    const working =
      !!m.work &&
      !m.paused &&
      !m.jammed &&
      !m.repair &&
      m.speed > 0 &&
      !blocked;
    const ratio = m.speed / 100;
    m.power =
      (m.paused ? 0 : working ? 1.2 + ratio * 2.4 : 0.4) + (m.cooling ? 2 : 0);
    m.temperature = Math.max(
      22,
      Math.min(
        110,
        m.temperature +
          ((working ? ratio * ratio * 0.7 : 0.05) -
            (m.temperature - 22) * 0.012 -
            (m.cooling ? 1.5 : 0)) *
            dt,
      ),
    );
    m.congestion =
      blocked && m.speed > 140 && !m.paused
        ? m.congestion + dt
        : Math.max(0, m.congestion - dt);
    if (m.temperature >= 96 || m.congestion >= 12) m.jammed = true;
    m.status = m.repair
      ? "Repairing"
      : m.jammed
        ? "Jammed"
        : m.paused || !m.speed
          ? "Paused"
          : blocked
            ? "Blocked"
            : !m.work
              ? "Starved"
              : m.temperature > 78
                ? "Overheating"
                : "Working";
    if (working && !m.jammed) {
      m.progress = Math.min(1, m.progress + m.base * ratio * dt);
      if (m.progress >= 1 && !full) {
        const item = m.work;
        if (!source)
          m.queue.splice(
            m.queue.findIndex((q) => q.id === item.id),
            1,
          );
        m.defect +=
          Math.max(0, (m.temperature - 72) / 120) +
          Math.max(0, ratio - 1.5) * 0.06;
        if (m.defect >= 1) {
          m.defect--;
          m.rejects++;
          m.rejectedAt = f.seconds;
        } else {
          m.made++;
          const transfer = {
            id: item.id,
            line: item.line,
            from: i,
            sentAt: f.seconds,
            readyAt: f.seconds + (i === 3 || i === 7 ? 2 : TRAVEL_SECONDS),
          };
          if (next) next.queue.push(transfer);
          else {
            f.gifts[item.line]++;
            f.dispatched.push(transfer);
          }
        }
        m.work = null;
        m.progress = 0;
      }
    }
    f.energy += (m.power * dt) / 3600;
  }
}
export function readings(f) {
  return f.machines.map((m) => ({
    id: m.id,
    temperature: +m.temperature.toFixed(2),
    queue: m.queue.length,
    speed: m.speed,
    produced: m.made,
    rejects: m.rejects,
    power: +m.power.toFixed(2),
  }));
}
