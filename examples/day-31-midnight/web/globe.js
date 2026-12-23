import { cities, pointPlace, utcOffset } from "./places.js";
import { geometry, drawBand, launchPoint } from "./bands.js";
import land from "./land.js";
import { stops } from "./time.js";
const rad = Math.PI / 180,
  tau = 2 * Math.PI,
  gold = "#ffda94";
const vec = (lat, lon) => [
  Math.cos(lat * rad) * Math.sin(lon * rad),
  Math.sin(lat * rad),
  Math.cos(lat * rad) * Math.cos(lon * rad),
];
const points = land.flatMap((row, i) => row.map((l) => vec(i - 90, l / 10)));
const hubs = new Set([
  "New York",
  "Los Angeles",
  "London",
  "Paris",
  "Cairo",
  "Tokyo",
  "Singapore",
  "Sydney",
  "Auckland",
  "Seoul",
  "Mumbai",
  "Mexico City",
  "Chicago",
  "Toronto",
  "Vancouver",
  "Rio de Janeiro",
  "Buenos Aires",
  "Lima",
  "Honolulu",
  "Nairobi",
  "Cape Town",
  "Dubai",
  "Beijing",
  "Berlin",
  "Istanbul",
  "Moscow",
  "Bangkok",
  "Seattle",
  "Miami",
  "Anchorage",
  "Nuuk",
  "Reykjavík",
  "Madrid",
  "Oslo",
  "Perth",
  "Jakarta",
  "Lagos",
  "San Francisco",
  "Hong Kong",
]);

// Undo the orthographic camera rotation on the visible hemisphere.
export function unproject(u, v, angle, tilt) {
  const d = 1 - u * u - v * v;
  if (d < 0) return null;
  const z = Math.sqrt(d),
    t = tilt * rad;
  return [
    Math.asin(Math.max(-1, Math.min(1, v * Math.cos(t) + z * Math.sin(t)))) /
      rad,
    ((((angle + Math.atan2(u, z * Math.cos(t) - v * Math.sin(t)) / rad + 180) %
      360) +
      360) %
      360) -
      180,
  ];
}
const markers = cities.map((s) => ({ s, v: vec(s.lat, s.lon) }));
export function globe(canvas, select) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx = canvas.getContext("2d"),
    base = document.createElement("canvas"),
    c = base.getContext("2d");
  let zoom = 1,
    w,
    h,
    r,
    x,
    y,
    ratio,
    pitch = 12,
    aim = 12,
    angle = 147,
    target = 147,
    focus = stops[0],
    mesh,
    dirty = true,
    drag,
    hits = [],
    labels = [],
    celebrated = 0,
    final = false,
    bursts = [],
    pin;
  const resize = () => {
    ratio = Math.min(devicePixelRatio, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    for (const a of [base, canvas]) {
      a.width = w * ratio;
      a.height = h * ratio;
      a.getContext("2d").scale(ratio, ratio);
    }
    x = w / 2;
    y = h * 0.47;
    r = zoom * Math.min(w * 0.395, h * 0.401);
    dirty = true;
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  function move(d) {
    target += d;
  }

  const tip = document.getElementById("tip");
  function pick(e) {
    const rect = canvas.getBoundingClientRect(),
      a = e.clientX - rect.left,
      b = e.clientY - rect.top;
    const label = labels.find(
      (l) => Math.abs(l.x - a) < l.w / 2 && Math.abs(l.y - b) < l.h / 2,
    );
    if (label) return label.s;
    const coords = unproject((a - x) / r, (y - b) / r, angle, pitch);
    if (!coords) return null;
    let best = e.pointerType === "touch" ? 10 : 6,
      city;
    for (const hit of hits) {
      const d = Math.hypot(hit.x - a, hit.y - b);
      if (d < best) {
        city = hit.s;
        best = d;
      }
    }
    return city || pointPlace(...coords);
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    tip.hidden = true;
    drag = { x: e.clientX, y: e.clientY, angle, pitch, moved: false };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!e.isPrimary) return;
    if (!drag) {
      const city = pick(e);
      tip.hidden = !city;
      if (city) {
        tip.textContent =
          (city.approx ? "≈ " : "") +
          city.name +
          (city.name.startsWith("UTC") ? "" : " · " + utcOffset(city.at));
        tip.style.left =
          Math.max(
            100,
            Math.min(
              canvas.parentElement.clientWidth - 100,
              e.offsetX + canvas.offsetLeft,
            ),
          ) + "px";
        tip.style.top = Math.max(0, e.offsetY - 50) + "px";
      }
      return;
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (drag.moved) {
      target = drag.angle - (dx * 70) / r;
      aim = Math.max(-80, Math.min(80, drag.pitch + (dy * 70) / r));
    }
  };
  canvas.onpointerup = (e) => {
    if (!drag || !e.isPrimary) return;
    if (!drag.moved) {
      const s = pick(e);
      if (s) select(s);
    }
    drag = null;
  };
  canvas.onpointerleave = () => (tip.hidden = true);
  canvas.onlostpointercapture = () => (drag = null);
  canvas.onkeydown = (e) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(e.key))
      return;
    e.preventDefault();
    if (e.key === "ArrowUp" || e.key === "ArrowDown")
      aim = Math.max(-80, Math.min(80, aim + (e.key === "ArrowUp" ? 15 : -15)));
    else move(e.key === "ArrowRight" ? 25 : -25);
  };
  function circle(g, a, b, size, color) {
    g.beginPath();
    g.arc(a, b, size, 0, tau);
    g.fillStyle = color;
    g.fill();
  }
  let project;
  function paint() {
    const sin = Math.sin(angle * rad),
      cos = Math.cos(angle * rad),
      tilt = pitch * rad;
    project = ([a, b, d]) => {
      const z = a * sin + d * cos;
      return [
        x + r * (a * cos - d * sin),
        y - r * (b * Math.cos(tilt) - z * Math.sin(tilt)),
        z * Math.cos(tilt) + b * Math.sin(tilt),
      ];
    };
    c.clearRect(0, 0, w, h);
    const halo = c.createRadialGradient(x, y, r * 0.87, x, y, r * 1.22);
    halo.addColorStop(0, "#46acff99");
    halo.addColorStop(0.45, "#387aff42");
    halo.addColorStop(1, "#286dff00");
    circle(c, x, y, r * 1.22, halo);
    const ocean = c.createRadialGradient(
      x - r * 0.24,
      y - r * 0.28,
      r * 0.05,
      x,
      y,
      r,
    );
    ["#153c69", "#0a2449", "#06142e", "#103969", "#3f91c2"].forEach((s, i) =>
      ocean.addColorStop([0, 0.45, 0.83, 0.97, 1][i], s),
    );
    circle(c, x, y, r, ocean);
    c.strokeStyle = "#89dafa";
    c.lineWidth = 1;
    c.stroke();
    function arc(steps, fn, color, width) {
      c.beginPath();
      let visible = false;
      for (let j = 0; j <= steps; j++) {
        let [a, b, z] = project(vec(...fn(j)));
        if (z > 0) c[visible ? "lineTo" : "moveTo"](a, b);
        visible = z > 0;
      }
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    for (let i = -75; i <= 75; i += 15)
      arc(180, (j) => [i, j * 2], "#8cbef734", 0.65);
    for (let i = -180; i < 180; i += 15)
      arc(90, (j) => [j * 2 - 90, i], "#8cbef734", 0.65);
    for (const v of points) {
      const [a, b, z] = project(v);
      if (z < 0) continue;
      const size = Math.max(0.65, r / 185) * (0.55 + z * 0.55);
      circle(c, a, b, size, z < 0.18 ? "#5594bf" : "#7dbbee");
    }

    if (mesh) drawBand(c, mesh, project);
    hits = [];
    labels = [];
    for (const { s, v } of markers) {
      const [a, b, z] = project(v);
      if (z < 0.045) continue;
      hits.push({ x: a, y: b, s });
      const past = celebrated > 0 && s.at <= stops[celebrated - 1].at;
      circle(c, a, b, 4.3 * z, past ? "#ffc75c42" : "#ffe1a627");
      circle(
        c,
        a,
        b,
        (past ? 2.2 : 1.55) * (0.55 + 0.55 * z),
        past ? gold : "#fff2cb",
      );
    }
    const [a, b, z] = project(vec(focus.lat, focus.lon));
    pin = z > 0 ? [a, b] : null;
    if (pin && !final) {
      circle(c, a, b, 14, "#ffbf523d");
      circle(c, a, b, 5, gold);
      c.font = "600 13px system-ui";
      const width = c.measureText(focus.name).width + 26,
        left = Math.max(3, Math.min(w - width - 3, a - width / 2));
      labels.push({
        x: left + width / 2,
        y: b - 33,
        w: width,
        h: 31,
        s: focus,
      });
      c.fillStyle = "#091529f5";
      c.beginPath();
      c.roundRect(left, b - 49, width, 31, 15);
      c.fill();
      c.strokeStyle = gold;
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = gold;
      c.textAlign = "center";
      c.fillText(focus.name, left + width / 2, b - 29);
    }
    if (!final) {
      c.font = "500 11px system-ui";
      c.textAlign = "center";
      c.lineWidth = 3;
      c.strokeStyle = "#09172bcc";
      c.fillStyle = "#e3ebf9";
      const candidates = hits.filter(
        (h) =>
          h.s.name !== focus.name &&
          h.s.name.length < 16 &&
          Math.hypot(h.x - x, h.y - y) < r * 0.86,
      );
      candidates.sort(
        (a, b) =>
          Number(hubs.has(b.s.name)) - Number(hubs.has(a.s.name)) ||
          Number(b.s.at === focus.at) - Number(a.s.at === focus.at) ||
          a.s.name.length - b.s.name.length,
      );
      for (const h of candidates) {
        const box = {
          x: h.x,
          y: h.y + 13,
          w: c.measureText(h.s.name).width + 8,
          h: 16,
          s: h.s,
        };
        if (pin && Math.hypot(h.x - pin[0], h.y - pin[1]) < r * 0.28) continue;
        if (
          labels.some(
            (l) =>
              Math.abs(l.x - box.x) < (l.w + box.w) / 2 + 16 &&
              Math.abs(l.y - box.y) < Math.max(42, r * 0.28),
          )
        )
          continue;
        labels.push(box);
        c.strokeText(h.s.name, box.x, box.y + 4);
        c.fillText(h.s.name, box.x, box.y + 4);
        if (labels.length >= (r < 175 ? 5 : 8)) break;
      }
    }
    if (final)
      for (let i = 0; i < 31; i++)
        circle(
          c,
          x + r * 1.09 * Math.cos((i * tau) / 31),
          y + r * 1.09 * Math.sin((i * tau) / 31),
          2.5,
          gold,
        );
  }
  function show(s, n, center = true) {
    tip.hidden = true;
    if (!mesh || focus.at !== s.at) {
      mesh = geometry(s.at, vec);
      bursts = [];
    }
    focus = s;
    celebrated = n;
    final = n === stops.length;
    const legend = document.getElementById("band");
    legend.hidden = false;
    legend.textContent = utcOffset(s.at) + " · Same midnight";
    dirty = true;
    if (center) {
      aim = s.lat * 0.85;
      const delta = s.lon - angle;
      target = angle + delta - 360 * Math.round(delta / 360);
    }
  }
  function fire(seed, age = 0, slot = seed, fast = false) {
    const color = [gold, "#86ffe7", "#ff9ace", "#ffffff"][seed % 4];
    const [lat, lon] = launchPoint(focus, slot);
    bursts.push({
      origin: vec(lat, lon),
      color,
      start: performance.now() - age,
      seed,
      duration: fast ? 750 : 1800,
    });
    bursts = bursts.slice(-16);
  }
  function draw(t) {
    if (Math.abs(target - angle) > 0.01) {
      angle += reduced ? target - angle : (target - angle) * 0.14;
      dirty = true;
    }
    if (Math.abs(aim - pitch) > 0.01) {
      pitch += reduced ? aim - pitch : (aim - pitch) * 0.14;
      dirty = true;
    }
    const scale = final ? 0.78 : 1;
    if (Math.abs(scale - zoom) > 0.001) {
      zoom += reduced ? scale - zoom : (scale - zoom) * 0.045;
      r = zoom * Math.min(w * 0.395, h * 0.401);
      dirty = true;
    }
    if (!dirty && !bursts.length) return;
    if (dirty) {
      paint();
      dirty = false;
    }
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(base, 0, 0, w, h);
    bursts = bursts.filter((f) => {
      const p = (t - f.start) / f.duration;
      if (p >= 1) return false;
      if (p < 0) return true;
      const [a, b, depth] = project(f.origin);
      if (depth <= 0) return true;
      ctx.globalAlpha = (1 - p) ** 1.4;
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 72; i++) {
        const theta = i * 2.399963 + f.seed,
          len =
            r *
            0.22 *
            (reduced ? 0.45 : 1 - (1 - p) ** 4) *
            (0.48 + 0.52 * Math.abs(Math.sin(i * 77.31 + f.seed)));
        const dx = Math.cos(theta) * len,
          dy = Math.sin(theta) * len,
          fall = reduced ? 0 : p * p * r * 0.09;
        ctx.beginPath();
        ctx.moveTo(a + dx * 0.64, b + dy * 0.64 + fall);
        ctx.lineTo(a + dx, b + dy + fall);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return true;
    });
  }
  return { draw, show, move, fire };
}
