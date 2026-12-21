const $ = (id) => document.getElementById(id);
const storage = "dispatch-owner-v2",
  recipientStorage = "dispatch-recipient-v1";
let session,
  recipient = false,
  state,
  lastEvent,
  busy = false,
  streamController,
  refreshing = false;
function notice(text) {
  $("notice").textContent = text;
}
async function api(path, body) {
  const unavailableMessage =
    "The delivery desk is temporarily unavailable. Please try again in a moment.";
  const response = await fetch("/day/8/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(session
        ? { "X-Dispatch-Key": recipient ? session.reader : session.owner }
        : {}),
    },
    signal: AbortSignal.timeout(12000),
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw Error(unavailableMessage);
  });
  if (response.status >= 500 || response.status === 423)
    throw Error(unavailableMessage);
  if (!response.ok) {
    let e;
    try {
      e = await response.json();
    } catch {}
    throw Error(
      e?.title || e?.message || `Request failed (${response.status}).`,
    );
  }
  return response.json();
}
function element(tag, text, cls) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function render() {
  const inboxId = session.id.slice(0, 8).toUpperCase();
  $("inbox-identity").textContent =
    `Inbox ID: ${inboxId.slice(0, 4)}-${inboxId.slice(4)}`;
  $("inbox-identity").hidden = false;
  $("pending").textContent = state.jobs.filter((j) =>
    ["pending", "processing"].includes(j.status),
  ).length;
  $("delivered").textContent = state.inbox.length;
  $("duplicates").textContent = state.duplicates;
  $("paused").textContent = state.paused
    ? "Resume processing"
    : "Pause processing";
  const urgent = state.inbox.find((j) => j.kind === "urgent");
  const routine = state.jobs.filter((j) => j.kind !== "urgent");
  const urgentJobs = state.jobs.filter((j) => j.kind === "urgent");
  const waiting = (list) =>
    list.filter((j) => ["pending", "processing"].includes(j.status)).length;
  $("routine-count").textContent = `${waiting(routine)} waiting`;
  $("urgent-count").textContent = `${waiting(urgentJobs)} waiting`;
  $("outcome").textContent = [
    state.paused
      ? "Processing paused."
      : "Up to four routine deliveries in flight. Urgent delivery has its own reserved slot.",
    urgent
      ? `Latest urgent delivery: ${(urgent.latency / 1000).toFixed(1)}s.`
      : "Send a driver request to measure its delivery time.",
  ].join(" ");
  for (const [id, jobs] of [
    ["jobs", routine],
    ["urgent-jobs", urgentJobs],
  ]) {
    $(id).replaceChildren(
      ...jobs.map((j) => {
        const el = element("span", "", `job ${j.status} ${j.kind}`);
        el.title = `${j.title}: ${j.status}, attempt ${j.attempts}`;
        el.setAttribute("aria-label", el.title);
        return el;
      }),
    );
  }
  const current = state.jobs.find((j) => j.id === state.activeRequestId);
  if (!recipient && current) {
    lastEvent = { action: "send", kind: "urgent", eventId: current.eventId };
    $("duplicate").disabled = false;
  }
  const arrived = state.inbox.some((j) => j.id === state.activeRequestId);
  $("acknowledge").hidden =
    !state.canAcknowledge || !arrived || !!state.acknowledgedAt;
  $("order-status").textContent = state.acknowledgedAt
    ? "The customer is coming down."
    : arrived
      ? "Your driver is at the gate."
      : current?.status === "failed"
        ? "The access request could not be delivered."
        : current
          ? "Driver access request on its way."
          : "Your dinner is on its way.";
  $("order-detail").textContent = state.acknowledgedAt
    ? "Acknowledgement saved. The driver can meet the customer at the entrance."
    : arrived
      ? state.canAcknowledge
        ? "Let your driver know you’ll meet them. Your response updates both screens."
        : "This is a read-only view of the customer’s request."
      : current?.status === "failed"
        ? "The retry limit was reached. Send a new driver request to try again."
        : "Order #1042 has its own timeline. Routine updates for other orders keep moving separately.";
  const inbox =
    state.version === 2
      ? state.inbox.filter((m) => m.orderId === state.orderId)
      : state.inbox;
  $("activity").replaceChildren(
    ...state.log.map((l) =>
      element("li", new Date(l.at).toLocaleTimeString() + " · " + l.text),
    ),
  );
  $("inbox-count").textContent = inbox.length + " delivered";
  $("messages").replaceChildren(
    ...(inbox.length
      ? inbox.map((m) => {
          const el = element("article", "", `message ${m.kind}`),
            body = element("div", "");
          body.append(
            element("strong", m.title),
            element(
              "small",
              m.kind === "urgent"
                ? "URGENT · DRIVER ACCESS"
                : `ROUTINE · ORDER #${m.orderId || "1042"}`,
            ),
          );
          el.append(body, element("time", new Date(m.at).toLocaleTimeString()));
          return el;
        })
      : [element("p", "Your order timeline will appear here.", "empty")]),
  );
  $("session-note").textContent =
    `${recipient ? (state.canAcknowledge ? "Customer view · Order #1042" : "Read-only customer view") : "Delivery desk · Your changes are saved automatically"} · Expires ${new Date(state.expiresAt).toLocaleTimeString()}`;
}
async function refresh() {
  if (!session || refreshing) return;
  refreshing = true;
  try {
    state = await api("state/" + session.id);
    render();
  } finally {
    refreshing = false;
  }
}
async function live() {
  streamController?.abort();
  const controller = new AbortController();
  streamController = controller;
  while (!controller.signal.aborted) {
    try {
      const response = await fetch("/day/8/api/events/" + session.id, {
        headers: {
          Accept: "text/event-stream",
          "X-Dispatch-Key": recipient ? session.reader : session.owner,
        },
        signal: controller.signal,
      });
      if (!response.ok) throw Error("Live connection unavailable");
      $("connection").textContent = "CONNECTED · LIVE HARPER UPDATES";
      const reader = response.body.getReader();
      while (true) {
        const { done } = await reader.read();
        if (done) break;
        await refresh();
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      $("connection").textContent = "RECONNECTING · SAVED INBOX RETAINED";
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}
async function start() {
  streamController?.abort();
  $("inbox-identity").hidden = true;
  session = undefined;
  session = await api("start", {});
  recipient = false;
  lastEvent = null;
  $("duplicate").disabled = true;
  localStorage.setItem(storage, JSON.stringify(session));
  await setup();
}
async function setup() {
  $("desk").hidden = recipient;
  $("new").hidden = recipient;
  if (!recipient) {
    const url =
      location.origin +
      "/day/8/#customer=" +
      session.id +
      "." +
      session.customer;
    $("inbox-url").value = url;
    $("open").href = url;
  }
  await refresh();
  void live();
}
async function change(input) {
  if (busy) return;
  busy = true;
  try {
    await api("action", { id: session.id, ...input });
    notice(
      input.action === "send"
        ? "Accepted and saved. Delivery runs in the background."
        : "Setting saved.",
    );
    await refresh();
  } catch (e) {
    notice(e.message);
    if (state) render();
  } finally {
    busy = false;
  }
}
for (const [id, kind] of [
  ["campaign", "routine"],
  ["urgent", "urgent"],
])
  $(id).onclick = () => {
    if (busy) return;
    const event = { action: "send", kind, eventId: crypto.randomUUID() };
    if (kind === "urgent") {
      lastEvent = event;
      $("duplicate").disabled = false;
    }
    void change(event);
  };
$("duplicate").onclick = () => lastEvent && change(lastEvent);
$("acknowledge").onclick = () =>
  change({ action: "acknowledge", requestId: state.activeRequestId });
for (const action of ["failure", "interrupt"])
  $(action).onclick = () => change({ action });
$("paused").onclick = () =>
  state && change({ action: "paused", value: !state.paused });
$("new").onclick = () => start().catch((e) => notice(e.message));
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("inbox-url").value);
    notice("Inbox link copied. Paste it into another browser.");
  } catch {
    $("inbox-url").select();
    notice("Select and copy the inbox link above.");
  }
};
(async () => {
  try {
    const match = /^#(?:inbox|customer)=([a-f0-9]{24})\.([a-f0-9]{48})$/.exec(
      location.hash,
    );
    if (match) {
      recipient = true;
      session = { id: match[1], reader: match[2] };
      sessionStorage.setItem(recipientStorage, JSON.stringify(session));
      history.replaceState(null, "", location.pathname + "?inbox");
    } else if (new URLSearchParams(location.search).has("inbox")) {
      recipient = true;
      session = JSON.parse(sessionStorage.getItem(recipientStorage) || "null");
      if (!session)
        throw Error("Open the original private inbox link in this browser.");
    } else session = JSON.parse(localStorage.getItem(storage) || "null");
    if (session) await setup();
    else await start();
  } catch (e) {
    notice(e.message);
    $("connection").textContent = "DEMO UNAVAILABLE";
    $("session-note").textContent =
      "Use Start a new demo, or reopen your private inbox link.";
  }
})();
setInterval(() => refresh().catch((e) => notice(e.message)), 15000);
