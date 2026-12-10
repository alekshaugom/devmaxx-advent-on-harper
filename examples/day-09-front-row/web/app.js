import { remember, pastTickets } from "./booklet.js";
const $ = (selector) => document.querySelector(selector);
let key,
  state,
  socket,
  retry,
  connected = false,
  pending = false,
  offset = 0,
  reconnects = 0;
try {
  key = localStorage.getItem("front-row-key");
  if (!/^[a-f0-9]{48}$/.test(key || "")) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.setItem("front-row-key", key);
  }
} catch {
  $("#notice").textContent =
    "Enable browser storage and reload to reserve seats.";
}
let booklet = {}, bookletView = "current";
const bookletKey = `front-row-booklet:${key}`;
try { booklet = remember(JSON.parse(localStorage.getItem(bookletKey) || "{}"), []); } catch {}
const buttons = new Map();
for (const row of "ABCDEFGHIJ") {
  const label = () => {
    const el = document.createElement("span");
    el.className = "row-label";
    el.textContent = row;
    return el;
  };
  $("#seats").append(label());
  for (let n = 1; n <= 12; n++) {
    if (n === 7) $("#seats").append(document.createElement("span"));
    const button = document.createElement("button");
    button.className = "seat available";
    button.textContent = n;
    button.disabled = true;
    button.setAttribute("aria-label", `Seat ${row}${n}, loading`);
    button.addEventListener("click", () => {
      const seat = state?.seats.find((s) => s.id === row + n);
      if (seat?.status === "available") action("hold", [seat]);
      else if (seat?.mine && seat.status === "held") action("release", [seat]);
    });
    buttons.set(row + n, button);
    $("#seats").append(button);
  }
  $("#seats").append(label());
}
function receive(next) {
  if (
    !Array.isArray(next.seats) ||
    (state &&
      (next.version < state.version ||
        (next.version === state.version && next.serverTime < state.serverTime)))
  )
    return;
  state = next;
  booklet = remember(booklet, next.seats);
  try { localStorage.setItem(bookletKey, JSON.stringify(booklet)); } catch {}
  offset = next.serverTime - Date.now();
  render();
}
function status(text, live = false) {
  connected = live;
  $("#connection").textContent = text;
  $("#connection").classList.toggle("connected", live);
  render();
}
function render() {
  if (!state) return;
  const own = state.seats.filter((s) => s.mine),
    holds = own.filter((s) => s.status === "held"),
    tickets = own.filter((s) => s.status === "sold");
  $("#available").textContent = state.seats.filter(
    (s) => s.status === "available",
  ).length;
  $("#allowance").textContent = `${holds.length} / ${state.limit}`;
  $("#limit-note").textContent =
    holds.length >= state.limit
      ? "Four seats selected. Confirm this batch or release a seat before selecting more. You can book another batch immediately after confirming."
      : `${state.limit - holds.length} more seat${state.limit - holds.length === 1 ? "" : "s"} available in this checkout batch.`;
  $("#ticket-count").textContent = tickets.length;
  for (const seat of state.seats) {
    const button = buttons.get(seat.id);
    button.className = `seat ${seat.status}${seat.mine ? " mine" : ""}`;
    button.textContent = seat.status === "sold" && !seat.mine ? "×" : seat.id.slice(1);
    const description =
      seat.status === "sold"
        ? seat.mine ? "yours, see your booklet to renew" : "confirmed, unavailable"
        : seat.status === "held"
          ? seat.mine
            ? "your hold, select to release"
            : "held by another visitor"
          : "available";
    button.title = `Seat ${seat.id} · ${description}`;
    button.setAttribute("aria-label", button.title);
    button.disabled =
      pending ||
      !connected ||
      seat.status === "sold" ||
      (seat.status === "held" && !seat.mine);
  }
  renderReservations(
    "#selection",
    holds,
    "Choose a seat on the map.<br>Your five-minute hold starts when you select it.",
  );
  renderBooklet(tickets);
  $("#confirm").disabled =
    pending ||
    !connected ||
    !holds.length ||
    holds.some((s) => s.until <= Date.now() + offset);
  $("#confirm").textContent = pending
    ? "Saving…"
    : `Confirm reservation${holds.length ? ` · ${holds.length} seat${holds.length === 1 ? "" : "s"}` : ""}`;
  $("#activity").replaceChildren();
  for (const entry of state.activity.slice(0, 8)) {
    const li = document.createElement("li"),
      time = document.createElement("time");
    time.textContent = new Date(entry.at).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    li.append(time, document.createTextNode(entry.text));
    $("#activity").append(li);
  }
  if (!state.activity.length)
    $("#activity").textContent =
      "The doors are open. Be the first to choose a seat.";
  tick();
}
function renderReservations(target, seats, empty) {
  const host = $(target);
  host.replaceChildren();
  if (!seats.length) {
    const p = document.createElement("p");
    p.className = "empty";
    p.innerHTML = empty;
    host.append(p);
    return;
  }
  for (const seat of seats) {
    const row = document.createElement("div");
    row.className = "reservation";
    const label = document.createElement("span");
    label.className = "seat-id";
    label.textContent = seat.id;
    const info = document.createElement("div");
    info.className = "seat-info";
    const title = document.createElement("strong");
    title.textContent =
      seat.status === "held" ? "Held for you" : "Reservation confirmed";
    const timer = document.createElement("small");
    timer.className = "timer";
    timer.dataset.until = seat.until;
    timer.dataset.sold = seat.status === "sold";
    timer.title = `Available again at ${new Date(seat.until).toLocaleTimeString()}`;
    info.append(title, timer);
    const release = document.createElement("button");
    release.textContent = "Release";
    release.setAttribute("aria-label", `Release seat ${seat.id}`);
    release.disabled = pending || !connected;
    release.addEventListener("click", () => action("release", [seat]));
    row.append(label, info, release);
    host.append(row);
  }
}
function renderBooklet(tickets) {
  const now = Date.now() + offset;
  const past = pastTickets(booklet, state.seats, now);
  $("#booklet-total").textContent = String(tickets.length).padStart(2, "0");
  $("#past-count").textContent = past.length;
  $("#show-current").setAttribute("aria-pressed", bookletView === "current");
  $("#show-past").setAttribute("aria-pressed", bookletView === "past");
  const host = $("#tickets"); host.replaceChildren();
  const entries = bookletView === "current" ? tickets : past;
  if (!entries.length) {
    const p = document.createElement("p"); p.className = "booklet-empty";
    p.textContent = bookletView === "current" ? "Your first ticket starts with a seat. Claim one above and make yourself at home." : "No past seats yet. When a ticket expires or you release it, its story continues here.";
    host.append(p); return;
  }
  for (const seat of entries) {
    const active = bookletView === "current";
    const card = document.createElement("article"); card.className = `ticket ${active ? "active-ticket" : "past-ticket"}`;
    const strip = document.createElement("p"); strip.className = "ticket-strip"; strip.textContent = active ? "MIDNIGHT HOUNDS / YOURS FOR NOW" : "MIDNIGHT HOUNDS / PREVIOUSLY YOURS";
    const id = document.createElement("h3"); id.textContent = seat.id;
    const title = document.createElement("strong"); title.textContent = active ? "A little piece of the room." : seat.label;
    const detail = document.createElement("p"); detail.className = "ticket-detail";
    detail.textContent = `${active ? "Reserved until" : "Last reserved until"} ${new Date(seat.until).toLocaleString([], {month:"short", day:"numeric", hour:"2-digit", minute:"2-digit"})}`;
    card.append(strip, id, title, detail);
    if (active) {
      const timer = document.createElement("p"); timer.className = "timer ticket-timer"; timer.dataset.until = seat.until; timer.dataset.sold = "true"; card.append(timer);
    }
    const controls = document.createElement("div"); controls.className = "ticket-controls";
    const button = document.createElement("button"); button.className = "renew";
    button.textContent = active ? "Keep my seat ↗" : seat.available ? "Claim it again ↗" : seat.current.mine ? "Finish checkout above ↑" : "Currently unavailable";
    button.setAttribute("aria-label", active ? `Renew seat ${seat.id}` : `Reclaim seat ${seat.id}`);
    button.disabled = pending || !connected || (active ? seat.until <= now : !seat.available);
    if (active) button.dataset.renewUntil = seat.until;
    button.addEventListener("click", () => action(active ? "renew" : "hold", [active ? seat : seat.current]));
    controls.append(button);
    if (active) {
      const release = document.createElement("button"); release.className = "ticket-release"; release.textContent = "Let it go"; release.setAttribute("aria-label", `Release seat ${seat.id}`);
      release.disabled = pending || !connected; release.addEventListener("click", () => action("release", [seat])); controls.append(release);
    }
    card.append(controls); host.append(card);
  }
}
function tick() {
  for (const button of document.querySelectorAll("[data-renew-until]")) {
    if (Number(button.dataset.renewUntil) <= Date.now() + offset) button.disabled = true;
  }
  for (const el of document.querySelectorAll("[data-until]")) {
    const seconds = Math.max(
      0,
      Math.ceil((Number(el.dataset.until) - Date.now() - offset) / 1000),
    );
    const h = Math.floor(seconds / 3600),
      m = Math.floor((seconds % 3600) / 60),
      s = seconds % 60;
    el.textContent =
      seconds === 0
        ? "Expired · updating map…"
        : `${el.dataset.sold === "true" ? "Yours for " : "Checkout in "}${h ? `${h}h ` : ""}${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  if (
    state?.seats.some(
      (s) => s.mine && s.status === "held" && s.until <= Date.now() + offset,
    )
  )
    $("#confirm").disabled = true;
}
async function refresh() {
  const response = await fetch("/day/9/api/state", {
    headers: { "X-Front-Row-Key": key },
    signal: AbortSignal.timeout(10000),
  });
  if (response.ok) receive(await response.json());
}
async function action(type, seats) {
  if (pending || !connected) return;
  pending = true;
  $("#notice").textContent = "";
  render();
  try {
    const response = await fetch("/day/9/api/action", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Front-Row-Key": key },
      body: JSON.stringify({
        action: type,
        seats: seats.map((s) => ({
          id: s.id,
          ...(s.lease ? { lease: s.lease } : {}),
          ...(type === "renew" ? { until: s.until } : {}),
        })),
      }),
      signal: AbortSignal.timeout(10000),
    });
    const result = await response.json();
    if (!response.ok)
      throw Error(
        result.title ||
          result.message ||
          "The reservation could not be saved. Please try again.",
      );
    receive(result);
    $("#notice").textContent =
      type === "confirm"
        ? "They’re yours for one hour. Your tickets are in your booklet below."
        : type === "renew"
          ? "Still yours. Your ticket now runs for one hour from renewal."
        : type === "release"
          ? "Seat released. Everyone can choose it again."
          : "Your seat is held. Confirm within five minutes.";
  } catch (error) {
    $("#notice").textContent =
      error.name === "TimeoutError"
        ? "Connection interrupted. Checking your saved reservations before you retry."
        : error.message;
    await refresh().catch(() => {});
  } finally {
    pending = false;
    render();
  }
}
function connect() {
  clearTimeout(retry);
  if (!key) return;
  if (socket) {
    socket.onclose = null;
    socket.close();
  }
  status("Connecting…");
  const current = (socket = new WebSocket(
    location.origin.replace(/^http/, "ws") + "/day/9/api/live",
  ));
  const handshake = setTimeout(() => current.close(), 10000);
  current.onopen = () => current.send(JSON.stringify({ key }));
  current.onmessage = (event) => {
    if (socket !== current) return;
    try {
      const next = JSON.parse(event.data);
      if (!Array.isArray(next.seats)) return;
      clearTimeout(handshake);
      reconnects = 0;
      receive(next);
      status("Live · WebSocket", true);
    } catch {}
  };
  current.onerror = () => status("Reconnecting…");
  current.onclose = () => {
    clearTimeout(handshake);
    if (socket !== current) return;
    status("Reconnecting…");
    retry = setTimeout(
      connect,
      Math.min(15000, 1000 * 2 ** Math.min(reconnects++, 4)) +
        Math.random() * 500,
    );
  };
}
$("#confirm").addEventListener("click", () =>
  action(
    "confirm",
    state.seats.filter((s) => s.mine && s.status === "held"),
  ),
);
for (const [selector, view] of [["#show-current", "current"], ["#show-past", "past"]]) {
  $(selector).addEventListener("click", () => { bookletView = view; render(); });
}
window.addEventListener("storage", (event) => {
  if (event.key === bookletKey) { try { booklet = remember(JSON.parse(event.newValue || "{}"), state?.seats || []); render(); } catch {} }
});
$("#share").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(location.origin + "/day/9/");
    $("#share").textContent = "Link copied ✓";
  } catch {
    $("#notice").textContent = `Share this link: ${location.origin}/day/9/`;
  }
});
window.addEventListener("online", connect);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) connect();
});
window.addEventListener("pagehide", () => {
  clearTimeout(retry);
  if (socket) {
    socket.onclose = null;
    socket.close();
  }
});
setInterval(tick, 1000);
if (key) {
  refresh().catch(() => {});
  connect();
}
