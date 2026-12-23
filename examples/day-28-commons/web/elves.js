// Positions are tile centers. The visible entrance is halfway along the +y wall.
export function street(kind) {
  return ["Path", "Brick", "Ice", "Plaza"].includes(kind);
}
const key = (x, y) => x + "," + y;
export function neighborhood(items, catalog, previous = []) {
  const roads = new Map(),
    walkers = [];
  for (const { kind, x, y } of items) {
    if (!street(kind)) continue;
    const size = catalog[kind].size;
    for (let i = x; i < x + size; i++)
      for (let j = y; j < y + size; j++) {
        const id = key(i, j);
        roads.set(id, { x: i, y: j, id, last: -Infinity });
      }
  }
  for (const p of roads.values()) {
    p.edges = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]
      .map(([dx, dy]) => roads.get(key(p.x + dx, p.y + dy)))
      .filter(Boolean);
  }
  for (const house of items) {
    const { group, size } = catalog[house.kind];
    if (
      !["Homes", "Shops", "Landmarks"].includes(group) ||
      ["Pond", "Rink", "Plaza"].includes(house.kind)
    )
      continue;
    const x = house.x + (size - 1) / 2,
      y = house.y + size;
    const door = {
      house,
      x,
      y: house.y + (size - 1) / 2 + (size * 19) / 48,
      ready: 0,
    };
    for (const i of new Set([Math.floor(x), Math.ceil(x)])) {
      const step = roads.get(key(i, y));
      if (step) step.door = door;
    }
  }
  // Preserve traffic history so a new side street wins over familiar routes.
  for (const group of new Set(previous.map((w) => w.at.group))) {
    for (const old of group) {
      const tile = roads.get(old.id);
      if (!tile) continue;
      tile.last = old.last;
      if (
        tile.door &&
        tile.door.house.id === old.door?.house.id &&
        Number.isFinite(old.door?.ready)
      )
        tile.door.ready = old.door.ready;
    }
  }
  const groups = [];
  for (const start of roads.values()) {
    if (start.group || (!start.edges.length && !start.door)) continue;
    const group = [start];
    start.group = group;
    for (const p of group)
      for (const q of p.edges)
        if (!q.group) {
          q.group = group;
          group.push(q);
        }
    groups.push(group);
  }
  groups.sort((a, b) => b.length - a.length);
  // Keep walks in progress across live edits, but never continue over a deleted tile.
  const populated = groups.slice(0, 8);
  for (const [index, group] of populated.entries()) {
    const remaining = populated.length - index - 1;
    const count = Math.min(
      8 - walkers.length - remaining,
      Math.ceil(group.length / 10),
    );
    const local = [];
    for (const old of previous) {
      const at = roads.get(old.at.id),
        to = roads.get(old.to?.id);
      if (at?.group !== group || local.length >= count) continue;
      const visit =
        old.visit != null &&
        at.door &&
        at.door.house.id === old.at.door.house.id
          ? old.visit
          : null;
      local.push({ ...old, at, to, progress: to ? old.progress : 0, visit });
      if (visit != null) at.door.ready = Infinity;
    }
    while (local.length < count) {
      const at =
        group[Math.floor(((local.length + 0.5) * group.length) / count)];
      local.push({
        at,
        progress: 0,
        visit: null,
        style: walkers.length + local.length,
      });
    }
    walkers.push(...local);
  }
  return walkers;
}

// Follow the least recently explored exits. Reserve a destination on departure
// so that two elves at a junction prefer different branches.
export function advance(walkers, now, dt) {
  const doors = new Map(),
    people = [];
  for (const w of walkers) {
    const p = w.at;
    if (!w.to && w.visit == null) {
      p.last = now;
      if (p.door && now >= p.door.ready) {
        w.visit = 0;
        p.door.ready = Infinity;
      } else {
        const exits = p.edges.filter((q) => q.id !== w.from);
        const choices = exits.length ? exits : p.edges;
        w.to = choices.reduce((a, b) => (!a || b.last < a.last ? b : a), null);
        if (w.to) w.to.last = now;
      }
    }
    let x = p.x,
      y = p.y,
      dx = 0,
      dy = 0,
      visibility = 1;
    if (w.visit != null) {
      const door = p.door;
      w.visit += dt;
      // Open, walk in, close while inside, then reverse the sequence.
      const t = Math.min(w.visit, 5 - w.visit);
      const fraction = Math.max(0, Math.min(1, (t - 0.2) / 0.9));
      const open = Math.max(0, Math.min(1, t / 0.38, (1.55 - t) / 0.4));
      if (open) doors.set(door.house, open);
      x += (door.x - x) * fraction;
      y += (door.y - y) * fraction;
      visibility = Math.min(1, (1 - fraction) * 4);
      if (fraction > 0 && fraction < 1) {
        dx = (door.x - p.x) * (w.visit < 2.5 ? 1 : -1);
        dy = (door.y - p.y) * (w.visit < 2.5 ? 1 : -1);
      }
      if (w.visit >= 5) {
        w.visit = null;
        door.ready = now + 9;
      }
    } else if (w.to) {
      dx = w.to.x - p.x;
      dy = w.to.y - p.y;
      w.progress = Math.min(1, w.progress + dt * (1.12 + 0.09 * (w.style % 4)));
      x += dx * w.progress;
      y += dy * w.progress;
      if (w.progress === 1) {
        w.from = p.id;
        w.at = w.to;
        w.to = null;
        w.progress = 0;
      }
    }
    if (visibility > 0)
      people.push({
        x,
        y,
        dx,
        dy,
        visibility,
        style: w.style,
        depth: x + y + 1,
      });
  }
  return { doors, people };
}
