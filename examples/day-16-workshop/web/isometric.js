import { MACHINES } from "./model.js";

// One world-space route drives roller beds, loads, transfer tables and discharge.
// A machine spans 1.34 tiles. Its transport channel is flush with both ends.
export const deck = 58;
const half = 0.67,
  width = 0.4;
export const loc = Array.from({ length: 9 }, (_, i) =>
  i === 8 ? [13.5, 5] : [3.33 + 2.86 * (i % 4), i < 4 ? 2.35 : 9.35],
);
export const routes = loc.map(([x, y], i) => {
  const end =
    i === 8 ? [15.54, 5, 23] : [...loc[i === 3 || i === 7 ? 8 : i + 1], deck];
  if (i === 8) return [[x, y, deck], [x + half, y, deck], end];
  return i === 3 || i === 7
    ? [[x, y, deck], [end[0], y, deck], end]
    : [[x, y, deck], end];
});
const distance = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const lengths = routes.map((path) =>
  path.slice(1).reduce((n, b, i) => n + distance(path[i], b), 0),
);
export function travel(i, r) {
  const points = routes[i];
  let remaining = lengths[i] * Math.max(0, Math.min(1, r));
  for (let j = 1; j < points.length; j++) {
    const a = points[j - 1],
      b = points[j],
      n = distance(a, b);
    if (remaining <= n)
      return a.map((v, k) => v + ((b[k] - v) * remaining) / n);
    remaining -= n;
  }
  return points.at(-1);
}
// Replay the same 0.2s Day 16 steps between saved snapshots. The latest
// snapshot identifies newly admitted kits. Never generate extra production.
export function playback(step) {
  let prior,
    frames = [],
    cursor = 0,
    last;
  return (incoming, t) => {
    if (!step) return incoming;
    const delta = incoming.seconds - (prior?.seconds ?? incoming.seconds);
    if (!prior || delta < 0 || delta > 6.01 || t - last > 4000) {
      prior = incoming;
      frames = [incoming];
      cursor = incoming.seconds;
      last = t;
    } else if (delta > 0) {
      const model = structuredClone(prior);
      const admissions = [0, 4].flatMap((i) => {
        const end = incoming.machines[i],
          before = prior.machines[i];
        const old = new Set([
          before.work?.id,
          ...prior.machines[i + 1].queue.map((a) => a.id),
        ]);
        const rate = (0.2 * end.base * end.speed) / 100;
        const starts = incoming.machines[i + 1].queue
          .filter((a) => !old.has(a.id))
          .map((a) => ({
            id: a.id,
            line: a.line,
            at: a.sentAt - 0.2 * (Math.ceil(1 / rate) - 1),
          }));
        if (end.work && !old.has(end.work.id))
          starts.push({
            id: end.work.id,
            line: end.line,
            at: incoming.seconds - 0.2 * (Math.round(end.progress / rate) - 1),
          });
        return starts;
      });
      const claim = (line) => {
        const index = admissions.findIndex(
          (a) => a.line === line && a.at <= model.seconds + 0.01,
        );
        if (index < 0) return null;
        const { id } = admissions.splice(index, 1)[0];
        return { id, line };
      };
      for (let tick = 1; tick <= Math.round(delta / 0.2); tick++) {
        if ((tick - 1) % 10 === 0)
          for (const [i, m] of model.machines.entries())
            m.speed = incoming.machines[i].speed;
        step(model, 0.2, claim);
        frames.push(
          tick === Math.round(delta / 0.2) ? incoming : structuredClone(model),
        );
      }
      prior = incoming;
    } else if (prior !== incoming) {
      prior = incoming;
      frames[frames.length - 1] = incoming;
    }
    // Catch up gently after a long poll. Stop here if the server stops.
    cursor = Math.min(
      incoming.seconds,
      cursor +
        Math.max(0, t - last) *
          0.002 *
          (incoming.seconds - cursor > 5 ? 1.3 : 1),
    );
    last = t;
    while (frames.length > 1 && frames[1].seconds <= cursor + 0.00001)
      frames.shift();
    const [a, b] = frames;
    if (!b) return a;
    const f = (cursor - a.seconds) / 0.2;
    return {
      ...a,
      seconds: cursor,
      machines: a.machines.map((m, i) => {
        const n = b.machines[i];
        // A kit crosses the last rollers during its first processing tick.
        if (!m.work && n.work?.from !== undefined && f > 0)
          return { ...m, work: n.work, progress: n.progress * f };
        if (!m.work || m.jammed || m.paused) return m;
        const target = m.work.id === n.work?.id ? n.progress : 1;
        return { ...m, progress: m.progress + (target - m.progress) * f };
      }),
    };
  };
}
// Aisles are two tiles wide. Only the two west columns connect the lines.
// Work platforms are spurs, never shortcuts through another elf.
const tiles = new Map();
function tile(col, row, z = 0) {
  const n = {
    col,
    row,
    x: 0.47 + 1.43 * col,
    y: 3.66 + 1.44 * row + (row >= 4 ? 1.25 : row === 3 ? 0.62 : 0),
    z,
    adj: [],
  };
  tiles.set(row * 16 + col, n);
  return n;
}
for (const row of [1, 2, 3, 4, 5, 6]) {
  for (let col = 0; col <= (row === 3 || row === 4 ? 1 : 8); col++)
    tile(col, row);
}
tile(7, 0); // Side entrance to bear boxing, clear of the wrapper platform.
const platforms = loc.map((_, i) =>
  i === 8 ? tile(8, 1, 21) : tile(2 + 2 * (i % 4), i < 4 ? 0 : 4, 21),
);
platforms[8].x = 12.38;
// Breaks use open floor space just beyond the aisle. No furniture.
const rest = Array.from({ length: 8 }, (_, i) => tiles.get(6 * 16 + 1 + i));
for (const [id, n] of tiles) {
  for (const delta of [1, -1, 16, -16]) {
    const other = tiles.get(id + delta);
    if (!other || (other.z && n.z)) continue;
    const pad = n.z ? n : other;
    if (
      pad.z &&
      (pad === platforms[8] || pad === platforms[3]
        ? Math.abs(delta) !== 1
        : Math.abs(delta) !== 16)
    )
      continue;
    n.adj.push(other);
  }
}
// Return just the next step. Replan when a machine, a worker or a lane changes.
function nextStep(from, goal, blocked) {
  if (from === goal) return from;
  const queue = [from],
    first = new Map([[from, from]]);
  for (const n of queue) {
    for (const dest of n.adj) {
      if (first.has(dest) || (dest.z && dest !== goal)) continue;
      const step = n === from ? dest : first.get(n);
      if (dest === goal) return blocked.has(step) ? from : step;
      if (blocked.has(dest)) continue;
      first.set(dest, step);
      queue.push(dest);
    }
  }
  return from;
}
// Elves keep their physical stations even when a different elf claims a job.
// Alternating lines distributes a short shift evenly. The wrapper is automatic.
export const posts = [0, 4, 1, 5, 2, 6, 3, 7];

export function cargoSlot(index) {
  const i = index % 6;
  return [
    16.02 + Math.floor(i / 3) * 0.64,
    4.36 + (i % 3) * 0.64,
    23 + Math.floor(index / 6) * 26,
  ];
}

// A receipt adds one parcel. Skip historical flights when joining a shift.
export function flightOffset(phase, r) {
  if (phase === "departing") {
    // Glide off the dock, climb, then accelerate past the left wall.
    return [-1080 * r * r, -325 * Math.sin(r * Math.PI * 0.68) + 52 * r];
  }
  if (phase === "arriving") {
    // Come in high from the right and ease down onto the runners.
    const remaining = 1 - r;
    return [
      215 * remaining ** 2,
      -465 * remaining * remaining * (1 + 1.45 * r),
    ];
  }
  return [0, 0];
}
export function fleet() {
  let total,
    phase = "docked",
    elapsed = 0;
  const durations = {
    loading: 420,
    full: 650,
    departing: 2100,
    arriving: 1450,
  };
  return (count, dt, still = false) => {
    if (total === undefined || still || count < total || count - total > 24) {
      total = count;
      phase = "docked";
      elapsed = 0;
    }
    if (phase === "docked" && count > total) phase = "loading";
    if (phase !== "docked") {
      elapsed += dt;
      if (elapsed >= durations[phase]) {
        elapsed = 0;
        if (phase === "loading") {
          total++;
          phase = total % 12 === 0 ? "full" : "docked";
        } else
          phase = {
            full: "departing",
            departing: "arriving",
            arriving: "docked",
          }[phase];
      }
    }
    const full = phase === "full" || phase === "departing";
    return {
      phase,
      progress: elapsed / (durations[phase] || 1),
      loaded: full ? 12 : total % 12,
      trip: Math.floor(total / 12) + (full ? 0 : 1),
    };
  };
}
export function crewTraffic() {
  const actors = new Map();
  let elapsed = 0;
  const stride = 240;
  return (elves, floor, dt, still = false) => {
    const reserved = new Set();
    for (const [i, e] of elves.entries()) {
      if (!e.hired || e.mode === "abduct") {
        actors.delete(i);
        continue;
      }
      const goal = e.mode === "break" ? rest[i] : platforms[posts[i]];
      if (!actors.has(i)) {
        const start = [...actors.values()].some(
          (a) => a.to === goal || a.from === goal,
        )
          ? rest[i]
          : goal;
        actors.set(i, { from: start, to: start });
      }
      const a = actors.get(i);
      a.goal = goal;
      if (still) a.from = a.to = goal;
    }
    elapsed += dt;
    if (elapsed >= stride) {
      elapsed %= stride;
      // Hold both endpoints until the stride ends. Nobody can swap places,
      // overtake through another sprite or cut across an occupied corner.
      for (const a of actors.values()) {
        a.from = a.to;
        reserved.add(a.from);
      }
      // From this camera an elevated operator can hide a diagonal neighbour.
      // Keep that approach clear while the platform is in use.
      const protect = (pad) => {
        if (pad.z === 21) {
          const behind = tiles.get((pad.row - 1) * 16 + pad.col - 1);
          if (behind && !behind.z && behind.row !== 0) reserved.add(behind);
        }
      };
      for (const a of actors.values()) protect(a.from);
      for (const [i, a] of actors) {
        if (elves[i].mode === "freeze") continue;
        a.to = nextStep(a.from, a.goal, reserved);
        if (
          a.to.z === 21 &&
          a.to.row === 4 &&
          [...actors.values()].some(
            (b) =>
              b !== a &&
              [b.from, b.to].some(
                (t) => t.row === a.to.row - 1 && t.col === a.to.col - 1,
              ),
          )
        )
          a.to = a.from;
        reserved.add(a.to);
        protect(a.to);
      }
    }
    const t = elapsed / stride;
    return Array.from(actors, ([i, { from, to }]) => {
      const blend = (k) => from[k] + (to[k] - from[k]) * t;
      const moving = from !== to;
      const z =
        blend("z") +
        (moving && (from.z || to.z) ? Math.sin(t * Math.PI) * 6 : 0);
      return {
        i,
        x: blend("x"),
        y: blend("y"),
        z,
        moving,
        onPost: !moving && to.z === 21,
        working:
          !moving &&
          to.z === 21 &&
          !!floor.machines[posts[i]].work &&
          !elves[i].mode,
      };
    });
  };
}
export function workshop(canvas, select, step, inspect, lens) {
  const motion = playback(step);
  let c = canvas.getContext("2d");
  const W = 1140,
    H = 670;
  canvas.width = W * 2;
  canvas.height = H * 2;
  c.scale(2, 2);
  const p = (x, y, z = 0) => [531 + 35 * (x - y), 133 + 15.9 * (x + y) - z];
  let hits = [],
    traffic = crewTraffic(),
    last = 0;
  let hover = -1;
  function target(ev) {
    const r = canvas.getBoundingClientRect(),
      x = ((ev.clientX - r.left) * W) / r.width,
      y = ((ev.clientY - r.top) * H) / r.height;
    const hit = hits
      .filter((a) => Math.hypot(a.x - x, a.y - y) < 32)
      .sort(
        (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
      )[0];
    if (hit && select) return { elf: hit.i, station: -1 };
    const station = loc.findIndex(([a, b]) => {
      const [u, v] = p(a, b, deck);
      const dx = Math.abs(x - u);
      return dx <= 48 && y >= v - 66 && y <= v + deck + 22 - 0.45 * dx;
    });
    return { station };
  }
  canvas.onclick = (ev) => {
    const { elf, station } = target(ev);
    if (elf !== undefined) select(elf);
    else if (station >= 0) inspect?.(station);
  };
  canvas.onpointermove = (ev) => {
    if (ev.pointerType === "touch") return;
    const { elf, station } = target(ev);
    if (canvas.style)
      canvas.style.cursor =
        station >= 0 || elf !== undefined ? "pointer" : "default";
    hover = station;
  };
  canvas.onpointerleave = canvas.onpointercancel = () => {
    hover = -1;
  };
  function poly(points, color, line, width = 1) {
    c.beginPath();
    for (const a of points) c.lineTo(...a);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    if (line) {
      c.lineWidth = width;
      c.strokeStyle = line;
      c.stroke();
    }
  }
  function stroke(a, b, color, width = 2) {
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...b);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function dot(x, y, r, color, ry = r) {
    c.beginPath();
    c.ellipse(x, y, r, ry, 0, 0, 7);
    c.fillStyle = color;
    c.fill();
  }
  function box(x, y, w, d, z, h, top, front, side) {
    let a = p(x, y, z + h),
      b = p(x + w, y, z + h),
      e = p(x, y + d, z + h),
      f = p(x + w, y + d, z + h);
    poly([b, f, p(x + w, y + d, z), p(x + w, y, z)], side);
    poly([e, f, p(x + w, y + d, z), p(x, y + d, z)], front);
    poly([a, b, f, e], top);
  }
  const snow = "#fff9df",
    brass = "#efb555",
    ink = "#152c30",
    red = "#b63535";
  function gift(x, y, z, k = 0.5, color = red) {
    box(x - k / 2, y - k / 2, k, k, z, k * 41, color, "#a83830", "#732930");
    box(x - 0.05, y - k / 2, k * 0.2, k, z + k * 41, 1, brass, brass, brass);
    box(x - k / 2, y - 0.05, k, 0.1, z + k * 41, 1, brass, brass, brass);
    const [u, v] = p(x, y, z + k * 41);
    dot(u - 4, v - 3, 4, brass, 3);
    dot(u + 4, v - 3, 4, brass, 3);
  }
  function pine(x, y, k) {
    dot(x, y, 29 * k, "#16394655", 10 * k);
    for (let l = 0; l < 3; l++) {
      const Y = y - l * 23 * k,
        w = (35 - l * 6) * k;
      poly(
        [
          [x - w, Y],
          [x, Y - 65 * k],
          [x + w, Y],
          [x, Y + 9 * k],
        ],
        l % 2 ? "#20564f" : "#286760",
      );
      poly(
        [
          [x - w * 0.81, Y - 12 * k],
          [x, Y - 65 * k],
          [x + w * 0.81, Y - 12 * k],
          [x + 5, Y - 18 * k],
          [x - 6, Y - 9 * k],
        ],
        "#d5eeee",
      );
    }
  }
  function glow(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "#ffbb5200");
    dot(x, y, r, g);
  }
  function wall(left, len) {
    const at = (a, z) => (left ? p(0, a, z) : p(a, 0, z));
    for (let i = 0; i < len; i++) {
      for (let j = 0; j < 8; j++)
        poly(
          [
            at(i, j * 13),
            at(i + 1, j * 13),
            at(i + 1, j * 13 + 13),
            at(i, j * 13 + 13),
          ],
          ["#8f4b38", "#a65e40", "#985136"][(i + j) % 3],
          "#683a2b",
          0.9,
        );
      if (i % 3 === 1 || i % 3 === 2) {
        const q = (a, b, h, k, color) =>
          poly([at(i + a, h), at(i + b, h), at(i + b, k), at(i + a, k)], color);
        q(0.01, 0.99, 18, 85, "#422f26");
        q(0.08, 0.92, 23, 80, "#ffe5a0");
        q(0.46, 0.54, 22, 80, "#854534");
        q(0.04, 0.96, 49, 54, "#854534");
        glow(...at(i + 0.5, 45), 63, "#ffd45845");
      } else stroke(at(i + 0.4, 0), at(i + 0.4, 106), "#64392d", 11);
    }
    if (left) {
      box(-0.32, 0, 0.54, len, 99, 10, "#f7f7df", "#b7d9dc", "#7ba9b5");
    } else box(0, -0.32, len, 0.54, 99, 10, "#f7f7df", "#b7d9dc", "#7ba9b5");
    for (let j = 0; j < len * 4; j++) {
      const a = j / 4,
        b = a + 0.25,
        z = (v) => 96 - 14 * Math.abs(Math.sin((v * Math.PI) / 3));
      stroke(at(a, z(a)), at(b, z(b)), "#1d503f", 5);
      const [x, y] = at(a, z(a) - 4);
      glow(x, y, 13, "#ffc45a85");
      dot(x, y, 3, ["#ffd05e", "#ef6962", "#84f6bf"][j % 3]);
    }
  }
  function landscape() {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#112c39");
    g.addColorStop(1, "#41777b");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 75; i++)
      dot((i * 371) % W, (i * 123) % H, 1, "#abcbd7");
    for (const [x, y, k] of [
      [87, 230, 1.6],
      [162, 185, 0.9],
      [245, 118, 1],
      [1010, 185, 1.5],
      [1065, 234, 1],
      [942, 134, 0.8],
      [798, 95, 0.75],
      [58, 520, 1.3],
      [1090, 554, 1.45],
      [990, 601, 0.8],
    ]) {
      dot(x, y + 3, 43 * k, "#a7cfcc55", 10 * k);
      pine(x, y, k);
    }
    box(-0.6, -0.6, 16.2, 15.2, -43, 32, "#cce4de", "#85aeba", "#538491");
    box(-0.6, -0.6, 16.2, 15.2, -15, 9, "#e6f6ee", "#bdd7d6", "#afd2d6");
    box(0, 0, 15, 14, -12, 12, "#ac7048", "#754432", "#533228");
    for (let i = 0; i < 15; i++)
      for (let j = 0; j < 14; j++)
        poly(
          [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)],
          ["#cb9061", "#c68759", "#d1986c"][(i + j * 2) % 3],
          "#ae714b",
          1,
        );
    wall(false, 15);
    wall(true, 14);
    for (const [x, y, k] of [
      [0.7, 1, 1.27],
      [14, 0.85, 0.92],
      [0.74, 12.52, 0.76],
    ]) {
      let [u, v] = p(x, y);
      pine(u, v, k);
      dot(u, v - 111 * k, 6, brass);
      for (let j = 0; j < 9; j++)
        dot(
          u + Math.sin(j * 3.7) * 14,
          v - 12 - 8 * j,
          3,
          j % 2 ? brass : "#f5704b",
        );
    }
    // The order desk, dispatch platform.
    box(3, 0.45, 2, 0.86, 0, 28, "#80412c", "#683226", "#522d25");
    for (let i = 0; i < 3; i++)
      box(3.2 + i * 0.43, 0.65, 0.34, 0.4, 29, 3, snow, "#cfad81", "#a8785f");
    // Brass aisle boundaries.
    for (const y of [4.46, 7.15, 11.37, 13.21]) {
      for (let x = 2.62; x < 12.5; x += 0.67)
        stroke(p(x, y), p(x + 0.38, y), "#f2cc88", 2);
    }
    box(14.8, 3.56, 2.62, 2.92, -15, 17, "#865236", "#59332c", "#41262a");
  }
  const dispatch = fleet();
  function sleigh({ loaded, phase, progress: r }) {
    const [dx, dy] = flightOffset(phase, r);
    c.save();
    c.translate(dx, dy);
    const x = 15.56,
      y = 3.85;
    for (const rail of [y + 0.22, y + 2.08]) {
      box(x - 0.06, rail, 1.87, 0.09, 4, 4, brass, "#ca7e30", "#773614");
      for (const dx of [0.24, 1.34])
        box(x + dx, rail, 0.12, 0.1, 8, 8, brass, "#ba6528", red);
      const [u, v] = p(x + 1.81, rail, 6);
      c.beginPath();
      c.moveTo(u, v);
      c.bezierCurveTo(u + 34, v + 15, u + 39, v - 20, u + 21, v - 14);
      c.strokeStyle = brass;
      c.lineWidth = 4;
      c.stroke();
    }
    box(x, y, 1.62, 2.3, 15, 8, "#d34236", "#ae3229", "#831f2b");
    box(x, y, 1.62, 0.1, 23, 14, brass, red, "#691e25");
    // Load the back row first and keep the second layer level.
    for (let i = 0; i < loaded; i++)
      gift(...cargoSlot(i), 0.59, i % 2 ? "#14877c" : "#e54839");
    box(x, y + 2.2, 1.62, 0.1, 23, 9, brass, red, "#691e25");
    box(x + 1.53, y, 0.1, 2.3, 23, 9, brass, red, "#691e25");
    if (phase === "loading") {
      const [a, b, h] = cargoSlot(loaded);
      gift(
        15.54 + (a - 15.54) * r,
        5 + (b - 5) * r,
        23 + (h - 23) * r + 42 * Math.sin(Math.PI * r),
        0.59,
        loaded % 2 ? "#14877c" : "#e54839",
      );
    }
    c.restore();
  }
  const base = document.createElement("canvas");
  base.width = canvas.width;
  base.height = canvas.height;
  function tag(u, v, text, active) {
    c.font = "bold 13px system-ui";
    c.textAlign = "center";
    const w = c.measureText(text).width + 17;
    c.fillStyle = active ? "#ffdb83" : "#102f2ce8";
    c.beginPath();
    c.roundRect(u - w / 2, v - 16, w, 22, 8);
    c.fill();
    c.fillStyle = active ? ink : snow;
    c.fillText(text, u, v);
  }
  const steel = "#c0d6cf",
    dark = "#29494b",
    cream = "#ffe7af",
    cherry = "#d25346",
    mint = "#4ba88e";
  const clamp = (n) => Math.max(0, Math.min(1, n));
  function track(a, b, moving, seconds, support = true) {
    const n = distance(a, b),
      dx = (b[0] - a[0]) / n,
      dy = (b[1] - a[1]) / n;
    // Outer faces are always +X and +Y regardless of belt direction.
    const at = (r, w, h = 0) =>
      p(
        a[0] + dx * r + Math.abs(dy) * w,
        a[1] + dy * r + Math.abs(dx) * w,
        a[2] + ((b[2] - a[2]) * r) / n + h,
      );
    if (support) {
      for (const w of [-0.31, 0.31]) {
        const foot = at(n / 2, w, -(a[2] + b[2]) / 2);
        dot(...foot, 6, ink, 3);
        stroke(foot, at(n / 2, w, -6), dark, 6);
        stroke(foot, at(n / 2, w, -6), "#8dada4", 1);
      }
      poly(
        [at(0, width), at(n, width), at(n, width, -9), at(0, width, -9)],
        ink,
      );
      stroke(at(0, width, -5), at(n, width, -5), "#c58e49", 2);
    }
    poly([at(0, -width), at(n, -width), at(n, width), at(0, width)], "#324d4c");
    const count = Math.max(3, Math.round(n * 5));
    for (let j = 0; j < count; j++) {
      const d = (n * (j + 0.5)) / count;
      stroke(at(d, -0.35), at(d, 0.35), "#688985", 4);
      stroke(at(d, -0.35, 1), at(d, 0.35, 1), "#b7cdc1", 1.2);
    }
    for (const w of [-width, width]) stroke(at(0, w), at(n, w), "#ecc078", 2);
    if (support) {
      const d = 0.22 + (n - 0.44) * (moving ? (seconds * 1.1) % 1 : 0.5);
      for (const sign of [-1, 1])
        stroke(
          at(d - 0.1, sign * 0.15, 1),
          at(d + 0.1, 0, 1),
          moving ? "#fff1ae" : "#dae7de",
          2,
        );
    }
  }
  function bend(x, y, sign) {
    box(
      x - width,
      y - width,
      width * 2,
      width * 2,
      deck - 9,
      9,
      "#546e68",
      dark,
      ink,
    );
    const [cx, cy] = p(x, y, deck);
    dot(cx, cy, 20, brass, 9);
    dot(cx, cy, 17, ink, 7);
    for (const d of [-1, 1])
      stroke(
        p(x + d * 0.12, y, deck + 1),
        p(x, y + sign * 0.19, deck + 1),
        cream,
        2,
      );
  }
  function bed(i) {
    const [x, y] = loc[i];
    track(
      [i === 8 ? x : x - half, y, deck],
      [x + half, y, deck],
      false,
      0,
      false,
    );
    if (i === 8) {
      track([x, y - half, deck], [x, y + half, deck], false, 0, false);
      box(
        x - width,
        y - width,
        2 * width,
        2 * width,
        deck - 1,
        1,
        dark,
        dark,
        dark,
      );
    }
  }
  function platform(i, active) {
    const { x, y, z } = platforms[i];
    const side = i === 8 || i === 3;
    const metal = active ? "#a4f7c4" : brass;
    box(x - 0.52, y - 0.52, 1.04, 1.04, 0, z - 4, dark, "#285052", ink);
    box(
      x - 0.56,
      y - 0.56,
      1.12,
      1.12,
      z - 4,
      4,
      active ? "#418879" : "#416764",
      metal,
      "#a27645",
    );
    const sx = x - (side ? 0.72 : 0),
      sy = y + (side ? 0 : 0.72);
    box(
      sx - (side ? 0.16 : 0.42),
      sy - (side ? 0.42 : 0.16),
      side ? 0.32 : 0.84,
      side ? 0.84 : 0.32,
      0,
      10,
      brass,
      "#916242",
      dark,
    );
    for (let n = -1; n <= 1; n++)
      stroke(
        p(x + n * 0.14 - 0.16, y + 0.16, z + 1),
        p(x + n * 0.14 + 0.16, y - 0.16, z + 1),
        metal,
        2,
      );
  }
  function conveyors(floor, crew, focus) {
    const structures = [];
    const add = (x, y, fn) => structures.push({ depth: x + y, fn });
    for (const [i, m] of floor.machines.entries()) {
      const [x, y] = loc[i];
      add(x, y, () => {
        if (i === hover || i === focus) halo(m, i);
        cabinet(m, i);
        bed(i);
      });
      const pad = platforms[i];
      add(pad.x, pad.y, () =>
        platform(
          i,
          crew.some((a) => a.working && a.x === pad.x && a.y === pad.y),
        ),
      );
      const path = routes[i];
      const moving =
        i === 8
          ? floor.dispatched.length
          : floor.machines[i === 3 || i === 7 ? 8 : i + 1].queue.some(
              (a) => a.from === i && a.readyAt > floor.seconds,
            );
      for (let j = 1; j < path.length; j++) {
        if (i === 8 && j === 1) continue;
        const start = path[j - 1],
          end = path[j],
          dx = Math.sign(end[0] - start[0]),
          dy = Math.sign(end[1] - start[1]);
        const left = i === 8 ? 0 : j === 1 ? half : width,
          right = i === 8 ? 0 : j === path.length - 1 ? half : width;
        const a = [start[0] + dx * left, start[1] + dy * left, start[2]],
          b = [end[0] - dx * right, end[1] - dy * right, end[2]];
        add((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, () =>
          track(a, b, moving, floor.seconds, i !== 8),
        );
        if (i !== 8 && j < path.length - 1)
          add(end[0], end[1], () =>
            bend(end[0], end[1], Math.sign(path[j + 1][1] - end[1])),
          );
      }
    }
    structures.sort((a, b) => a.depth - b.depth).forEach(({ fn }) => fn());
  }
  function wheel(u, v, r, angle, teeth = false) {
    if (teeth)
      for (let j = 0; j < 16; j++) {
        const a = angle + (j * Math.PI) / 8;
        stroke(
          [u + Math.cos(a) * (r - 2), v + Math.sin(a) * (r - 2)],
          [u + Math.cos(a + 0.08) * (r + 3), v + Math.sin(a + 0.08) * (r + 3)],
          snow,
          3,
        );
      }
    dot(u, v, r, teeth ? steel : ink);
    for (let k = 0; k < 4; k++) {
      const a = angle + (k * Math.PI) / 2;
      stroke(
        [u, v],
        [u + r * 0.79 * Math.cos(a), v + r * 0.79 * Math.sin(a)],
        teeth ? "#718d8a" : brass,
        1.5,
      );
    }
    dot(u, v, r * 0.27, teeth ? dark : cream);
  }
  function plush(u, v, puff = 1, seam = 1, k = 1) {
    c.save();
    c.translate(u, v);
    c.scale(k, k * (0.59 + 0.41 * puff));
    const fur = puff > 0.2 ? "#d88a41" : "#df997d";
    for (const sign of [-1, 1]) {
      dot(10 * sign, -34, 6, "#9a522c");
      dot(10 * sign, -34, 3, "#fdc39a");
      dot(11 * sign, -15, 5, fur, 7);
      dot(7 * sign, -4, 6, "#b96636", 5);
    }
    dot(0, -13, 10, fur, 11);
    dot(0, -13, 6, cream, 7);
    dot(0, -27, 13, fur, 11);
    if (seam > 0) {
      c.setLineDash([2, 2]);
      c.strokeStyle = cream;
      c.lineWidth = 1.3;
      c.beginPath();
      c.ellipse(
        0,
        -27,
        11,
        9,
        0,
        -Math.PI / 2,
        Math.PI * 2 * seam - Math.PI / 2,
      );
      c.stroke();
    }
    if (puff > 0.2) {
      dot(0, -24, 6, cream, 4);
      dot(0, -26, 2, ink);
      for (const x of [-5, 5]) dot(x, -29, 1.6, ink);
      stroke([-8, -18], [8, -18], red, 3);
    }
    c.restore();
  }
  function parts(u, v, q = 0, arm = false) {
    // Bed, red cab, chimney, then the two wheels. The claw follows each lift.
    const target = [
      [0, -10],
      [9, -22],
      [-11, -21],
      [-10, -5],
      [10, -5],
    ];
    const poses = target.map(([x, y], i) => {
      const f = clamp(q * 5 - i),
        h = Math.sin(Math.PI * f);
      return [
        u + (i - 2) * 10 * (1 - f) + x * f,
        v + ((i - 2) * 4 - 6) * (1 - f) + y * f - 21 * h,
      ];
    });
    for (const [i, [x, y]] of poses.entries()) {
      if (i === 0) {
        stroke([x - 19, y], [x + 19, y], ink, 11);
        stroke([x - 18, y - 1], [x + 18, y - 1], brass, 8);
      }
      if (i === 1) {
        stroke([x, y + 7], [x, y - 5], red, 15);
        stroke([x - 10, y - 8], [x + 10, y - 8], cherry, 5);
        dot(x, y, 4, "#94dfde", 4);
      }
      if (i === 2) {
        stroke([x, y + 6], [x, y - 5], dark, 6);
        stroke([x - 5, y - 5], [x + 5, y - 5], ink, 4);
      }
      if (i > 2) wheel(x, y, 5.6, 0);
    }
    if (arm) {
      const [a, b] = poses[Math.min(4, Math.floor(q * 5))];
      const pivot = [u - 34, v - 17],
        joint = [u - 16 + (a - u) * 0.4, v - 58],
        tip = q >= 1 ? [u + 19, v - 42] : [a, b - 12];
      stroke(pivot, joint, "#de7a2d", 10);
      stroke(joint, tip, brass, 7);
      for (const pt of [pivot, joint, tip]) {
        dot(...pt, 5, dark);
        dot(...pt, 2, snow);
      }
      for (const d of [-1, 1])
        stroke(
          [tip[0] + d * 3, tip[1] + 2],
          [tip[0] + d * 7, tip[1] + 11],
          ink,
          3,
        );
    }
  }
  function carton(x, y, line, open = 0) {
    const z = deck + 1,
      [u, v] = p(x, y, z);
    box(
      x - 0.28,
      y - 0.28,
      0.56,
      0.56,
      z,
      20,
      open ? "#764329" : "#f9d492",
      "#d9a76a",
      "#b27742",
    );
    if (open) {
      for (const d of [-1, 1]) {
        const a = x + d * 0.28,
          b = a + d * open * 0.19;
        poly(
          [
            p(a, y - 0.28, z + 20),
            p(a, y + 0.28, z + 20),
            p(b, y + 0.28, z + 20 + open * 10),
            p(b, y - 0.28, z + 20 + open * 10),
          ],
          "#ffe3a6",
          "#a46d3d",
        );
      }
    } else {
      stroke(p(x - 0.28, y, z + 21), p(x + 0.28, y, z + 21), snow, 4);
      stroke(p(x + 0.28, y, z + 21), p(x + 0.28, y, z + 11), cream, 4);
    }
    c.save();
    c.translate(u - 12, v - 7);
    c.transform(1, 0.45, 0, 1, 0, 0);
    c.fillStyle = snow;
    c.fillRect(-9, -6, 18, 12);
    c.fillStyle = ink;
    c.font = "bold 8px monospace";
    c.textAlign = "center";
    c.fillText(line === "bear" ? "TED" : "RAIL", 0, 3);
    c.restore();
  }
  function item(kind, x, y, line) {
    const [u, v] = p(x, y, deck + 2);
    dot(u, v, 20, "#1a1d224a", 8);
    if (kind === "panels")
      for (const d of [-1, 1]) plush(u + d * 10, v + d * 4 + 5, 0, 0, 0.62);
    if (kind === "shell") plush(u, v + 6, 0);
    if (kind === "bear") plush(u, v);
    if (kind === "plank")
      for (let k = 0; k < 3; k++)
        box(
          x - 0.4,
          y - 0.2 + k * 0.14,
          0.8,
          0.12,
          deck + 2,
          4,
          k === 1 ? "#e6aa60" : "#ffdb91",
          "#b27644",
          "#95522e",
        );
    if (kind === "parts") parts(u, v);
    if (kind === "train") parts(u, v, 1);
    if (kind === "box") carton(x, y, line);
    if (kind === "gift") gift(x, y, deck + 1, 0.56);
  }
  function cabinet(m, i) {
    const [x, y] = loc[i],
      [u, v] = p(x, y, deck),
      warm = i < 4,
      active = !!m.work,
      progress = m.progress,
      tone = i === 8 ? "#87599c" : warm ? cherry : mint;
    dot(u, v + deck, 53, "#542c2a55", 22);
    box(x - 0.67, y - 0.67, 1.34, 1.34, 0, 8, dark, ink, ink);
    box(
      x - 0.61,
      y - 0.61,
      1.22,
      1.22,
      8,
      deck - 15,
      tone,
      i === 8 ? "#815285" : warm ? "#b54432" : "#297468",
      i === 8 ? "#523555" : warm ? "#812924" : "#164c48",
    );
    box(
      x - 0.67,
      y - 0.67,
      1.34,
      1.34,
      deck - 7,
      7,
      "#f9ce85",
      "#c88c43",
      "#80532c",
    );

    const lamp = m.jammed ? "#ff573d" : active ? "#87ffbc" : "#e5b46e";
    dot(u - 24, v + 27, 7, ink);
    dot(u - 24, v + 27, 4, lamp);
    for (let j = 0; j < 3; j++)
      stroke(
        [u + 14 + 6 * j, v + 21 - 3 * j],
        [u + 14 + 6 * j, v + 32 - 3 * j],
        ink,
        3,
      );
    if (active)
      stroke(
        [u - 17, v + 36],
        [u - 17 + progress * 14, v + 36 + progress * 6],
        lamp,
        3,
      );
  }
  function machine(m, i, closeup = false) {
    const [x, y] = loc[i],
      [u, v] = p(x, y, deck);
    const active =
        !!m.work && (m.work.from === undefined || m.progress >= 0.12),
      progress = m.progress,
      q = clamp((progress - 0.12) / 0.73);

    const block = (a, b, w, d, z, h, color) =>
      box(x + a, y + b, w, d, deck + z, h, color, color, dark);
    if (closeup) {
      cabinet(m, i);
      bed(i);
    }
    // Let a queued item cross the receiving deck before tooling engages.
    if (m.work?.from !== undefined && progress < 0.12) {
      const from = m.work.from,
        r = 1 - ((1 - progress / 0.12) * 0.78) / lengths[from];
      const [tx, ty] = travel(from, r);
      item(MACHINES[from].product, tx, ty, m.work.line);
    }
    if (i === 0) {
      // Spool and two-place cutting die.
      const a = p(x - 0.55, y - 0.37, deck + 11),
        b = p(x - 0.55, y + 0.37, deck + 11);
      stroke(a, b, "#ec91a5", 20);
      dot(...b, 10, "#ffd0c7");
      dot(...b, 4, "#7c4138");
      if (active && q < 1) {
        block(-0.44, -0.33, 0.94, 0.64, 0, 1, "#faabba");
        for (const d of [-1, 1])
          if (q > (d < 0 ? 0 : 0.5))
            plush(u + d * 10, v + d * 4 + 4, 0, 0, 0.62);
      } else if (active) item("panels", x, y);
      block(-0.58, -0.62, 0.15, 0.16, 0, 35, dark);
      block(-0.56, -0.62, 0.86, 0.15, 35, 6, brass);
      const cut = active && q < 1,
        tx = u + (cut ? (q < 0.5 ? -10 : 10) + 7 * Math.sin(q * 12.56) : 0);
      stroke([u + 17, v - 48], [tx, v - 31], steel, 6);
      stroke([tx, v - 31], [tx, v - (cut ? 7 : 23)], steel, 4);
      wheel(tx, v - (cut ? 7 : 23), 5, q * 18);
    } else if (i === 1) {
      block(-0.6, -0.3, 0.26, 0.46, 0, 39, cherry);
      block(-0.6, -0.34, 0.92, 0.29, 36, 10, "#ea6251");
      wheel(u - 20, v - 27, 10, q * 15);
      stroke([u - 9, v - 49], [u - 9, v - 60], cream, 10);
      stroke([u - 8, v - 57], [u + 12, v - 37], snow, 1);
      if (active) {
        if (progress < 0.12) item("panels", x, y);
        else plush(u + 7 - q * 12, v + 6, 0, q);
      }
      const tip = v - (active ? 9 + Math.sin(q * 52) * 5 : 17);
      stroke([u + 12, v - 37], [u + 12, tip], snow, 2);
      stroke([u + 12, tip], [u + 5, tip + 2], steel, 3);
    } else if (i === 2) {
      block(-0.58, -0.51, 0.14, 0.14, 0, 54, dark);
      poly(
        [
          [u - 24, v - 51],
          [u + 24, v - 51],
          [u + 5, v - 34],
          [u - 5, v - 34],
        ],
        "#91c2b6",
        steel,
        2,
      );
      for (let j = 0; j < 7; j++)
        dot(u - 20 + j * 6.5, v - 54 - (j % 3) * 3, 7, snow);
      stroke([u, v - 36], [u, v - 25], steel, 8);
      if (active) {
        plush(u, v + 4, q);
        if (q < 1)
          for (let j = 0; j < 4; j++)
            dot(
              u + Math.sin(j + q * 24) * 4,
              v - 25 + ((j * 4 + q * 80) % 17),
              2.5,
              snow,
            );
      }
    } else if (i === 4) {
      wheel(u, v - 11, 22, q * 21, true);
      // Saw kerf separates the bark from the planed boards.
      const shift = active ? (progress - 0.5) * 1.3 : -0.45;
      const end = Math.min(0.02, shift + 0.46),
        start = shift - 0.46;
      if (end > start) {
        const a = p(x + start, y, deck + 11),
          b = p(x + end, y, deck + 11);
        stroke(a, b, "#814628", 20);
        stroke([a[0], a[1] - 4], [b[0], b[1] - 4], "#c68446", 3);
        dot(...a, 7, "#ffd387", 10);
        dot(...a, 4, "#b47740", 6);
        dot(...a, 2, cream, 3);
      }
      if (active && shift > -0.46)
        for (let j = 0; j < 3; j++)
          block(
            Math.max(0, start),
            -0.23 + j * 0.16,
            end > 0 ? Math.min(0.88, shift + 0.46) : 0.02,
            0.14,
            0,
            5,
            "#ffd38c",
          );
      if (active && q > 0 && q < 1)
        for (let j = 0; j < 5; j++)
          dot(u + 7 + j * 4, v - 4 - ((j * 3 + q * 60) % 18), 1.7, cream);
    } else if (i === 5) {
      for (const side of [-1, 1])
        block(side * 0.54 - 0.07, -0.51, 0.14, 0.18, 0, 38, steel);
      block(-0.64, -0.54, 1.28, 0.2, 38, 6, brass);
      if (active) item(q < 0.55 ? "plank" : "parts", x, y);
      const slide = active ? q - 0.5 : -0.5;
      block(slide - 0.12, -0.51, 0.24, 0.25, 26, 15, cherry);
      stroke(
        p(x + slide, y - 0.37, deck + 28),
        p(x + slide, y, deck + (active ? 7 + Math.sin(q * 39) * 6 : 21)),
        snow,
        4,
      );
    } else if (i === 6) {
      block(-0.6, 0.17, 0.24, 0.29, 0, 21, brass);
      if (active) parts(u, v, q, true);
      else {
        stroke([u - 33, v - 13], [u - 21, v - 48], "#de7a2d", 10);
        stroke([u - 21, v - 48], [u + 15, v - 35], brass, 7);
        for (const d of [-1, 1])
          stroke([u + 15, v - 35], [u + 15 + d * 6, v - 24], ink, 3);
        dot(u - 21, v - 48, 6, dark);
      }
    } else if (i === 3 || i === 7) {
      // Cartons close around the finished toy. Separate tape and crimp tools.
      block(-0.53, -0.53, 0.2, 0.2, 0, 48, dark);
      if (i === 3) {
        stroke([u, v - 49], [u + 9, v - 41], steel, 8);
        dot(u, v - 48, 12, cream);
        dot(u, v - 48, 6, "#ad6737");
        stroke(
          [u + 9, v - 47],
          [u + 9, v - 38 + (active ? 12 * q : 0)],
          cream,
          5,
        );
      } else {
        block(-0.55, -0.55, 0.9, 0.24, 43, 8, mint);
        stroke([u + 7, v - 47], [u + 7, v - 37 + 12 * q], steel, 6);
        stroke([u - 9, v - 41 + 12 * q], [u + 21, v - 29 + 12 * q], brass, 6);
      }
      if (active) {
        carton(x, y, m.work.line, 1 - clamp((q - 0.55) * 3));
        if (q < 0.63) {
          c.save();
          // The front lip occludes the toy as it drops into the box.
          c.beginPath();
          c.moveTo(u - 30, v - 19);
          c.lineTo(u, v - 10);
          c.lineTo(u + 30, v - 19);
          c.lineTo(u + 30, v - 65);
          c.lineTo(u - 30, v - 65);
          c.closePath();
          c.clip();
          if (i === 3) plush(u, v - 22 + q * 61, 1, 1, 0.78);
          else parts(u, v - 22 + q * 61, 1);
          c.restore();
        }
      }
    } else {
      for (const side of [-1, 1]) {
        const a = u + side * 34;
        stroke([a, v], [a, v - 47], steel, 6);
        dot(a, v - 41, 10, side < 0 ? cherry : brass);
        dot(a, v - 41, 4, cream);
        stroke([a, v - 41], [u, v - 54], brass, 3);
      }
      stroke([u, v - 54], [u, v - 43 + q * 12], cream, 4);
      if (active) {
        if (q < 0.5) carton(x, y, m.work.line);
        else gift(x, y, deck + 1, 0.57);
        for (const d of [-1, 1])
          stroke(
            [u + d * 32, v - 40],
            [u + d * 19 * (1 - q), v - 22],
            brass,
            2,
          );
      }
    }
    if (!closeup && (m.jammed || m.paused || !m.speed))
      tag(
        u,
        v - 76,
        m.jammed ? (m.repair ? "REPAIR" : "JAMMED") : "PAUSED",
        true,
      );
  }
  // Build a silhouette from the actual cabinet and tools, without tinting the belts.
  const masks = new Map();
  function halo(m, i) {
    const [x, y] = p(...loc[i], deck);
    const color = hover === i ? "#fff7ae" : "#80ffe0";
    const key = i + color;
    if (!masks.has(key)) {
      const mask = document.createElement("canvas");
      mask.width = 320;
      mask.height = 400;
      const main = c;
      try {
        c = mask.getContext("2d");
        c.scale(2, 2);
        c.translate(80 - x, 100 - y);
        machine({ ...m, work: null, progress: 0 }, i, true);
        c.globalCompositeOperation = "source-in";
        c.fillStyle = color;
        c.fillRect(x - 80, y - 100, 160, 200);
      } finally {
        c = main;
      }
      masks.set(key, mask);
    }
    c.save();
    c.shadowColor = color;
    c.shadowBlur = hover === i ? 26 : 15;
    c.globalAlpha = hover === i ? 1 : 0.8;
    const mask = masks.get(key);
    c.drawImage(mask, x - 80, y - 100, 160, 200);
    c.shadowBlur = 0;
    const r = hover === i ? 4 : 2;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 4)
      c.drawImage(
        mask,
        x - 80 + r * Math.cos(a),
        y - 100 + r * Math.sin(a),
        160,
        200,
      );
    c.restore();
  }
  landscape();
  base.getContext("2d").drawImage(canvas, 0, 0);
  function elf(e, { i, x, y, z, moving, working }, t, selected) {
    const [u, v] = p(x, y, z),
      frozen = e.mode === "freeze",
      lift = frozen ? 0 : Math.sin(t * 0.009 + i) * (moving ? 3 : 1);
    hits.push({ i, x: u, y: v - 22 });
    dot(u, v, 16, selected ? "#ffe777" : "#542c2a60", 6);
    const coat = frozen
      ? "#91e2f6"
      : ["#248364", "#b62e30", "#34579d", "#ca5430"][i % 4];
    for (const a of [-1, 1]) {
      dot(u + a * 6, v - 4 + a * lift, 6, "#302621", 4);
      dot(
        u + a * 12,
        v -
          18 +
          a * lift -
          (working && !frozen ? 6 + 4 * Math.sin(t * 0.014 + i + a) : 0),
        4,
        snow,
      );
    }
    dot(u, v - 16 + lift, 11, coat, 13);
    stroke([u - 9, v - 13 + lift], [u + 9, v - 13 + lift], ink, 3);
    dot(u, v - 13 + lift, 2, brass);
    const h = v - 33 + lift;
    dot(u, h, 13, i % 3 === 2 ? "#be794f" : "#ffd69e");
    dot(u - 4, h, 1.6, ink);
    dot(u + 4, h, 1.6, ink);
    dot(u, h + 4, 3, "#ed8460", 2);
    poly(
      [
        [u - 14, h - 7],
        [u - 9, h - 20],
        [u + 17, h - 29],
        [u + 12, h - 7],
      ],
      coat,
    );
    dot(u + 17, h - 29, 5, snow);
    dot(u, h - 7, 15, snow, 4);
    if (selected || e.mode)
      tag(
        u,
        v + 21,
        e.name + (frozen ? " ❄" : e.mode ? " · cocoa" : ""),
        selected,
      );
  }
  return function draw(s, t, selected, focus = -1, still = false) {
    const dt = Math.min(100, t - last);
    last = t;
    hits = [];
    c.drawImage(base, 0, 0, W, H);
    const floor = still ? s.f : motion(s.f, t);
    const layers = [];
    const layer = (x, y, paint) => layers.push({ depth: x + y, paint });
    const crew = traffic(s.elves ?? [], floor, dt, still && !!s.elves);
    conveyors(floor, crew, focus);
    let marker;
    for (const [i, m] of floor.machines.entries()) {
      if (s.trackedId && m.work?.id === s.trackedId) marker = loc[i];
      layer(...loc[i], () => machine(m, i));
      const waiting = {};
      for (const kit of m.queue) {
        if (kit.id === m.work?.id) continue;
        const place = waiting[kit.from] ?? 0;
        waiting[kit.from] = place + 1;
        const length = lengths[kit.from],
          stop = length - 0.78 - place * 0.86;
        if (stop < 0.3) continue;
        const r = clamp(
          (floor.seconds - kit.sentAt) / (kit.readyAt - kit.sentAt),
        );
        const [x, y] = travel(
          kit.from,
          Math.min(stop, r * (length - 0.78)) / length,
        );
        if (kit.id === s.trackedId) marker = [x, y];
        layer(x, y, () =>
          item(floor.machines[kit.from].product, x, y, kit.line),
        );
      }
    }
    for (const giftKit of floor.dispatched) {
      const r = clamp((floor.seconds - giftKit.sentAt) / 2);
      const [x, y, z] = travel(8, r);
      layer(x, y, () => gift(x, y, z + 1, 0.53));
    }
    const atDock =
      floor.gifts.bear + floor.gifts.wood - floor.dispatched.length;
    const load = s.placeholder
      ? { trip: 1, phase: "docked", loaded: 0 }
      : dispatch(Math.min(s.delivered, atDock), dt, still && !!s.elves);
    if (load.phase !== "departing" && load.phase !== "arriving")
      layer(16.4, 5, () => sleigh(load));
    for (const actor of crew) {
      const { i, x, y } = actor;
      layer(x, y, () => elf(s.elves[i], actor, t, i === selected));
    }
    if (lens && focus >= 0 && floor.machines[focus]) {
      const original = c;
      try {
        c = lens.getContext("2d");
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, lens.width, lens.height);
        const [cx, cy] = p(...loc[focus], deck);
        c.translate(lens.width / 2, lens.height / 2);
        c.scale(2.85, 2.85);
        c.translate(-cx, -cy);
        machine(floor.machines[focus], focus, true);
      } finally {
        c = original;
      }
    }
    layers.sort((a, b) => a.depth - b.depth).forEach((l) => l.paint());
    if (marker) {
      const [x, y] = p(...marker, deck);
      c.strokeStyle = "#fff2a8";
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(x, y, 35, 16, 0, 0, Math.PI * 2);
      c.stroke();
      tag(x, y + 32, "#" + s.trackedId, true);
    }
    for (let j = 0; j < 72; j++) {
      let x = (j * 331 + t * 0.009) % W,
        y = (j * 73 + t * 0.022) % H;
      if (y < 100 || y > 520 || x < 140 || x > 965)
        dot(x, y, 1 + (j % 3) * 0.5, "#ffffffaa");
    }
    if (load.phase === "departing" || load.phase === "arriving") sleigh(load);
    return load;
  };
}
