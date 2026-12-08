const $ = (id) => document.getElementById(id);
const storage = "dispatch-owner-v1",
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
  const response = await fetch("/day/8/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(session
        ? { "X-Dispatch-Key": recipient ? session.reader : session.owner }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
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
  $("quiet").checked = state.quiet;
  $("campaigns").checked = state.campaigns;
  $("paused").textContent = state.paused
    ? "Resume processing"
    : "Pause processing";
  const urgent = state.inbox.find((j) => j.kind === "urgent");
  const suppressed = state.jobs.filter((j) => j.status === "suppressed").length;
  $("outcome").textContent = [
    state.paused
      ? "Processing paused."
      : state.quiet
        ? "Quiet hours: campaigns are waiting."
        : "Campaigns paced at one update every 1.5 seconds.",
    urgent
      ? `Latest urgent delivery: ${(urgent.latency / 1000).toFixed(1)}s.`
      : "",
    suppressed ? `${suppressed} suppressed by preference.` : "",
  ].join(" ");
  $("jobs").replaceChildren(
    ...state.jobs.map((j) => {
      const el = element("span", "", `job ${j.status} ${j.kind}`);
      el.title = `${j.title}: ${j.status}, attempt ${j.attempts}`;
      el.setAttribute("aria-label", el.title);
      return el;
    }),
  );
  $("activity").replaceChildren(
    ...state.log.map((l) =>
      element("li", new Date(l.at).toLocaleTimeString() + " · " + l.text),
    ),
  );
  $("inbox-count").textContent = state.inbox.length + " delivered";
  $("messages").replaceChildren(
    ...(state.inbox.length
      ? state.inbox.map((m) => {
          const el = element("article", "", `message ${m.kind}`),
            body = element("div", "");
          body.append(
            element("strong", m.title),
            element(
              "small",
              m.kind === "urgent" ? "URGENT · SIGN-IN" : "CAMPAIGN · COMMUNITY",
            ),
          );
          el.append(body, element("time", new Date(m.at).toLocaleTimeString()));
          return el;
        })
      : [
          element("p", "A quiet inbox. Send your first notification.", "empty"),
        ]),
  );
  $("session-note").textContent =
    `${recipient ? "Read-only recipient inbox" : "Your changes are saved automatically"} · Expires ${new Date(state.expiresAt).toLocaleTimeString()}`;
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
      location.origin + "/day/8/#inbox=" + session.id + "." + session.reader;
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
for (const kind of ["campaign", "urgent"])
  $(kind).onclick = () => {
    if (busy) return;
    lastEvent = { action: "send", kind, eventId: crypto.randomUUID() };
    $("duplicate").disabled = false;
    void change(lastEvent);
  };
$("duplicate").onclick = () => lastEvent && change(lastEvent);
for (const action of ["quiet", "campaigns"])
  $(action).onchange = (e) => change({ action, value: e.target.checked });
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
    const match = /^#inbox=([a-f0-9]{24})\.([a-f0-9]{48})$/.exec(location.hash);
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
