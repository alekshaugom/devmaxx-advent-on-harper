import { origin, distance, roof, levels, height, ground } from "./game.js";
const canvas = document.querySelector("canvas"),
  c = canvas.getContext("2d");
const rect = (x, y, w, h, color) => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
};
const white = "#f7fcff",
  ice = "#aacdf4",
  dark = "#172043",
  gold = "#ffcd52";
function disk(x, y, r, color) {
  for (let i = -r; i <= r; i++) {
    const w = Math.round(Math.sqrt(r * r - i * i));
    rect(x - w, y + i, 2 * w + 1, 1, color);
  }
}
function star(x, y, s, color) {
  rect(x - s, y, 2 * s + 1, 1, color);
  rect(x, y - s, 1, 2 * s + 1, color);
}
function pine(x, y, h, color, snow) {
  rect(x - 2, y - h, 4, h, color);
  for (let i = 0; i < h - 4; i += 2) {
    const w = Math.floor(i * 0.27) + Math.floor((i % 12) * 0.35);
    rect(x - w, y - h + i, 2 * w + 1, 2, color);
    if (snow && i % 12 < 4) rect(x - w, y - h + i, w + 2, 2, ice);
  }
}
function sky() {
  const g = c.createLinearGradient(0, 0, 0, 175);
  ["#151943", "#293674", "#5156a2", "#ae77b1", "#ffad9b"].forEach((v, i) =>
    g.addColorStop(i / 4, v),
  );
  rect(0, 0, 384, 216, g);
  for (let i = 0; i < 115; i++)
    star(
      (i * 113) % 384,
      (i * i * 19) % 116,
      i % 11 === 0 ? 2 : 0,
      i % 3 ? ice : white,
    );
  for (const [r, color] of [
    [41, "#eecfff0c"],
    [34, "#ffefcf13"],
    [28, "#ffe3a921"],
    [23, "#ffedba"],
    [21, "#fff6d6"],
  ])
    disk(304, 48, r, color);
  for (const [x, y, r] of [
    [293, 39, 4],
    [314, 57, 5],
    [306, 63, 2],
    [299, 34, 2],
  ])
    disk(x, y, r, "#ffebbd");
  for (let k = 0; k < 2; k++) {
    for (let i = -1; i < 7; i++) {
      const center = i * 77 + 29 * k,
        top = 87 + ((i * i * 17) % 29) + 23 * k;
      for (let j = 0; j < 78; j += 2) {
        const w = Math.floor(j * 1.16) + Math.round(2 * Math.sin(j * 0.6));
        rect(center - w, top + j, 2 * w + 1, 2, k ? "#3e4785" : "#6969ad");
        rect(center - w, top + j, w + 1, 2, k ? "#333967" : "#525597");
        if (j < 12 + 4 * Math.sin(i + j * 0.35))
          rect(center - w, top + j, w * 2 + 1, 2, k ? "#888ac6" : "#b1afe4");
      }
    }
  }
  for (let i = 0; i < 65; i++)
    pine(i * 7, 173, 22 + ((i * 31) % 32), "#252e60");
  for (let i = 0; i < 27; i++) {
    const x = i * 16,
      y = 141 + ((i * 23) % 17);
    rect(x, y, 14, 26, "#39467b");
    for (let j = 0; j < 9; j++) rect(x + j, y - j, 17 - 2 * j, 1, "#8494cb");
    for (let j = 0; j < 3; j++)
      rect(x + 2 + 4 * j, y + 3, 2, 4, j === i % 3 ? "#ed9878" : "#ffde89");
  }
}
sky();
const backdrop = document.createElement("canvas");
backdrop.width = 384;
backdrop.height = 216;
backdrop.getContext("2d").drawImage(canvas, 0, 0);
function house(x, i) {
  const wall = ["#963e57", "#266172", "#594780", "#be5741"][i % 4];
  pine(x - 48, 217, 65 + (i % 4) * 7, "#142946", true);
  rect(x - 38, 180, 76, 38, wall);
  rect(x - 36, 184, 72, 5, "#221d47");
  for (let j = -1; j <= 1; j++) {
    const a = x + 24 * j;
    rect(a - 7, 192, 15, 20, dark);
    rect(a - 5, 194, 11, 15, "#ff9954");
    rect(a - 5, 194, 11, 9, "#ffe785");
    rect(a, 194, 1, 16, wall);
    rect(a - 5, 201, 11, 1, wall);
    rect(a - 8, 210, 17, 2, ice);
  }
  for (let j = 0; j <= 18; j += 2) {
    rect(
      x - 33 - j / 2,
      164 + j,
      66 + j,
      2,
      j < 5 ? white : j < 9 ? ice : "#42467a",
    );
  }
  rect(x - 44, 180, 88, 4, ice);
  rect(x - 44, 179, 88, 3, white);
  for (let j = -4; j <= 4; j++) {
    rect(x + j * 10, 184, 2, 2, dark);
    rect(x + j * 10 - 1, 186, 4, 3, ["#ff676b", gold, "#62efcb"][(j + 4) % 3]);
  }
}
function london() {
  // Elizabeth Tower, clock faces and the Westminster skyline
  for (let i = 0; i < 24; i++) {
    const x = i * 17,
      y = 112 + ((i * 47) % 35);
    rect(x, y, 17, 69, "#343759");
    rect(x + 3, y - 6, 4, 8, "#343759");
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 3; k++)
        rect(
          x + j * 4,
          y + 4 + k * 8,
          2,
          4,
          (i + j + k) % 3 ? "#595483" : "#ffc277",
        );
  }
  const x = 248;
  rect(x - 12, 87, 25, 80, "#24294c");
  for (let j = -9; j < 11; j += 4) rect(x + j, 108, 2, 47, "#786087");
  for (let j = 0; j < 13; j++) rect(x - j, 60 + j * 2, 2 * j + 1, 2, "#24294c");
  rect(x - 1, 49, 2, 20, "#24294c");
  rect(x - 6, 70, 13, 2, gold);
  for (let y of [84, 104]) rect(x - 14, y, 29, 3, "#bc825f");
  disk(x, 95, 8, "#ffdb85");
  rect(x, 90, 1, 6, dark);
  rect(x, 95, 5, 1, dark);
}
function japan() {
  // Snow line and wooden pagoda beyond the gassho-style roofs.
  for (let i = 0; i < 75; i++) {
    const w = Math.round(i * 0.7 + i * i * 0.009);
    rect(
      249 - w,
      73 + i,
      2 * w + 1,
      1,
      i < 20 + Math.sin(i / 3) * 2 ? "#e4deff" : "#6767a7",
    );
    rect(249 - w, 73 + i, w, 1, i < 18 ? "#b4bde7" : "#494d8a");
  }
  rect(49, 71, 2, 65, dark);
  for (let j = 0; j < 4; j++) {
    const y = 88 + j * 13,
      w = 14 + j * 3;
    rect(40, y, 20, 14, "#8e4055");
    for (let k = 0; k < 4; k++) rect(42 + k * 5, y + 3, 2, 5, "#ffb25c");
    for (let k = -w; k <= w; k++)
      rect(
        50 + k,
        y + Math.round(Math.sin((2.9 * Math.abs(k)) / w) * 5),
        1,
        4,
        dark,
      );
    rect(46, y - 2, 9, 6, dark);
  }
}
function terrace(x, i) {
  const wall = ["#953e49", "#ae5549", "#794252"][i % 3];
  rect(x - 47, 157, 94, 60, wall);
  for (let j = 0; j < 14; j++)
    for (let k = 0; k < 9; k++)
      rect(x - 46 + k * 10 + (j % 2) * 4, 161 + j * 4, 8, 3, "#652e433f");
  for (let a of [-30, -11, 11, 30]) {
    for (let y of [168, 193]) {
      rect(x + a - 6, y, 13, 18, dark);
      rect(x + a - 4, y + 2, 9, 14, "#ffb453");
      rect(x + a, y + 1, 1, 16, wall);
      rect(x + a - 5, y + 7, 11, 1, wall);
      rect(x + a - 7, y - 2, 15, 2, ice);
    }
  }
  rect(x - 47, 152, 94, 10, "#323254");
  rect(x - 47, 151, 94, 4, white);
  rect(x - 47, 162, 94, 2, "#472e47");
  for (let j = 0; j < 9; j++)
    rect(x - 44 + j * 10, 155, 3, 3, j % 2 ? "#ff6868" : gold);
}
function farmhouse(x) {
  rect(x - 34, 174, 68, 42, "#683642");
  for (let a = -3; a <= 3; a++) {
    rect(x + a * 9 - 4, 189, 8, 21, "#ffb352");
    rect(x + a * 9 - 4, 190, 8, 2, gold);
    rect(x + a * 9 - 1, 189, 1, 22, "#8c443e");
  }
  rect(x - 33, 198, 66, 2, "#793e42");
  for (let j = 0; j < 43; j++) {
    const w = 5 + Math.round(0.8 * j);
    rect(x - w, 143 + j, 2 * w, 1, "#673440");
    rect(x - w - 1, 143 + j, 7, 1, ice);
    rect(x + w - 6, 143 + j, 7, 1, white);
  }
  rect(x - 6, 163, 12, 12, gold);
  rect(x - 1, 163, 2, 12, "#793e42");
  rect(x - 6, 168, 12, 2, "#793e42");
  for (let a of [-30, 30]) {
    rect(x + a - 4, 184, 9, 12, "#e84735");
    rect(x + a - 3, 186, 7, 7, "#ff9359");
  }
}
function chimney(x, y, r, level, hit, t) {
  const wall = ["#b74743", "#923143", "#41526c"][level],
    pipe = level === 2 ? 5 : r - 5;
  rect(x - pipe - 2, y + 5, 2 * pipe + 4, 160 - y, dark);
  rect(x - pipe, y + 6, 2 * pipe, 157 - y, wall);
  for (let j = y + 9; j < 163; j += 5)
    rect(x - pipe, j, 2 * pipe, 2, level === 2 ? "#829ac2" : "#dd7358");
  rect(x - r, y, 2 * r, 11, dark);
  rect(
    x - r + 2,
    y + 2,
    2 * r - 4,
    7,
    hit ? "#4bd4ac" : level === 2 ? "#7692bc" : "#e84a42",
  );
  rect(x - r + 1, y + 1, 2 * r - 2, 3, white);
  rect(x - r + 4, y, 2 * r - 8, 2, "#ffb04b");
  if (hit) {
    rect(x - 5, y + 5, 3, 2, white);
    rect(x - 3, y + 7, 3, 2, white);
    for (let j = 0; j < 4; j++) rect(x + j, y + 6 - j, 2, 2, white);
  } else
    for (let j = 0; j < 3; j++)
      rect(
        x - 6 + 2 * j,
        y - 10 + j * 2 + Math.sin(t / 170) * 2,
        12 - 4 * j,
        2,
        gold,
      );
}
function gift(x, y) {
  rect(x - 6, y - 5, 12, 11, "#a12d49");
  rect(x - 5, y - 4, 10, 9, "#ff4847");
  rect(x - 7, y - 5, 14, 3, "#ff7654");
  rect(x - 1, y - 5, 3, 11, gold);
  rect(x - 4, y - 8, 3, 3, gold);
  rect(x + 2, y - 8, 3, 3, gold);
}
function sleigh(x, y, t) {
  // Harness and galloping reindeer
  for (let j = 0; j < 33; j++)
    rect(x + 19 + j, y - 4 + Math.sin(j * 0.1) * 3, 1, 1, gold);
  for (let n = 0; n < 2; n++) {
    const a = x + 47 + 24 * n,
      b = y - 5 - 4 * n + Math.sin(t / 110 + n) * 2;
    for (let k = 0; k < 4; k++) {
      const d = k < 2 ? -1 : 1;
      for (let j = 0; j < 7; j++)
        rect(
          a + d * 5 + j * d * Math.sin(t / 100 + k) * 0.8,
          b + j,
          2,
          2,
          j === 6 ? dark : "#a44b32",
        );
    }
    rect(a - 9, b - 7, 17, 8, "#a05136");
    rect(a - 7, b - 8, 14, 6, "#e18a44");
    rect(a - 11, b - 8, 4, 4, white);
    rect(a + 4, b - 12, 5, 10, "#f6b963");
    rect(a + 4, b - 16, 9, 8, "#d37c3c");
    rect(a + 10, b - 13, 6, 5, "#ffca82");
    rect(a + 10, b - 15, 2, 2, dark);
    rect(a + 14, b - 13, 3, 3, n ? "#ff4846" : dark);
    rect(a + 4, b - 9, 6, 2, "#ef414c");
    rect(a + 5, b - 21, 2, 6, "#ffc67d");
    rect(a + 1, b - 19, 5, 2, "#ffc67d");
    rect(a, b - 22, 2, 5, "#ffc67d");
    rect(a + 8, b - 22, 2, 5, "#ffc67d");
    rect(a + 5, b - 18, 5, 2, "#ffc67d");
  }
  disk(x - 15, y - 10, 10, "#ab2444");
  disk(x - 17, y - 12, 7, "#e74743");
  rect(x - 21, y - 23, 8, 5, "#ea4e44");
  rect(x - 20, y - 19, 6, 2, gold);
  rect(x - 5, y - 16, 14, 14, "#f43e39");
  rect(x - 4, y - 25, 13, 11, white);
  rect(x + 2, y - 24, 9, 7, "#ffb083");
  rect(x + 8, y - 22, 2, 2, dark);
  rect(x + 7, y - 19, 6, 3, "#ff8264");
  rect(x + 3, y - 17, 8, 4, white);
  rect(x - 6, y - 27, 17, 4, white);
  rect(x - 5, y - 32, 13, 5, "#fa4544");
  rect(x - 9, y - 31, 5, 3, "#fa4544");
  disk(x - 10, y - 28, 2, white);
  rect(x + 6, y - 12, 10, 4, "#ed4141");
  rect(x + 14, y - 13, 4, 5, "#245944");
  rect(x - 24, y - 8, 43, 9, "#be2341");
  rect(x - 26, y - 10, 46, 3, gold);
  rect(x - 24, y - 7, 39, 4, "#f2403a");
  rect(x - 27, y - 14, 4, 6, gold);
  rect(x + 17, y - 13, 5, 5, gold);
  rect(x - 15, y + 1, 3, 4, gold);
  rect(x + 12, y + 1, 3, 4, gold);
  rect(x - 25, y + 4, 46, 2, gold);
  rect(x + 20, y + 2, 4, 2, gold);
}
export function draw(time, t, level, seed, state, event, speed = 1) {
  c.drawImage(backdrop, 0, 0);
  if (level === 1) london();
  if (level === 2) japan();
  const shift = distance(level, time),
    span = levels[level].spacing;
  const first = Math.floor((shift - 218 - 60) / span);
  for (let i = first; i <= first + 8; i++) {
    const target = roof(level, seed, i),
      x = Math.round(target.x - shift);
    if (x < -55 || x > 440) continue;
    if (level === 0) house(x, i < 0 ? i + 12 : i);
    if (level === 1) terrace(x, i + 12);
    if (level === 2) farmhouse(x);
    if (i >= 0 || !time)
      chimney(
        x,
        target.y,
        target.radius,
        level,
        state.previous === i && i >= 0,
        t,
      );
  }
  rect(0, 212, 384, 4, ice);
  rect(0, 211, 384, 2, white);
  for (let i = 1; i <= 96; i++)
    rect(
      (i * 47 + t * 0.011 * ((i % 3) + 1)) % 384,
      (i * i * 37 + t * 0.017 * ((i % 4) + 1)) % 216,
      i % 7 ? 1 : 2,
      i % 7 ? 1 : 2,
      "#ffffffbc",
    );
  for (let i = 1; i < 14; i++)
    star(
      origin - 28 - i * 6,
      54 + Math.sin(i * 0.6 + t / 230) * 3,
      i % 4 === 0 ? 1 : 0,
      "#ffe981",
    );
  if (speed > 1)
    for (let i = 0; i < 5; i++) {
      const x = 76 - ((time * 0.14 + i * 29) % 95);
      rect(x, 35 + i * 7, Math.round((speed - 1) * 22), 1, "#fff3adbb");
    }
  sleigh(origin, 57 + Math.sin(t / 260) * 2, time || t);

  const age = event ? time - event.t : Infinity;
  if (age >= ground && state.misses < 5) gift(origin, 70);
  if (!event) return;
  const e = event;
  if (age < e.delay) {
    gift(origin, height(age));
    return;
  }
  const p = (age - e.delay) / 620;
  if (p >= 1) return;
  c.globalAlpha = 1 - p * p;
  c.textAlign = "center";
  c.font = "bold 11px monospace";
  const label = e.points ? (e.perfect ? "★ " : "") + "+" + e.points : "";
  c.fillStyle = dark;
  c.fillText(label, origin, height(e.delay) - 12 - 32 * p);
  c.fillStyle = e.points ? gold : white;
  c.fillText(label, origin, height(e.delay) - 13 - 32 * p);
  if (e.points)
    for (let j = 0; j < 10; j++)
      star(
        origin + Math.cos(j * 2) * p * 34,
        height(e.delay) - Math.sin(j * 2) * p * 34,
        1,
        j % 2 ? gold : white,
      );
  c.globalAlpha = 1;
}
// Five still portraits. A miss replaces one sleeping face, without a looping animation.
export function faces(missed) {
  document.querySelector("#lives").textContent = 5 - missed + " left";
  document.querySelector("#faces").innerHTML = Array.from(
    { length: 5 },
    (_, i) => {
      const crying = i < missed;
      const skin = ["#ffc68f", "#bc7650", "#ffe0ab", "#955337", "#ec9a65"][i];
      const cap = ["#ff595c", "#44c7b3", "#977beb", "#f59f46", "#589ce9"][i];
      return `<svg viewBox="0 0 32 32" aria-hidden="true">
 <g transform="${crying ? "rotate(-22 16 17)" : "rotate(7 16 17)"}">
 <path fill="${cap}" d="M4 16Q3 2 17 3Q25 3 28 10L23 9L26 17Z"/><circle cx="27" cy="9" r="3.5" fill="white"/>
 <ellipse cx="15" cy="19" rx="12" ry="11" fill="${skin}"/>
 <path d="M4 14Q15 10 26 14" stroke="white" stroke-width="4.5" stroke-linecap="round" fill="none"/>
 <path d="${crying ? "M7 17l5 2-5 1M22 17l-5 2 5 1" : "M7 18q2 4 5 0M17 18q2 4 5 0"}" fill="none" stroke="#302040" stroke-width="1.8" stroke-linecap="round"/>
 ${crying ? '<path d="M9 21L6 27M21 21L24 27" stroke="#72e9ff" stroke-width="3"/><ellipse cx="15" cy="25" rx="4" ry="4" fill="#4a1937"/><path d="M12 27Q15 24 18 27" stroke="#ff8085" stroke-width="2"/>' : '<ellipse cx="15" cy="24" rx="1.7" ry="2" fill="#7c4052"/>'}
 </g>${crying ? '<path d="M19 4l10 10M29 4L19 14" stroke="#501e31" stroke-width="6"/><path d="M19 4l10 10M29 4L19 14" stroke="#ff3146" stroke-width="4"/>' : ""}</svg>`;
    },
  ).join("");
}
