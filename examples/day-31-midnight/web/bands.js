import lookup from "./lookup.js";
import { midnight, cities } from "./places.js";
import { epoch } from "./time.js";

// A cell is smaller than a display pixel on most of this globe. Index once by
// the midnight instant so regions with the same New Year offset join up.
const scale = 4,
  cols = 360 * scale,
  rows = 180 * scale;
const bands = new Map();
function indexBands() {
  // At the resolution of the grid, a coastal cell center can be offshore.
  // Use the named IANA zone for the cell containing a city marker.
  const anchors = new Map(
    cities.map((city) => [
      Math.floor((city.lat + 90) * scale) * cols +
        Math.floor((city.lon + 180) * scale),
      city.zone,
    ]),
  );
  const keys = new Map();
  const previous = new Array(cols);
  for (let i = 0; i < rows; i++) {
    const south = i / scale - 90,
      north = south + 1 / scale;
    let first, last, start;
    for (let j = 0; j < cols; j++) {
      const west = j / scale - 180,
        east = west + 1 / scale;
      const zone =
        anchors.get(i * cols + j) ??
        lookup((south + north) / 2, (west + east) / 2);
      let band = keys.get(zone);
      if (!band) {
        let at;
        try {
          at = midnight(zone);
        } catch {
          at = epoch - Math.round(west / 15) * 3600000;
        }
        if (!bands.has(at)) bands.set(at, { strips: [], edges: [] });
        band = bands.get(at);
        keys.set(zone, band);
      }
      if (j === 0) {
        first = band;
        start = west;
      } else if (last !== band) {
        last.strips.push([south, north, start, west]);
        const edge = [south, west, north, west];
        last.edges.push(edge);
        band.edges.push(edge);
        start = west;
      }
      if (i && previous[j] !== band) {
        const edge = [south, west, south, east];
        previous[j].edges.push(edge);
        band.edges.push(edge);
      }
      previous[j] = band;
      last = band;
    }
    last.strips.push([south, north, start, 180]);
    if (last !== first) {
      const seam = [south, 180, north, 180];
      last.edges.push(seam);
      first.edges.push(seam);
    }
  }
}
export function bandFor(at) {
  if (!bands.size) indexBands();
  return bands.get(at);
}

// Subdivide long ocean spans so they curve with latitude. Only project the
// selected band, and never connect an outline across the hidden hemisphere.
export function geometry(at, vec) {
  const cells = [],
    edges = [];
  const band = bandFor(at);
  if (band) {
    for (const [south, north, west, east] of band.strips) {
      for (let l = west; l < east; l += 3) {
        const e = Math.min(east, l + 3);
        cells.push([
          vec(south, l),
          vec(south, e),
          vec(north, e),
          vec(north, l),
        ]);
      }
    }
    for (const [a, b, c, d] of band.edges) edges.push([vec(a, b), vec(c, d)]);
  }
  return { cells, edges };
}
export function drawBand(c, mesh, project) {
  c.save();
  c.beginPath();
  for (const cell of mesh.cells) {
    const a = project(cell[0]),
      b = project(cell[1]),
      d = project(cell[2]),
      e = project(cell[3]);
    if (a[2] + b[2] + d[2] + e[2] <= 0) continue;
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.lineTo(d[0], d[1]);
    c.lineTo(e[0], e[1]);
    c.closePath();
  }
  c.fillStyle = "#ffb7413d";
  c.fill();
  c.beginPath();
  for (const edge of mesh.edges) {
    const a = project(edge[0]),
      b = project(edge[1]);
    if (a[2] + b[2] <= 0) continue;
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
  }
  c.lineCap = "round";
  c.strokeStyle = "#ffbd5352";
  c.lineWidth = 3.5;
  c.stroke();
  c.strokeStyle = "#ffda88";
  c.lineWidth = 1.25;
  c.stroke();
  c.restore();
}

// Spread launch origins north and south within the selected midnight band.
// Favor nearby longitudes when an offset has disconnected islands.
export function launchPoint(focus, slot) {
  const strips = bandFor(focus.at)?.strips;
  if (!strips?.length) return [focus.lat, focus.lon];
  const offsets = [0, -16, 16, -31, 31, -8, 8, -23, 23];
  const desired = focus.lat + offsets[slot % offsets.length];
  let best = Infinity,
    point;
  for (const [south, north, west, east] of strips) {
    const lat = (south + north) / 2,
      lon = (west + east) / 2;
    const delta = Math.abs(lon - focus.lon);
    const distance =
      Math.min(delta, 360 - delta) * Math.cos((lat * Math.PI) / 180);
    const score = (lat - desired) ** 2 + distance ** 2 * 0.45;
    if (score < best) {
      best = score;
      point = [lat, lon];
    }
  }
  return point;
}
