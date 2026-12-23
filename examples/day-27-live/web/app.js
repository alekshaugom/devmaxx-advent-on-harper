import { apply, commandFor, duration } from "./motion.js";
import { village } from "./scene.js";
import { interact } from "./interact.js";
import { listen, request } from "./transport.js";
const $ = (id) => document.getElementById(id);
const preview = location.protocol === "file:";
const viewer = crypto.randomUUID().replaceAll("-", "");
const commands = {
  left: "←",
  right: "→",
  boost: "⚡",
  drop: "🎁",
  blizzard: "❄️",
  chaos: "🌪️",
  fireworks: "🎆",
  dance: "🕺",
  derail: "🚂",
  shake: "🎄",
  blackout: "🌙",
  repair: "🛠️",
};
const effects = {
  left: "Heading west",
  right: "Heading east",
  boost: "Turbo reindeer",
  drop: "Present shower",
  blizzard: "Blizzard · Hard",
  chaos: "Sleigh stampede",
  fireworks: "Fireworks",
  dance: "Elf dance party",
  derail: "Train off the tracks",
  shake: "Tree shake",
  blackout: "Lights out",
  repair: "Village repaired",
};
const reactions = ["❤️", "😂", "🎄", "🔥", "👏", "🦌"];
const canvas = document.querySelector("canvas");
const { draw: paint, hit } = village(canvas);
let held = null;
const draw = (ms, room) => paint(ms, room, held);
function describe(key, changed) {
  const [kind, id] = key.split(" ");
  if (kind === "throw") return "🧝  Tossed elf " + id;
  if (kind === "window")
    return (changed ? "🪟  Broke window " : "🪟  Fixed window ") + id;
  if (kind === "door")
    return (changed ? "🚪  Opened door " : "🚪  Closed door ") + id;
  return commands[key] + "  " + effects[key];
}
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let paused = reduce,
  state,
  offset = 0,
  busy = false,
  dirty = false,
  scheduled,
  connected = false,
  frame = 0;
const now = () => Date.now() + offset;
const hint = preview
  ? "Local preview · Open this file in two tabs."
  : "Public room · Keep personal details private.";
const track = interact(canvas, $("tip"), hit, send, (drag) => {
  held = drag;
  draw(now(), optimistic || state);
});
$("share").onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $("share").textContent = "✓ Link copied";
    setTimeout(() => ($("share").textContent = "↗　Copy room link"), 1800);
  } catch {
    prompt("Copy this room link", location.href);
  }
};
if (preview) {
  $("share").textContent = "Open another tab ↗";
  $("share").onclick = () => window.open(location.href, "_blank", "noopener");
}
function pauseLabel() {
  $("pause").textContent = paused ? "▶" : "Ⅱ";
  $("pause").setAttribute(
    "aria-label",
    paused ? "Play animation" : "Pause animation",
  );
}
pauseLabel();
$("pause").onclick = () => {
  paused = !paused;
  pauseLabel();
};
function button(parent, label, text) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = () => send(text);
  $(parent).append(b);
  return b;
}
const options = Object.entries(commands).map(([key, icon]) => {
  const b = button("actions", key[0].toUpperCase() + key.slice(1), key);
  const symbol = document.createElement("b");
  symbol.textContent = icon;
  symbol.setAttribute("aria-hidden", "true");
  b.prepend(symbol);
  b.title = effects[key];
  return { key, b };
});
for (const icon of reactions) button("react", icon, icon);
let cueTimeout, optimistic;
function cue(key) {
  $("cue").textContent = describe(
    key,
    (optimistic || state).effects[key] != null,
  );
  $("cue").hidden = false;
  clearTimeout(cueTimeout);
  cueTimeout = setTimeout(() => ($("cue").hidden = true), 1600);
  if (!reduce)
    $("cue").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
}
function indicators() {
  const current = optimistic || state;
  if (!current) return;
  $("bearing").textContent = current.direction === 1 ? "East →" : "← West";
  const active = [];
  for (const { key, b } of options) {
    const on = now() - (current.effects[key] ?? -Infinity) < duration;
    b.classList.toggle("active", on);
    if (on) active.push(effects[key]);
  }
  const message = active.length
    ? active.join("  ·  ")
    : "Try clicking the windows, doors, lamps and sleigh.";
  if ($("result").textContent !== message) $("result").textContent = message;
}
setInterval(indicators, 200);
function render(data) {
  const prev = state;
  state = data;
  connected = true;
  $("status").textContent = preview ? "● Local" : "● Live";
  $("watching").textContent = data.viewers + " watching";
  $("alias").textContent = data.name;
  const last = data.last;
  if (
    prev &&
    last &&
    last.at !== prev.last?.at &&
    !optimistic &&
    data.now - last.at < 2500
  )
    cue(last.key);
  indicators();
  const feed = $("feed");
  if (
    !prev ||
    data.messages.length !== prev.messages.length ||
    data.messages.at(-1)?.seq !== prev.messages.at(-1)?.seq ||
    last?.at !== prev.last?.at
  ) {
    const follow =
      !prev || feed.scrollHeight - feed.scrollTop - feed.clientHeight < 65;
    $("history").replaceChildren();
    const events = [...data.messages];
    for (const m of events) {
      const row = document.createElement("div");
      const user = document.createElement("b");
      user.textContent = m.name === data.name ? "You" : m.name;
      if (m.name === data.name) user.style.color = "var(--mint)";
      row.append(user);
      row.append(m.command ? describe(m.command, m.changed) : m.text);
      $("history").append(row);
      if (
        !reduce &&
        !paused &&
        prev &&
        m.seq > (prev.messages.at(-1)?.seq || 0) &&
        reactions.includes(m.text) &&
        data.now - m.at < 3000
      ) {
        const el = document.createElement("span");
        el.textContent = m.text;
        el.style.left = 10 + Math.random() * 80 + "%";
        $("floats").append(el);
        setTimeout(() => el.remove(), 2100);
      }
    }
    if (follow) feed.scrollTop = feed.scrollHeight;
  }
  if (!prev || (paused && last?.at !== prev.last?.at)) draw(now(), data);
}
function refresh() {
  dirty = true;
  if (!scheduled && !busy)
    scheduled = setTimeout(() => {
      scheduled = null;
      if (dirty) sync();
    }, 180);
}
let joined = false;
const destinations = [
  [23, "🎁 Shop for gifts"],
  [26, "🛎 Book a lodge stay"],
  [28, "🏘 Build in the Commons"],
  [29, "📈 Trade stocks"],
];
let nextCheck = 0;
async function showPlaces() {
  if (Date.now() < nextCheck) return;
  nextCheck = Date.now() + 60000;
  try {
    const days = await (
      await fetch("/days.json", { cache: "no-store" })
    ).json();
    const links = [];
    for (const [day, label] of destinations) {
      const href = "/day/" + day + "/";
      if (!days.some((d) => d.day === day && d.href === href)) continue;
      const a = document.createElement("a");
      a.href = href;
      a.textContent = label + " ↗";
      links.push(a);
    }
    if (links.length) $("places").replaceChildren(...links);
  } catch {
    nextCheck = 0;
  }
}
function showPrize({ name, points, total, balance, retry }) {
  $("prize").hidden = false;
  if (retry) {
    joined = false;
    $("credit").textContent =
      "Couldn’t confirm this credit. Check your transactions.";
    $("bank").textContent = "Santa’s Bank ↗";
    return;
  }
  showPlaces();
  $("credit").textContent =
    "✦ " +
    name +
    (points
      ? " · +" + points + " pts · +" + points / 100 + " Santa Bucks"
      : "");
  $("bank").textContent =
    total.toLocaleString("en-US") +
    " pts · " +
    (balance / 100).toFixed(2) +
    " SB · Transactions ↗";
}
async function join() {
  const response = await fetch("/day/15/api/join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) throw Error();
  const wallet = await response.json();
  joined = true;
  const found = wallet.ledger.filter((j) => j.kind === "village");
  if (found.length) {
    showPrize({
      name: "North Pole Live",
      total: found.reduce((s, j) => s + j.amount, 0),
      balance: wallet.balance,
    });
  }
}
async function openBank() {
  try {
    if (navigator.locks) await navigator.locks.request("santa-wallet", join);
    else await join();
  } catch {
    joined = false;
  }
}
let opening;
if (!preview) {
  try {
    if (localStorage.getItem("village-discovered")) opening = openBank();
  } catch {}
}
async function sync(text, key) {
  if (busy) {
    dirty = true;
    return false;
  }
  busy = true;
  dirty = false;
  try {
    const collect = !preview && Boolean(key);
    if (collect && !joined) {
      await opening;
      if (!joined) await openBank();
    }
    const start = Date.now();
    const data = await request({ viewer, text, collect: collect && joined });
    if (collect && !joined) showPrize({ retry: true });
    if (data.reward) {
      showPrize(data.reward);
      if (!data.reward.retry)
        try {
          localStorage.setItem("village-discovered", "1");
        } catch {}
    }
    offset = data.now - (start + Date.now()) / 2;
    if (!connected || text) $("notice").textContent = hint;
    render(data);
    return true;
  } catch (e) {
    if (!e.validation) {
      connected = false;
      $("status").textContent = "Offline";
    }
    $("notice").textContent = e.validation
      ? e.message
      : "Connection lost. Retrying…";
    return false;
  } finally {
    busy = false;
    if (dirty) refresh();
  }
}
let queue = Promise.resolve(),
  pending = 0;
function send(text) {
  if (!state || !connected || pending >= 6) {
    $("notice").textContent = connected
      ? "Let the last few actions finish."
      : "Waiting for a connection…";
    $("cue").textContent = $("notice").textContent;
    $("cue").hidden = false;
    clearTimeout(cueTimeout);
    cueTimeout = setTimeout(() => ($("cue").hidden = true), 1600);
    return false;
  }
  let key;
  try {
    key = commandFor(text.trim().replace(/\s+/gu, " "));
  } catch (error) {
    $("notice").textContent = error.message;
    return false;
  }
  if (key) {
    optimistic ??= { ...state, effects: { ...state.effects } };
    apply(optimistic, key, now());
    cue(key);
    indicators();
    draw(now(), optimistic);
  }
  pending++;
  queue = queue.then(async () => {
    while (busy) await new Promise((r) => setTimeout(r, 16));
    const success = await sync(text, key);
    if (!success && key) {
      $("cue").textContent = $("notice").textContent;
      $("cue").hidden = false;
      clearTimeout(cueTimeout);
      cueTimeout = setTimeout(() => ($("cue").hidden = true), 2000);
    }
    if (--pending === 0) {
      optimistic = null;
      indicators();
      if (paused) draw(now(), state);
    }
    return success;
  });
  return queue;
}
const form = document.querySelector("form"),
  input = form.querySelector("input");
form.onsubmit = async (e) => {
  e.preventDefault();
  const text = input.value;
  if ((await send(text)) && text === input.value) input.value = "";
};
function animate(time) {
  if (!paused && !$("live").hidden && time - frame >= 50) {
    draw(now(), optimistic || state);
    track();
    frame = time;
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
setInterval(() => {
  if (!document.hidden) refresh();
}, 4000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});
sync();
listen(refresh);
