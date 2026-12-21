// Browser-only illustration. Every moving workpiece comes from the factory model.
// No modulo/repeating conveyor sprites: an item leaves one machine, waits, then
// becomes the next machine's work, retaining the same ID throughout its life.
export const WIDTH = 1320,
  HEIGHT = 640;
export const POS = [
  [135, 180],
  [365, 180],
  [595, 180],
  [825, 180],
  [135, 450],
  [365, 450],
  [595, 450],
  [825, 450],
  [1130, 315],
];
const clamp = (n) => Math.max(0, Math.min(1, n));
const mix = (a, b, p) => a + (b - a) * p;
export function scene(canvas, select, monitor = false) {
  const ctx = canvas.getContext("2d");
  canvas.addEventListener("click", (e) => {
    const r = canvas.getBoundingClientRect(),
      x = ((e.clientX - r.left) * WIDTH) / r.width,
      y = ((e.clientY - r.top) * HEIGHT) / r.height;
    const i = POS.findIndex(
      ([px, py]) => Math.abs(px - x) < 80 && y > py - 85 && y < py + 55,
    );
    if (i >= 0) select(i);
  });
  function rect(x, y, w, h, c, r = 0) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function circle(x, y, r, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function ellipse(x, y, rx, ry, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function line(x, y, xx, yy, c, w = 1) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(xx, yy);
    ctx.stroke();
  }
  function text(s, x, y, size = 11, c = "#d8dfc8", align = "left") {
    ctx.fillStyle = c;
    ctx.font = `${size}px ${size < 12 ? "monospace" : "Ubuntu, sans-serif"}`;
    ctx.textAlign = align;
    ctx.fillText(s, x, y);
  }
  function bearPath() {
    ctx.beginPath();
    ctx.moveTo(-12, -19);
    ctx.bezierCurveTo(-24, -22, -22, -38, -11, -33);
    ctx.bezierCurveTo(-5, -38, 5, -38, 11, -33);
    ctx.bezierCurveTo(22, -38, 24, -22, 12, -19);
    ctx.bezierCurveTo(13, -16, 13, -12, 10, -9);
    ctx.bezierCurveTo(21, -12, 30, 0, 22, 7);
    ctx.bezierCurveTo(18, 11, 13, 5, 12, 4);
    ctx.lineTo(13, 14);
    ctx.bezierCurveTo(28, 32, 8, 38, 3, 22);
    ctx.lineTo(-3, 22);
    ctx.bezierCurveTo(-8, 38, -28, 32, -13, 14);
    ctx.lineTo(-12, 4);
    ctx.bezierCurveTo(-13, 5, -18, 11, -22, 7);
    ctx.bezierCurveTo(-30, 0, -21, -12, -10, -9);
    ctx.bezierCurveTo(-13, -12, -13, -16, -12, -19);
    ctx.closePath();
  }
  function bear(puff = 1, seam = 1, outline = false) {
    ctx.save();
    ctx.scale(1, mix(0.42, 1, puff));
    ctx.rotate((-Math.PI / 2) * (1 - puff));
    bearPath();
    ctx.fillStyle = outline ? "#dca49e" : puff > 0.5 ? "#d8a46b" : "#bf8f7f";
    ctx.fill();
    ctx.strokeStyle = outline ? "#805b58" : "#7d5149";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (seam > 0) {
      ctx.save();
      ctx.scale(0.89, 0.89);
      bearPath();
      ctx.setLineDash([2.5, 2.5]);
      ctx.strokeStyle = "#f3d4b3";
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = seam;
      ctx.stroke();
      ctx.restore();
    }
    if (puff > 0.25) {
      ellipse(0, -21, 8, 6, "#f3cd93");
      circle(-6, -27, 1.8, "#3b332e");
      circle(6, -27, 1.8, "#3b332e");
      ellipse(0, -23, 2.5, 1.8, "#4c3a31");
      ellipse(0, 7, 8, 11, "#e7bd87");
      rect(-10, -9, 20, 4, "#b5545d", 1);
    }
    ctx.restore();
  }
  // Loose components share one belt surface; each gets its own pick/place phase.
  const pieces = [
    { start: [-42, 4], end: [0, 4], width: 30 },
    { start: [-3, 4], end: [17, -14], width: 18 },
    { start: [19, 4], end: [-14, -10], width: 10 },
    { start: [38, 4], end: [-17, 17], width: 14 },
    { start: [57, 4], end: [17, 17], width: 14 },
  ];
  function piecePose(index, assembly) {
    const piece = pieces[index], phase = clamp(assembly * pieces.length - index);
    const travel = clamp((phase - 0.15) / 0.7);
    return [mix(piece.start[0], piece.end[0], travel),
      mix(piece.start[1], piece.end[1], travel) - Math.sin(travel * Math.PI) * 40];
  }
  function train(assembly = 1) {
    pieces.forEach((piece, index) => {
      const [x, y] = piecePose(index, assembly);
      ctx.save();
      ctx.translate(x, y);
      if (index === 0) {
        const width = 54;
        rect(-width / 2, -7, width, 13, "#ba7752", 2);
        rect(-width / 2 + 2, 5, width - 3, 5, "#e6bd7d", 1);
      } else if (index === 1) {
        rect(-9, -12, 18, 25, "#d2a166", 2);
        rect(-6, -9, 12, 11, "#8db8b2", 1);
      } else if (index === 2) rect(-5, -7, 10, 15, "#738b6d", 2);
      else {
        circle(0, 0, 7, "#334841");
        circle(0, 0, 3, "#d7ba81");
      }
      ctx.restore();
    });
  }
  function panels(separation = 1) {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 21 * separation, 0);
      ctx.scale(0.55, 0.9);
      bear(0, 0, true);
      ctx.restore();
    }
  }
  function stencil(progress) {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 21, 0);
      ctx.scale(0.55, 0.38);
      ctx.rotate(-Math.PI / 2);
      bearPath();
      ctx.strokeStyle = "#724b53";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([240, 240]);
      ctx.lineDashOffset = 240 * (1 - clamp(progress * 2 - (side === 1 ? 1 : 0)));
      ctx.stroke();
      ctx.restore();
    }
  }
  function product(kind, x, y, scale = 1, options = {}) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    if (kind === "bear" || kind === "shell" || kind === "panels") {
      if (kind === "panels") {
        panels();
      } else
        bear(kind === "shell" ? 0 : (options.puff ?? 1), options.seam ?? 1);
    } else if (kind === "train") train(options.assembly ?? 1);
    else if (kind === "parts") {
      train(0);
    } else if (kind === "log") {
      rect(-35, -13, 65, 26, "#865d42", 9);
      ellipse(-31, 0, 7, 13, "#a77a52");
      ellipse(29, 0, 9, 13, "#d8af76");
      ellipse(29, 0, 5, 9, "#a2774d");
      ellipse(29, 0, 2, 5, "#d8af76");
      line(-23, -7, 19, -7, "#b9885e", 2);
      line(-25, 2, 17, 2, "#5c4835", 2);
      line(-20, 7, 14, 7, "#b9885e");
    } else if (kind === "plank") {
      for (let k = 0; k < 3; k++) {
        rect(
          -32 + k * 2,
          -15 + k * 10,
          62,
          8,
          k === 1 ? "#c39662" : "#e2b77c",
          1,
        );
        line(-23, -11 + k * 10, 23, -11 + k * 10, "#a4784c");
      }
    } else if (kind === "fabric") {
      rect(-35, -19, 70, 38, "#c78d98", 2);
    } else {
      const wrapped = kind === "gift";
      rect(-23, -22, 46, 39, wrapped ? "#b95662" : "#c29a67", 3);
      if (options.open) {
        ctx.fillStyle = "#d9b883";
        ctx.beginPath();
        ctx.moveTo(-23, -22);
        ctx.lineTo(-34, -32);
        ctx.lineTo(-7, -32);
        ctx.lineTo(0, -22);
        ctx.lineTo(7, -32);
        ctx.lineTo(34, -32);
        ctx.lineTo(23, -22);
        ctx.fill();
      }
      rect(-3, -22, 6, 39, "#eed5a0");
      rect(-23, -8, 46, 5, "#eed5a0");
      if (wrapped) {
        ctx.strokeStyle = "#eed5a0";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(-8, -27, 9, 4, 0.4, 0, 7);
        ctx.ellipse(8, -27, 9, 4, -0.4, 0, 7);
        ctx.stroke();
      } else {
        text(
          options.line === "wood" ? "TOYS" : "BEARS",
          0,
          9,
          7,
          "#674c34",
          "center",
        );
      }
    }
    ctx.restore();
  }
  function path(points, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  function belt(points) {
    path(
      points.map(([x, y]) => [x, y + 5]),
      "#10271f",
      37,
    );
    path(points, "#66745d", 31);
    path(points, "#344c3f", 25);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]],
        len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let n = 0; n < len; n += 13) {
        const p = n / len;
        circle(mix(a[0], b[0], p), mix(a[1], b[1], p), 1.7, "#91a183");
      }
    }
  }
  function route(from, to) {
    const [a, b] = [POS[from], POS[to]];
    return to === 8
      ? [
          [a[0] + 72, a[1] - 6],
          [970, a[1] - 6],
          [1035, b[1] - 6],
          [b[0] - 78, b[1] - 6],
        ]
      : [
          [a[0] + 72, a[1] - 6],
          [b[0] - 78, b[1] - 6],
        ];
  }
  function along(points, p) {
    const lengths = points
      .slice(1)
      .map((v, i) => Math.hypot(v[0] - points[i][0], v[1] - points[i][1]));
    let d = lengths.reduce((a, b) => a + b, 0) * clamp(p);
    for (let i = 0; i < lengths.length; i++) {
      if (d <= lengths[i] || i === lengths.length - 1) {
        const q = d / lengths[i];
        return [
          mix(points[i][0], points[i + 1][0], q),
          mix(points[i][1], points[i + 1][1], q),
        ];
      }
      d -= lengths[i];
    }
    return points[0];
  }
  const visualPositions = new Map();
  let lastTime = 0;
  function queued(f) {
    const visible = new Set();
    for (let i = 1; i < 9; i++) {
      if (i === 4) continue;
      const m = f.machines[i],
        waiting = m.queue.filter((item) => item.id !== m.work?.id),
        [x, y] = POS[i];
      if (waiting.length) {
        rect(
          x - 162,
          y - 112,
          80,
          18,
          waiting.length > 17 ? "#a3574c" : "#355a48",
          4,
        );
        text(
          `${waiting.length} WAITING`,
          x - 122,
          y - 100,
          9,
          "#f4dcac",
          "center",
        );
      }
      waiting.forEach((item, j) => {
        const p = clamp(
          (f.seconds - item.sentAt) / (item.readyAt - item.sentAt),
        );
        const target =
          j === 0
            ? [x - 78, y - 6]
            : [
                x - 93 - ((j - 1) % 3) * 25,
                y - 34 - Math.floor((j - 1) / 3) * 11,
              ];
        let [px, py] = p < 1 ? along(route(item.from, i), p) : target;
        if (p >= 1) {
          const old = visualPositions.get(item.id);
          if (old) {
            const smooth = clamp((f.seconds - lastTime) * 12);
            px = mix(old[0], px, smooth);
            py = mix(old[1], py, smooth);
          }
        }
        visualPositions.set(item.id, [px, py]);
        visible.add(item.id);
        product(
          f.machines[item.from].product,
          px,
          py,
          p < 1 || j === 0 ? 0.68 : 0.36,
          { line: item.line },
        );
      });
      // A capacity bar represents every queued kit, including those above the first row.
      rect(x - 160, y + 23, 76, 5, "#182e26", 2);
      rect(
        x - 160,
        y + 23,
        (76 * m.queue.length) / 24,
        5,
        m.queue.length > 18 ? "#efad7d" : "#c1ca88",
        2,
      );
    }
    for (const id of visualPositions.keys())
      if (!visible.has(id)) visualPositions.delete(id);
    lastTime = f.seconds;
  }
  function base(m, i, selected) {
    const [x, y] = POS[i],
      color = i < 4 ? "#b37b8e" : i < 8 ? "#bc9b64" : "#79a48f";
    ctx.save();
    ctx.translate(x, y);
    ellipse(0, 44, 84, 21, "#0b251d55");
    if (selected) {
      ctx.strokeStyle = "#ebcc8d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-78, -82, 156, 137, 8);
      ctx.stroke();
    }
    rect(-72, 10, 144, 38, "#273c32", 5);
    rect(-72, 5, 144, 31, color, 5);
    rect(-65, 10, 130, 6, "#ffffff1a");
    rect(-59, 37, 10, 18, "#172e25", 2);
    rect(49, 37, 10, 18, "#172e25", 2);
    circle(
      58,
      24,
      4,
      m.jammed ? "#ff9b85" : m.paused || !m.speed ? "#e2c27e" : "#c1e6ad",
    );
    // Equipment silhouettes leave the work area exposed.
    if (i === 0) {
      rect(-60, -22, 126, 26, "#d1b09c", 3);
      rect(-64, -35, 18, 35, "#a37080", 4);
      ellipse(-55, -35, 13, 7, "#efbdba");
      ellipse(-55, -35, 7, 4, "#956575");
      rect(-38, -62, 6, 35, "#789487", 2);
      rect(-38, -65, 91, 6, "#9eb2a1", 2);
      text("PATTERN CUTTER", 7, -73, 8, "#e6c5b8", "center");
      if (m.work) {
        rect(-47, -26, 96, 30, "#c38a98");
        line(-47, -25, 49, -25, "#dfabb0");
      }
    } else if (i === 1) {
      rect(-52, -51, 21, 53, color, 5);
      rect(-44, -55, 75, 14, color, 6);
      rect(19, -42, 12, 20, "#cbd2b8", 2);
      rect(-40, -68, 15, 12, "#e3bd8d", 2);
      circle(-42, -29, 10, "#344c3d");
    } else if (i === 2) {
      rect(-40, -69, 80, 24, "#d3d5c0", 5);
      for (let j = 0; j < 7; j++)
        circle(-30 + j * 10, -58 + (j % 2) * 3, 6, "#f6ead3");
      rect(-33, -44, 66, 15, color, 3);
      rect(-5, -30, 10, 12, "#a9bca5", 2);
      text("FLUFF", 0, -77, 8, "#e4d2b6", "center");
    } else if (i === 4) {
      rect(-55, -12, 110, 16, "#778874", 3);
      circle(0, -17, 29, "#c5ccb5");
      circle(0, -17, 8, "#5b7568");
      const rot = m.work ? m.progress * 30 : 0;
      for (let j = 0; j < 14; j++) {
        const a = (j * 2 * Math.PI) / 14 + rot;
        line(
          Math.cos(a) * 23,
          -17 + Math.sin(a) * 23,
          Math.cos(a) * 31,
          -17 + Math.sin(a) * 31,
          "#dce0c4",
          3,
        );
      }
      text("LOG → LUMBER", 0, -73, 8, "#e0c998", "center");
    } else if (i === 5) {
      rect(-57, -55, 7, 56, "#8fa18b");
      rect(50, -55, 7, 56, "#8fa18b");
      rect(-57, -58, 114, 8, "#d1c39f", 3);
      text("COMPONENT SAW", 0, -73, 8, "#e0c998", "center");
    } else if (i === 6) {
      rect(-61, -27, 13, 32, color, 2);
      rect(48, -27, 13, 32, color, 2);
      text("WHEELS + BODY + CAB", 0, -73, 8, "#e0c998", "center");
    } else {
      rect(-59, -52, 9, 56, "#8aa78d");
      rect(50, -52, 9, 56, "#8aa78d");
      rect(-59, -56, 118, 9, "#c3c5a4", 3);
      text(
        i === 8 ? "RIBBON & WRAP" : "BOX & SEAL",
        0,
        -73,
        8,
        "#e0c998",
        "center",
      );
    }
    if (m.cooling) {
      text("❄", -64, -67, 19, "#ace5e0");
    }
    if (m.jammed || m.repair) {
      rect(-49, -100, 98, 18, m.repair ? "#56887b" : "#a2574b", 3);
      text(
        m.repair ? "REPAIRING" : "JAM / STOP",
        0,
        -87,
        9,
        "#fff1d7",
        "center",
      );
    }
    ctx.restore();
  }
  function work(m, i, t) {
    if (!m.work) return;
    const [x, y] = POS[i],
      p = m.progress,
      q = clamp((p - 0.22) / 0.5),
      entry = clamp(p / 0.22),
      exit = clamp((p - 0.72) / 0.28),
      offset = p < 0.22 ? mix(-78, 0, entry) : p > 0.72 ? 72 * exit : 0;
    ctx.save();
    ctx.translate(x, y - 6);
    const input = [
      "fabric",
      "panels",
      "shell",
      "bear",
      "log",
      "plank",
      "parts",
      "train",
      "box",
    ][i];
    if (i === 0) {
      if (p < 0.72) {
        product("fabric", offset, 0, 0.95);
        if (p >= 0.22) {
          stencil(q);
          const side = q < 0.5 ? -1 : 1;
          const angle = (q * 2 % 1) * Math.PI * 2;
          const tx = side * 21 + Math.cos(angle) * 15;
          const ty = Math.sin(angle) * 10;
          line(tx, -54, tx, ty, "#becbbb", 3);
          circle(tx, ty, 5, "#e7e7ce");
          circle(tx, ty, 2, "#5b6f5d");
        }
      } else product("panels", offset, 0, 0.95);
    } else if (i === 1) {
      product(p < 0.22 ? "panels" : "shell", offset, 0, 0.76, { seam: q });
      if (p >= 0.22 && p <= 0.72) {
        const nx = Math.sin(q * Math.PI * 2) * 17,
          ny = Math.cos(q * Math.PI * 2) * 10;
        line(25, -29, nx, ny - 5 - Math.sin(q * 90) * 3, "#f5dbb4", 2);
        circle(nx, ny, 1.5, "#fff0bc");
      }
    } else if (i === 2) {
      product("bear", offset, 0, 0.76, { puff: q, seam: 1 });
      if (q > 0 && q < 1) {
        for (let j = 0; j < 5; j++)
          circle(
            Math.sin(q * 20 + j) * 4,
            -23 + ((q * 100 + j * 5) % 21),
            2.3,
            "#f4e9ce",
          );
      }
    } else if (i === 4) {
      // The same log feeds through the saw; its right side emerges as boards.
      const slide = mix(-78, 72, p);
      ctx.save();
      ctx.beginPath();
      ctx.rect(-130, -50, 130, 100);
      ctx.clip();
      product("log", slide, 0, 0.78);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, -50, 130, 100);
      ctx.clip();
      product("plank", slide, 0, 0.78);
      ctx.restore();
      if (p > 0.25 && p < 0.8)
        for (let j = 0; j < 4; j++)
          circle(10 + j * 5, -5 + ((p * 50 + j * 7) % 20), 1.5, "#d9b77a");
    } else if (i === 5) {
      if (q < 0.4) product("plank", offset, 0, 0.75);
      else product("parts", offset, 0, 0.66);
      if (p > 0.22 && p < 0.72) {
        const sawX = mix(-23, 23, q);
        rect(sawX, -43, 3, 35 + Math.sin(q * 55) * 4, "#e5e5c3");
        for (let j = 0; j < 3; j++)
          circle(sawX + j * 4, 8 + Math.sin(q * 40 + j) * 5, 1.3, "#ebc58b");
      }
    } else if (i === 6) {
      product("train", offset, 0, 0.77, { assembly: q });
      // One gripper follows the active component: pickup, lift, travel, release.
      const active = Math.min(pieces.length - 1, Math.floor(q * pieces.length));
      const [px, py] = piecePose(active, q);
      const ax = p >= 0.22 && p <= 0.72 ? px * 0.77 : 0;
      const ay = p >= 0.22 && p <= 0.72 ? py * 0.77 - 10 : -44;
      line(-54, -23, -26, -54, "#c7ac7d", 8);
      circle(-26, -54, 5, "#718c7a");
      line(-26, -54, ax, ay - 9, "#a3b79b", 5);
      line(ax - 5, ay - 9, ax - 5, ay + 2, "#e0ca9b", 2);
      line(ax + 5, ay - 9, ax + 5, ay + 2, "#e0ca9b", 2);
    } else if (i === 3 || i === 7) {
      if (p < 0.22) product(input, offset, 0, 0.72);
      else if (q < 0.65) {
        product("box", 0, 3, 0.8, { open: true, line: m.work.line });
        ctx.save();
        ctx.globalAlpha = 1 - clamp(q / 0.65);
        product(input, 0, mix(-16, 3, q / 0.65), 0.66);
        ctx.restore();
      } else product("box", offset, 0, 0.8, { line: m.work.line });
    } else {
      product(q > 0.5 ? "gift" : "box", offset, 0, 0.82, { line: m.work.line });
      if (p > 0.22 && p < 0.72) {
        line(0, -43, 0, -22 + Math.sin(q * 30) * 5, "#f1d99e", 5);
      }
    }
    // Work is anchored to cycle progress: pause or turn the dial to zero to freeze it.
    ctx.restore();
    if (m.progress >= 1) text("OUTPUT FULL", x, y - 88, 9, "#ffc690", "center");
    if (t - m.rejectedAt < 1) text("REJECT", x + 55, y - 35, 9, "#ffc0b0");
  }
  return function draw(f, selected, t) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    rect(0, 0, WIDTH, HEIGHT, "#1e3b31");
    for (let y = 75; y < HEIGHT; y += 34) {
      line(0, y, WIDTH, y, "#b6cca20a");
      for (let x = 0; x < WIDTH; x += 180)
        line(x + (y % 2) * 80, y, x + (y % 2) * 80, y + 34, "#b6cca208");
    }
    rect(0, 0, WIDTH, 62, "#172f29");
    for (let x = 70; x < WIDTH; x += 235) {
      rect(x, 9, 90, 40, "#3c6557", 4);
      rect(x + 5, 13, 80, 32, "#193c3a", 2);
      line(x + 45, 13, x + 45, 45, "#69907b", 3);
      line(x + 5, 29, x + 85, 29, "#69907b", 2);
      for (let j = 0; j < 5; j++)
        circle(x + 12 + j * 14, 17 + ((j * 9) % 24), 1, "#e5e8d4");
    }
    ctx.strokeStyle = "#668258";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 5);
    for (let x = 0; x < WIDTH; x += 110)
      ctx.quadraticCurveTo(x + 55, 54, x + 110, 5);
    ctx.stroke();
    for (let x = 32; x < WIDTH; x += 55) circle(x, 25, 3, "#ded28f");
    text(
      "BEAR WORKS · ROLL → CUT PANELS → FLAT SHELL → STUFFED BEAR",
      24,
      84,
      10,
      "#ddadbd",
    );
    text(
      "WOODEN TOYS · LOG → BOARDS → COMPONENTS → TRAIN",
      24,
      354,
      10,
      "#dec58e",
    );
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7])
      belt(route(i, i === 3 || i === 7 ? 8 : i + 1));
    belt([
      [12, 174],
      [57, 174],
    ]);
    belt([
      [12, 444],
      [57, 444],
    ]);
    belt([
      [1202, 309],
      [1305, 309],
    ]);
    f.machines.forEach((m, i) => base(m, i, selected === i));
    queued(f);
    f.machines.forEach((m, i) => work(m, i, t));
    // Only completed presents appear on the dispatch conveyor.
    for (const item of f.dispatched) {
      const p = clamp((t - item.sentAt) / 2);
      product("gift", mix(1202, 1300, p), 309, 0.72, { line: item.line });
    }
    text("SLEIGH DOCK", 1248, 415, 10, "#d5c69b", "center");
    rect(1208, 447, 82, 27, "#9e4d4e", 6);
    line(1202, 485, 1305, 485, "#d2ad70", 4);
    line(1220, 471, 1218, 484, "#d2ad70", 3);
    line(1285, 471, 1287, 484, "#d2ad70", 3);
    for (
      let j = 0;
      j < Math.min(3, Math.ceil((f.gifts.bear + f.gifts.wood) / 10));
      j++
    )
      product("gift", 1226 + j * 23, 444, 0.42);
    text(
      `${f.gifts.bear + f.gifts.wood} PRESENTS`,
      1250,
      512,
      10,
      "#e5c897",
      "center",
    );
    text(
      monitor ? "SHARED SHIFT · SELECT A MACHINE TO INSPECT SAVED READINGS" : "DRAG A DIAL · TAP − / + · PAUSE A STATION TO WATCH ITS INPUT PILE UP",
      25,
      622,
      10,
      "#b8cbb6",
    );
  };
}
