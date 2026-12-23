import { stops, end, replay, estimate, routeState } from "./time.js";
import { localPlace, cities, utcOffset } from "./places.js";
import { globe } from "./globe.js";
const $ = (id) => document.getElementById(id),
  earth = globe(document.querySelector("canvas"), choose);
const id = () => crypto.randomUUID().replaceAll("-", ""),
  viewer = id();
const home = localPlace();
let selection = home;
const localTime = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const search = $("find");
const results = $("places");
const normalize = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
let matches = [],
  active = -1;
function closeResults() {
  results.hidden = true;
  search.setAttribute("aria-expanded", "false");
  search.removeAttribute("aria-activedescendant");
  active = -1;
}
function highlight(index) {
  if (active >= 0)
    results.children[active].setAttribute("aria-selected", "false");
  active = index;
  const row = results.children[index];
  row.setAttribute("aria-selected", "true");
  search.setAttribute("aria-activedescendant", row.id);
  row.scrollIntoView({ block: "nearest" });
}
function showResults() {
  closeResults();
  const q = normalize(search.value);
  matches = cities.filter((city) => normalize(city.name).includes(q));
  if (q)
    matches.sort(
      (a, b) =>
        Number(normalize(b.name).startsWith(q)) -
        Number(normalize(a.name).startsWith(q)),
    );
  results.replaceChildren(
    ...matches.map((city, i) => {
      const row = document.createElement("div");
      row.id = "place-" + i;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", "false");
      const offset = document.createElement("span");
      offset.textContent = utcOffset(city.at);
      row.append(city.name, offset);
      return row;
    }),
  );
  if (!matches.length) results.textContent = "No matching cities";
  results.hidden = false;
  results.scrollTop = 0;
  search.setAttribute("aria-expanded", "true");
}
search.onfocus = search.oninput = showResults;
search.onclick = () => {
  if (results.hidden) showResults();
};
search.onblur = closeResults;
results.onmousedown = (e) => e.preventDefault();
results.onclick = (e) => {
  const row = e.target.closest('[role="option"]');
  if (row) choose(matches[Number(row.id.slice(6))]);
};
search.onkeydown = (e) => {
  if (e.isComposing) return;
  if (e.key === "Escape") {
    e.preventDefault();
    closeResults();
  } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (results.hidden) showResults();
    if (matches.length)
      highlight(
        e.key === "ArrowDown"
          ? (active + 1) % matches.length
          : active <= 0
            ? matches.length - 1
            : active - 1,
      );
  } else if (e.key === "Enter" && !results.hidden) {
    e.preventDefault();
    if (active >= 0) choose(matches[active]);
    else if (search.value.trim() && matches.length) choose(matches[0]);
  }
};
$("home").onclick = () => choose(home);
function choose(city) {
  selection = city;
  dismissed = previous;
  search.value = "";
  closeResults();
  search.blur();
  if (begin !== null) mode(null);
  lastTick = -1;
  earth.show(city, Math.max(previous, 0));
}

let offset = Date.now() - performance.now(),
  samples = [],
  connected = false,
  begin = null,
  previous = -1,
  lastTick = -1,
  latest = 0,
  audio,
  sound = false,
  busy = false;
const preview = location.protocol === "file:";
const pad = (n) => String(n).padStart(2, "0");
const parts = (ms) =>
  [86400, 3600, 60, 1].map((d, i) =>
    pad(
      Math.floor(Math.ceil(Math.max(ms, 0) / 1000) / d) % [1000, 24, 60, 60][i],
    ),
  );
const utc = (t) => new Date(t).toISOString().slice(11, 16) + " UTC";
function chime() {
  if (!sound) return;
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime;
  o.frequency.value = 660;
  g.gain.setValueAtTime(0.08, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(t + 0.61);
}
$("sound").onclick = () => {
  audio ??= new AudioContext();
  audio.resume();
  sound = !sound;
  $("sound").setAttribute("aria-pressed", sound);
  chime();
};
$("full").hidden = !document.fullscreenEnabled;
$("full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : $("sky").requestFullscreen();
$("left").onclick = () => earth.move(-30);
$("right").onclick = () => earth.move(30);
// Route cards and the replay should land on the same pins as city search.
const route = stops.map(
  (stop) =>
    cities.find((city) => city.name === stop.name && city.at === stop.at) ??
    stop,
);
let displayed = home,
  dismissed = -1,
  holding = false;
const next = (i) => route[Math.max(0, Math.min(i, route.length - 1))];
$("focus").onclick = () => earth.show(displayed, previous);
function status() {
  $("network").textContent =
    begin !== null
      ? "▷  Replay · local"
      : preview
        ? "Local preview"
        : connected
          ? "●  Harper synced"
          : samples.length
            ? "Offline · last sync"
            : "Device time";
  $("launch").innerHTML =
    begin === null && !preview
      ? "<span>✳</span> Launch a firework"
      : "<span>✳</span> Local firework";
}
function mode(t) {
  begin = t;
  dismissed = -1;
  holding = false;
  previous = -1;
  lastTick = -1;
  $("replay").setAttribute("aria-pressed", t !== null);
  $("live").setAttribute("aria-pressed", t === null);
  $("replay").textContent = t === null ? "▷  60s replay" : "↻  Restart replay";
  $("note").textContent = "";
  status();
}
$("live").onclick = () => mode(null);
$("replay").onclick = () => {
  globalThis.adventPulse?.("replay");
  mode(performance.now());
};
let highWater = -1;
function tick(t) {
  const now = begin === null ? t + offset : replay(Math.max(0, t - begin));
  if (Math.floor(now / 1000) === lastTick) return;
  lastTick = Math.floor(now / 1000);
  const {
    count: i,
    celebrating,
    current,
    first,
  } = routeState(now, begin !== null);
  const done = now >= end,
    s = next(i);
  const hold = celebrating && dismissed !== i;
  const target = hold
    ? begin === null && selection.at === next(i - 1).at
      ? selection
      : next(i - 1)
    : begin === null
      ? selection
      : s;
  if (i !== previous || hold !== holding || target !== displayed) {
    const crossing =
      hold &&
      previous >= 0 &&
      i > previous &&
      (begin !== null || i > highWater);
    if (begin === null) highWater = Math.max(highWater, i);
    earth.show(target, i, previous < 0 || displayed !== target || crossing);
    displayed = target;
    holding = hold;
    if (crossing) {
      chime();
      const fast = begin !== null && !done;
      for (let j = 0; j < (done ? 12 : 4); j++)
        earth.fire(i + j, -j * (fast ? 55 : 145), j, fast);
    }
    previous = i;
    $("caption").textContent = done
      ? "31 DAYS · 31 SYSTEMS · ONE RUNTIME"
      : "NEW YEAR’S EVE  /  2027";
    $("count").textContent = i;
    $("cities").replaceChildren(
      ...route.slice(first, first + 6).map((stop) => {
        const b = document.createElement("button");
        b.textContent = stop.name;
        const small = document.createElement("small");
        const active = stop === route[current];
        if (active && (!done || celebrating))
          b.setAttribute("aria-current", "step");
        small.textContent =
          (active && celebrating
            ? "Midnight · "
            : active && !done
              ? "Next · "
              : stop.at <= now
                ? "✓ "
                : "") + utc(stop.at);
        b.append(small);
        b.onclick = () => choose(stop);
        return b;
      }),
    );
  }
  const prefix = done
    ? "Happy New Year from"
    : hold
      ? "Happy New Year in"
      : begin !== null
        ? "Next midnight in"
        : target === home
          ? "Your midnight ·"
          : target.at <= now
            ? "Happy New Year in"
            : "Midnight in";
  const name = done ? "Harper!" : target.name;
  if ($("prefix").textContent !== prefix) $("prefix").textContent = prefix;
  if ($("city").textContent !== name) $("city").textContent = name;
  $("home").setAttribute("aria-pressed", begin === null && target === home);
  $("clock").innerHTML = parts(target.at - now)
    .map(
      (p, j) =>
        "<div>" +
        p +
        "<small>" +
        ["DAYS", "HRS", "MIN", "SEC"][j] +
        "</small></div>",
    )
    .join("");
  $("local").textContent = done
    ? "The world has welcomed 2027. Replay the journey anytime."
    : begin !== null
      ? "Replay · " + Math.ceil((60000 - t + begin) / 1000) + "s remaining"
      : hold
        ? "Back to your countdown shortly"
        : target === home
          ? (now >= home.at
              ? "Happy New Year! · "
              : utcOffset(home.at) + " · ") +
            "Next up: " +
            s.name
          : (target.approx ? "Approx. · " : "") +
            utcOffset(target.at) +
            " · " +
            localTime.format(target.at) +
            " your time";
  $("utc").textContent =
    new Date(now).toUTCString().slice(5, 12) + " · " + utc(now);
}
function frame(t) {
  tick(t);
  earth.draw(t);
  requestAnimationFrame(frame);
}
if (preview) {
  $("viewers").parentElement.textContent = "This browser only";
  $("total").textContent = 0;
}
status();
requestAnimationFrame(frame);
async function request(launch) {
  const start = performance.now();
  try {
    const r = await fetch("api/room", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ viewer, launch }),
      signal: AbortSignal.timeout(6500),
    });
    const data = await r.json(),
      received = performance.now();
    if (!r.ok) {
      if (r.status === 422) {
        $("note").textContent = data.message;
        return;
      }
      throw Error();
    }
    if (!launch) {
      samples.push({ received, rtt: received - start, server: data.now });
      samples = samples.filter((a) => received - a.received < 60000).slice(-12);
      offset = estimate(samples);
    }
    connected = true;
    $("viewers").textContent = data.viewers;
    if (data.total >= latest) {
      $("total").textContent = data.total;
      for (const f of data.flashes)
        if (f.seq > latest && begin === null) {
          earth.fire(f.seq, data.now - f.at);
          if (f.seq === data.total) chime();
        }
      latest = data.total;
    }
    if (launch) $("note").textContent = "Shared with the crowd.";
  } catch {
    connected = false;
    if (launch) $("note").textContent = "Launch unconfirmed. Reconnecting…";
  }
  status();
}
async function refresh() {
  if (busy || document.hidden) return;
  busy = true;
  await request();
  busy = false;
}
if (!preview) {
  const stream = new EventSource("api/events/live");
  let timer;
  stream.onmessage = () => {
    if (!timer)
      timer = setTimeout(() => {
        timer = null;
        refresh();
      }, 350);
  };
  setInterval(refresh, 4000);
  document.addEventListener("visibilitychange", refresh);
  refresh();
  setTimeout(refresh, 500);
  setTimeout(refresh, 1400);
}
let personal = 0;
$("launch").onclick = async () => {
  earth.show(displayed, Math.max(0, previous));
  if (begin !== null || preview) {
    globalThis.adventPulse?.("local");
    earth.fire(++personal, 0, personal - 1);
    if (preview) $("total").textContent = personal;
    chime();
    return;
  }
  $("launch").disabled = true;
  $("note").textContent = "Sending…";
  await request(id());
  setTimeout(() => ($("launch").disabled = false), 2000);
};
