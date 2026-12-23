import { position, duration, elfPose } from "./motion.js";
// Draw at a fixed pixel resolution. The server clock drives all moving parts.
export function village(canvas) {
  const c = canvas.getContext("2d"),
    W = 400,
    H = 225;
  const { sin, cos, floor, abs } = Math;
  let seed,
    targets = [],
    effects = {},
    clock = 0,
    dark = false;
  function target(key, label, x, y, w, h) {
    targets.push({ key, label, x, y, w, h });
  }
  // Rank small targets by distance. Broad background regions are fallbacks.
  function hit(x, y, padding = 0) {
    let fallback,
      closest,
      best = Infinity;
    for (const o of targets) {
      const dx = Math.abs(x - o.x - o.w / 2),
        dy = Math.abs(y - o.y - o.h / 2);
      if (o.w > 22 || o.h > 25) {
        if (dx <= o.w / 2 && dy <= o.h / 2) fallback = o;
        continue;
      }
      if (dx > o.w / 2 + padding || dy > o.h / 2 + padding) continue;
      const score = dx * dx + dy * dy;
      if (score <= best) {
        closest = o;
        best = score;
      }
    }
    return closest || fallback;
  }
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function box(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(floor(x), floor(y), Math.ceil(w), Math.ceil(h));
  }
  function disc(x, y, r, col) {
    for (let j = -r; j <= r; j++) {
      const k = floor(Math.sqrt(r * r - j * j));
      box(x - k, y + j, 2 * k + 1, 1, col);
    }
  }
  const ice = "#dcf8ff",
    shade = "#93bbea",
    ink = "#191e49",
    pine = "#145073",
    gold = "#ffca54",
    red = "#fb4359",
    brown = "#74324c";
  function star(x, y, r, col) {
    box(x - r, y, r * 2 + 1, 1, col);
    box(x, y - r, 1, r * 2 + 1, col);
  }
  function fir(x, y, h, lit = false) {
    box(x - 2, y - 9, 4, 10, brown);
    for (let i = 4; i >= 0; i--) {
      const w = floor(h * (0.12 + i * 0.05)),
        top = y - h + floor(i * h * 0.15);
      for (let j = 0; j <= w; j++) {
        const k = floor(j * 0.5) * 2;
        box(x - k, top + j, 2 * k + 1, 3, ink);
        box(
          x - k,
          top + j,
          2 * k + 1,
          1,
          j < w * 0.32 ? ice : j < w * 0.5 ? shade : lit ? "#08776c" : pine,
        );
        box(
          x,
          top + j,
          k,
          1,
          j < w * 0.32 ? shade : j < w * 0.5 ? "#669bd4" : "#153960",
        );
      }
      if (lit)
        for (let j = -w + 2; j < w; j += 5) {
          const yy = top + w - floor(abs(j) * 0.22);
          disc(
            x + j,
            yy,
            1,
            [gold, "#ff6574", "#51ffda", "#ffa8dc"][floor(rand() * 4)],
          );
          box(x + j, yy, 1, 1, ice);
        }
    }
    if (lit) {
      disc(x, y - h, 3, gold);
      star(x, y - h, 5, "#ffffb0");
    }
  }
  function gift(x, y, w, col) {
    box(x, y - w, w, w, col);
    box(x + w * 0.4, y - w, 2, w, gold);
    box(x - 1, y - w, w + 2, 2, gold);
  }
  function shards(x, y, at) {
    const age = Math.max(0, (clock - at) / 1000);
    if (age > 0.8) return;
    if (age < 0.14) star(x, y, 7, "#fffddd");
    for (let j = 0; j < 15; j++) {
      const dx = x + cos(j * 7) * age * 44,
        dy = y - age * (18 + j * 4) + age * age * 100;
      box(dx, dy, 2, 2, j % 2 ? ice : "#72e7ff");
      box(dx + 1, dy - 1, 1, 1, ice);
    }
  }
  function house(x, y, w, col, t, id) {
    const h = floor(w * 0.56);
    const door = "door " + id,
      open = effects[door] != null;
    target(door, open ? "Close door" : "Open door", x, y - h - 10, w, h + 13);
    box(x - 3, y - 2, w + 8, 5, "#7996cf");
    box(x, y - h, w, h, ink);
    for (let j = 1; j < h; j += 4) box(x + 2, y - j - 3, w - 4, 3, col);
    box(x + w - 11, y - h - 14, 6, 14, brown);
    box(x + w - 12, y - h - 15, 8, 3, ice);
    for (let i = 0; i < 4; i++) {
      const f = (t / 2 + i / 4 + x) % 1;
      disc(
        x + w - 8 + sin(f * 5) * 3,
        y - h - 18 - f * 18,
        2 + floor(f * 3),
        "#cddeff55",
      );
    }
    for (let j = 0; j < w * 0.4; j++) {
      const dx = floor(j * 1.45);
      box(x + w / 2 - dx, y - h - w * 0.4 + j, dx * 2 + 1, 6, ink);
      box(
        x + w / 2 - dx,
        y - h - w * 0.4 + j,
        dx * 2 + 1,
        3,
        j > w * 0.31 ? shade : ice,
      );
      if (j > 4)
        box(
          x + w / 2 - dx + 6,
          y - h - w * 0.4 + j + 3,
          Math.max(1, dx * 2 - 12),
          1,
          brown,
        );
    }
    const attic = "window " + (8 + id),
      ax = x + w / 2,
      ay = y - h - 3;
    const brokenAttic = effects[attic] != null;
    target(
      attic,
      brokenAttic ? "Fix attic window" : "Break attic window",
      ax - 6,
      ay - 6,
      12,
      12,
    );
    disc(ax, ay, 5, ink);
    disc(ax, ay, 4, brokenAttic || dark ? pine : gold);
    if (brokenAttic) {
      disc(ax, ay, 3, ink);
      box(ax - 2, ay - 3, 1, 2, ice);
      box(ax + 1, ay + 1, 1, 2, ice);
      shards(ax, ay, effects[attic]);
    } else {
      box(ax, ay - 4, 1, 9, brown);
      box(ax - 4, ay, 9, 1, brown);
    }
    target(
      door,
      open ? "Close door" : "Open door",
      x + w / 2 - 5,
      y - 15,
      10,
      16,
    );
    box(x + w / 2 - 4, y - 14, 8, 14, ink);
    box(x + w / 2 - 3, y - 13, 6, 12, "#b54144");
    box(x + w / 2 + 1, y - 7, 1, 2, gold);
    if (open) {
      box(x + w / 2 - 3, y - 13, 6, 13, dark ? ink : "#fff3b2");
      box(x + w / 2 - 6, y - 13, 3, 14, "#e45548");
      if (!dark)
        for (let i = 0; i < 6; i++)
          box(x + w / 2 - 3 - i, y + i, 6 + i * 2, 1, "#ffca5488");
    }
    for (const offset of [5, w - 14]) {
      const key = "window " + (id * 2 - (offset === 5 ? 1 : 0));
      const broken = effects[key] != null;
      target(
        key,
        broken ? "Fix window" : "Break window",
        x + offset - 3,
        y - 19,
        14,
        16,
      );
      box(x + offset - 1, y - 17, 10, 12, ink);
      box(x + offset, y - 16, 8, 9, gold);
      box(x + offset + 1, y - 16, 6, 5, "#fff3a0");
      box(x + offset + 3, y - 16, 1, 10, brown);
      box(x + offset, y - 12, 8, 1, brown);
      box(x + offset - 1, y - 6, 10, 2, ice);
      if (dark) box(x + offset, y - 16, 8, 10, "#202443");
      if (broken) {
        box(x + offset - 1, y - 17, 10, 11, ink);
        for (let j = 0; j < 5; j++) {
          box(x + offset + j * 2, y - 17, 1, [4, 2, 1, 3, 2][j], shade);
          box(x + offset + j * 2, y - 7 - (j % 3), 1, 1 + (j % 3), ice);
        }
        shards(x + offset + 4, y - 12, effects[key]);
      }
    }
    for (let j = 0; j < w; j += 4)
      box(x + j, y - h + 5, 2, 2, [red, gold, "#68ffec"][(j / 4) % 3]);
  }
  function elf(x, y, t, color) {
    box(x - 3, y - 2, 2, 2, ink);
    box(x + 1, y - 2 - sin(t * 9), 2, 2, ink);
    box(x - 3, y - 7, 6, 5, color);
    box(x - 3, y - 6, 6, 1, gold);
    box(x - 3, y - 11, 6, 4, "#ffbc8b");
    box(x + 1, y - 10, 1, 1, ink);
    box(x - 4, y - 12, 8, 2, ice);
    box(x - 3, y - 15, 6, 3, color);
    box(x - 4, y - 16, 5, 2, color);
    box(x - 5, y - 16, 2, 2, ice);
  }
  function santa(x, y, dir, t, boost) {
    c.save();
    c.translate(floor(x), floor(y));
    c.scale(dir, 1);
    for (let i = 0; i < (boost ? 65 : 20); i++)
      box(
        -11 - rand() * (boost ? 68 : 26),
        rand() * 9,
        2,
        1,
        rand() > 0.4 ? gold : ice,
      );
    gift(-13, 2, 8, "#13bb96");
    elf(0, 3, t, red);
    box(1, -8, 4, 5, ice);
    box(-14, 0, 23, 6, red);
    box(-14, 0, 24, 2, "#ff8584");
    box(8, -3, 4, 6, red);
    box(-9, 6, 2, 3, brown);
    box(6, 6, 2, 3, brown);
    box(-13, 8, 25, 1, gold);
    box(11, 6, 2, 2, gold);
    for (let j = 0; j < 23; j++) box(12 + j, -1 + 3 * sin(j / 7), 1, 1, gold);
    for (const a of [26, 47]) {
      const b = floor(2 * sin(t * 9 + a));
      box(a - 5, b - 3, 11, 6, "#bd6241");
      box(a + 3, b - 8, 5, 9, "#dc8248");
      box(a + 6, b - 7, 5, 4, "#faac5e");
      box(a + 6, b - 7, 1, 1, ink);
      box(a + 10, b - 7, 2, 2, red);
      box(a + 3, b - 5, 5, 1, gold);
      box(a + 3, b - 12, 1, 5, brown);
      box(a, b - 10, 4, 1, brown);
      box(a, b - 12, 1, 3, brown);
      for (const i of [-4, 3])
        box(a + i, b + 2, 2, 4 + (i % 3) * sin(t * 10), brown);
      box(a - 7, b - 4, 3, 2, ice);
    }
    c.restore();
  }
  function draw(ms, state, held) {
    targets = [];
    effects = state?.effects || {};
    clock = ms;
    target("fireworks", "Launch fireworks", 0, 0, W, 120);
    target("dance", "Make the elves dance", 0, 120, W, 105);
    target("derail", "Bump the train", 0, 195, W, 17);
    seed = 27;
    const t = ms / 1000;
    const active = (key) =>
      ms - (state?.effects?.[key] ?? -Infinity) < duration;
    dark = active("blackout");
    const chaos = active("chaos"),
      blizzard = active("blizzard"),
      dir = state?.direction || 1;
    const age =
      (ms - (state?.effects?.drop ?? state?.effects?.chaos ?? 0)) / 1000;
    const sky = c.createLinearGradient(0, 0, 0, 130);
    sky.addColorStop(0, "#111337");
    sky.addColorStop(0.55, chaos ? "#9c337a" : "#34478b");
    sky.addColorStop(1, "#ed8ba5");
    box(0, 0, W, H, sky);
    for (let x = 0; x < W; x += 2) {
      const y =
        36 + 14 * sin(x * 0.022 + t * 0.32) + 9 * cos(x * 0.043 - t * 0.26);
      const g = c.createLinearGradient(0, y - 34, 0, y + 13);
      g.addColorStop(0, "#11ffcc00");
      g.addColorStop(0.73, "#47ffca55");
      g.addColorStop(1, "#62ffef00");
      box(x, y - 34, 2, 47, g);
    }
    for (let i = 0; i < 112; i++) {
      const x = rand() * W,
        y = rand() * 100;
      if (i % 13 === 0) star(x, y, 1, ice);
      else box(x, y, 1, 1, sin(i + t) > 0 ? ice : "#717cc3");
    }
    disc(326, 40, 23, "#ffdfaf18");
    disc(326, 40, 18, "#fff5ca");
    disc(320, 35, 16, "#29417a");
    for (let layer = 0; layer < 2; layer++)
      for (let i = -1; i < 9; i++) {
        const x = i * 52 + layer * 24,
          y = 73 + rand() * 30 + layer * 19;
        for (let j = 0; j < 62; j++) {
          const w = floor(j * 1.3);
          box(x - w, y + j, 2 * w + 1, 1, layer ? "#324b80" : "#5869ac");
          box(x, y + j, w, 1, layer ? "#213562" : "#394982");
          if (j < 8 + sin(j) * 2) box(x - w, y + j, w + 3, 1, shade);
        }
      }
    if (active("fireworks")) {
      for (let j = 0; j < 6; j++) {
        const age = ((ms - effects.fireworks) / 1000 + j * 0.51) % 1.8;
        const x = 34 + j * 65,
          y = 36 + 22 * sin(j * 4);
        const color = [gold, "#fe85cc", "#77ffdf"][j % 3];
        if (age < 0.35) {
          box(x, 130 - ((130 - y) * age) / 0.35, 2, 7, gold);
          continue;
        }
        const a = age - 0.35;
        c.globalAlpha = Math.max(0, 1 - a * 0.7);
        for (let k = 0; k < 28; k++) {
          const r = (1 - Math.exp(-a * 3)) * (k % 2 ? 37 : 23);
          box(
            x + r * cos(k * 2.4),
            y + r * sin(k * 2.4) + 15 * a * a,
            2,
            2,
            color,
          );
        }
        c.globalAlpha = 1;
      }
    }
    box(0, 138, W, 90, shade);
    for (let x = -5; x < 410; x += 9)
      fir(x, 145 + rand() * 7, 18 + rand() * 26);
    box(0, 148, W, 80, ice);
    for (let i = 0; i < 100; i++)
      box(rand() * 400, 151 + rand() * 74, rand() * 8, 1, "#b9defa");
    for (const x of [0, 29, 92, 138, 259, 312, 378, 400])
      fir(x, 163, 48 + rand() * 25);
    house(40, 165, 44, "#a83c4c", t, 1);
    house(105, 155, 35, "#367189", t, 2);
    house(250, 160, 48, "#bd5141", t, 3);
    house(320, 169, 41, "#60447b", t, 4);
    target("shake", "Shake the tree", 171, 90, 53, 80);
    const shake = (ms - (effects.shake ?? -Infinity)) / 1000;
    c.save();
    c.translate(197, 178);
    if (shake < 3)
      c.rotate(0.2 * Math.sin(shake * 19) * Math.exp(-shake * 1.05));
    c.translate(-197, -178);
    fir(197, 178, 82, true);
    c.restore();
    if (shake < 2)
      for (let j = 0; j < 54; j++) {
        const y = 114 + (j % 5) * 10 + shake * shake * 60;
        if (y < 183)
          disc(
            197 + sin(j * 4) * (10 + shake * 48),
            y,
            j % 3 ? 1 : 2,
            j % 4 ? ice : gold,
          );
      }
    target("drop", "Open the presents", 166, 170, 63, 15);
    for (let j = 0; j < 9; j++)
      gift(
        169 + rand() * 50,
        176 + rand() * 7,
        5 + rand() * 6,
        [red, pine, "#a23d71"][j % 3],
      );
    for (let x = 0; x < 400; x += 7) box(x, 199, 4, 10, "#8e91b2");
    for (const y of [200, 206]) box(0, y, 400, 2, ink);
    const train = (t * 25) % W;
    const derailed = active("derail");
    const since = derailed ? Math.max(0, ms - effects.derail) / 1000 : 0;
    for (let i = 3; i >= 0; i--) {
      const car = (train - i * 36 + W) % W;
      for (const x of car > W - 50 ? [car, car - W] : [car]) {
        const bump = derailed
          ? Math.min(1, Math.max(0, (since - i * 0.09) * 4), (8 - since) * 3)
          : 0;
        const height =
          bump * (i % 2 ? -16 : 13) -
          Math.sin(Math.min(Math.PI, since * 5)) * bump * 21;
        target("derail", "Push off the tracks", x - 3, 178 + height, 36, 29);
        c.save();
        c.translate(x + 15, 193 + height);
        c.rotate(bump * (i % 2 ? -0.42 : 0.54));
        c.translate(-x - 15, -193);
        box(x - 6, 198, 38, 2, ink);
        for (let j = 0; j < 3; j++) {
          disc(x + 5 + j * 10, 201, 4, ink);
          disc(x + 5 + j * 10, 201, 2, red);
        }
        box(x, 185, 30, 13, i ? "#096967" : red);
        box(x - 1, 182, i ? 32 : 15, 3, ink);
        box(x - 1, 181, i ? 32 : 15, 2, ice);
        for (let j = 0; j < (i ? 3 : 1); j++)
          box(x + 3 + j * 9, 187, 6, 6, gold);
        box(x, 195, 30, 1, gold);
        if (!i) {
          box(x + 16, 184, 14, 11, ink);
          box(x + 21, 177, 5, 10, ink);
          box(x + 19, 176, 9, 3, red);
          disc(x + 30, 192, 2, gold);
          for (let j = 0; j < 5; j++)
            disc(
              x + 23 - j * 6,
              171 - j * 4 + sin(t * 5 + j),
              2 + j,
              "#ffffffaa",
            );
        }
        c.restore();
      }
    }
    if (dark) box(0, 0, W, H, "#080824aa");
    for (const x of [27, 158, 305, 372]) {
      box(x, 161, 2, 26, ink);
      target(
        dark ? "repair" : "blackout",
        dark ? "Restore power" : "Cut the power",
        x - 5,
        152,
        12,
        35,
      );
      if (!dark) disc(x + 1, 160, 10, "#ffe03530");
      box(x - 2, 156, 6, 8, ink);
      box(x - 1, 157, 4, 6, dark ? shade : gold);
      box(x - 3, 155, 8, 2, ink);
    }
    for (let i = 0; i < 5; i++) {
      const pose = held?.id === i ? held : elfPose(i, ms, effects);
      const { x, y, angle } = pose;
      target(
        "elf " + i,
        "Toss elf " + (i + 1) + " · Tap or drag",
        x - 9,
        y - 19,
        18,
        22,
      );
      if (held?.id === i) {
        const launch = { ["throw " + (i + 1)]: { ...held, at: ms } };
        for (let step = 1; step <= 10; step++) {
          const p = elfPose(i, ms + step * 58, launch);
          disc(Math.round(p.x), Math.round(p.y) - 8, 1, ink);
          box(p.x, p.y - 8, 2, 2, gold);
        }
      }
      c.save();
      c.translate(Math.floor(x), Math.floor(y) - 8);
      c.rotate(angle);
      elf(0, 8, t + i, i % 2 ? red : "#168766");
      c.restore();
    }
    for (const x of [1, 18, 392, 409]) fir(x, 227, 70 + rand() * 32);
    const speed = active("boost") ? 3 : 1;
    const phase = position(state || { origin: 0, direction: 1 }, ms) / 28000;
    const sx = phase * 400;
    for (const x of [sx - W, sx, sx + W])
      target(
        "boost",
        "Boost the sleigh",
        x + (dir === 1 ? -15 : -60),
        46 + sin(t * 1.3) * 9,
        75,
        28,
      );
    santa(sx, 62 + sin(t * 1.3) * 9, dir, t, speed > 1);
    if (sx < 70 || sx > 330)
      santa(
        sx + (sx < 70 ? 400 : -400),
        62 + sin(t * 1.3) * 9,
        dir,
        t,
        speed > 1,
      );
    if (active("drop") || chaos)
      for (let i = 0; i < 22; i++)
        gift(
          rand() * 400,
          60 + ((age * 41 + rand() * 130) % 136),
          7,
          i % 2 ? red : pine,
        );
    if (chaos)
      for (let i = 0; i < 5; i++)
        santa(
          ((t * 68 + i * 110) % 520) - 60,
          26 + i * 24,
          i % 2 ? -1 : 1,
          t,
          true,
        );
    if (blizzard) {
      // Two depths of wind-driven snow and a rolling veil of whiteout.
      const seconds = (ms - state.effects.blizzard) / 1000;
      const wind = seconds * 160 + 15 * sin(seconds * 4);
      box(0, 0, W, H, "#bce3ff45");
      for (let j = 0; j < 3; j++) {
        const center = ((wind + j * 240) % 720) - 150;
        const mist = c.createLinearGradient(center - 130, 0, center + 130, 100);
        mist.addColorStop(0, "#eeffff00");
        mist.addColorStop(0.5, "#edffff66");
        mist.addColorStop(1, "#eeffff00");
        box(0, 0, W, H, mist);
      }
      for (let i = 0; i < 1150; i++) {
        const depth = 1 + (i % 4) * 0.45;
        const x = (rand() * W + wind * depth) % W;
        const y =
          (rand() * H + seconds * 43 * depth + 7 * sin(i + seconds * 4) + H) %
          H;
        box(x, y, depth * 1.6, 1, i % 3 ? "#ffffffcb" : "#ecfcff85");
        if (i % 6 === 0) box(x + 3, y + 1, depth * 2, 2, ice);
      }
    }
    for (let i = 0; i < (chaos ? 950 : 122); i++) {
      const size = i % 5 === 0 ? 2 : 1;
      box(
        (rand() * 400 + 10 * sin(t + i) + 400) % 400,
        (rand() * 225 + t * size * 10) % 225,
        size,
        size,
        "#ffffffce",
      );
    }
  }
  return { draw, hit };
}
