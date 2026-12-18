import { warningMs } from "./lib/seats.js";
export function liveRoom({ me, awareness, refresh, peer, left }) {
  const token = crypto.randomUUID();
  let ws,
    ready = false,
    reply,
    attempt = 0,
    retry,
    changedAt = Date.now(),
    reported = 0,
    pointTimer;
  let seat = "joining",
    deadline = Infinity,
    join = true,
    away = false,
    legacy = false,
    owner = true;
  const root = document.querySelector("#folio");
  const gate = document.createElement("dialog");
  gate.className = "seat-dialog";
  gate.innerHTML =
    '<small>FOLIO　 /　 SHARED NOTEBOOK</small><h2></h2><p></p><button class="accent"></button>';
  gate.setAttribute("aria-labelledby", "seat-heading");
  const title = gate.querySelector("h2"),
    body = gate.querySelector("p"),
    button = gate.querySelector("button");
  title.id = "seat-heading";
  document.body.append(gate);
  gate.oncancel = (e) => e.preventDefault();
  function display() {
    const seconds = Math.ceil((deadline - Date.now()) / 1000);
    const warning = seat === "editing" && seconds <= warningMs / 1000;
    if (seat === "joining" && gate.open) return;
    if (!warning && ["joining", "editing"].includes(seat)) {
      gate.close();
      return;
    }
    if (!gate.open) gate.showModal();
    button.hidden = false;
    if (seat === "waiting") {
      title.textContent = "All 10 seats are taken";
      body.textContent =
        "You’re number " +
        position +
        " in line. Keep this tab open and you’ll join automatically when a seat opens.";
      button.textContent = "Leave the line";
    } else if (warning && seconds > 0) {
      title.textContent = "Inactivity detected";
      body.textContent =
        "Your seat opens to the next writer in " +
        seconds +
        " seconds, at " +
        new Date(deadline).toLocaleTimeString() +
        ".";
      button.textContent = "Keep editing";
    } else {
      title.textContent =
        seat === "full"
          ? "The waiting room is full"
          : seat === "left"
            ? "You left the line"
            : "Your seat has been released";
      body.textContent =
        "Rejoin to continue. Any unsent edits are kept in this tab.";
      button.textContent = "Join again";
    }
  }
  let position = 0;
  function leave() {
    if (legacy) return;
    navigator.sendBeacon(
      "/day/18/api/sync",
      new Blob([JSON.stringify({ ...me, token, leave: true })], {
        type: "application/json",
      }),
    );
  }
  button.onclick = () => {
    if (seat === "waiting") {
      seat = "left";
      leave();
      display();
      return;
    }
    if (seat !== "editing" || deadline <= Date.now()) {
      join = true;
      seat = "joining";
    }
    changedAt = Date.now();
    button.disabled = true;
    refresh();
  };
  function activity(e) {
    if (
      !e.isTrusted ||
      seat !== "editing" ||
      deadline <= Date.now() ||
      gate.open
    )
      return;
    const previous = changedAt;
    changedAt = Date.now();
    if (deadline - changedAt < warningMs + 6500 && reported === previous)
      refresh();
  }
  for (const name of [
    "keydown",
    "pointerdown",
    "pointermove",
    "wheel",
    "input",
    "touchstart",
  ])
    document.addEventListener(name, activity, { capture: true, passive: true });
  function point() {
    if (pointTimer || !ready || seat !== "editing" || !owner) return;
    pointTimer = setTimeout(() => {
      pointTimer = null;
      if (ready && seat === "editing" && ws.bufferedAmount < 32768)
        ws.send(JSON.stringify({ type: "point", point: awareness() }));
    }, 42);
  }
  for (const name of [
    "pointermove",
    "pointerleave",
    "dragover",
    "keyup",
    "focusin",
    "focusout",
  ])
    root.addEventListener(name, point);
  document.addEventListener("selectionchange", point);
  function connect() {
    if (away || legacy || !owner || seat !== "editing") {
      ws = null;
      return;
    }
    const socket = (ws = new WebSocket(
      location.origin.replace(/^http/, "ws") + "/day/18/api/live",
    ));
    const auth = setTimeout(() => socket.close(), 6000);
    socket.onmessage = (e) => {
      if (socket !== ws) return;
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return socket.close();
      }
      if (msg.ready) {
        clearTimeout(auth);
        ready = true;
        attempt = 0;
        refresh();
        return;
      }
      if (msg.reply) {
        reply?.(msg.reply);
        return;
      }
      if (seat !== "editing") return;
      if (msg.peer) peer(msg.peer);
      if (msg.left) left(msg.left);
      if (msg.changed) refresh();
    };
    socket.onclose = () => {
      clearTimeout(auth);
      if (socket !== ws) return;
      ready = false;
      reply?.(null);
      if (!away && !legacy && owner)
        retry = setTimeout(connect, Math.min(30000, 1500 * 2 ** attempt++));
      refresh();
    };
  }
  setInterval(display, 500);
  window.addEventListener("pagehide", () => {
    away = true;
    clearTimeout(retry);
    leave();
    ws?.close();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      display();
      refresh();
    }
  });
  async function request(input, http) {
    if (away || seat === "left" || seat === "expired" || seat === "full")
      return null;
    const stamp = changedAt;
    Object.assign(input, { token, join, active: stamp > reported });
    let data;
    try {
      if (ready) {
        const response = await new Promise((resolve) => {
          const timer = setTimeout(() => {
            ws.close();
            reply?.(null);
          }, 6500);
          reply = (result) => {
            clearTimeout(timer);
            reply = null;
            resolve(result);
          };
          ws.send(JSON.stringify({ type: "sync", input }));
        });
        if (!response) throw Error("Socket interrupted");
        if (response.status !== 200)
          throw Object.assign(Error(response.data.message), {
            invalid: response.status === 422,
          });
        data = response.data;
      } else data = await http(input);
    } finally {
      button.disabled = false;
    }
    if (seat === "left" || away) return null;
    if (data.route?.entry === "west") {
      owner = false;
      ws?.close();
    }
    legacy = !data.seat;
    if (legacy) {
      seat = "editing";
      return data;
    }
    join = false;
    reported = stamp;
    seat = data.seat.status;
    position = data.seat.position;
    deadline = seat === "editing" ? Date.now() + data.seat.remaining : Infinity;
    display();
    if (seat !== "editing") {
      ws?.close();
      ws = null;
      ready = false;
      return null;
    }
    if (!ws && owner) connect();
    return data;
  }
  return {
    request,
    point,
    delay: () => (seat === "waiting" ? 1500 : ready ? 6000 : 220),
    mode: () =>
      ready
        ? "WebSocket"
        : legacy
          ? "Shared · server restart needed"
          : "HTTP sync",
  };
}
