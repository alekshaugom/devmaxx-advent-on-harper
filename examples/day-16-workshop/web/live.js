import { ticket, jobStation } from "./job.js?v=aisles3";
const params = new URLSearchParams(location.search);
const order = Number(params.get("order"));
let toy = Number(params.get("toy")),
  following = !!order;
import { workshop } from "./isometric.js?v=aisles3";
import { MACHINES, step } from "./model.js";
const $ = (id) => document.getElementById(id);
const draw = workshop(
  $("monitor"),
  null,
  step,
  (i) => {
    following = false;
    $("station").value = i;
    render();
  },
  $("live-detail"),
);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let lastFrame = 0;
function animate(now) {
  if (s && !document.hidden && !reduced.matches && now - lastFrame >= 40) {
    draw(s, now, -1, +$("station").value);
    lastFrame = now;
  }
  requestAnimationFrame(animate);
}
const fields = {
  queue: "Waiting kits",
  temperature: "Temperature (°C)",
  power: "Power (kW)",
  speed: "Speed (%)",
  produced: "Produced",
  rejects: "Rejected",
};
MACHINES.forEach((m, i) => $("station").add(new Option(m.name, i)));
for (const [id, label] of Object.entries(fields))
  $("metric").add(new Option(label, id));
$("station").value = MACHINES[params.get("station")]
  ? params.get("station")
  : 2;
$("resume-job").onclick = () => {
  following = true;
  render();
};
let s,
  loading = false;
function render() {
  if (!s) return;
  if (order && s.jobs) {
    $("live-job").hidden = false;
    const j = ticket($("live-ticket"), s, order, toy, (id) => {
      toy = id;
      following = true;
      render();
    });
    if (!j) {
      $("job-caption").hidden = true;
      $("resume-job").hidden = true;
    }
    if (j) {
      toy = j.id;
      s.trackedId = toy;
      const target = jobStation(s.f, j);
      if (following)
        $("station").value = target >= 0 ? target : j.line === "bear" ? 0 : 4;
      $("resume-job").hidden = following;
      $("job-caption").hidden = false;
      $("job-caption").textContent =
        "Toy #" +
        toy +
        " · " +
        (j.status === "sent"
          ? "Delivered"
          : target < 0
            ? "Waiting to start"
            : MACHINES[target].name) +
        " · " +
        (following ? "Following" : "Manual inspection");
      for (const a of document.querySelectorAll('a[href^="/day/21/"]')) {
        a.href = "/day/21/?toy=" + toy + "#" + order;
        if (a.closest(".bar")) a.textContent = "Back to order #" + order + " →";
      }
    }
  }
  const i = +$("station").value,
    m = s.f.machines[i],
    key = $("metric").value;
  if (reduced.matches) draw(s, performance.now(), -1, i, true);
  $("stats").innerHTML = [
    ["Accepted", s.accepted],
    ["Pending", s.pending],
    ["Stored", s.stored],
    ["Checkpoint", s.checkpoint],
  ]
    .map(([k, v]) => "<div><small>" + k + "</small><b>" + v + "</b></div>")
    .join("");
  $("machine").textContent =
    m.status +
    " · " +
    m.queue.length +
    " in queue · " +
    m.made +
    " produced" +
    (m.work ? " · toy " + m.work.id : "");
  const values = s.raw.map((frame) => frame.readings[i][key]);
  const max = Math.max(1, ...values);
  $("spark").innerHTML = values
    .map(
      (v) =>
        '<i title="' + v + '" style="height:' + (v / max) * 100 + '%"></i>',
    )
    .join("");
  $("reading").textContent = values.length
    ? "Last saved · " +
      values.at(-1) +
      "  /  Peak · " +
      max +
      "  /  " +
      values.length +
      " samples"
    : "Waiting for first checkpoint…";
  const stat = s.rollups.filter((x) => x.resolution === "minute").at(-1)
    ?.machines[m.id]?.[key];
  $("rollup").textContent = stat
    ? "Latest minute · " +
      stat.count +
      " samples · min " +
      stat.min +
      " · max " +
      stat.max +
      (["produced", "rejects"].includes(key)
        ? ""
        : " · mean " + (stat.sum / stat.count).toFixed(2))
    : "";
}
$("metric").onchange = render;
$("station").onchange = () => {
  following = false;
  render();
};
// Older running workshops expose crew only on the operations endpoint.
// Keep telemetry independent of that optional request.
let crew,
  nextCrewRead = 0;
async function refreshCrew(now) {
  nextCrewRead = now + 6000;
  try {
    const res = await fetch("/day/21/api/state", {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return;
    const { elves, jobs } = await res.json();
    crew = { elves, assignments: jobs.filter((j) => j.owner !== null) };
    if (s && !s.elves) {
      Object.assign(s, crew);
      if (reduced.matches) render();
    }
  } catch {
    crew = undefined;
  }
}
async function load() {
  if (loading || document.hidden) return;
  loading = true;
  try {
    const res = await fetch("/day/16/api/factory", {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw Error();
    s = await res.json();
    if (order) {
      try {
        const state = await fetch("/day/21/api/state", {
          cache: "no-store",
          signal: AbortSignal.timeout(3500),
        });
        if (!state.ok) throw Error();
        const { jobs, done, elves, f, now, delivered } = await state.json();
        Object.assign(s, { jobs, done, elves, f, now, delivered });
      } catch {
        $("job-caption").hidden = false;
        $("job-caption").textContent = "Reconnecting to the scheduler…";
        $("live-job").hidden = true;
      }
    } else if (!s.elves) {
      if (s.now >= nextCrewRead) void refreshCrew(s.now);
      Object.assign(s, crew);
    }
    $("status").textContent =
      "● Shared floor · " +
      new Date(s.now).toLocaleTimeString() +
      " · " +
      s.delivered +
      " delivered";
    render();
  } catch {
    $("status").textContent = "Reconnecting · last snapshot";
  } finally {
    loading = false;
  }
}
load();
setInterval(load, order ? 2300 : 1500);
requestAnimationFrame(animate);
