import { ticket, jobStation } from "../16/job.js?v=dials1";
import { workshop, posts } from "./scene.js?v=dials1";
import { step, factory } from "../16/model.js";
const $ = (id) => document.getElementById(id);
const regionKey = "north-pole-workshop";
const sessionRegion = () => {
  const url = new URL(location.href);
  const explicit = url.searchParams.get("workshop");
  if (["central", "west"].includes(explicit)) return explicit;
  // Existing tracking links predate the West workshop.
  if (/^#\d+$/.test(url.hash) || url.searchParams.has("order"))
    return "central";
  try {
    const saved = sessionStorage.getItem(regionKey);
    if (["central", "west"].includes(saved)) return saved;
  } catch {}
  try {
    return document.cookie.match(
      /(?:^|; )poleWorkshop=(central|west)(?:;|$)/,
    )?.[1];
  } catch {}
};
let region = location.protocol === "file:" ? "central" : sessionRegion();
const regionButtons = [...document.querySelectorAll("[data-region]")];
function badge() {
  for (const b of regionButtons)
    b.setAttribute("aria-pressed", b.dataset.region === region);
}
let remembered;
function remember(value) {
  if (remembered === value) return;
  remembered = value;
  region = value;
  badge();
  if (location.protocol === "file:") return;
  try {
    sessionStorage.setItem(regionKey, value);
  } catch {}
  try {
    document.cookie =
      "poleWorkshop=" +
      value +
      "; Path=/day/; SameSite=Lax" +
      (location.protocol === "https:" ? "; Secure" : "");
  } catch {}
}
for (const b of regionButtons) {
  b.onclick = () => {
    if (pending || b.dataset.region === region) return;
    location.assign(location.pathname + "?workshop=" + b.dataset.region);
  };
}
if (location.protocol === "file:")
  document.querySelector(".workshops").style.display = "none";
badge();
const stats = (entries) =>
  entries
    .map(
      ([key, value]) =>
        "<div><small>" + key + "</small><b>" + value + "</b></div>",
    )
    .join("");
const seconds = (n) => Math.max(0, Math.ceil(n / 1000)) + "s";
const clock = (at) => new Date(at).toLocaleTimeString();
let s,
  selected = 0,
  tracking =
    Number(location.hash.slice(1)) ||
    Number(new URLSearchParams(location.search).get("order")) ||
    0,
  pending = false,
  version = 0;
let focus = /^[0-8]$/.test(new URLSearchParams(location.search).get("station"))
    ? Number(new URLSearchParams(location.search).get("station"))
    : 2,
  toy = Number(new URLSearchParams(location.search).get("toy")),
  currentJob,
  followOwner = true;
function track(order, id = 0) {
  manual = false;
  tracking = order;
  toy = id;
  followOwner = true;
  $("job-message").textContent = "";
  $("tracking").textContent = "";
  if (location.protocol !== "file:")
    history.replaceState(
      null,
      "",
      location.pathname +
        "?workshop=" +
        region +
        "&order=" +
        order +
        (id ? "&toy=" + id : "") +
        "#" +
        order,
    );
  render();
}
function showJob() {
  $("welcome").hidden = !!tracking;
  $("ticket").hidden = !tracking;
  currentJob = tracking
    ? ticket($("ticket"), s, tracking, toy, (id) => track(tracking, id))
    : null;
  const j = currentJob;
  if (j) toy = j.id;
  s.trackedId = j?.id;
  const owner = j && !j.status ? s.elves[j.owner] : null;
  if (followOwner) selected = owner ? j.owner : 0;
  const btn = $("freeze-job");
  btn.hidden = !owner || !!owner.mode;
  btn.disabled = pending || s.cooldown > s.now;
  if (owner) btn.textContent = "Freeze " + owner.name + " for 13s";
  $("follow").textContent = j
    ? "Readings for toy #" + toy + " →"
    : "Inspect machine readings →";
}
$("freeze-job").onclick = () => {
  if (!pending && currentJob?.owner != null)
    request({ action: "freeze", elf: currentJob.owner }, true);
};
const tasks = [
  "The cutting head traces two bear panels on one sheet of fabric.",
  "The needle joins the two panels into a flat shell.",
  "The hopper blows fluff into the shell until the bear fills out.",
  "A tape roller seals the carton around the stuffed bear.",
  "The circular saw turns one log into three boards.",
  "The sliding saw cuts a chassis, cab, chimney and two wheels.",
  "The gripper lifts each piece into place and fits the wheels last.",
  "A press closes the carton around the assembled train.",
  "Both lines meet here. Paper and ribbon go on before the gift slides to the sleigh.",
];
// Preserve observed live points until the pipeline has saved the same second.
const observed = new Map();
let timeline = [];
function timelineForShift() {
  const start = s.now - 30000;
  for (const at of observed.keys())
    if (at < start || at > s.now) observed.delete(at);
  observed.set(s.now, {
    at: s.now,
    readings: s.f.machines.map((m) => ({
      temperature: m.temperature,
      queue: m.queue.length,
      speed: m.speed,
      power: m.power,
      produced: m.made,
      rejects: m.rejects,
    })),
  });
  const merged = new Map(observed);
  for (const frame of readings?.raw ?? [])
    if (frame.at >= start && frame.at <= s.now) merged.set(frame.at, frame);
  timeline = [...merged.values()].sort((a, b) => a.at - b.at);
}
const graph = $("trend"),
  cursor = $("cursor");
let pointer = null;
const units = { temperature: "°C", power: " kW", speed: "%" };
const format = (v, key) => Number(v.toFixed(2)) + (units[key] ?? "");
function trend(m, key) {
  const frames = timeline;
  const nowValue =
    key === "queue" ? m.queue.length : key === "produced" ? m.made : m[key];
  $("current").textContent = format(nowValue, key);
  $("trend-title").textContent = m.name;
  if (!frames.length) {
    graph.replaceChildren();
    cursor.disabled = true;
    $("reading").textContent = "Waiting for saved readings…";
    return;
  }
  cursor.disabled = false;
  const samples = frames.map((f) => ({ at: f.at, v: f.readings[focus][key] }));
  const end = s.now;
  const start = end - 30000;
  const values = [nowValue, ...samples.map((p) => p.v)];
  const min = Math.min(...values),
    max = Math.max(...values);
  const step = key === "temperature" || key === "power" ? 0.1 : 1;
  const pad = Math.max(step, (max - min) * 0.14);
  const low = Math.max(0, Math.floor((min - pad) / step) * step);
  const high = Math.ceil((max + pad) / step) * step;
  const x = (at) => 54 + 632 * Math.max(0, 1 - (end - at) / 30000);
  const y = (v) => 124 - ((v - low) / (high - low)) * 104;
  const past = samples.filter((p) => p.at >= start && p.at < end);
  const points = [...past, { at: end, v: nowValue }];
  const chosen =
    pointer === null
      ? samples[0]
      : samples.reduce((best, p) =>
          Math.abs(p.at - pointer) < Math.abs(best.at - pointer) ? p : best,
        );
  const age = Math.round((end - chosen.at) / 1000);
  $("reading").textContent =
    format(chosen.v, key) +
    " · " +
    (age ? age + "s ago" : "latest") +
    " · " +
    clock(chosen.at);
  cursor.max = samples.length - 1;
  cursor.value = samples.indexOf(chosen);
  cursor.setAttribute("aria-valuetext", $("reading").textContent);
  let svg = "";
  for (const v of [high, (low + high) / 2, low]) {
    svg +=
      '<path class="gridline" d="M54 ' +
      y(v) +
      'H686"/><text x="46" y="' +
      (y(v) + 4) +
      '" text-anchor="end">' +
      Number(v.toFixed(2)) +
      "</text>";
  }
  for (const sec of [30, 20, 10, 0])
    svg +=
      '<text x="' +
      x(end - sec * 1000) +
      '" y="147" text-anchor="middle">' +
      (sec ? "−" + sec + "s" : "Now") +
      "</text>";
  const d = points
    .map(
      (p, i) =>
        (!i || p.at - points[i - 1].at > 3100 ? "M" : "L") +
        x(p.at) +
        " " +
        y(p.v),
    )
    .join(" ");
  svg +=
    '<path class="trace" d="' +
    d +
    '"/><path class="probe" d="M' +
    x(chosen.at) +
    ' 15V125"/><circle cx="' +
    x(chosen.at) +
    '" cy="' +
    y(chosen.v) +
    '" r="5" fill="#ffda90"/><circle cx="686" cy="' +
    y(nowValue) +
    '" r="5" fill="#90efc8"/>';
  graph.innerHTML = svg;
  graph.setAttribute(
    "aria-label",
    m.name +
      " " +
      fields[key] +
      ". Now " +
      $("current").textContent +
      ". " +
      $("reading").textContent,
  );
}
function probe(ev) {
  if (!s || !timeline.length) return;
  const box = graph.getBoundingClientRect();
  const relative = (((ev.clientX - box.left) / box.width) * 720 - 54) / 632;
  pointer = s.now - 30000 * (1 - relative);
  trend(s.f.machines[focus], $("metric").value);
}
graph.onpointermove = probe;
graph.onpointerdown = probe;
graph.onpointerleave = () => {
  pointer = null;
  if (s) trend(s.f.machines[focus], $("metric").value);
};
cursor.oninput = () => {
  pointer = timeline[cursor.value]?.at ?? null;
  trend(s.f.machines[focus], $("metric").value);
};
for (const button of $("pace").querySelectorAll("button")) {
  button.onclick = () => {
    if (!s || pending) return;
    manual = true;
    $("metric").value = "speed";
    $("pace-note").textContent = "Applying speed…";
    request({ action: "speed", station: focus, speed: Number(button.value) });
  };
}

const fields = {
  queue: "Waiting kits",
  temperature: "Temperature (°C)",
  power: "Power (kW)",
  speed: "Speed (%)",
  produced: "Produced",
  rejects: "Rejected",
};
for (const [key, label] of Object.entries(fields))
  $("metric").add(new Option(label, key));
$("metric").value = "temperature";
$("metric").onchange = () => render();
let manual = new URLSearchParams(location.search).has("station"),
  readings;
// Dial scales follow the machine limits. Each trace spans the same 30s as the detailed chart.
const instruments = [
  ["temperature", "Heat", "#ffae79", 110],
  ["speed", "Speed", "#7de7ca", 150],
  ["power", "Power", "#ffdc87"],
  ["queue", "Waiting", "#8ad4fa"],
  ["produced", "Made", "#7de7ca"],
  ["rejects", "Rejected", "#fa9b9f"],
].map(([key, label, color, limit]) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = limit ? "dial" : "strip";
  button.style.setProperty("--tone", color);
  button.onclick = () => {
    $("metric").value = key;
    pointer = null;
    render();
    graph.closest("section").scrollIntoView({ block: "nearest" });
  };
  $("instruments").append(button);
  return { button, key, label, limit };
});
function meters(selectedKey) {
  for (const { button, key, label, limit } of instruments) {
    const points = timeline.map((frame) => [
      frame.at,
      frame.readings[focus][key],
    ]);
    const value = points.at(-1)[1];
    const text = format(value, key);
    let svg;
    if (limit) {
      const ratio = Math.max(0, Math.min(1, value / limit));
      const arc = "M10 52 A40 40 0 0 1 90 52";
      svg = `<svg aria-hidden="true" viewBox="0 0 100 60">
        <g fill="none" stroke-width="8" stroke-linecap="round">
        <path d="${arc}" stroke="#335553"/>
        <path d="${arc}" pathLength="100" stroke="currentColor" stroke-dasharray="${ratio * 100} 101"/></g>
        <path d="M21 52 L50 49 V55Z" fill="#fff4d6" transform="rotate(${180 * ratio} 50 52)"/>
        <circle cx="50" cy="52" r="4" fill="currentColor"/></svg>`;
    } else {
      const values = points.map((p) => p[1]);
      const low = Math.min(...values),
        span = Math.max(0.1, Math.max(...values) - low);
      const path = points
        .map(
          ([at, v], i) =>
            (i && at - points[i - 1][0] <= 3100 ? "L" : "M") +
            (97 - ((s.now - at) * 94) / 30000) +
            " " +
            (23 - ((v - low) * 19) / span),
        )
        .join(" ");
      svg = `<svg aria-hidden="true" viewBox="0 0 100 28" preserveAspectRatio="none">
        <path d="M2 23H98" stroke="#416361" stroke-dasharray="3 3"/>
        <path d="${path}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>
        <circle cx="97" cy="${23 - ((value - low) * 19) / span}" r="2.8" fill="currentColor"/></svg>`;
    }
    button.setAttribute("aria-pressed", key === selectedKey);
    button.title =
      fields[key] + (limit ? " · 0–" + limit : " · Last 30 seconds");
    button.innerHTML = `<span>${label}</span>${svg}<b>${text}</b>`;
  }
}
function inspect(i) {
  pointer = null;
  manual = i >= 0;
  if (manual) focus = i;
  $("pace-note").textContent = "";
  render();
}
$("scope").onclick = () => inspect(-1);
function row(parent, id, label, detail, active, pick) {
  let el = parent.querySelector('[data-key="' + id + '"]');
  if (!el) {
    el = document.createElement("button");
    el.type = "button";
    el.dataset.key = id;
    el.innerHTML = "<span></span><b></b>";
    el.onclick = pick;
    parent.append(el);
  }
  el.firstChild.textContent = label;
  el.lastChild.textContent = detail;
  el.setAttribute("aria-pressed", active);
  return el;
}
function panels() {
  const target = jobStation(s.f, currentJob);
  if (!manual && currentJob)
    focus = target < 0 ? (currentJob.line === "bear" ? 0 : 4) : target;
  $("scope").hidden = !manual || !currentJob;
  const list = $("active-jobs");
  const jobs = [...s.jobs, ...s.done.slice(0, Math.max(0, 4 - s.jobs.length))];
  const keep = new Set();
  for (const j of jobs) {
    const state =
      j.status ||
      (j.due > s.now
        ? "In " + seconds(j.due - s.now)
        : j.retry > s.now
          ? "Retry"
          : (s.elves[j.owner]?.name ?? "Ready"));
    const el = row(
      list,
      j.id,
      (j.line === "bear" ? "Bear" : "Train") + " #" + j.id,
      state,
      currentJob?.id === j.id,
      () => track(j.order, j.id),
    );
    el.style.order = keep.size;
    keep.add(el);
  }
  for (const b of [...list.children]) if (!keep.has(b)) b.remove();
  const key = $("metric").value;

  for (const [i, m] of s.f.machines.entries()) {
    const value =
      key === "queue" ? m.queue.length : key === "produced" ? m.made : m[key];
    row(
      $("stations"),
      i,
      m.name,
      m.jammed
        ? "Jam"
        : Number(value ?? 0).toFixed(
            key === "power" || key === "temperature" ? 1 : 0,
          ) + (units[key] || ""),
      i === focus,
      () => inspect(i),
    );
  }
  const m = s.f.machines[focus];
  const elf = s.elves[posts.indexOf(focus)];
  $("station-name").textContent = m.name;
  $("operation").textContent = tasks[focus];
  $("cycle").textContent =
    (elf?.hired && !elf.mode ? elf.name : "Auto") +
    " · " +
    m.status +
    " · " +
    m.queue.length +
    " waiting";
  $("pace-name").textContent = m.name + " speed";
  for (const btn of $("pace").querySelectorAll("button")) {
    btn.setAttribute(
      "aria-pressed",
      Number(btn.value) === (m.targetSpeed ?? 100),
    );
    btn.disabled = pending;
  }
  $("pace-actual").textContent =
    "Running at " +
    m.speed +
    "%" +
    (m.targetSpeed > m.speed ? " · auto slowdown" : "");
  timelineForShift();
  meters(key);
  trend(m, key);
  if (!readings) return;
  const stat = readings.rollups.filter((x) => x.resolution === "minute").at(-1)
    ?.machines[m.id]?.[key];
  $("rollup").textContent = stat
    ? "Latest minute · " +
      stat.count +
      " samples · min " +
      stat.min +
      " · max " +
      stat.max
    : "";
  $("pipeline").textContent =
    "Day 16 · " +
    readings.accepted +
    " accepted · " +
    readings.pending +
    " pending · " +
    readings.stored +
    " stored · checkpoint " +
    readings.checkpoint;
}
const draw = workshop(
  $("floor"),
  (i) => {
    followOwner = false;
    selected = i;
    $("elf").closest("details").open = true;
    $("elf").scrollIntoView({ block: "center" });
    render();
  },
  step,
  (i) => {
    inspect(i);
    if (matchMedia("(max-width: 1100px)").matches)
      $("monitor").scrollIntoView({ block: "nearest" });
  },
  $("detail"),
);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let last = 0;
function paint(data, t, still) {
  const cargo = draw(data, t, highlighted(), focus, still);
  const text =
    "Sleigh " +
    cargo.trip +
    " · " +
    cargo.loaded +
    "/12" +
    ({ departing: " · Taking off", arriving: " · Arriving", full: " · Full" }[
      cargo.phase
    ] || "");
  if ($("cargo").textContent !== text) $("cargo").textContent = text;
}
// Paint equipment immediately. Only confirmed snapshots can populate live counts.
const cacheKey = () => "north-pole/shift/v4/" + region;
try {
  const saved = JSON.parse(sessionStorage.getItem(cacheKey()));
  if (
    region &&
    saved?.data?.region === region &&
    Date.now() - saved.at < 120000
  ) {
    s = saved.data;
    readings = s.telemetry;
    $("status").textContent =
      "Last snapshot · " + clock(s.now) + " · Connecting…";
  }
} catch {}
if (!s) {
  draw(
    { f: factory(), delivered: 0, placeholder: true },
    performance.now(),
    -1,
    focus,
    true,
  );
}

function highlighted() {
  return followOwner
    ? currentJob?.status
      ? -1
      : (currentJob?.owner ?? -1)
    : selected;
}
function frame(t) {
  if (s && t - last > 45 && !reduced.matches) {
    paint(s, t, false);
    last = t;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
function state(e, i) {
  const j = s.jobs.find((x) => x.owner === i);
  return !e.hired
    ? "off shift"
    : e.mode
      ? { abduct: "missing", freeze: "frozen", break: "on break" }[e.mode] +
        " " +
        seconds(e.until - s.now)
      : j
        ? "order #" + j.order
        : "ready";
}
function render() {
  if (!s) return;
  showJob();
  panels();
  const now = s.now,
    e = s.elves[selected],
    j = s.jobs.find((x) => x.owner === selected);
  $("stats").innerHTML = stats([
    ["On shift", s.elves.filter((x) => x.hired).length + "/8"],
    ["Waiting", s.jobs.filter((j) => j.owner === null).length],
    ["In work", s.jobs.filter((j) => j.owner !== null).length],
    ["Delivered", s.delivered],
  ]);
  for (const [i, elf] of s.elves.entries()) {
    if (!$("elf").options[i]) $("elf").add(new Option(elf.name, i));
    $("elf").options[i].text = elf.name + " · " + state(elf, i);
  }
  $("elf").value = selected;
  $("worker").textContent =
    (j
      ? "Toy " +
        j.id +
        " · try " +
        j.attempt +
        " · lease " +
        seconds(j.expires - now) +
        " · "
      : e.hired
        ? "No claim · "
        : "Off shift · ") +
    e.count +
    " sent" +
    (e.beat ? " · heartbeat " + seconds(now - e.beat) + " ago" : "");
  $("lease").style.width =
    (j ? Math.max(0, ((j.expires - now) * 100) / j.lease) : 0) + "%";
  $("hire").dataset.act = e.hired ? "release" : "hire";
  $("hire").textContent = e.hired ? "Clock out" : "Hire elf";
  const r = s.rush;
  $("length").disabled = $("renew").disabled = !!r && !r.end;
  if (r && !r.end) {
    $("length").value = r.lease;
    $("renew").value = r.heartbeat;
  }
  $("rush").disabled = !!r && (!r.end || now - r.start < 90000);
  $("rush").textContent =
    r && !r.end
      ? "Rush active"
      : r && now - r.start < 90000
        ? "Ready in " + seconds(r.start + 90000 - now)
        : "Start rush";
  $("score").textContent =
    (r
      ? (r.end
          ? r.pass
            ? "Passed!"
            : "Missed target."
          : "In progress · " + seconds(now - r.start)) +
        " " +
        r.delivered +
        "/18 sent. "
      : "18 toys. One crash. One freeze. ") +
    "Next automatic rush in " +
    seconds(s.nextRush - now) +
    ".";
  $("checks").innerHTML = stats([
    ["Last delivery", r?.latest ? seconds(r.latest) : "—"],
    ["Recovery", r?.worst ? seconds(r.worst) : "—"],
    ["Duplicates", r?.duplicates ?? "—"],
    ["Staff cost", (r?.cost ?? 0) + "/360"],
  ]);
  $("log").innerHTML = s.events
    .map(
      (x) =>
        '<div class="row"><time>' + clock(x.at) + "</time>" + x.text + "</div>",
    )
    .join("");
  $("totals").textContent =
    s.recovered +
    " claims recovered · " +
    s.blocked +
    " stale claims blocked · " +
    s.late +
    " late · " +
    s.dead +
    " for review";
  const orders = new Map();
  for (const toy of [...s.jobs, ...s.done]) {
    if (!orders.has(toy.order)) orders.set(toy.order, []);
    orders.get(toy.order).push(toy);
  }
  const rows = [...orders].sort(
    (a, b) =>
      Number(b[0] === tracking) - Number(a[0] === tracking) || b[0] - a[0],
  );
  $("queue").innerHTML = rows
    .map(([id, list]) => {
      const text = list.map(
        (x) =>
          x.status ||
          (x.owner !== null
            ? s.elves[x.owner].name
            : x.due > now
              ? "in " + seconds(x.due - now)
              : x.retry > now
                ? "retry"
                : "queued"),
      );
      const counts = new Map();
      for (const v of text) counts.set(v, (counts.get(v) || 0) + 1);
      return (
        '<div class="row ' +
        (id === tracking ? "focus" : "") +
        '"><a href="#' +
        id +
        '">Order #' +
        id +
        "</a><span>" +
        [...counts].map(([k, v]) => v + " " + k).join(" · ") +
        "</span></div>"
      );
    })
    .join("");
  $("share").disabled = !tracking || !orders.has(tracking);
  if (tracking && !orders.has(tracking))
    $("tracking").textContent = "Order outside recent history.";
  if (reduced.matches) paint(s, performance.now(), true);
}
// Older Harper instances expose saved metrics on their own route.
let nextRead = 0,
  polling = false;
async function legacyRead() {
  if (Date.now() < nextRead) return;
  nextRead = Date.now() + 6100;
  try {
    const r = await fetch("/day/16/api/factory", {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: region ? { "X-Workshop": region } : {},
    });
    if (!r.ok) throw Error();
    readings = await r.json();
    panels();
  } catch {
    $("rollup").textContent = "Saved readings unavailable · retrying…";
  }
}
async function request(body, guided = false) {
  if (body && (!region || !s)) {
    $("status").textContent = "Waiting for the workshop to connect…";
    return;
  }
  if (!body && (pending || polling)) return;
  if (!body) polling = true;
  const id = ++version;
  if (body) pending = true;
  const feedback = $(
    body?.action === "speed"
      ? "pace-note"
      : guided
        ? "job-message"
        : body?.action === "order"
          ? "receipt"
          : "feedback",
  );
  try {
    const res = await fetch("/day/21/api/" + (body ? "command" : "state"), {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: {
        ...(region ? { "X-Workshop": region } : {}),
        ...(body
          ? {
              "Content-Type": "application/json",
              "X-Advent-Day": location.pathname.split("/")[2],
            }
          : {}),
      },
      ...(body
        ? {
            method: "POST",
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (!res.ok) {
      if (body && res.status < 500) {
        const err = await res.json();
        feedback.textContent =
          body.action === "speed" && !s?.fullCrew
            ? "Restart the local workshop to enable shared speed changes."
            : err.title || err.message || "Please try again.";
        return;
      }
      throw Error();
    }
    const data = await res.json();
    if (id !== version) return;
    const served = data.region ?? "central";
    if (!["central", "west"].includes(served) || (region && served !== region))
      throw Error("Wrong workshop");
    remember(served);
    s = data;
    if (s.telemetry) readings = s.telemetry;
    else void legacyRead();
    try {
      sessionStorage.setItem(
        cacheKey(),
        JSON.stringify({ at: Date.now(), data: s }),
      );
    } catch {}
    s.received = performance.now();
    $("status").textContent =
      "● " +
      (region === "west" ? "West" : "Central") +
      " workshop · " +
      clock(s.now);
    if (body) {
      if (s.order) {
        track(s.order);
        feedback.textContent = "";
        document
          .querySelector(".workbench")
          .scrollIntoView({ block: "nearest" });
      } else if (guided) {
        feedback.textContent = "";
      } else {
        feedback.textContent = s.events[0].text;
        if (body.action === "rush") track(s.rush.order);
      }
    }
    render();
  } catch {
    if (id !== version) return;
    $("status").textContent = s
      ? "Reconnecting · last update " + clock(s.now)
      : region
        ? (region === "west" ? "West" : "Central") + " workshop reconnecting…"
        : "Connecting · waiting for live data";
    if (body)
      feedback.textContent = "No confirmation. Check the log before retrying.";
  } finally {
    if (!body) polling = false;
    if (body) {
      pending = false;
      if (s) panels();
      if (s) showJob();
    }
  }
}
const form = $("order");
function compose() {
  const { line, count, delay } = form.elements;
  const one = form.querySelector('[name=count][value="1"]');
  one.disabled = line.value === "mix";
  if (one.disabled && one.checked) count.value = "2";
  const qty = Number(count.value),
    wait = Number(delay.value);
  const type = { mix: "toy", wood: "train", bear: "bear" }[line.value];
  $("submit-job").textContent =
    "Schedule " +
    qty +
    " " +
    type +
    (qty > 1 ? "s" : "") +
    (wait ? " in " + (wait >= 60 ? wait / 60 + "m" : wait + "s") : " now") +
    " →";
  return { action: "order", line: line.value, count: qty, delay: wait };
}
form.onchange = compose;
compose();
form.onsubmit = (e) => {
  e.preventDefault();
  if (!pending) request(compose());
};
$("elf").onchange = (e) => {
  followOwner = false;
  selected = +e.target.value;
  render();
};
for (const b of document.querySelectorAll("[data-act],#rush"))
  b.onclick = () => {
    if (!pending)
      request({
        action: b.dataset.act || "rush",
        elf: selected,
        lease: +$("length").value,
        heartbeat: +$("renew").value,
      });
  };
window.onhashchange = () => {
  if (/^#\d+$/.test(location.hash)) {
    track(+location.hash.slice(1));
    $("guide").scrollIntoView({ block: "nearest" });
    $("tracking").textContent = "";
    render();
  }
};
$("share").onclick = async () => {
  if (location.protocol === "file:") {
    $("tracking").textContent =
      "Tracking stays in this preview. Open the shared workshop to copy a public link.";
    return;
  }
  const link =
    location.origin +
    "/day/21/?workshop=" +
    region +
    "&toy=" +
    toy +
    "#" +
    tracking;
  try {
    await navigator.clipboard.writeText(link);
    $("tracking").textContent = "Link copied for order #" + tracking;
  } catch {
    $("tracking").textContent = link;
  }
};
if (s) {
  render();
  paint(s, performance.now(), true);
}
request().then(() => {
  if (tracking)
    document.querySelector(".workbench").scrollIntoView({ block: "nearest" });
});
setInterval(() => {
  if (!document.hidden) request();
}, 1800);
