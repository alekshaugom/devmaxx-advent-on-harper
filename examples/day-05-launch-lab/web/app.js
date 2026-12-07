const $ = (s) => document.querySelector(s),
  notes = {
    direct: "Every request reads storage. No cache.",
    ttl: "Reuse the destination for 15 seconds.",
    invalidate: "Cache for 15 seconds; clear it when the destination changes.",
  };
let run = null,
  busy = false,
  stream = null,
  retry = null;
const timings = new Map();
async function api(path, data) {
  const start = performance.now(),
    r = await fetch(
      "/day/5/api/" + path,
      data
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          }
        : {},
    );
  const v = await r.json();
  if (!r.ok) throw Error(v.title || v.message || "Request could not complete.");
  if (v.receipt)
    timings.set(v.receipt.number, Math.round(performance.now() - start));
  return v;
}
function updateControls() {
  const selected = $("#mode").value;
  $("#mode-note").textContent = notes[selected];
  $("#mode").disabled = busy;
  $("#experiment").disabled = busy;
  $("#start").disabled = busy;
  if (!run) return;
  const experimentChanged =
    $("#experiment").value !== (run.experiment || "rejection");
  $("#experiment-note").textContent = experimentChanged
    ? "For the NEXT run. Click Start to apply."
    : "Settings apply to the next run.";
  const limit = run.limit || 12;
  const waitMs = Math.max(0, (run.nextRequestAt || 0) - Date.now());
  const cooling = waitMs > 0;
  const complete = run.attempts >= limit;
  const expired = Date.now() >= run.expiresAt;
  const label = {
    direct: "Direct reads (cache bypassed)",
    ttl: "15-second cache",
    invalidate: "15-second cache + invalidation",
  }[run.mode];
  $("#active-mode").textContent =
    `Current run: ${run.experiment === "explore" ? "60-request exploration" : "Rejection demo"} · ${label}.`;
  $("#one").disabled = busy || complete || expired || cooling;
  const countdown = cooling && !complete && !expired;
  $("#request-timer").hidden = !countdown;
  $("#request-seconds").textContent = String(Math.ceil(waitMs / 1000));
  $("#request-timer").style.setProperty(
    "--remaining",
    Math.min(1, waitMs / 1800),
  );
  $("#one").classList.toggle("refilling", countdown);
  $("#request-label").textContent = complete
    ? "Experiment complete"
    : expired
      ? "Run expired"
      : countdown
        ? "Refilling · ready in"
        : busy
          ? "Sending…"
          : "Send one request";
  $("#one").setAttribute(
    "aria-label",
    countdown
      ? `Next request available in ${Math.ceil(waitMs / 1000)} seconds`
      : $("#request-label").textContent,
  );
  $("#sequence").disabled = busy || complete || expired || cooling;
  $("#change").disabled = busy || complete || expired || run.version >= 3;
  $("#start").textContent = busy
    ? "Working…"
    : experimentChanged
      ? "Start selected experiment ↗"
      : complete || expired
        ? "Start another experiment ↗"
        : selected !== run.mode
          ? "Start with selected strategy ↗"
          : "Start a fresh run ↗";
  $("#run-status").textContent = expired
    ? "Run expired. Start a new one."
    : complete
      ? `Experiment complete: ${run.accepted} accepted, ${run.rejected} deliberately rejected. Start a new run to continue.`
      : busy
        ? "Experiment in progress…"
        : run.experiment !== "explore" && run.accepted >= 8
          ? `${limit - run.attempts} requests remain: demo rejections do not read the cache.`
          : run.experiment === "explore"
            ? `${limit - run.attempts} requests remain · 4-request burst · 1 refill / 1.8s.`
            : `${limit - run.attempts} requests remain · 8 accepted, then 4 demo rejections.`;
  if (selected !== run.mode) $("#mode-note").textContent += " Next run only.";
  const remaining = run.cache
    ? Math.max(0, Math.ceil((run.cache.expiresAt - Date.now()) / 1000))
    : 0;
  $("#resolve").textContent =
    run.mode === "direct"
      ? "Bypassed"
      : !run.cache
        ? "Empty cache"
        : remaining
          ? `Copy v${run.cache.version}`
          : `Expired v${run.cache.version}`;
  $("#cache-status").textContent =
    run.mode === "direct"
      ? "No cache lookup · every request reads storage."
      : !run.cache
        ? "Cache empty · next request reads storage."
        : remaining
          ? `Copy v${run.cache.version} expires in ${remaining}s${run.cache.version !== run.version ? ` · stale: the current destination is v${run.version}` : ""}.`
          : "Cache expired · next request reads storage.";
}
function draw(value) {
  if (
    run?.id === value.id &&
    (value.attempts < run.attempts || value.version < run.version)
  )
    return;
  run = value;
  $("#attempts").textContent =
    `${String(run.attempts).padStart(2, "0")} / ${run.limit || 12}`;
  $("#reads").textContent = run.originReads;
  $("#hits").textContent = run.cacheHits;
  $("#accepted").textContent = run.accepted;
  $("#rejected").textContent = run.rejected;
  $("#writes").textContent = run.clickWrites + " clicks";
  $("#version").textContent = "v" + run.version;
  $("#receipts").replaceChildren();
  for (const r of [...run.receipts].reverse()) {
    const row = document.createElement("div");
    row.className = "receipt";
    const n = document.createElement("span");
    n.textContent = String(r.number).padStart(2, "0");
    const status = document.createElement("strong");
    status.textContent = r.status === 302 ? "302 ready" : "429 policy";
    const detail = document.createElement("span");
    detail.textContent =
      r.status === 302
        ? `${r.source} → v${r.version}${r.stale ? " · stale copy" : ""}`
        : "8-request demo limit · cache skipped";
    if (r.stale) detail.className = "stale";
    const ms = document.createElement("small");
    ms.textContent = timings.has(r.number)
      ? `${timings.get(r.number)} ms RTT`
      : `${r.handlerMs} ms handler`;
    if (r.destination) {
      const link = document.createElement("a");
      link.href = r.destination;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = " ↗";
      link.setAttribute("aria-label", `Open destination version ${r.version}`);
      detail.append(link);
    }
    row.append(n, status, detail, ms);
    $("#receipts").append(row);
  }
  $("#reconciliation").textContent =
    run.persistedClicks !== undefined
      ? `Reconciled: ${run.accepted} accepted decisions · ${run.persistedClicks} persisted click records. ${run.accepted === run.persistedClicks ? "Counts match." : "Refresh to reconcile."}`
      : "Each accepted request saves one click.";
  updateControls();
  $("#watch").hidden = false;
  $("#watch").href = `/day/5/?run=${run.id}`;
}
async function refresh() {
  if (!run) return;
  const id = run.id,
    value = await api("state/" + id);
  if (run?.id === id) draw(value);
}
function connect() {
  stream?.close();
  clearTimeout(retry);
  if (!run || document.hidden) return;
  stream = new EventSource("/day/5/api/events/" + run.id);
  stream.onmessage = () => {
    refresh().catch(show);
    $("#connection").textContent = "Live subscription connected";
  };
  stream.onerror = () => {
    stream.close();
    $("#connection").textContent = "Reconnecting shortly";
    retry = setTimeout(connect, 10000);
  };
}
function show(e) {
  $("#message").textContent = e.message || e;
}
async function action(fn) {
  if (busy) return;
  busy = true;
  $("#start").disabled = true;
  if (run) draw(run);
  $("#message").textContent = "";
  try {
    await fn();
  } catch (e) {
    show(e);
  } finally {
    busy = false;
    updateControls();
    if (run) {
      await refresh().catch(show);
      draw(run);
    }
  }
}
$("#mode").onchange = updateControls;
$("#experiment").onchange = updateControls;
$("#start").onclick = () => {
  // Capture the user's choice before any busy-state rendering or live refresh.
  const mode = $("#mode").value;
  const experiment = $("#experiment").value;
  return action(async () => {
    const next = await api("start", { mode, experiment });
    timings.clear();
    draw(next);
    history.replaceState(null, "", "?run=" + run.id);
    connect();
  });
};
$("#one").onclick = () =>
  action(async () => draw(await api("request", { run: run.id })));
$("#change").onclick = () =>
  action(async () => draw(await api("change", { run: run.id })));
$("#sequence").onclick = () =>
  action(async () => {
    while (run.attempts < (run.limit || 12)) {
      await new Promise((r) =>
        setTimeout(r, Math.max(0, (run.nextRequestAt || 0) - Date.now())),
      );
      if (run.attempts === 3 && run.version === 1)
        draw(await api("change", { run: run.id }));
      draw(await api("request", { run: run.id }));
      await new Promise((r) => setTimeout(r, 1800));
    }
  });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stream?.close();
    clearTimeout(retry);
  } else {
    refresh().catch(show);
    connect();
  }
});
const id = new URL(location.href).searchParams.get("run");
if (id && /^[a-f0-9]{32}$/.test(id)) {
  api("state/" + id)
    .then((v) => {
      $("#mode").value = v.mode;
      $("#experiment").value = v.experiment || "rejection";
      draw(v);
      connect();
    })
    .catch(show);
}

// Cache freshness is a local countdown; no extra server polling is required.
setInterval(() => {
  if (!document.hidden) updateControls();
}, 100);
updateControls();
