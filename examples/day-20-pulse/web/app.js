import { states } from "./states.js";
const $ = (id) => document.getElementById(id);
const labels = { west: "US West", central: "US Central", local: "Local" };
const points = {
  west: [183, 342],
  central: [530, 260],
  local: [271, 555],
  ...Object.fromEntries(
    Object.entries(states)
      .filter(([, v]) => v.length === 3)
      .map(([k, [, x, y]]) => [k, [x, y]]),
  ),
};
const colors = {
  request: "#69bbff",
  relay: "#ff996c",
  response: "#62efc3",
  probe: "#bb9aff",
  mine: "#ffcd72",
  error: "#ff8c89",
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const number = (n) => Number(n.toFixed(1));
const sum = (values) => Object.values(values).reduce((a, b) => a + b, 0);
let stream,
  historyRows = [],
  paused = false,
  region,
  following = false,
  probing = false,
  first = true;
const titles = {};
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function link(url, label) {
  const a = el("a", label);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}
async function post(path, body) {
  const res = await fetch("/day/20/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok)
    throw Error(
      res.status === 429
        ? "Rate limit reached. Try again in a minute."
        : "Request failed. Please retry.",
    );
  return res.json();
}
function trace(from, to, color, delay = 0, bridge = false) {
  if (reduced.matches || document.hidden)
    return;
  const [x, y] = points[from],
    [a, b] = points[to];
  const probe = bridge || color === colors.probe;
  const lift = Math.min(92, Math.hypot(x - a, y - b) * 0.34 + 16);
  const cx = probe ? 330 : (x + a) / 2;
  const cy = probe ? 135 : Math.max(10, Math.min(y, b) - lift);
  const d =
    from === to
      ? "M" + x + " " + y + " c100 -140 175 90 0 0"
      : "M" + x + " " + y + " Q" + cx + " " + cy + " " + a + " " + b;
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  for (const [k, v] of Object.entries({
    d,
    stroke: color,
    fill: "none",
    "stroke-width": bridge ? 9 : 6,
    "stroke-linecap": "round",
    pathLength: 100,
    "stroke-dasharray": "9 110",
    "stroke-dashoffset": 10,
  }))
    path.setAttribute(k, v);
  $("traces").append(path);
  const animation = path.animate(
    [{ strokeDashoffset: "10" }, { strokeDashoffset: "-101" }],
    { duration: 840, delay, easing: "ease-in-out" },
  );
  animation.onfinish = () => path.remove();
}
function routeText(e) {
  const route = [locationName(e.state), labels[e.region]];
  if (e.peer) route.push(labels[e.peer]);
  return route.join(" → ");
}
function replay(e, delay = 0) {
  if (reduced.matches || document.hidden) return;
  const origin = states[e.state] && points[e.state];
  const reply = e.status >= 400 ? colors.error : e.mine ? colors.mine : colors.response;
  // Reserve an entire round trip so a burst never cuts a path in half.
  const legs = (origin ? 2 : 0) + (e.peer ? 2 : 0);
  if ($("traces").childElementCount + legs > 40) return;
  if (origin) {
    trace(e.state, e.region, e.mine ? colors.mine : colors.request, delay);
    delay += 790;
  } else {
    $(e.region)?.querySelector("circle")?.animate(
      [{ opacity: 0.25 }, { opacity: 1 }], { duration: 700, delay }
    );
  }
  if (e.peer) {
    trace(e.region, e.peer, colors.relay, delay, true);
    trace(e.peer, e.region, reply, delay + 790, true);
    delay += 1580;
  }
  if (origin) trace(e.region, e.state, reply, delay);
}
function locationName(code) {
  return states[code]?.[0] || "Unknown";
}
function svg(tag, attrs, text) {
  const item = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) item.setAttribute(k, v);
  if (text) item.textContent = text;
  return item;
}
let lastMap = "";
function drawOrigins(data) {
  const counts = data.origins || {};
  const viewer = data.viewerState;
  const recent = new Set(historyRows.map((e) => e.state));
  const mine = new Set(historyRows.filter((e) => e.mine).map((e) => e.state));
  const codes = [
    ...new Set([viewer, ...Object.keys(counts), ...recent]),
  ].filter((code) => states[code] && points[code]);
  const signature = JSON.stringify([viewer, counts, codes, [...mine]]);
  if (lastMap === signature) return;
  lastMap = signature;
  $("location").textContent = viewer
    ? "You · " + locationName(viewer) + " (approx.)"
    : region === "local"
      ? "Local connection"
      : "Your state is unavailable";
  $("originCounts").textContent =
    Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([code, n]) => locationName(code) + " ×" + n)
      .join("   ·   ") || "No active app tabs";
  const labels = [];
  $("origins").replaceChildren(
    ...codes.map((code) => {
      const [x, y] = points[code],
        own = viewer === code;
      const pin = svg("g", {
        transform: "translate(" + x + " " + y + ")",
        class: "pin" + (own || mine.has(code) ? " own" : ""),
      });
      pin.append(
        svg(
          "title",
          {},
          locationName(code) + " · " + (counts[code] || 0) + " active tabs",
        ),
        svg("circle", { r: 17 }),
        svg("circle", { r: 8 }),
      );
      if (
        !labels.some(([a, b]) => Math.abs(a - x) < 65 && Math.abs(b - y) < 45)
      ) {
        labels.push([x, y]);
        pin.append(svg("text", { y: -23 }, own ? "You · " + code : code));
      }
      return pin;
    }),
  );
}
function render() {
  if (paused) return;
  const rows = historyRows.filter(
    (e) => !$("filter").value || e.day === Number($("filter").value),
  );
  const latest = rows.find(e => e.peer);
  $("handoff").hidden = !latest;
  if (latest) {
    $("hopLabel").textContent = "D" + latest.day + " · " + latest.name;
    $("hopRoute").textContent = routeText(latest);
    $("hopReplay").hidden = reduced.matches;
    $("hopReplay").onclick = () => replay(latest);
  }
  $("events").replaceChildren(
    ...rows.map((e) => {
      const workshop = ["central","west"].includes(e.workshop) ? e.workshop : null;
      const row = el("div", null, "row" + (e.mine ? " mine" : ""));
      row.append(
        el("time", new Date(e.at).toLocaleTimeString("en-GB")),
        el("a", "D" + String(e.day).padStart(2, "0")),
        el("strong", (e.mine ? "You · " : "") + e.name + (workshop ? " · " + (workshop === "west" ? "West" : "Central") : "")),
        el("span", routeText(e), e.peer ? "route forwarded" : "route"),
        el("span", String(e.status), e.status < 400 ? "ok" : "bad"),
        el("span", e.ms + " ms"),
      );
      const replayButton = el("button", "↻", "replay");
      replayButton.title = "Replay " + e.name + " on map";
      replayButton.setAttribute("aria-label", replayButton.title);
      replayButton.onclick = () => {
        $("network").scrollIntoView({ block: "center" });
        replay(e);
      };
      replayButton.hidden = reduced.matches;
      row.prepend(replayButton);
      const a = row.querySelector("a");
      a.href = "/day/" + e.day + "/" + (workshop ? "?workshop=" + workshop : "");
      a.target = "_blank";
      a.rel = "noopener";
      a.title = titles[e.day] || "Open day";
      return row;
    }),
  );
  if (!rows.length)
    $("events").append(
      el("p", "No recent events. Open another day to see its requests here."),
    );
}
function configure(node) {
  region = node;
  const local = node === "local";
  $("mode").textContent = local
    ? "Local · 1 node"
    : "Serving · " + labels[node];
  if (local) $("local").setAttribute("visibility", "visible");
  else $("local")?.remove();
  if (local) {
    $("labTitle").textContent = "Local readback";
    $("intro").textContent =
      "Write a marker and read it back on this node. Cross-region testing needs Fabric.";
    $("send").firstChild.textContent = "Test local node ";
  } else {
    const peer = node === "west" ? "central" : "west";
    $("intro").textContent =
      "Write in " +
      labels[node] +
      " and check for the same marker in " +
      labels[peer] +
      ".";
    const host = peer === "west" ? "4hw-us-west4-a-1" : "1ir-us-central1-a-1";
    $("reverse").replaceChildren(
      link(
        "https://" + host + ".2026.devmaxx-advent.harperfabric.com/day/20/",
        "Open from " + labels[peer] + " ↗",
      ),
    );
  }
}
function update(data) {
  if (region !== data.region) configure(data.region);
  $("live").className = "online";
  $("live").textContent = "Live";
  $("follow").disabled = false;
  $("send").disabled = probing;
  following = data.following;
  $("follow").setAttribute("aria-pressed", String(following));
  $("follow").textContent = following
    ? "Highlighting mine"
    : "Highlight my activity";
  const list = region === "local" ? ["local"] : ["west", "central"];
  let count = 0,
    total = 0,
    sampled = 0;
  const checks=$("market-checks")
  const activeRegions=list.filter(key=>data.regions[key]?.checks)
  checks.hidden=!activeRegions.length
  checks.replaceChildren(link("/day/29/","D29 · Background checks ↗"),...activeRegions.map(key=>{
    const r=data.regions[key]
    return el("div",labels[key]+" · "+r.checks+" checks · "+number(r.checkMs/r.checks)+" ms avg · "+r.checkErrors+" errors")
  }))
  $("regions").replaceChildren(
    ...list.map((key) => {
      const r = data.regions[key] || { count: 0, total: 0, sampled: 0 };
      count += r.count;
      total += r.total;
      sampled += r.sampled;
      $(key).classList.toggle("on", key === region || r.count > 0 ||
        [...data.events, ...historyRows].some(e => e.peer === key && e.at >= data.now - 60000));
      const line = el("div", null, "regional");
      line.append(
        el("strong", labels[key]),
        el("span", r.count + " req"),
        el("span", r.count ? number(r.total / r.count) + " ms" : "—"),
      );
      return line;
    }),
  );
  $("count").textContent = (data.limited ? "≥" : "") + count;
  $("avg").textContent = count ? number(total / count) + " ms" : "—";
  const pages = Object.entries(data.presence).sort(
    (a, b) => sum(b[1]) - sum(a[1]),
  );
  $("active").textContent =
    pages.reduce((n, [, v]) => n + sum(v), 0) + (data.limited ? "+" : "");
  $("pages").replaceChildren(
    ...pages.map(([day, counts]) => {
      const row = el("div", null, "page");
      row.append(
        link(
          "/day/" + day + "/",
          "D" + day + " · " + (titles[day] || "Open app"),
        ),
        el(
          "span",
          Object.entries(counts)
            .map(([r, n]) => labels[r] + " ×" + n)
            .join(" / "),
        ),
      );
      return row;
    }),
  );
  if (!pages.length)
    $("pages").textContent = "Open an app in a new tab to get started.";
  const added = data.events.filter(
    (e) => !historyRows.some((old) => old.id === e.id),
  );
  if (!first && !paused)
    added
      .filter((e) => !$("filter").value || e.day === Number($("filter").value))
      .slice(0, 10)
      .forEach((e, i) => replay(e, i * 65));
  first = false;
  const previous = historyRows.length;
  historyRows = [...added, ...historyRows]
    .filter((e) => e.at >= data.now - 60000)
    .slice(0, 48);
  drawOrigins(data);
  if (added.length || previous !== historyRows.length) render();
  $("count").title = sampled + " requests omitted from the detailed feed";
}
function connect() {
  stream?.close();
  first = true;
  stream = new EventSource("/day/20/api/feed");
  stream.onmessage = (event) => update(JSON.parse(event.data));
  stream.onerror = () => {
    $("live").className = "";
    $("live").textContent = "Reconnecting";
    if (stream.readyState === EventSource.CLOSED) setTimeout(connect, 4000);
  };
}
$("follow").onclick = async () => {
  $("follow").disabled = true;
  try {
    await post("follow", { enabled: !following });
    historyRows = [];
    paused = false;
    $("pause").textContent = "Pause";
    render();
    connect();
  } catch (error) {
    $("follow").disabled = false;
    $("result").textContent = error.message;
  }
};
$("send").onclick = async () => {
  probing = true;
  $("send").disabled = true;
  $("result").textContent = "Writing and checking the marker…";
  try {
    const r = await post("probe", {});
    $("result").textContent = r.confirmed
      ? (r.peer === "local"
          ? "Local read confirmed"
          : labels[r.peer] + " confirmed") +
        " · " +
        r.id.slice(0, 8) +
        " · write " +
        r.writeMs +
        " ms · observed after " +
        r.observedMs +
        " ms"
      : "Write completed. The destination did not confirm the marker.";
    if (r.confirmed) trace(r.source, r.peer, colors.probe);
  } catch (error) {
    $("result").textContent = error.message;
  } finally {
    probing = false;
    $("send").disabled = false;
  }
};
$("pause").onclick = () => {
  paused = !paused;
  $("pause").textContent = paused ? "Resume" : "Pause";
  render();
};
$("filter").onchange = () => {
  paused = false;
  $("pause").textContent = "Pause";
  render();
};
fetch("/days.json")
  .then((r) => r.json())
  .then((days) => {
    const direct = (document.documentElement.dataset.directDays || "").split(",").map(Number);
    for (const day of days.filter(
      (d) => (d.status === "published" || direct.includes(d.day)) && d.day !== 20,
    )) {
      titles[day.day] = day.title;
      $("filter").add(new Option("D" + day.day + " · " + day.title, day.day));
    }
  })
  .catch(() => {});
window.addEventListener("pagehide", () => stream?.close());
window.addEventListener("pageshow", connect);
