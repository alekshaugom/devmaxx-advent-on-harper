import { advance, neighborhood, street } from "./elves.js";
const roof = {
  cranberry: "#c94749",
  teal: "#237c76",
  blue: "#4262a3",
  amber: "#dc8037",
};
const snow = "#fffdf0",
  ink = "#303954",
  ice = "#a4c6e4";
function art(c) {
  function poly(fill, ...a) {
    c.fillStyle = fill;
    c.beginPath();
    for (let i = 0; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
    c.closePath();
    c.fill();
  }
  function dot(fill, x, y, r, b = r) {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, r, b, 0, 0, 7);
    c.fill();
  }
  function box(fill, x, y, w, h) {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  }
  function line(color, width, ...a) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (let i = 0; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
    c.stroke();
  }
  function tile(color, x, y, r = 24) {
    poly(color, x - r, y, x, y - r / 2, x + r, y, x, y + r / 2);
  }
  function star(x, y, r) {
    let a = [];
    for (let i = 0; i < 10; i++) {
      let t = (i * Math.PI) / 5,
        d = i % 2 ? r * 0.47 : r;
      a.push(x + Math.sin(t) * d, y - Math.cos(t) * d);
    }
    poly("#ffd260", ...a);
  }
  function glow(x, y, r) {
    let g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "#ffcc6199");
    g.addColorStop(1, "#ffc86000");
    dot(g, x, y, r);
  }
  function tree(h, yule, frost) {
    box("#845451", -2, -7, 4, 9);
    for (let i = 0; i < 3; i++) {
      let y = -h * (0.08 + 0.22 * i),
        r = h * (0.36 - i * 0.07);
      dot("#16445a", 0, y, r, r * 0.33);
      poly(
        i === 2 ? "#269287" : "#15726f",
        -r,
        y,
        0,
        y - h * 0.48,
        r,
        y,
        0,
        y + r * 0.27,
      );
      poly("#19576a", 0, y + r * 0.27, 0, y - h * 0.48, r, y);
      poly(
        frost ? snow : "#cce6ef",
        -r * 0.94,
        y - 2,
        0,
        y - h * 0.48,
        r * 0.94,
        y - 2,
        r * 0.47,
        y - 3,
        r * 0.28,
        y + 1,
        0,
        y - 2,
        -r * 0.35,
        y + 1,
        -r * 0.5,
        y - 3,
      );
      if (yule)
        for (let j = -2; j <= 2; j++)
          dot(
            ["#ffca42", "#fb5052", "#ffefa4"][Math.abs(j + i) % 3],
            j * r * 0.37,
            y + 2 - Math.abs(j) * 1.3,
            h / 32,
          );
    }
    if (yule) {
      star(0, -h, h * 0.14);
      glow(0, -h, h * 0.24);
    }
  }
  function house(k, r, color, open) {
    let h =
        r *
        ({
          Clock: 1.65,
          Chapel: 1.3,
          Townhouse: 1.26,
          Market: 0.73,
          Cocoa: 0.72,
          Florist: 0.75,
        }[k] || 0.87),
      b = r / 2;
    const shop = [
      "Bakery",
      "Books",
      "Cafe",
      "Toys",
      "Post",
      "Market",
      "Cocoa",
      "Florist",
    ].includes(k);
    const wall = shop ? "#ffe4a9" : k === "Gingerbread" ? "#ca8047" : color;
    poly(wall, -r, 0, 0, b, 0, b - h, -r, -h);
    poly("#854653", 0, b, r, 0, r, -h, 0, b - h);
    poly("#33244346", 0, b, r, 0, r, -h, 0, b - h);
    for (let i = 1; i < h / 4; i++)
      line("#71354132", 0.9, -r, -i * 4, 0, b - i * 4, r, -i * 4);
    for (const side of [-1, 1]) {
      c.save();
      c.transform(side, -0.5, 0, 1, 0, b);
      for (let j = 0; j < 3; j++) {
        const x = (r * (j + 0.5)) / 3,
          door = j === 1 && side === -1,
          w = door ? Math.max(6, r * 0.24) : r * 0.2,
          y = door ? -Math.min(21, h * 0.7) : -h * 0.75;
        box(ink, x - w / 2 - 1, y - 1, w + 2, door ? -y + 1 : h * 0.4 + 2);
        if (door) {
          const left = x - w / 2,
            panel = w * (1 - open * 0.92);
          box("#ffde86", left, y, w, -y);
          box("#69384a", left, y, panel, -y);
          box("#ffba59", left + panel * 0.15, y * 0.9, panel * 0.7, -y * 0.35);
          if (open < 0.65) dot("#ffe68d", left + panel * 0.8, y * 0.32, 0.85);
          if (open) glow(x, 0, open * w * 1.8);
          continue;
        }
        box("#ffbe52", x - w / 2, y, w, h * 0.4);
        box("#fff1a7", x - w / 2, y, w, h * 0.17);
        box("#965549", x - 0.6, y, 1.2, h * 0.4);
        box("#965549", x - w / 2, y + h * 0.2, w, 1);
        box(snow, x - w / 2 - 1, y + h * 0.4, w + 2, 1.6);
        if (h > r * 1.2) box("#ffd87e", x - w / 2, -h * 0.26, w, h * 0.16);
      }
      if (shop && side === -1)
        for (let n = 0; n < 9; n++)
          box(
            n % 2 ? "#ed5751" : snow,
            (n * r) / 9,
            -h * 0.95,
            r / 9 + 0.2,
            h * 0.22,
          );
      c.restore();
    }
    let t = -h - r * 0.36;
    poly(color, -r, -h, -r / 2, t, 0, b - h);
    poly(ink, -r - 3, -h, -b, t - 4, r + 3, -h, 0, b - h + 4);
    poly(ice, -b, t - 4, b, t - b - 4, r + 4, -h, 0, b - h + 1);
    poly(snow, -b, t - 5, b, t - b - 5, r + 4, -h - 3, 0, b - h - 2);
    poly("#deeff6", -r - 4, -h - 2, 0, -h - b - 2, b, t - b - 5, -b, t - 5);
    line(snow, 3, -r - 3, -h - 1, -b, t - 4, 0, b - h);
    for (let j = 0; j < 7; j++)
      dot(
        j % 2 ? "#ff6c53" : "#ffdd62",
        (j * r) / 6,
        b - h - (j * r) / 12 + 1,
        1.3,
      );
    if (k === "Clock") {
      dot(ink, 0, -h * 0.42, r * 0.32);
      dot("#ffe8a6", 0, -h * 0.42, r * 0.26);
      line(ink, 1.7, 0, -h * 0.6, 0, -h * 0.42, 5, -h * 0.4);
    } else if (k === "Chapel") {
      line(ink, 2, 0, t - b - 13, 0, t - 3);
      line(ink, 2, -4, t - b - 9, 4, t - b - 9);
    } else if (r > 20) {
      box("#a45048", r * 0.29, t - b * 0.82 - 6, 6, 11);
      box(snow, r * 0.29 - 1, t - b * 0.82 - 8, 8, 3);
    }
    if (shop || ["Lodge", "School", "Station", "Factory"].includes(k)) {
      c.save();
      c.translate(0, t + 2);
      const size = r > 20 ? 8 : 5;
      c.font = "bold " + size + "px sans-serif";
      c.textAlign = "center";
      let w = c.measureText(k.toUpperCase()).width + 5;
      box(ink, -w / 2, -size, w, size + 3);
      c.fillStyle = "#ffe2a2";
      c.fillText(k.toUpperCase(), 0, 0);
      c.restore();
    }
    glow(-b, 0, r * 0.62);
  }
  function object(o, s, open = 0) {
    const k = o.kind,
      r = s * 19,
      color = roof[o.color] || roof.cranberry;
    if (["Path", "Brick", "Ice"].includes(k)) {
      tile(
        { Path: "#d5b49c", Brick: "#c38878", Ice: "#78cce9" }[k],
        0,
        0,
        24.4,
      );
      tile("#ffffff45", 0, -1, 19);
      return;
    }
    dot("#496f9b44", 3, 1, r, r * 0.44);
    if (["Pine", "Frostpine", "Spruce", "Fir", "Yule", "Sapling"].includes(k))
      tree(
        { Fir: 31, Frostpine: 39, Spruce: 48, Sapling: 20, Yule: 48 }[k] || 35,
        k === "Yule",
        k === "Frostpine",
      );
    else if (["Rink", "Pond", "Plaza"].includes(k)) {
      dot(ice, 0, 0, r * 1.3, r * 0.64);
      dot(snow, 0, -3, r * 1.3, r * 0.64);
      dot(k === "Plaza" ? "#d9bfb4" : "#67bfdc", 0, -3, r * 1.19, r * 0.56);
      for (let i = -1; i <= 1; i++)
        line("#ffffff88", 2, -12, i * 7, 10, i * 7 - 8);
    } else if (k === "Lamp" || k === "Lantern" || k === "Star") {
      let h = k === "Lantern" ? 13 : 29;
      box(ink, -1.5, -h, 3, h);
      if (k === "Star") star(0, -h, 9);
      else {
        box(ink, -5, -h - 6, 10, 13);
        box("#ffed92", -3, -h - 4, 6, 9);
        poly(ink, -7, -h - 5, 0, -h - 12, 7, -h - 5);
      }
      glow(0, -h, 24);
    } else if (k === "Snowman") {
      dot("#fff", 0, -7, 9);
      dot("#fff", 0, -19, 6);
      box(ink, -7, -25, 14, 3);
      box(ink, -4, -31, 8, 7);
      box("#ee454b", -6, -15, 13, 3);
      dot(ink, -3, -20, 1);
      poly("#ee812b", -2, -19, -10, -17, -2, -16);
    } else if (k === "Holly" || k === "Hedge") {
      for (let x = -8; x <= 8; x += 8) {
        dot("#22675e", x, -6, 7);
        dot(snow, x, -10, 6, 3);
        dot("#cf454e", x, -5, 2);
      }
    } else if (k === "Parcel") {
      box(color, -9, -15, 18, 17);
      box("#ffd871", -2, -16, 4, 18);
      box("#ffd871", -9, -10, 18, 3);
    } else if (k === "Candy") {
      line("#d84545", 5, 0, 0, 0, -22, 4, -26, 9, -24, 9, -19);
      for (let j = 0; j < 4; j++) line(snow, 3, -2, -j * 6, 2, -j * 6 - 2);
    } else if (["Bench", "Sign", "Fence"].includes(k)) {
      for (let x of [-8, 8]) box("#744455", x, -14, 3, 16);
      box("#ad684b", -12, -13, 26, 7);
      box(snow, -12, -14, 26, 2);
      if (k === "Bench") box("#b57950", -12, -4, 26, 4);
    } else house(k, r, color, open);
  }
  return { object, tile, dot, poly, line, tree, star, glow, box };
}
export function icon(el, kind, size, color) {
  el.width = 112;
  el.height = 112;
  const c = el.getContext("2d");
  c.translate(56, 81);
  const z = 1.85 / size;
  c.scale(z, z);
  art(c).object({ kind, color }, size);
}
export function scene(canvas, select) {
  let zoom = 1,
    dx = 0,
    dy = 0,
    scale,
    X,
    Y,
    W,
    H,
    drag,
    hover,
    data,
    layer = document.createElement("canvas"),
    hits = [],
    solids = [],
    walkers = [],
    streetsSource;
  const sprites = new Map();
  const c = canvas.getContext("2d"),
    g = layer.getContext("2d"),
    a = art(g);
  const pos = (x, y, s = 1) => [(x - y) * 24, (x + y + s - 20) * 12];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function resize() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    const dpr = Math.min(2, devicePixelRatio);
    for (let el of [canvas, layer]) {
      el.width = W * dpr;
      el.height = H * dpr;
      el.getContext("2d").scale(dpr, dpr);
    }
    paint();
  }
  function paint() {
    if (!data) return;
    const { items, catalog, plan, active } = data;
    hits = [];
    solids = [];
    if (!reduce && items !== streetsSource) {
      walkers = neighborhood(items, catalog, walkers);
      streetsSource = items;
    }
    scale = Math.min((W - 24) / 1000, (H - 45) / 600) * zoom;
    X = W / 2 + dx;
    Y = H * 0.53 + dy;
    g.clearRect(0, 0, W, H);
    g.save();
    g.translate(X, Y);
    g.scale(scale, scale);
    const { tile, dot, poly, line, tree } = a;
    dot("#07163166", 0, 45, 466, 180);
    for (let i = 0; i < 20; i++)
      for (let side of [-1, 1]) {
        let x = i * 24 * side,
          y = 240 - i * 12;
        poly(
          i % 3 === 0 ? "#6395bc" : "#517da8",
          x,
          y - 4,
          x + 24 * side,
          y - 16,
          x + 24 * side,
          y + 16,
          x + 12 * side,
          y + 27 + (i % 4) * 3,
          x,
          y + 30,
        );
        poly(
          "#91bddd",
          x,
          y,
          x + 24 * side,
          y - 12,
          x + 24 * side,
          y,
          x + 12 * side,
          y + 16,
          x,
          y + 11,
        );
      }
    tile("#dceef9", 0, 0, 480);
    for (let x = 0; x < 20; x++)
      for (let y = 0; y < 20; y++) {
        const [u, v] = pos(x, y);
        tile(
          ["#e1f0fb", "#eaf6fd", "#e6f3fd", "#e8f6ff"][
            (x * 7 + y * 3 + x * y) % 4
          ],
          u,
          v,
          active ? 22.8 : 24.5,
        );
        dot("#fff", u + 5, v - 2, 1.5, 1);
      }
    g.save();
    g.translate(0, -259);
    tile("#7ba8ca", 0, 8, 52);
    tile(snow, 0, 0, 52);
    tree(72, true);
    g.restore();
    const removed = plan?.removed || [],
      add = plan?.changes.flatMap((v) => (v.item ? [v.item] : [])) || [];
    for (const [o, color] of [
      ...removed.map((o) => [o, "#ef4d58"]),
      ...add.map((o) => [o, "#16b78f"]),
    ]) {
      const s = catalog[o.kind].size,
        [x, y] = pos(o.x, o.y, s);
      tile(color, x, y, 24 * s);
    }
    if (active && hover) {
      const s = catalog[active.kind].size;
      tile("#20a887aa", ...pos(hover.x, hover.y, s), 24 * s);
    }
    const all = items.concat(add);
    if (active && hover) all.push({ ...active, ...hover });
    const removedIds = new Set(removed.map((o) => o.id));
    for (const o of all.sort(
      (a, b) =>
        a.x + a.y + catalog[a.kind].size - b.x - b.y - catalog[b.kind].size,
    )) {
      const s = catalog[o.kind].size,
        [x, y] = pos(o.x, o.y, s);
      const existing = items.includes(o);
      const alpha = !existing ? 0.67 : removedIds.has(o.id) ? 0.2 : 1;
      if (street(o.kind) || ["Rink", "Pond"].includes(o.kind)) {
        g.save();
        g.translate(x, y);
        g.globalAlpha = alpha;
        a.object(o, s);
        g.restore();
      } else solids.push({ o, s, x, y, depth: o.x + o.y + s, alpha });
      if (existing) hits.push({ o, x, y, r: s * 19 });
    }
    g.restore();
  }
  // Cache the detailed artwork, but composite it in depth order every frame.
  // A building with a moving door is drawn live until the door shuts.
  const live = art(c);
  function solid({ o, s, x, y, alpha }, open) {
    c.save();
    c.translate(x, y);
    c.globalAlpha = alpha;
    if (open) live.object(o, s, open);
    else {
      const key = o.kind + ":" + o.color;
      const w = 64 * s + 24,
        h = 92 * s + 36,
        base = h - 24 * s;
      if (!sprites.has(key)) {
        const sprite = document.createElement("canvas");
        sprite.width = w * 3;
        sprite.height = h * 3;
        const ctx = sprite.getContext("2d");
        ctx.scale(3, 3);
        ctx.translate(w / 2, base);
        art(ctx).object(o, s);
        sprites.set(key, sprite);
      }
      c.drawImage(sprites.get(key), -w / 2, -base, w, h);
    }
    c.restore();
  }
  function elf(person, t) {
    const { x, y, dx, dy, style, visibility } = person;
    const step = dx || dy ? Math.sin(t * 0.015 + style) : 0;
    const { dot, box, poly } = live;
    c.save();
    c.translate(...pos(x, y));
    c.globalAlpha = visibility;
    const size = 0.86 * (0.68 + 0.32 * visibility);
    c.scale((dx < dy ? -1 : 1) * size, size);
    dot("#6482ab66", 0, 0, 5, 2);
    for (const side of [-1, 1])
      box(
        ink,
        side * (1.5 + step * 1.3) - 1,
        -5,
        2.5,
        5 - Math.max(0, side * step) * 2,
      );
    c.translate(0, -Math.abs(step));
    const coat = Object.values(roof)[style % 4];
    dot(coat, 0, -7, 4, 5);
    dot("#ffc597", -2 * step, -7, 1.2);
    dot("#ffc597", 0, -12, 3.3);
    if (dx + dy >= 0) dot(ink, 2, -12, 0.65);
    else dot("#793f34", -1, -12, 2.8);
    box("#ffdb7c", -3.5, -10, 7, 1.6);
    poly(coat, -4, -14, 4, -14, -3, -21);
    box(snow, -4, -15, 8, 1.8);
    dot(snow, -3, -21, 1.6);
    c.restore();
  }
  let last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    if (t - last < 40 || !data || document.hidden) return;
    const dt = Math.min(0.12, (t - last) / 1000);
    last = t;
    c.clearRect(0, 0, W, H);
    c.drawImage(layer, 0, 0, W, H);
    if (!reduce) {
      const phase = (1 + Math.cos(t / 38000)) * 0.5;
      canvas.parentElement.style.setProperty("--dawn", String(phase * 0.33));
    }
    const { dot } = live;
    c.save();
    c.translate(X, Y);
    c.scale(scale, scale);
    const { doors, people } = advance(walkers, t / 1000, dt);
    people.sort((a, b) => a.depth - b.depth);
    let next = 0;
    for (const item of solids) {
      while (next < people.length && people[next].depth < item.depth)
        elf(people[next++], t);
      solid(item, doors.get(item.o));
    }
    while (next < people.length) elf(people[next++], t);
    if (reduce) {
      c.restore();
      return;
    }
    for (let { o, x, y, r } of hits)
      if (["Cabin", "Chalet", "Bakery", "Factory"].includes(o.kind))
        for (let i = 0; i < 3; i++) {
          const v = (t / 3000 + i / 3 + x + 500) % 1;
          c.globalAlpha = (1 - v) * 0.75;
          dot("#fff", x + r * 0.36 + v * 10, y - r * 1.7 - 25 * v, 2 + 5 * v);
        }
    c.restore();
    for (let i = 0; i < 95; i++)
      dot(
        "#ffffff82",
        (i * 113.53 + Math.sin(t / 1700 + i) * 13 + 20) % W,
        (i * 243 + t * (0.012 + 0.004 * (i % 5))) % H,
        0.6 + (i % 3) * 0.52,
      );
  }
  const cell = (e) => {
    const u = (e.offsetX - X) / scale / 48,
      v = (e.offsetY - Y) / scale / 24;
    return { x: Math.floor(10 + u + v), y: Math.floor(10 - u + v) };
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, dx, dy };
  };
  canvas.onpointermove = (e) => {
    if (drag) {
      const x = e.clientX - drag.x,
        y = e.clientY - drag.y;
      if (Math.hypot(x, y) > 5 || drag.moved) {
        drag.moved = true;
        dx = Math.max(-W * 0.8, Math.min(W * 0.8, drag.dx + x));
        dy = Math.max(-H * 0.8, Math.min(H * 0.8, drag.dy + y));
        paint();
      }
    } else if (data?.active) {
      hover = cell(e);
      paint();
    }
  };
  canvas.onpointercancel = () => (drag = null);
  canvas.onpointerleave = () => {
    hover = null;
    if (data?.active) paint();
  };
  canvas.onpointerup = (e) => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    if (moved || !data) return;
    let { x, y } = cell(e);
    if (!data.active) {
      const px = (e.offsetX - X) / scale,
        py = (e.offsetY - Y) / scale;
      const hit =
        hits.findLast((h) => {
          let s = data.catalog[h.o.kind].size;
          return x >= h.o.x && x < h.o.x + s && y >= h.o.y && y < h.o.y + s;
        }) ||
        hits.findLast(
          (h) =>
            Math.abs(h.x - px) < h.r * 0.72 && py < h.y && py > h.y - h.r * 1.3,
        );
      if (hit) {
        x = hit.o.x;
        y = hit.o.y;
      }
    }
    hover = null;
    select(x, y);
  };
  function adjust(f) {
    if (!f) {
      zoom = 1;
      dx = dy = 0;
    } else zoom = Math.min(4, Math.max(0.65, zoom * f));
    paint();
  }
  canvas.onwheel = (e) => {
    e.preventDefault();
    adjust(e.deltaY < 0 ? 1.1 : 0.91);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  requestAnimationFrame(frame);
  return {
    adjust,
    update: (d) => {
      data = d;
      paint();
    },
  };
}
