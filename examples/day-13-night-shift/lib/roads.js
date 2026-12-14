import data from "./denver.json" with { type: "json" };
export const bounds = data.bounds,
  nodes = data.nodes;
export const distance = (a, b) => {
  const rad = Math.PI / 180,
    dy = (b[1] - a[1]) * rad,
    dx = (b[0] - a[0]) * rad;
  return (
    12742017.6 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin(dy / 2) ** 2 +
            Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dx / 2) ** 2,
        ),
      ),
    )
  );
};
const adj = nodes.map(() => []),
  pairs = new Map();
for (const [a, b, d] of data.edges) {
  adj[a].push([b, d]);
  const lo = Math.min(a, b),
    hi = Math.max(a, b),
    key = lo + ":" + hi;
  let s = pairs.get(key);
  if (!s) {
    s = { a: lo, b: hi, length: d, forward: false, reverse: false };
    pairs.set(key, s);
  }
  s[a === lo ? "forward" : "reverse"] = true;
}
export const segments = [...pairs.values()];
export const junctions = new Set(
  nodes
    .map((_, i) => i)
    .filter((i) => {
      const ns = new Set();
      for (const s of segments) {
        if (s.a === i) ns.add(s.b);
        if (s.b === i) ns.add(s.a);
      }
      return ns.size >= 3;
    }),
);
export function snap(point) {
  if (
    !Array.isArray(point) ||
    point.length !== 2 ||
    !point.every(Number.isFinite) ||
    point[0] < bounds[0] ||
    point[0] > bounds[2] ||
    point[1] < bounds[1] ||
    point[1] > bounds[3]
  )
    throw Object.assign(
      new Error("Choose a destination inside the downtown service area."),
      { statusCode: 400 },
    );
  let best = null,
    ds = Infinity;
  const cos = Math.cos((point[1] * Math.PI) / 180);
  segments.forEach((s, edge) => {
    const a = nodes[s.a],
      b = nodes[s.b],
      dx = (b[0] - a[0]) * cos,
      dy = b[1] - a[1],
      t = Math.max(
        0,
        Math.min(
          1,
          ((point[0] - a[0]) * cos * dx + (point[1] - a[1]) * dy) /
            (dx * dx + dy * dy),
        ),
      ),
      pos = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])],
      d = ((pos[0] - point[0]) * cos) ** 2 + (pos[1] - point[1]) ** 2;
    if (d < ds) {
      ds = d;
      best = { edge, t, pos, name: a[2], snappedMetres: distance(point, pos) };
    }
  });
  return best;
}
export function shortest(a, b) {
  if (a === b) return { ids: [a], metres: 0 };
  const dist = new Float64Array(nodes.length).fill(Infinity),
    prev = new Int32Array(nodes.length).fill(-1),
    heap = [];
  dist[a] = 0;
  function push(n, d) {
    heap.push([n, d]);
    let i = heap.length - 1;
    while (i) {
      const p = (i - 1) >> 1;
      if (heap[p][1] <= d) break;
      [heap[i], heap[p]] = [heap[p], heap[i]];
      i = p;
    }
  }
  function pop() {
    const top = heap[0],
      end = heap.pop();
    if (heap.length) {
      heap[0] = end;
      let i = 0;
      for (;;) {
        let j = i * 2 + 1;
        if (j >= heap.length) break;
        if (j + 1 < heap.length && heap[j + 1][1] < heap[j][1]) j++;
        if (heap[i][1] <= heap[j][1]) break;
        [heap[i], heap[j]] = [heap[j], heap[i]];
        i = j;
      }
    }
    return top;
  }
  push(a, 0);
  while (heap.length) {
    const [n, d] = pop();
    if (d !== dist[n]) continue;
    if (n === b) break;
    for (const [v, w] of adj[n])
      if (d + w < dist[v]) {
        dist[v] = d + w;
        prev[v] = n;
        push(v, d + w);
      }
  }
  if (!Number.isFinite(dist[b])) return null;
  const ids = [];
  for (let n = b; n !== -1; n = prev[n]) ids.unshift(n);
  return { ids, metres: dist[b] };
}
// Snap to a connected segment, preserving legal travel direction at either end.
export function route(from, to) {
  const start = snap(from),
    end = snap(to),
    a = segments[start.edge],
    b = segments[end.edge];
  const exits = [],
    entries = [];
  if (a.forward) exits.push([a.b, (1 - start.t) * a.length]);
  if (a.reverse) exits.push([a.a, start.t * a.length]);
  if (b.forward) entries.push([b.a, end.t * b.length]);
  if (b.reverse) entries.push([b.b, (1 - end.t) * b.length]);
  let best = null;
  if (
    start.edge === end.edge &&
    ((a.forward && end.t >= start.t) || (a.reverse && end.t <= start.t))
  )
    best = {
      metres: Math.abs(end.t - start.t) * a.length,
      points: [start.pos, end.pos],
      stops: [false, false],
    };
  for (const [x, dx] of exits)
    for (const [y, dy] of entries) {
      const p = shortest(x, y);
      if (p && (!best || p.metres + dx + dy < best.metres))
        best = {
          metres: p.metres + dx + dy,
          points: [
            start.pos,
            ...p.ids.map((n) => nodes[n].slice(0, 2)),
            end.pos,
          ],
          stops: [false, ...p.ids.map((n) => junctions.has(n)), false],
        };
    }
  if (!best) throw new Error("No connected route");
  return best;
}
export const network = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {},
      geometry: {
        type: "MultiLineString",
        coordinates: segments.map((s) => [
          nodes[s.a].slice(0, 2),
          nodes[s.b].slice(0, 2),
        ]),
      },
    },
  ],
};
