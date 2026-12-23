const $ = (id) => document.getElementById(id);
const list = $("list"),
  detail = $("detail"),
  notice = $("notice");
const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const stamp = (time) =>
  new Date(time).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const money = (n) => (n / 100).toFixed(2) + " SB";
const category = (p) =>
  p.cancelled ? "refund" : p.stage === 4 ? "past" : "active";
const status = (p) =>
  p.cancelled
    ? "Fully refunded"
    : p.events[p.stage]?.name || "Awaiting dispatch";
let parcels = [],
  view = "all",
  selected = location.hash.startsWith("#SC-") ? location.hash.slice(1) : "",
  last = "",
  replay = null;
function render() {
  const query = $("search").value.toLowerCase().trim();
  const matches = parcels.filter((p) =>
    [
      p.number,
      p.route,
      ...p.contents.map((c) => c.name),
      stamp(p.events[0].time),
      stamp(p.events[4].time),
    ]
      .join(" ")
      .toLowerCase()
      .includes(query),
  );
  for (const button of document.querySelectorAll("[data-view]")) {
    const key = button.dataset.view;
    button.setAttribute("aria-pressed", key === view);
    button.querySelector("span").textContent = matches.filter(
      (p) => key === "all" || category(p) === key,
    ).length;
  }
  const rows = matches
    .filter((p) => view === "all" || category(p) === view)
    .sort(
      (a, b) =>
        Number(category(b) === "active") - Number(category(a) === "active") ||
        b.events[0].time - a.events[0].time,
    );
  const current = rows.find((p) => p.number === selected) || rows[0];
  selected = current?.number || "";
  const focus = document.activeElement?.dataset?.parcel;
  list.innerHTML =
    rows
      .map(
        (p) =>
          `<button class="entry" aria-pressed="${p === current}" data-parcel="${esc(p.number)}"><span class="city">${esc(p.route)}</span><span class="pill ${category(p)}">${esc(status(p))}</span><span class="gifts">${esc(p.contents.map((l) => l.name).join(", "))}</span><span class="meta">${esc(p.number)} · ${stamp(p.events[category(p) === "past" ? 4 : 0].time)}</span></button>`,
      )
      .join("") ||
    (parcels.length
      ? '<div class="empty">No matching deliveries. <button id="reset">Show all</button></div>'
      : '<div class="empty"><h3>No shipments yet</h3>Orders from the department store will appear here.<br><a href="/day/23/">Shop at Santa &amp; Co. →</a></div>');
  if (focus)
    Array.from(list.children)
      .find((b) => b.dataset.parcel === focus)
      ?.focus({ preventScroll: true });
  detail.hidden = !current;
  if (!current) {
    detail.replaceChildren();
    return;
  }
  showDetail(current);
}
function showDetail(p) {
  const playing = replay?.number === p.number;
  const step = playing ? replay.step : p.stage;
  const refunded = p.contents.reduce(
    (sum, l) => sum + (l.returned ? l.price : 0),
    0,
  );
  detail.innerHTML = `<small>${esc(p.number)}</small><h2>North Pole → ${esc(p.route)}</h2>
 <p class="arrival">${p.cancelled ? "Fully refunded" : playing ? "Route replay · " + esc(p.events[step].name) : (p.stage === 4 ? "Delivered " : "Expected ") + stamp(p.events[4].time)}</p>
 ${p.cancelled ? "" : `<ol>${p.events.map((e, i) => `<li class="${i <= step ? "done" : ""} ${i === step ? "now" : ""}"><span>${esc(e.name)}</span><time>${new Date(e.time).toLocaleTimeString("en-US")}${i > p.stage ? " · est." : ""}</time></li>`).join("")}</ol>`}
 <div class="receipt"><small>CONTENTS · ${p.wrap ? "GIFT WRAPPED" : "STANDARD PACKING"}</small>
 ${p.contents.map((c) => `<p><span>${esc(c.name)}${c.returned ? " · refunded" : ""}</span><b>${money(c.price)}</b></p>`).join("")}
 ${refunded ? `<p>Refunded <b>−${money(refunded)}</b></p>` : ""}<p>Total paid <b>${money(p.total - refunded)}</b></p></div>
 <div class="options">${category(p) === "past" ? `<button id="play">${playing ? "Stop replay" : "Replay route · 8s"}</button>` : ""}<a href="/day/15/#sack">Purchases and refunds ↗</a></div>`;
}
function choose(key) {
  replay = null;
  view = key;
  render();
}
document.querySelector(".views").onclick = (e) => {
  const b = e.target.closest("[data-view]");
  if (b) choose(b.dataset.view);
};
$("search").oninput = () => choose(view);
list.onclick = (e) => {
  if (e.target.id === "reset") {
    $("search").value = "";
    choose("all");
    return;
  }
  const b = e.target.closest("[data-parcel]");
  if (!b) return;
  selected = b.dataset.parcel;
  globalThis.adventPulse?.("parcel");
  history.replaceState(null, "", "#" + selected);
  choose(view);
  if (matchMedia("(max-width:780px)").matches) detail.focus();
};
detail.onclick = (e) => {
  if (e.target.id !== "play") return;
  const p = parcels.find((p) => p.number === selected);
  if (!p) return;
  if (replay) {
    replay = null;
    showDetail(p);
    $("play")?.focus({ preventScroll: true });
    return;
  }
  const token = (replay = { number: p.number, step: 0 });
  globalThis.adventPulse?.("replay");
  function tick() {
    if (replay !== token) return;
    if (token.step === 4) replay = null;
    const focused = document.activeElement?.id === "play";
    showDetail(p);
    if (focused) $("play")?.focus({ preventScroll: true });
    if (replay) {
      token.step++;
      setTimeout(tick, 2000);
    }
  }
  tick();
};
let timer;
async function refresh() {
  try {
    if (document.hidden) return;
    const r = await fetch("/day/24/api/parcels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (r.status === 401) {
      parcels = [];
      last = "";
      replay = null;
      list.replaceChildren();
      detail.replaceChildren();
      detail.hidden = true;
      notice.innerHTML =
        'No wallet found in this browser. <a href="/day/23/">Open the store</a> or return to the browser you used at checkout.';
      return;
    }
    if (!r.ok) throw Error();
    const data = await r.json();
    notice.textContent = "";
    const key = JSON.stringify(data.parcels);
    if (last === key) return;
    if (
      replay &&
      !data.parcels.some(
        (p) => p.number === replay.number && category(p) === "past",
      )
    )
      replay = null;
    parcels = data.parcels;
    last = key;
    if (
      !selected &&
      parcels.length &&
      !parcels.some((p) => category(p) === "active") &&
      parcels.some((p) => category(p) === "past")
    )
      view = "past";
    if (
      selected &&
      view === "active" &&
      parcels.some((p) => p.number === selected && category(p) === "past")
    )
      view = "past";
    render();
  } catch {
    notice.textContent = "Dispatch is offline. Retrying in five seconds.";
  } finally {
    clearTimeout(timer);
    timer = setTimeout(refresh, 5000);
  }
}
refresh();
