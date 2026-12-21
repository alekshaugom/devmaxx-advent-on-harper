import { MACHINES, factory, restoreFactory, step, readings } from "./model.js";
import { workshop } from "./isometric.js?v=dials1";
import { scene } from "./scene.js";
import { floorControls } from "./floor-controls.js";
const $ = (id) => document.getElementById(id);
const descriptions = [
  "Fabric rolls become the pieces for one bear.",
  "Cut pieces become an empty bear, ready for fluff.",
  "A measured puff of stuffing brings each bear to life.",
  "A finished bear gets its own box. Both lines share the wrapper.",
  "Logs become lumber for one wooden toy kit.",
  "Lumber becomes wheels, blocks and toy components.",
  "Components become a little wooden train.",
  "Each wooden train is boxed and sent to the shared wrapper.",
  "Two lines, one wrapper. This is where every present comes together.",
];
const STORAGE = "advent-workshop-v1";
let saved;
try {
  saved = JSON.parse(sessionStorage.getItem(STORAGE) || "null");
} catch {}
let f = restoreFactory(saved?.f),
  key = saved?.key || null,
  seq = saved?.seq || 0,
  buffer = saved?.buffer || [],
  lost = saved?.lost || 0,
  wire = saved?.wire ?? true,
  selected = 0,
  state = null,
  sending = false,
  polling = false,
  started = !!key,
  receiptMs = 0,
  error = "",
  lastEvents = "",
  expired = false;
if (!key) f.running = false;
let syncFloor = () => {};
function persist() {
  try {
    sessionStorage.setItem(
      STORAGE,
      JSON.stringify({ f, key, seq, buffer, lost, wire }),
    );
  } catch {
    showError(
      "Tab storage is unavailable. Unsent readings will not survive a reload.",
    );
  }
}
function showError(message) {
  error = message;
  $("connection-error").hidden = !message;
  $("connection-error").textContent = message;
}
async function api(path, body) {
  const response = await fetch(`/day/16/api/${path}`, {
    cache: "no-store",
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { "X-Workshop-Key": key } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 410) {
      expired = true;
      render();
    }
    throw new Error(
      data.title || data.message || `Harper returned ${response.status}.`,
    );
  }
  return data;
}
function select(i) {
  selected = i;
  document
    .querySelectorAll("#machine-tabs button")
    .forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
  $("machine-title").textContent = MACHINES[i].name;
  $("monitor-title").textContent = MACHINES[i].name + " · live readings";
  $("machine-desc").textContent = descriptions[i];
  $("machine-number").textContent =
    `STATION ${String(i + 1).padStart(2, "0")} · ${i < 4 ? "BEAR WORKS" : i < 8 ? "WOODEN TOYS" : "DISPATCH"}`;
  controls();
  monitor();
}
MACHINES.forEach((m, i) => {
  const b = document.createElement("button");
  b.textContent = `${String(i + 1).padStart(2, "0")} ${m.short}`;
  b.setAttribute("aria-label", `Select ${m.name}`);
  b.onclick = () => select(i);
  $("machine-tabs").append(b);
});
function controls() {
  syncFloor(selected);
  const m = f.machines[selected];
  $("speed").value = m.speed;
  $("speed-value").textContent = m.speed + "%";
  $("cooling").textContent = m.cooling ? "❄ Cooling on" : "❄ Cooling off";
  $("cooling").setAttribute("aria-pressed", String(m.cooling));
  $("coolers").textContent =
    `${f.machines.filter((m) => m.cooling).length} / 3 stations`;
  $("pause-machine").textContent = m.paused
    ? "Resume machine"
    : "Pause machine";
  $("repair").disabled = !m.jammed || !!m.repair;
  $("jam").disabled = m.jammed || !!m.repair;
  $("priority").value = f.priority;
}
$("speed").oninput = () => {
  f.machines[selected].speed = Number($("speed").value);
  controls();
  persist();
};
$("cooling").onclick = () => {
  const m = f.machines[selected];
  if (!m.cooling && f.machines.filter((m) => m.cooling).length >= 3) {
    showError(
      "All three cooling connections are in use. Turn one off before cooling another machine.",
    );
    return;
  }
  m.cooling = !m.cooling;
  controls();
  persist();
};
$("pause-machine").onclick = () => {
  f.machines[selected].paused = !f.machines[selected].paused;
  controls();
};
$("jam").onclick = () => {
  f.machines[selected].jammed = true;
  controls();
};
$("repair").onclick = () => {
  f.machines[selected].repair = 5;
  controls();
};
$("priority").onchange = () => {
  f.priority = $("priority").value;
};
$("pause-factory").onclick = () => {
  f.running = !f.running;
  controls();
  persist();
};
$("bottleneck").onclick = () => {
  f.machines[0].speed = 200;
  f.machines[1].speed = 70;
  select(1);
  $("workshop").scrollIntoView({ behavior: "smooth" });
};
$("start").onclick = async () => {
  if (sending) {
    showError(
      "Finishing the current telemetry batch. Try New shift again in a moment.",
    );
    return;
  }
  $("start").disabled = true;
  try {
    const fresh = await api("start", {});
    key = fresh.key;
    expired = false;
    state = fresh;
    const settings = !started
      ? f.machines.map((m) => ({
          speed: m.speed,
          cooling: m.cooling,
          paused: m.paused,
        }))
      : null;
    f = factory();
    if (settings) f.machines.forEach((m, i) => Object.assign(m, settings[i]));
    seq = 0;
    buffer = [];
    lost = 0;
    wire = true;
    started = true;
    showError("");
    persist();
    select(0);
    render();
  } catch (e) {
    showError(e.message);
  } finally {
    $("start").disabled = false;
  }
};
// An expired server session must never look like a healthy, empty dashboard.
// Reconnecting starts a fresh metric history while retaining factory progress.
$("reconnect-readings").onclick = async () => {
  if (sending || polling) {
    showError("Finishing a telemetry request. Reconnect again in a moment.");
    return;
  }
  $("reconnect-readings").disabled = true;
  $("reconnect-readings").textContent = "Reconnecting…";
  try {
    const fresh = await api("start", {});
    key = fresh.key;
    state = fresh;
    expired = false;
    seq = 0;
    buffer = [];
    lost = 0;
    wire = true;
    started = true;
    showError("");
    // Seed the new history immediately, including when the factory is paused.
    buffer.push({ seq: ++seq, at: Date.now(), readings: readings(f) });
    persist();
    render();
    await send();
    await poll();
  } catch (e) {
    showError(e.message);
  } finally {
    $("reconnect-readings").disabled = false;
    $("reconnect-readings").textContent = "Reconnect live readings";
  }
};
$("wire").onclick = () => {
  wire = !wire;
  persist();
  render();
};
async function command(action, value) {
  if (!key) {
    showError("Start a shift to use the real Harper pipeline.");
    return;
  }
  try {
    state = await api("control", { action, value });
    showError("");
    render();
  } catch (e) {
    showError(e.message);
  }
}
$("processing").onclick = () => command("pause", !state?.paused);
$("crash").onclick = () => command("crash");
$("capacity").onchange = () => command("capacity", Number($("capacity").value));
$("metric").onchange = monitor;
$("resolution").onchange = monitor;
$("toy-labels").oninput = () => {
  const count = 10 ** Number($("toy-labels").value),
    series = 54 * count,
    bytes = series * 3000;
  $("cardinality").textContent =
    `${series.toLocaleString()} series · ${(bytes / (bytes >= 1e9 ? 1e9 : bytes >= 1e6 ? 1e6 : 1e3)).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${bytes >= 1e9 ? "GB" : bytes >= 1e6 ? "MB" : "KB"} modeled index${count > 1 ? ` · ${count.toLocaleString()} toy IDs` : ""}`;
};
async function send() {
  if (!key || expired || !wire || !buffer.length || sending) return;
  sending = true;
  const frames = buffer.slice(0, 6);
  try {
    await api("ingest", { frames });
    const ids = new Set(frames.map((f) => f.seq));
    buffer = buffer.filter((f) => !ids.has(f.seq));
    persist();
    if (error && !error.includes("cooling")) showError("");
  } catch (e) {
    showError(e.message + " Unacknowledged frames stay in your browser.");
  } finally {
    sending = false;
  }
}
async function poll() {
  if (!key || expired || polling) return;
  polling = true;
  const before = performance.now(),
    requestKey = key;
  try {
    const fresh = await api("state");
    if (key !== requestKey) return;
    state = fresh;
    receiptMs = Math.round(performance.now() - before);
    render();
  } catch (e) {
    showError(e.message);
  } finally {
    polling = false;
  }
}
function render() {
  $("start").textContent = started ? "New shift ↗" : "Start the shift ↗";
  $("pause-factory").hidden = !started;
  $("pause-factory").textContent = f.running
    ? "Pause factory"
    : "Resume factory";
  $("shift-dot").classList.toggle(
    "on",
    started && f.running && !document.hidden,
  );
  $("shift-state").textContent = !started
    ? "THE ELVES ARE READY"
    : document.hidden
      ? "TAB IN BACKGROUND"
      : f.running
        ? "SHIFT IN PROGRESS"
        : "FACTORY PAUSED";
  $("elapsed").textContent =
    `${String(Math.floor(f.seconds / 60)).padStart(2, "0")}:${String(Math.floor(f.seconds % 60)).padStart(2, "0")}`;
  $("bear-order").textContent = `${f.gifts.bear} / 60 bears`;
  $("wood-order").textContent = `${f.gifts.wood} / 40 toys`;
  const done = f.gifts.bear >= 60 && f.gifts.wood >= 40;
  $("bear-order").classList.toggle("complete", f.gifts.bear >= 60);
  $("wood-order").classList.toggle("complete", f.gifts.wood >= 40);
  const jam = f.machines.find((m) => m.jammed),
    hot = f.machines.find((m) => m.temperature > 78),
    queue = f.machines.find((m) => m.queue.length > 18);
  $("floor-alert").textContent = done
    ? "Santa’s order is ready! Keep experimenting, or start a fresh shift."
    : jam
      ? `${jam.name} is jammed. Select it to clear & repair.`
      : hot
        ? `${hot.name} is overheating. Add cooling or ease off the speed.`
        : queue
          ? `${queue.name}: ${queue.queue.length}/24 kits waiting. Slow its upstream machine or help this station catch up.`
          : started
            ? "Drag a dial or tap − / + on a machine. Pause the next station to see its input pile up."
            : "Start a shift, then select a machine. Each workpiece represents one toy kit.";
  $("energy").textContent = f.energy.toFixed(2) + " kWh · simulated";
  $("machine-status").textContent = f.machines[selected].status;
  $("machine-status").classList.toggle(
    "warn",
    ["Jammed", "Overheating", "Blocked"].includes(f.machines[selected].status),
  );
  $("collected").textContent = seq;
  $("buffered").textContent = `${buffer.length} / 120`;
  $("wire-status").textContent = wire
    ? "Wire connected"
    : "Wire cut · buffering";
  $("wire-stage").classList.toggle("disconnected", !wire);
  $("wire").textContent = wire
    ? "Cut telemetry wire"
    : "Reconnect telemetry wire";
  $("wire").setAttribute("aria-pressed", String(!wire));
  $("lost").textContent = lost;
  if (state) {
    $("pending").textContent = state.pending;
    $("stored").textContent = state.stored;
    $("accepted").textContent = state.accepted;
    $("lag").textContent = Math.round(state.oldestSeconds) + "s";
    $("replays").textContent = state.replayed;
    $("accounting").textContent = state.accounted
      ? "All accounted for"
      : "Mismatch";
    $("processor").textContent = state.capacity + " / sec";
    $("processor-status").textContent = state.paused
      ? "Processing paused"
      : state.restartAt > Date.now()
        ? "Restarting…"
        : state.crashNext
          ? "Interruption armed"
          : "Background worker";
    $("processing").textContent = state.paused
      ? "Resume processing"
      : "Pause processing";
    $("processing").setAttribute("aria-pressed", String(state.paused));
    $("capacity").value = state.capacity;
    const events = JSON.stringify(state.events);
    if (events !== lastEvents) {
      lastEvents = events;
      $("events").replaceChildren();
      for (const e of state.events) {
        const p = document.createElement("div"),
          time = document.createElement("time");
        time.textContent = new Date(e.at).toLocaleTimeString();
        p.append(time, document.createTextNode(e.message));
        $("events").append(p);
      }
      if (!state.events.length)
        $("events").textContent =
          "Ingestion and processing are running independently. Try a failure above.";
    }
  }
  for (const id of ["wire", "processing", "crash", "capacity"])
    $(id).disabled = !started;
  controls();
  monitor();
}
function monitor() {
  const machine = MACHINES[selected].id,
    raw = state?.raw || [],
    latest = raw.at(-1),
    r = latest?.readings.find((r) => r.id === machine);
  const age = latest ? Math.max(0, (Date.now() - latest.at) / 1000) : 0;
  $("reconnect-readings").hidden = !expired;
  $("telemetry-notice").hidden = !expired;
  $("freshness").textContent = expired
    ? "Session expired · reconnect below"
    : latest
      ? `${age < 5 ? "Live" : "Stale"} · ${Math.floor(age)}s old`
      : "Waiting for readings";
  $("freshness").classList.toggle("warn", !!latest && age >= 5);
  $("temperature").textContent = r ? r.temperature.toFixed(1) : "—";
  $("queue").textContent = r ? r.queue : "—";
  $("rejects").textContent = r ? r.rejects : "—";
  const earlier = raw.find((p) => latest && p.at >= latest.at - 30000),
    er = earlier?.readings.find((r) => r.id === machine),
    duration = latest && earlier ? (latest.at - earlier.at) / 1000 : 0;
  $("output").textContent =
    r && er && duration > 0
      ? Math.max(0, ((r.produced - er.produced) * 60) / duration).toFixed(0)
      : "—";
  const metric = $("metric").value,
    res = $("resolution").value;
  const rows =
    res === "raw"
      ? raw.map((p) => ({
          at: p.at,
          value: p.readings.find((r) => r.id === machine)[metric],
        }))
      : (state?.rollups || [])
          .filter((p) => p.resolution === res && p.machines[machine])
          .map((p) => ({
            at: p.at,
            value:
              p.machines[machine][metric].sum /
              p.machines[machine][metric].count,
          }));
  chart(rows, metric, res);
  $("chart-note").textContent = state
    ? `${rows.length} ${res === "raw" ? "raw frames" : res + " buckets"} plotted · ${receiptMs} ms last snapshot request · collection time on x-axis${age >= 5 ? " · latest reading is stale" : ""}.`
    : "Chart readings appear only after Harper has saved and processed them.";
  const bucket = (state?.rollups || [])
      .filter((p) => p.resolution === "minute" && p.machines[machine])
      .at(-1),
    a = bucket?.machines[machine].temperature;
  $("rollup-proof").textContent = a
    ? `${MACHINES[selected].short} · ${new Date(bucket.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}\nSum ${a.sum.toFixed(2)} ÷ count ${a.count} = ${(a.sum / a.count).toFixed(2)} °C\nMin ${a.min.toFixed(2)} · max ${a.max.toFixed(2)} °C`
    : "Start the workshop to inspect an actual temperature rollup.";
}
function chart(rows, metric, res) {
  const svg = $("chart"),
    ns = "http://www.w3.org/2000/svg";
  svg.replaceChildren();
  function el(tag, attrs, text) {
    const n = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text) n.textContent = text;
    svg.append(n);
    return n;
  }
  const max = metric === "temperature" ? 110 : metric === "queue" ? 24 : 10;
  for (let i = 0; i < 4; i++) {
    const y = 18 + i * 34;
    el("line", {
      x1: 36,
      y1: y,
      x2: 585,
      y2: y,
      stroke: "#594965",
      "stroke-opacity": 0.45,
    });
    el(
      "text",
      { x: 29, y: y + 3, "text-anchor": "end" },
      String(Math.round(max * (1 - i / 3))),
    );
  }
  if (!rows.length) {
    el(
      "text",
      { x: 310, y: 75, "text-anchor": "middle" },
      "Waiting for processed telemetry…",
    );
    return;
  }
  const minTime = rows[0].at,
    maxTime = rows.at(-1).at,
    span = Math.max(1000, maxTime - minTime);
  let d = "";
  rows.forEach((p, i) => {
    const x = 38 + ((p.at - minTime) / span) * 542,
      y = 120 - (Math.min(max, p.value) / max) * 102;
    const gap =
      i > 0 &&
      p.at - rows[i - 1].at >
        (res === "raw" ? 3000 : res === "minute" ? 61000 : 3601000);
    d += `${i === 0 || gap ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)} `;
  });
  el("path", { d, fill: "none", stroke: "#8ce7bf", "stroke-width": 2.3 });
  if (rows.length === 1)
    el("circle", {
      cx: 38,
      cy: 120 - (rows[0].value / max) * 102,
      r: 3,
      fill: "#8ce7bf",
    });
  el("text", { x: 38, y: 143 }, new Date(minTime).toLocaleTimeString());
  el(
    "text",
    { x: 580, y: 143, "text-anchor": "end" },
    new Date(maxTime).toLocaleTimeString(),
  );
}
syncFloor = floorControls(
  $("floor-controls"),
  () => f,
  select,
  () => {
    controls();
    persist();
  },
  showError,
);
const draw = scene($("factory"), select);
const isoCanvas = $("iso-factory");
const drawIso = workshop(isoCanvas, null, null, select);
$("view-toggle").onclick = () => {
  const iso = isoCanvas.parentElement.classList.toggle("iso");
  isoCanvas.hidden = !iso;
  $("factory").hidden = iso;
  $("view-toggle").textContent = iso ? "Switch to 2D" : "Switch to 3D";
};
let previous = performance.now(),
  lastRender = 0;
function animate(now) {
  const dt = Math.min(0.1, (now - previous) / 1000);
  previous = now;
  if (!document.hidden) step(f, dt);
  if (isoCanvas.hidden) draw(f, selected, f.seconds);
  else
    drawIso(
      { f, delivered: f.gifts.bear + f.gifts.wood },
      now,
      -1,
      selected,
      true,
    );
  if (now - lastRender > 500) {
    render();
    lastRender = now;
  }
  requestAnimationFrame(animate);
}
setInterval(() => {
  if (!started || expired || document.hidden) return;
  if (seq >= 1800) {
    f.running = false;
    showError(
      "Shift sampling budget reached. Inspect your results or start a new shift.",
    );
    return;
  }
  const frame = { seq: ++seq, at: Date.now(), readings: readings(f) };
  if (buffer.length >= 120) lost++;
  else buffer.push(frame);
  persist();
}, 1000);
setInterval(() => {
  void send();
  void poll();
}, 2000);
document.addEventListener("visibilitychange", () => {
  previous = performance.now();
  persist();
});
window.addEventListener("pagehide", persist);
select(0);
render();
if (key) void poll();
requestAnimationFrame(animate);
