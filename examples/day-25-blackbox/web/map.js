export const names = [
  "Store",
  "Payments",
  "West",
  "Central",
  "Workshop",
  "Sleigh",
];
const points = [
  [100, 205],
  [267, 122],
  [444, 73],
  [430, 230],
  [608, 161],
  [259, 306],
];
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
function building(i) {
  const color = [
    "#ca4948",
    "#d49145",
    "#476a92",
    "#476a92",
    "#bc503e",
    "#159a88",
  ][i];
  const server = i === 2 || i === 3;
  return `<path fill="#6187a8" opacity=".5" d="M-64 0 0 -32 72 4 8 36Z"/>
 <path fill="${color}" d="M-46 0V-44L0 -21V23Z"/><path fill="#132f47" d="M0 23V-21L46 -44V0Z"/><path fill="${color}" opacity=".6" d="M0 23V-21L46 -44V0Z"/>
 ${[-1, 1].map((sign) => `<g transform="scale(${sign} 1) skewY(-26)">${repeat(4, (j) => `<rect x="${5 + j * 10}" y="-13" width="6" height="11" rx="1" fill="${server ? "#89ffff" : "#ffd183"}"/><rect x="${5 + j * 10}" y="2" width="6" height="10" fill="#ffd692"/>`)}</g>`).join("")}
 <path fill="#accde3" d="M-52 -44 0 -18 52 -44V-50L0 -24 -52 -50Z"/><path fill="#fff" d="M-52 -50 0 -76 52 -50 0 -24Z"/>
 ${server ? repeat(3, (j) => `<g transform="translate(${j * 12 - 22} ${j * 6 - 54})"><path fill="#42617a" d="M0 0l15 -8v-12L0 -12Z"/><path fill="#95bdd6" d="M0 0l-8 -4v-12l8 4Z"/><path fill="#d5eef7" d="M0 -12l-8 -4 15 -8 8 4Z"/><circle cx="4" cy="-8" r="2" fill="aquamarine"/></g>`) : i === 4 ? `<path stroke="#913544" stroke-width="13" d="M0 -50v-37M17 -56v-26"/><path stroke="white" stroke-dasharray="6 6" stroke-width="14" d="M0 -50v-37M17 -56v-26"/>${repeat(3, (j) => `<circle cx="${j * 8}" cy="${-94 - j * 8}" r="${5 + j * 2}" fill="#fff" opacity=".5"/>`)}` : i === 1 ? '<circle cy="-56" r="17" fill="#ffc655" stroke="#be7324" stroke-width="3"/><text y="-50" text-anchor="middle">$</text>' : i === 5 ? '<path fill="#c9443c" d="M-28 -68Q-5 -40 24 -65Q18 -35 -22 -48Z"/><path d="M-28 -44Q24 -30 32 -56" fill="none" stroke="#e6a541" stroke-width="4"/>' : repeat(7, (j) => `<path transform="translate(${j * 6 - 43} ${j * 3 - 39})" fill="${j % 2 ? "#fff" : "#ef6252"}" d="M0 0l6 3 -7 7 -6 -3Z"/>`)}`;
}
// Each animated mark represents one unit of the current second's flow.
const text = (x, y, s, color = "#eafbff", size = 17) =>
  `<text x="${x}" y="${y}" text-anchor="middle" style="fill:${color};font-size:${size}px">${s}</text>`;
const mint = "#77f3c7",
  red = "#ff957b",
  gold = "#ffda82";
function station(x, y, i, label, sub, action, color = mint, dim = false) {
  return `<g data-site="${action}" role="button" tabindex="0" aria-label="Inspect ${label}" transform="translate(${x} ${y})"><ellipse rx="62" ry="26" fill="${color}" opacity=".18"/><g opacity="${dim ? 0.4 : 1}" transform="scale(.9)">${building(i)}</g><rect class="label" x="-67" y="26" width="134" height="53" rx="11" fill="#0b202e" stroke="${color}"/>${text(0, 47, label)}${text(0, 68, sub, color, 14)}</g>`;
}
function line(x, y, X, Y, count, color = mint, broken = false) {
  const distance = Math.hypot(X - x, Y - y);
  const marks = count ? Math.min(count, distance < 85 ? 1 : 2) : 0;
  const angle = (Math.atan2(Y - y, X - x) * 180) / Math.PI;
  const arrow = count
    ? `<path transform="translate(${(x + X) / 2} ${(y + Y) / 2}) rotate(${angle})" fill="${color}" d="M-7 -7L6 0L-7 7L-4 0Z"/>`
    : "";
  return `<path d="M${x} ${y}L${X} ${Y}" stroke="${count ? color : "#607582"}" opacity="${count ? 0.48 : 0.55}" stroke-width="${count ? Math.min(7, 2 + count / 2) : 2}" stroke-dasharray="${count ? "none" : "5 7"}" fill="none"/>${arrow}${repeat(marks, (i) => `<circle r="4.5" fill="${color}" stroke="#0e2936" data-motion="${[x, y, X, Y, i / marks]}" />`)}${broken ? cross(X, Y) : ""}`;
}
const cross = (x, y) =>
  `<circle cx="${x}" cy="${y}" r="13" fill="#672f31"/><path d="M${x - 6} ${y - 6}l12 12m-12 0l12 -12" stroke="${red}" stroke-width="4"/>`;
function gift(x, y, c = gold) {
  return `<g transform="translate(${x} ${y})"><rect x="-7" y="-6" width="14" height="13" rx="2" fill="${c}"/><path stroke="#a74b47" stroke-width="3" d="M0 -6V7M-7 -2H7"/></g>`;
}
function payment(f, c) {
  const { primary: p, backup: b, errors: e, pending: q } = f;
  const single = c.mode === "single",
    offline = c.fault === "offline",
    diverted = f.fault && !e && b > 0;
  const tone = f.fault ? red : mint,
    spare = b ? mint : "#a8bdc6";
  function device(y, label, status, color, id, failed = false) {
    return `<g role="button" tabindex="0" data-site="${id}" aria-label="Inspect ${label}, ${status}" transform="translate(338 ${y})">
   <rect class="label" x="-118" y="-70" width="236" height="140" rx="17" stroke="${color}" stroke-width="${failed ? 4 : 2}" fill="${failed ? "#46272e" : "#0b2430"}"/>
   ${text(0, -38, label, "#fff", 23)}
   <rect x="-78" y="-20" width="156" height="42" rx="6" fill="#10212e" stroke="${color}" stroke-width="2"/>
   ${repeat(8, (i) => `<rect x="${-67 + i * 17}" y="-8" width="12" height="14" rx="2" fill="${failed && (offline || i % 3 === 0) ? red : failed ? mint : color}"/>`)}
   ${failed ? cross(79, -15) : ""}${text(0, 53, status, color, 20)}</g>`;
  }
  function site(y, name, value, id, color) {
    return `<g role="button" tabindex="0" data-site="${id}" aria-label="Inspect ${name}" transform="translate(697 ${y})">
   <rect class="label" x="-117" y="-54" width="234" height="108" rx="16" fill="#0b2430" stroke="${color}" stroke-width="2"/>
   ${text(0, -11, name, "#efffff", 23)}${text(0, 25, value, color, 22)}</g>`;
  }
  const status = diverted
    ? "Isolated"
    : e
      ? offline
        ? "Offline"
        : e + " dropped / sec"
      : p + " passed / sec";
  const queueColor = q ? gold : spare;
  return (
    line(127, 174, 220, 90, p + e) +
    line(127, 207, 220, 296, b) +
    line(456, 90, 580, 90, p) +
    line(456, 296, 580, 296, b) +
    (e ? line(456, 127, 502, 127, e, red, true) : "") +
    station(70, 195, 0, "Checkout", p + b + e + " / sec", "store") +
    device(90, "Primary switch", status, tone, "primary", f.fault) +
    device(
      296,
      "Backup switch",
      single ? "No backup" : b ? b + " passed / sec" : "Idle",
      spare,
      "backup",
    ) +
    site(90, "Site A", p + " paid / sec", "ledger", p ? mint : spare) +
    site(
      296,
      "Site B",
      single ? "Unavailable" : b + " paid / sec",
      "receipts",
      spare,
    ) +
    `<g role="button" tabindex="0" aria-label="Inspect sync queue, ${q} waiting" data-site="sync">
 <path d="M697 144V242" stroke="${queueColor}" stroke-width="2" stroke-dasharray="5 5"/>
 <rect class="label" x="562" y="161" width="261" height="64" rx="12" fill="#0c2330" stroke="${queueColor}"/>
 ${text(692, 188, single ? "No sync" : q + " sync messages", queueColor, 21)}
 ${repeat(10, (i) => `<rect x="${584 + i * 22}" y="201" width="18" height="10" rx="2" fill="${i < Math.ceil(q / 4) ? gold : "#294957"}"/>`)}
 </g>` +
    text(
      338,
      201,
      f.fault
        ? diverted
          ? "Traffic diverted"
          : offline
            ? "No reply"
            : "Partial failure"
        : "Normal routing",
      f.fault ? tone : mint,
      20,
    )
  );
}
function workshop(f) {
  const { lanes, sent, queue, incoming } = f;
  let svg =
    line(78, 175, 200, 175, incoming, gold) + line(622, 175, 746, 175, sent);
  svg +=
    station(78, 185, 0, "Orders", incoming + " in/s", "store") +
    station(742, 185, 5, "Sleigh", sent + " out/s", "sleigh");
  svg += text(
    410,
    35,
    "PACKING FLOOR   /   " + lanes + " OF 10 LANES ONLINE",
    lanes === 10 ? mint : red,
  );
  for (let i = 0; i < 10; i++) {
    const x = 265 + (i % 5) * 73,
      y = i < 5 ? 119 : 226,
      on = i < lanes;
    const load = on ? Math.floor(sent / lanes) + (i < sent % lanes ? 1 : 0) : 0;
    svg += `<g data-site="lane" role="button" tabindex="0" aria-label="Inspect lane ${i + 1}"><rect class="label" x="${x - 33}" y="${y - 59}" width="66" height="100" rx="10" fill="#0a2734" stroke="${on ? "#5aafa3" : "#8d5655"}"/><g transform="translate(${x} ${y}) scale(.49)" opacity="${on ? 1 : 0.24}">${building(4)}</g>${line(x - 24, y + 24, x + 24, y + 24, load, gold)}${on ? "" : cross(x, y - 10)}</g>`;
  }
  const unit = 15;
  return (
    svg +
    `<g data-site="queue" role="button" tabindex="0" aria-label="Inspect backlog"><rect class="label" x="42" y="290" width="736" height="78" rx="13" fill="#0b2330" stroke="#43616d"/>${text(139, 322, queue + " waiting", gold, 19)}${text(139, 345, queue ? "Up to 15 per box" : "Dock clear", "#bed4db", 14)}${repeat(Math.ceil(queue / unit), (i) => gift(250 + (i % 24) * 21, 315 + Math.floor(i / 24) * 25))}</g>`
  );
}
function regions(f) {
  const cut = f.fault;
  let svg = cut
    ? line(260, 163, 376, 163, 0, red, true) +
      line(560, 163, 444, 163, 0, red, true)
    : line(260, 156, 560, 156, 3) + line(560, 174, 260, 174, 3);
  svg += text(
    410,
    115,
    cut ? "Replication paused" : "Inventory sync",
    cut ? red : mint,
    19,
  );
  svg += text(
    410,
    225,
    f.conflict
      ? "2 sales • 1 toy"
      : cut
        ? "No updates cross"
        : "Both copies agree",
    f.conflict ? red : "#e5f7fd",
    16,
  );
  for (const [i, name] of ["West", "Central"].entries()) {
    const x = i ? 605 : 215,
      X = i ? 748 : 72,
      sold = f.sales.includes(name),
      blocked = f.blocked && !sold && f.t >= (i ? 40 : 24);
    const active = f.t >= (i ? 40 : 24) && f.t < (i ? 44 : 28);
    svg += line(
      X,
      155,
      x + (i ? 64 : -64),
      155,
      active && !blocked ? 1 : 0,
      gold,
      !!blocked,
    );
    svg += station(
      X,
      172,
      0,
      name + " shop",
      blocked ? "On hold" : sold ? "Confirmed" : "Browsing",
      "shop",
      blocked ? gold : mint,
    );
    svg += station(
      x,
      172,
      i + 2,
      name + " DB",
      f.stock[name] + " available",
      "stock",
      mint,
    );
    svg += `<g data-site="reserve" role="button" tabindex="0" aria-label="Inspect ${name} allocation"><rect class="label" x="${x - 88}" y="285" width="176" height="67" rx="11" fill="#102631" stroke="#4f8393"/>${sold ? gift(x, 304) : ""}${text(x, 333, sold ? "1 promised" : "No promise", sold ? gold : "#b0c8d6")}</g>`;
    if (sold) svg += line(x, 252, x, 285, active ? 1 : 0);
  }
  return svg + text(410, 50, "ONE LIMITED-EDITION SLEIGH", gold, 17);
}
export function draw(k, f, c) {
  return `<svg class="${k === 0 ? "switches" : "scene"}" viewBox="-4 0 828 390" aria-label="Incident diagram">${repeat(100, (i) => `<circle fill="#cffaff" opacity=".32" r="${(i % 3) * 0.65 + 0.45}" cx="${(i * 97) % 820}" cy="${(i * i * 31) % 390}"/>`)}${[payment, workshop, regions][k](f, c)}</svg>`;
}
