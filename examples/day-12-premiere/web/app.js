import { premiereModel } from "./model.js";
const $ = (id) => document.getElementById(id),
  video = $("film");
let catalog,
  hls,
  mbps = 20,
  initialized = false,
  startedAt = 0,
  firstPlayed = 0,
  stallStart = 0,
  stallMs = 0,
  playedSeconds = 0,
  lastTick = performance.now(),
  bytes = 0,
  requests = 0,
  lastQuality = 0,
  seeking = false,
  session = identifier(),
  saving = false,
  receiptRows = [];
function identifier() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
function error(message) {
  $("error").hidden = false;
  $("error").textContent = message;
  $("status").textContent = "Needs attention";
}
function clearError() {
  $("error").hidden = true;
}
function receipt(text) {
  receiptRows.unshift(text);
  receiptRows = receiptRows.slice(0, 12);
  $("receipts").replaceChildren(
    ...receiptRows.map((t) => {
      const li = document.createElement("li");
      li.textContent = t;
      return li;
    }),
  );
}
for (let i = 0; i < 16; i++) {
  const el = document.createElement("button");
  el.type = "button";
  el.setAttribute("aria-label", `Jump to segment ${i + 1}, ${i * 6} seconds`);
  el.onclick = async () => {
    await play();
    video.currentTime = i * 6;
  };
  el.className = "segment";
  el.id = `segment-${i}`;
  el.textContent = String(i + 1).padStart(2, "0");
  el.title = `Segment ${i + 1}: not fetched`;
  $("segments").append(el);
}
const segmentState = new Map();
function buffered() {
  for (let i = 0; i < video.buffered.length; i++) {
    if (
      video.buffered.start(i) <= video.currentTime + 0.1 &&
      video.buffered.end(i) > video.currentTime
    )
      return video.buffered.end(i) - video.currentTime;
  }
  return 0;
}
function closeStall() {
  if (stallStart) {
    stallMs += performance.now() - stallStart;
    stallStart = 0;
  }
}
function initialize() {
  if (initialized) return;
  initialized = true;
  if (window.Hls?.isSupported()) {
    hls = new Hls({
      enableWorker: false,
      startLevel: 0,
      maxBufferLength: 12,
      maxMaxBufferLength: 18,
      backBufferLength: 12,
      abrEwmaFastVoD: 2,
      abrEwmaSlowVoD: 4,
      abrBandWidthFactor: 0.8,
      abrBandWidthUpFactor: 0.7,
      xhrSetup(xhr, url) {
        const u = new URL(url, location.href);
        if (u.origin === location.origin && u.pathname.endsWith(".ts")) {
          u.searchParams.set("mbps", String(mbps));
          xhr.open("GET", u.href, true);
        }
      },
    });
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (Number($("quality").value) >= 0)
        hls.nextLevel = Number($("quality").value);
      if (startedAt)
        video.play().catch(() => {
          $("status").textContent = "Press play";
        });
    });
    hls.on(Hls.Events.LEVEL_SWITCHED, (_, { level }) => {
      lastQuality = hls.levels[level]?.height || 0;
      $("resolution").textContent = lastQuality ? `${lastQuality}p` : "—";
      $("adaptive-note").textContent = hls.autoLevelEnabled
        ? "Auto quality follows measured segment delivery."
        : "Quality is pinned. A slow connection may stall.";
    });
    hls.on(Hls.Events.FRAG_LOADED, (_, { frag }) => {
      if (frag.type !== "main" || !Number.isFinite(frag.sn)) return;
      const stats = frag.stats,
        n = stats.total || stats.loaded || 0,
        elapsed = stats.loading.end - stats.loading.start,
        height = hls.levels[frag.level]?.height || 0;
      bytes += n;
      requests++;
      segmentState.set(Number(frag.sn), height);
      const el = $(`segment-${frag.sn}`);
      if (el) {
        el.classList.add("loaded");
        el.classList.toggle("high", height >= 720);
        el.title = `Segment ${Number(frag.sn) + 1}: ${height}p, ${(n / 1000).toFixed(0)} kB received`;
      }
      $("last").textContent = `${(elapsed / 1000).toFixed(2)} s`;
      $("last-detail").textContent =
        `${height}p · ${(n / 1000).toFixed(0)} kB · segment ${Number(frag.sn) + 1}`;
      receipt(
        `Segment ${String(Number(frag.sn) + 1).padStart(2, "0")} · ${height}p · ${(n / 1000).toFixed(0)} kB · ${(elapsed / 1000).toFixed(2)} s · ${((n * 8) / Math.max(1, elapsed) / 1000).toFixed(2)} Mbps observed`,
      );
    });
    hls.on(Hls.Events.ERROR, (_, { fatal, details }) => {
      if (fatal) {
        error(`Playback stopped (${details}). Use Restart film to reconnect.`);
        hls.destroy();
        hls = null;
        initialized = false;
      }
    });
    hls.loadSource(catalog.manifest);
    hls.attachMedia(video);
  } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
    video.src = catalog.manifest + "?mbps=" + mbps;
    $("adaptive-note").textContent =
      "Native HLS: playback is adaptive; per-segment details are unavailable in this browser.";
    $("quality").disabled = true;
    for (const button of document.querySelectorAll("[data-mbps]"))
      button.disabled = true;
    $("network-note").textContent =
      "Native HLS uses the 20 Mbps paced stream. Connection switching and segment receipts require a browser with MediaSource support.";
  } else {
    initialized = false;
    error(
      "This browser cannot play HLS. Open Premiere in a current Chrome, Edge, Firefox or Safari browser.",
    );
  }
}
async function play() {
  if (!catalog) return;
  clearError();
  if (!startedAt) startedAt = performance.now();
  $("cover").hidden = true;
  initialize();
  if (initialized) {
    try {
      await video.play();
    } catch {
      $("status").textContent = "Press video play";
    }
  }
}
$("start").onclick = play;
video.addEventListener("play", () => {
  globalThis.adventPulse?.("play");
  if (!startedAt) startedAt = performance.now();
  $("cover").hidden = true;
  if (!initialized && catalog) initialize();
});
video.addEventListener("playing", () => {
  if (!firstPlayed) {
    firstPlayed = performance.now();
    $("startup").textContent =
      `${((firstPlayed - startedAt) / 1000).toFixed(2)} s`;
  }
  closeStall();
  seeking = false;
  $("status").textContent = "Playing";
});
video.addEventListener("waiting", () => {
  if (
    firstPlayed &&
    !video.paused &&
    !video.seeking &&
    !seeking &&
    !video.ended
  ) {
    stallStart ||= performance.now();
    $("status").textContent = "Buffering";
  }
});
video.addEventListener("pause", () => {
  closeStall();
  $("status").textContent = video.ended ? "Finished" : "Paused";
  save();
});
video.addEventListener("seeking", () => {
  seeking = true;
  closeStall();
  $("status").textContent = "Seeking";
});
video.addEventListener("seeked", () => {
  seeking = false;
});
video.addEventListener("ended", () => {
  closeStall();
  $("status").textContent = "Finished";
  save();
});
$("restart").onclick = async () => {
  await save();
  hls?.destroy();
  hls = null;
  video.pause();
  video.removeAttribute("src");
  video.load();
  initialized = false;
  startedAt = 0;
  firstPlayed = 0;
  stallStart = 0;
  stallMs = 0;
  playedSeconds = 0;
  bytes = 0;
  requests = 0;
  lastQuality = 0;
  session = identifier();
  receiptRows = [];
  $("receipts").replaceChildren(
    Object.assign(document.createElement("li"), {
      textContent: "Waiting for the first segment…",
    }),
  );
  segmentState.clear();
  for (const el of $("segments").children) {
    el.className = "segment";
    el.title = "Not fetched";
  }
  $("startup").textContent = "—";
  $("last").textContent = "—";
  $("resolution").textContent = "—";
  $("last-detail").textContent = "Waiting for playback";
  $("quality").value = "-1";
  await play();
};
for (const button of document.querySelectorAll("[data-mbps]"))
  button.onclick = () => {
    mbps = Number(button.dataset.mbps);
    for (const el of document.querySelectorAll("[data-mbps]"))
      el.setAttribute("aria-pressed", String(el === button));
    $("network-note").textContent =
      `Actual segment responses are paced to ${mbps} Mbps. Existing buffered video keeps playing.`;
    receipt(
      `Connection changed to ${mbps} Mbps · applies to the next segment request`,
    );
  };
$("quality").onchange = () => {
  if (hls) {
    hls.nextLevel = Number($("quality").value);
    $("adaptive-note").textContent = hls.autoLevelEnabled
      ? "Auto quality follows measured segment delivery."
      : "Quality is pinned. A slow connection may stall.";
  }
};
async function save() {
  if (!firstPlayed || saving) return;
  saving = true;
  try {
    const response = await fetch("/day/12/api/measurements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: session,
        startupMs: firstPlayed - startedAt,
        stallMs: stallMs + (stallStart ? performance.now() - stallStart : 0),
        playedSeconds,
        segments: requests,
        bytes,
        quality: lastQuality,
      }),
    });
    if (!response.ok) throw Error();
    const data = await response.json();
    $("saved").textContent = data.saved
      ? "Playback summary saved in Harper · 1 hour retention"
      : "Not saved";
  } catch {
    $("saved").textContent =
      "Save unavailable · local measurements still visible";
  } finally {
    saving = false;
  }
}
setInterval(() => {
  const now = performance.now(),
    elapsed = (now - lastTick) / 1000;
  lastTick = now;
  if (
    !video.paused &&
    !video.seeking &&
    !video.ended &&
    video.readyState >= 3 &&
    firstPlayed
  )
    playedSeconds += Math.min(elapsed, 1);
  const ahead = buffered();
  $("buffer").replaceChildren(
    document.createTextNode(ahead.toFixed(1)),
    Object.assign(document.createElement("em"), { textContent: "s" }),
  );
  $("buffer-fill").style.width = `${Math.min(100, (ahead / 18) * 100)}%`;
  $("stalls").textContent =
    `${((stallMs + (stallStart ? now - stallStart : 0)) / 1000).toFixed(1)} s`;
  $("received").textContent = `${(bytes / 1e6).toFixed(1)} MB`;
  $("received-detail").textContent = `${requests} completed segment requests`;
  for (let i = 0; i < 16; i++)
    $(`segment-${i}`).classList.toggle(
      "active",
      firstPlayed > 0 && Math.floor(video.currentTime / 6) === i,
    );
}, 250);
setInterval(() => {
  if (!video.paused) save();
}, 10000);
function model() {
  const budget = Number($("budget").value);
  if (!Number.isFinite(budget) || budget < 0) return;
  const delivery = $("delivery-mode").value,
    ladder = $("ladder").value,
    segment = Number($("segment-length").value);
  const r = premiereModel({ delivery, ladder, segment, budget }),
    money = (n) => "$" + Math.round(n).toLocaleString("en-US");
  $("model-flow").textContent =
    delivery === "origin"
      ? "2M viewers ← Harper origin"
      : delivery === "edge"
        ? "2M viewers ← 3,000 edges ← Harper origin"
        : "2M viewers ← 3,000 edges ← shield ← Harper origin";
  const values = [
    ["STARTUP", `${r.startup.toFixed(1)} s`, "Target ≤ 3 s", r.checks[1]],
    ["STALL TIME", `${r.stall.toFixed(1)}%`, "Target < 1%", r.checks[0]],
    [
      "PEAK ORIGIN",
      `${r.peakOrigin < 1 ? r.peakOrigin.toFixed(3) : r.peakOrigin.toLocaleString("en-US", { maximumFractionDigits: 0 })} Gbps`,
      "Target < 40 Gbps",
      r.checks[2],
    ],
    ["MONTHLY COST", money(r.cost), `Budget ${money(budget)}`, r.checks[3]],
  ];
  $("model-cards").replaceChildren(
    ...values.map(([label, value, target, pass]) => {
      const div = document.createElement("div");
      div.className = "model-card" + (pass ? "" : " fail");
      for (const [tag, t] of [
        ["span", label],
        ["strong", value],
        ["small", target],
      ])
        div.append(
          Object.assign(document.createElement(tag), { textContent: t }),
        );
      return div;
    }),
  );
  const passes = r.checks.filter(Boolean).length;
  $("model-verdict").textContent =
    `${passes === 4 ? "✓" : "↗"} ${passes} of 4 targets met in this model.${delivery === "shield" ? " The shield collapses duplicate edge fetches." : delivery === "edge" ? " Each cold edge asks the origin for its own copy." : " Every viewer draws directly from origin capacity."}`;
  $("model-verdict").classList.toggle("fail", passes < 4);
  $("model-groups").replaceChildren(
    ...r.groups.map((g) =>
      Object.assign(document.createElement("span"), {
        textContent: `${g.name} (${g.share * 100}%) → ${g.quality} Mbps`,
      }),
    ),
  );
  $("math").textContent =
    `Weighted rendition: ${r.average.toFixed(2)} Mbps. Monthly delivery: ${money(r.egress)} + catalog storage: ${money(r.storage)} + requests: ${money(r.requests)} + shield: ${money(r.shield)}. Peak origin includes the 2× buffer-fill burst; aggregate demand above 40 Gbps slows downloads proportionally.`;
}
for (const id of ["delivery-mode", "ladder", "segment-length", "budget"])
  $(id).addEventListener("change", model);
$("compare").onclick = () => {
  const fragile = $("delivery-mode").value === "origin";
  $("delivery-mode").value = fragile ? "shield" : "origin";
  $("ladder").value = fragile ? "all" : "one";
  $("segment-length").value = fragile ? "6" : "10";
  $("compare").textContent = fragile
    ? "Show the fragile setup ↗"
    : "Restore the resilient setup ↗";
  model();
};
model();
$("start").disabled = true;
try {
  const response = await fetch("/day/12/api/catalog");
  if (!response.ok)
    throw Error("Media preparation is unavailable. Reload to retry.");
  catalog = await response.json();
  for (const level of catalog.levels)
    $("quality").append(
      Object.assign(document.createElement("option"), {
        value: String(catalog.levels.indexOf(level)),
        textContent: `${level.height}p · pinned`,
      }),
    );
  $("asset-proof").textContent =
    `${catalog.assetCount} verified assets · Harper Blob`;
  $("status").textContent = "Ready";
  $("start").disabled = false;
} catch (e) {
  error(e.message);
}

$("probe").onclick = async () => {
  if (!catalog) return;
  $("probe").disabled = true;
  $("probe-result").textContent = "Requesting one immutable segment…";
  try {
    const path = catalog.manifest.replace("master.m3u8", "240p-000.ts");
    const first = await fetch(path, { cache: "no-store" });
    if (!first.ok) throw Error("The origin request failed.");
    const data = await first.arrayBuffer(),
      etag = first.headers.get("etag");
    if (!etag) throw Error("The response did not include an ETag.");
    const repeat = await fetch(path, {
      cache: "no-store",
      headers: { "If-None-Match": etag },
    });
    const body = await repeat.arrayBuffer();
    $("probe-result").textContent =
      `First: ${first.status} · ${(data.byteLength / 1000).toFixed(0)} kB. Repeat: ${repeat.status} · ${body.byteLength} body bytes. ${repeat.status === 304 ? "Origin revalidation verified." : "Inspect the response; revalidation was not confirmed."}`;
  } catch (e) {
    $("probe-result").textContent = e.message;
  } finally {
    $("probe").disabled = false;
  }
};

$("captions").onclick = () => {
  const enabled = $("captions").getAttribute("aria-pressed") !== "true";
  for (const track of video.textTracks)
    track.mode = enabled ? "showing" : "disabled";
  $("captions").setAttribute("aria-pressed", String(enabled));
};
