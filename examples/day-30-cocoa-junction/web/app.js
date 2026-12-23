const $ = (id) => document.getElementById(id),
  add = (id, s) => $(id).insertAdjacentHTML("beforeend", s);
for (let j = 0; j < 29; j++)
  add(
    "forest",
    '<use href="#pine" transform="translate(' +
      j * 41 +
      " " +
      (110 + 55 * Math.sin(j * 7)) +
      ') scale(1.35)"/>',
  );
for (let j = 0; j < 5; j++)
  add(
    "cloud",
    '<circle class="steam" cx="570" cy="109" r="15" style="animation-delay:-' +
      j * 0.6 +
      's"/>',
  );
for (let j = 0; j < 14; j++)
  add(
    "lights",
    '<circle cx="' +
      (700 + j * 29) +
      '" cy="' +
      (194 + Math.sin(j * 0.72) * 5) +
      '" r="5" fill="' +
      ["#fff5ae", "#f88475", "#8cf1cb"][j % 3] +
      '"/>',
  );
for (let j = 0; j < 160; j++)
  add(
    "snow",
    '<circle class="flake" cx="' +
      Math.random() * 1130 +
      '" cy="' +
      (Math.random() * 460 - 100) +
      '" r="' +
      (1 + Math.random() * 1.5) +
      '" fill="white" opacity=".7" style="animation-delay:-' +
      Math.random() * 7 +
      's"/>',
  );
const attr = (id, key, v) => $(id).setAttribute(key, v);
const visible = (id, on) => attr(id, "visibility", on ? "visible" : "hidden");
const words = (id, s) => ($(id).textContent = s);
const colors = ["#b83750", "#167774", "#524595", "#c15f29", "#285d94"];
const seat = (i) => [41 + 42 * (i % 10), 151 + 47 * Math.floor(i / 10)];
const shelf = (i) => [728 + 35 * (i % 10), 369 + 35 * Math.floor(i / 10)];
const slot = (i) => 660 - 32 * i;
const guest = (i) => '<use href="#guest" color="' + colors[i % 5] + '"/>';
const mug = '<use href="#cup"/>';
const at = (x, y, body, s = 1) =>
  '<g transform="translate(' +
  x +
  " " +
  y +
  ") scale(" +
  s +
  ')">' +
  body +
  "</g>";
for (let x of [50, 158, 310, 414, 495, 562, 630])
  add("wheels", at(x, 244, '<use href="#wheel"/>', 0.62));
for (let i = 0; i < 20; i++) {
  const [x, y] = seat(i);
  add(
    "windows",
    at(
      x,
      y,
      '<rect x="-18" y="-21" width="36" height="40" rx="6" fill="#422941"/><g id="seat' +
        i +
        '"><rect x="-18" y="-21" width="36" height="40" rx="6" fill="#ffd371"/>' +
        at(-3, 5, guest(i), 0.78) +
        at(8, 15, mug, 0.71) +
        "</g>",
    ),
  );
  add("people", '<g id="p' + i + '">' + guest(i) + "</g>");
  if (i < 20)
    add("stock", at(...shelf(i), '<g id="m' + i + '">' + mug + "</g>"));
}
const buttons = [...$("options").children],
  pick = [true, false, false];
let animationId;
const conditions = [...$("conditions").children];
for (let i = 0; i < 200; i++) {
  const x = ((i * 151) % 1330) - 100,
    y = (i * 83) % 320;
  add(
    "gusts",
    '<path class="gust" stroke="#effaff" opacity=".8" stroke-linecap="round" stroke-width="' +
      (1 + (i % 3)) +
      '" style="animation-delay:-' +
      (i % 29) / 20 +
      's" d="M' +
      x +
      " " +
      y +
      'l-18 7"/>',
  );
}
let pending = null,
  reserve = 12,
  freezeAt = 5,
  prepared = [false, false],
  changeLog = [],
  initialSettings = "";
const settings = () => [...pick, storm, batch, express];
const settingNames = [
  "Second kettle",
  "Pip",
  "Flask",
  "Snow squall",
  "Batch brewing",
  "Express train",
];
const describe = () =>
  settings()
    .map((on, i) => (on ? settingNames[i] : ""))
    .filter(Boolean)
    .join(" · ") || "Maple alone";
let storm = false,
  batch = false,
  express = false,
  running = false,
  paused = false,
  t = 0,
  n = 0,
  q = 0,
  historyRuns = [],
  trace = [],
  elapsed = 0,
  last = 0;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const deadline = () => (express ? 10 : 12);
const kettleCount = () => 1 + Number(pick[0]);
const hands = () => 1 + Number(pick[1]);
const staffedCount = () => Math.min(kettleCount(), hands());
const owner = () => (pick[1] ? "Pip" : "Maple");
const flaskX = () => (pick[1] ? 1023 : 826);
const soloFlask = () => pick[2] && !pick[1] && reserve > 0;
function showReserve(left) {
  words("gaugeText", owner() + "’s flask · " + left + " / 12 cups");
  attr("level", "width", (284 * left) / 12);
}
const production = () =>
  soloFlask()
    ? "Flask only"
    : batch
      ? staffedCount() * 2 + " every 2s"
      : staffedCount() + " per sec";
function stationSigns(frozen = false) {
  const status = frozen ? "Frozen" : batch ? "Batch ×2" : "1 cup/s";
  attr(
    "mapleKettle",
    "transform",
    soloFlask() ? "translate(288 82) scale(.7)" : "translate(0 0)",
  );
  attr(
    "frost",
    "transform",
    soloFlask() ? "translate(288 82) scale(.7)" : "translate(0 0)",
  );
  words("staff", "Maple · " + (soloFlask() ? "Flask" : status));
  const right =
    pick[1] && pick[2]
      ? reserve
        ? "Pip · Flask"
        : "Pip · Empty"
      : pick[1]
        ? pick[0]
          ? "Pip · " + status
          : "Pip · Shared mugs"
        : pick[0]
          ? "Kettle idle"
          : "";
  words("brew", right);
}
function update(served, ready) {
  words("time", deadline() - t + "s");
  words("depth", ready + " ready");
  words("served", served + " / 20");
  words("waiting", 20 - served + " waiting for cocoa");
  words("label", ready + (ready === 1 ? " mug" : " mugs") + " on the counter");
  for (let i = 0; i < 20; i++) visible("m" + i, i < ready);
}
function lineup(start, offset = 0) {
  for (let i = 0; i < 20; i++) {
    visible("p" + i, i >= start);
    if (i >= start)
      attr(
        "p" + i,
        "transform",
        "translate(" + slot(i - start + offset) + " 395)",
      );
  }
}
function setup() {
  trace = [];
  changeLog = [];
  pending = null;
  reserve = 12;
  freezeAt = 5;
  prepared = [false, false];
  initialSettings = describe();
  t = n = 0;
  q = 0;
  $("train").classList.remove("away");
  for (let i = 0; i < 20; i++) visible("seat" + i, false);
  renderSettings();
  words("liveNote", "Try a live change. Each kettle needs a bear to pour.");
  $("liveNote").classList.remove("pending");
  words(
    "caption",
    pick[2]
      ? owner() + " will pour from the 12-cup flask."
      : "Each warm window is a passenger with cocoa.",
  );
  lineup(0);
  update(0, q);
}
function renderSettings() {
  visible("extra", pick[0]);
  visible("pip", pick[1]);
  visible("flaskStation", pick[2]);
  visible("gauge", pick[2]);
  attr(
    "fast",
    "transform",
    pick[2] ? "translate(12 15) scale(.67)" : "translate(0 0)",
  );
  attr("flaskStation", "transform", "translate(" + flaskX() + " 258)");
  attr("flask", "transform", "rotate(0)");
  showReserve(reserve);
  visible("ice", false);
  attr("ice2", "display", pick[0] ? "inline" : "none");

  visible("blizzard", storm);
  visible("fast", express);
  words("forecast", "❄ Snow squall · Freeze in seconds 5–8");
  words("duration", deadline());
  words("supply", production());
  words("capacity", hands() + " per sec");
  words(
    "target",
    "Target throughput · 20 passengers in " +
      deadline() +
      " seconds requires " +
      (20 / deadline()).toFixed(2) +
      " cups per second on average. If mugs pile up, serving is the bottleneck. If bears wait, check production.",
  );
  stationSigns();
  reflectControls(settings());
  if (running) return;
  if (pick[2]) {
    words(
      "story",
      pick[1]
        ? "Maple brews. Pip pours extra cups from the flask, even when the pipes freeze."
        : "Maple sets her kettle aside to pour from the flask. Hire Pip to keep brewing at the same time.",
    );
    return;
  }
  words(
    "story",
    storm
      ? "The kettles freeze for seconds 5–8. Can you keep serving without brewing?"
      : pick[0] && !pick[1]
        ? "Ring the bell, then hire Pip to get the second kettle pouring."
        : "Ring the bell to test your setup. Watch the line move as passengers board.",
  );
}
function reflectControls(values) {
  [...buttons, ...conditions].forEach((b, i) =>
    b.setAttribute("aria-pressed", values[i]),
  );
  words("tokens", 2 - values.slice(0, 3).filter(Boolean).length + " LEFT");
}
function choose(index) {
  const next = pending ? [...pending] : settings();
  if (
    index < 3 &&
    !next[index] &&
    next.slice(0, 3).filter(Boolean).length === 2
  ) {
    words("liveNote", "Both tokens spent. Turn off one upgrade to swap it.");
    return;
  }
  if (running && index === 5 && t >= 10) {
    words(
      "liveNote",
      "The express deadline has passed. Try it on your next run.",
    );
    return;
  }
  next[index] = !next[index];
  globalThis.adventPulse?.("change");
  if (!running) {
    [pick[0], pick[1], pick[2], storm, batch, express] = next;
    setup();
    if (index === 3) revealStand();
    return;
  }
  // Allow cancellation of an extension even during the last express tick.
  if (t === 9 && express && index === 5 && next[5]) {
    pending = null;
    reflectControls(settings());
    $("liveNote").classList.remove("pending");
    words("liveNote", "Express departure restored. Pending changes cancelled.");
    return;
  }
  // A switch is only meaningful if another second will run.
  if (n + tick().give >= 20 || t + 1 >= (next[5] ? 10 : 12)) {
    words(
      "liveNote",
      "Last handoff in progress. Change the setup for the next train.",
    );
    return;
  }
  pending = next;
  reflectControls(next);
  const edits = listChanges(next);
  if (!edits.length) pending = null;
  $("liveNote").classList.toggle("pending", !!pending);
  words(
    "liveNote",
    pending
      ? (paused ? "On resume, after this second" : "After second " + (t + 1)) +
          " · " +
          edits.join(" · ")
      : "Change cancelled. Your setup stays the same.",
  );
}
function listChanges(next) {
  const prev = settings();
  return next.flatMap((on, i) =>
    on === prev[i] ? [] : [settingNames[i] + (on ? " on" : " off")],
  );
}
function applyChanges() {
  if (!pending) return;
  const edits = listChanges(pending);
  if (pending[3] && !storm) freezeAt = t + 1;

  [pick[0], pick[1], pick[2], storm, batch, express] = pending;
  pending = null;
  const entry = "Second " + (t + 1) + " · " + edits.join(" · ");
  changeLog.push(entry);
  words("liveNote", entry);
  $("liveNote").classList.remove("pending");
  renderSettings();
  update(n, q);
}
[...buttons, ...conditions].forEach(
  (btn, i) => (btn.onclick = () => choose(i)),
);
function revealStand() {
  const scene = document.querySelector("#stand svg");
  if (running || scene.getBoundingClientRect().top < 0)
    scene.scrollIntoView({
      block: "start",
      behavior: reduced ? "instant" : "smooth",
    });
}
function lock(v) {
  running = v;
  $("stand").classList.toggle("live", v);
  $("go").disabled = v;
  $("pause").hidden = $("reset").hidden = !v;
  $("go").hidden = v;
}
const clamp = (x) => Math.min(1, Math.max(0, x));
function service(
  second,
  served,
  before,
  kettles,
  bears,
  storm,
  batch = false,
  freezeAt = 5,
  prepared = [false, false],
  flaskCups = 0,
) {
  const frozen = storm && second >= freezeAt && second < freezeAt + 4;
  const demand = 20 - served - before;
  const soloPour = bears === 1 && flaskCups > 0;
  const staffed = soloPour ? 0 : Math.min(kettles, bears);
  // Each staffed kettle needs two uninterrupted seconds for a batch.
  const brewing = [false, false];
  const cups = [0, 0];
  let fresh = 0;
  for (let i = 0; i < staffed && !frozen && fresh < demand; i++) {
    if (batch && !prepared[i]) {
      brewing[i] = true;
      continue;
    }
    cups[i] = Math.min(demand - fresh, batch ? 2 : 1);
    fresh += cups[i];
  }
  const needed = Math.max(0, Math.min(bears, 20 - served) - before - fresh);
  const poured = Math.min(needed, flaskCups);
  const give = Math.min(before + fresh + poured, bears);
  const ready = before + fresh + poured - give;
  return {
    before,
    staffed,
    frozen,
    fresh,
    poured,
    give,
    ready,
    cups,
    brewing,
  };
}
const tick = () =>
  service(
    t + 1,
    n,
    q,
    kettleCount(),
    hands(),
    storm,
    batch,
    freezeAt,
    prepared,
    pick[2] ? reserve : 0,
  );
// Independent stations can pour together. One spout can only fill one mug.
function pourPhase(progress, count) {
  if (!count || progress >= 1)
    return { index: count, tip: 0, flow: false, move: 1, filled: count };
  const index = Math.floor(progress * count);
  const phase = progress * count - index;
  const tip = clamp(Math.min(phase / 0.2, (0.76 - phase) / 0.2));
  return {
    index,
    tip,
    flow: phase >= 0.2 && phase < 0.56,
    move: clamp((phase - 0.57) / 0.4),
    filled: index + Number(phase >= 0.56),
  };
}
function draw(s) {
  const { cups, frozen, fresh, poured, give, ready, brewing } = tick();
  const pour = clamp(s / 0.5),
    pass = clamp((s - 0.5) / 0.23),
    walk = clamp((s - 0.73) / 0.27);
  let art = "";
  visible("ice", frozen);
  stationSigns(frozen);
  if (storm)
    words(
      "forecast",
      frozen
        ? "❄ Pipes frozen · Brewing stopped"
        : t >= freezeAt + 3
          ? "❄ Pipes thawed · Back online"
          : "❄ Snow squall · Freeze in seconds 5–8",
    );
  words("supply", frozen ? "Kettles offline" : production());
  if (batch && !frozen) {
    if (brewing[0]) words("staff", "Maple · Filling");
    if (brewing[1]) words("brew", "Pip · Filling");
  }
  // A mug stays directly under its spout until the stream stops.
  function fill(source, count, offset, lip, height) {
    const phase = pourPhase(pour, count);
    if (reduced || pour === 1) return 0;
    for (let i = 0; i < count && i <= phase.index; i++) {
      const move = i < phase.index ? 1 : phase.move;
      const [x, y] = shelf(q + offset + i);
      if (i === phase.index && phase.flow)
        art +=
          '<path class="' +
          source +
          '-stream" data-spout="' +
          source +
          '" d="M' +
          lip +
          " " +
          height +
          ' V284" fill="none" stroke="#642317" stroke-width="6" stroke-linecap="round"/>';
      art += at(lip + (x - lip) * move, 297 + (y - 297) * move, mug, 1.12);
    }
    return phase.tip;
  }
  for (let i = 0; i < 2; i++) {
    const x = 843 + i * 190;
    const source = i ? "extra" : "pot1";
    const tip = fill(source, cups[i], i ? cups[0] : 0, x - 52, 258);
    attr(
      source,
      "transform",
      "translate(0 " + -19 * tip + ") rotate(" + -23 * tip + " " + x + " 271)",
    );
    if (tip > 0)
      art += at(
        x - 70,
        279 - 13 * tip,
        '<ellipse rx="13" ry="9" fill="#be7247" stroke="#78382a" stroke-width="2"/>',
      );
    attr(
      i ? "pip" : "maple",
      "transform",
      "translate(0 " +
        (!reduced && i < give ? -10 * Math.sin(pass * Math.PI) : 0) +
        ")",
    );
  }
  if (pick[2]) {
    const x = flaskX();
    const tip = fill("flask", poured, fresh, x - 34, 248);
    attr(
      "flask",
      "transform",
      "translate(0 " + -22 * tip + ") rotate(" + -111 * tip + ")",
    );
    showReserve(reserve - (reduced ? 0 : pourPhase(pour, poured).filled));
    if (tip > 0)
      art += at(
        x - 17,
        259 - 15 * tip,
        '<ellipse rx="12" ry="8" fill="#b96b44" stroke="#78382a" stroke-width="2"/>',
      );
  }
  if (!reduced && pour === 1)
    for (let i = 0; i < give; i++) {
      const [x, y] = shelf(ready + i),
        end = slot(i),
        [sx, sy] = seat(n + i);
      const k = clamp(pass * 2),
        h = clamp(pass * 2 - 1),
        paw = 748 + 190 * i;
      if (pass < 1)
        art += at(
          x + (paw - x) * k + (end + 10 - paw) * h,
          y + (283 - y) * k + 114 * h,
          mug,
          1.3,
        );
      else
        art += at(
          end + (sx - end) * walk,
          395 + (sy - 395) * walk - 80 * Math.sin(walk * Math.PI),
          guest(n + i) + at(9, 8, mug, 0.8),
          1 - 0.24 * walk,
        );
    }
  $("motion").innerHTML = art;
  const boarded = pass === 1 && !reduced ? give : 0;
  lineup(n + boarded, boarded * (1 - walk));
  update(n + boarded, reduced || pour < 1 ? q : ready);
  if (poured) {
    words(
      "caption",
      owner() +
        " pours " +
        poured +
        (poured === 1 ? " cup from the flask." : " cups, one at a time."),
    );
    words(
      "story",
      frozen
        ? "The pipes are frozen. The flask needs no water because the cocoa is already hot."
        : pick[1]
          ? "Maple handles the kettle. Pip uses the flask to fill the remaining orders."
          : "Maple is using the flask. Hire Pip to run both stations at once.",
    );
    return;
  }
  words(
    "caption",
    frozen
      ? pick[0]
        ? "Frozen pipes! Both kettles share one supply."
        : "Frozen pipes! The kettle is offline."
      : pick[0] && !pick[1]
        ? "The second kettle is idle. Hire Pip to brew."
        : !give
          ? batch
            ? "Batch filling. No fresh mugs yet."
            : "No cocoa left. The line is stuck."
          : ready && hands() === 1
            ? "Watch the mugs pile up. Maple can only serve one."
            : give < hands()
              ? "Pip is waiting for another mug."
              : "Follow the red mugs to the train.",
  );
  words(
    "story",
    frozen
      ? give
        ? "The pipes froze. The bears are serving mugs already on the counter."
        : "No brewing, no reserve. Everyone has to wait."
      : pick[0] && !pick[1]
        ? "“I can only pour from one kettle at a time!” — Maple"
        : !give && batch
          ? "Batch in progress. No mugs are ready to serve this second."
          : ready && hands() === 1
            ? "“I’ve got plenty of cocoa, but only one pair of paws!” — Maple"
            : give < hands()
              ? "Only one mug is ready for the two bears this second."
              : "Every passenger with cocoa lights up a window on the train.",
  );
}
function commit() {
  const step = tick();
  trace.push({ ...step, design: describe(), bears: hands() });
  prepared = step.brewing;
  reserve -= step.poured;
  showReserve(reserve);
  attr("flask", "transform", "rotate(0)");
  q = step.ready;
  n += step.give;
  t++;
  for (let i = 0; i < n; i++) visible("seat" + i, true);
  $("motion").innerHTML = "";
  lineup(n);
  update(n, q);
}
function finish() {
  globalThis.adventPulse?.("finish");
  const flaskUsed = 12 - reserve;
  if (flaskUsed)
    words(
      "liveNote",
      "Flask · " + flaskUsed + " cups poured · " + reserve + " left",
    );
  words("time", t === deadline() ? "0s" : deadline() - t + "s early");
  for (const id of ["pot1", "extra", "maple", "pip"])
    $(id).removeAttribute("transform");
  pending = null;
  reflectControls(settings());
  $("liveNote").classList.remove("pending");
  if (!flaskUsed)
    words(
      "liveNote",
      changeLog.length
        ? "Live changes saved in the design review below."
        : "Try changing the setup during your next run.",
    );
  lock(false);
  words("go", "Run again ↻");
  words("waiting", n === 20 ? "All aboard!" : 20 - n + " missed out");
  words(
    "caption",
    n === 20
      ? "Every window is glowing!"
      : q
        ? q + " mugs left behind. The line moved too slowly."
        : pick[2] && !reserve
          ? "The flask is empty."
          : "No mugs left. Check the brewing rate.",
  );
  const advice = changeLog.length
    ? n === 20
      ? "Everyone boarded with cocoa. Check the review to see when your changes took effect."
      : 20 -
        n +
        " missed out. Compare the queue before and after your changes below."
    : n === 20
      ? storm
        ? "All 20 served. The reserve kept the line moving through the freeze."
        : "All 20 served. Try the same design in a snow squall."
      : hands() === 1
        ? "Maple can serve at most " +
          deadline() +
          " passengers. Hire Pip and keep both bears supplied."
        : storm
          ? "The freeze interrupted brewing. Try Pip with the insulated flask."
          : batch
            ? "The bears lost time between batches. Try a buffer or continuous brewing."
            : "Pip needs more cocoa. Add a kettle or start with the flask.";
  const previous = historyRuns[0];
  const delta = previous ? n - previous.n : 0;
  const comparison = delta
    ? Math.abs(delta) +
      (delta > 0 ? " more" : " fewer") +
      " served than last run. "
    : "";
  words("story", comparison + advice);
  const equipment =
    pick
      .map((on, i) => (on ? ["Extra kettle", "Pip", "Flask"][i] : ""))
      .filter(Boolean)
      .join(" + ") || "Maple alone";
  const name = [equipment, batch ? "Batch" : "", express ? "Express" : ""]
    .filter(Boolean)
    .join(" · ");
  historyRuns = [
    {
      name: changeLog.length ? "Live · " + name : name,
      n,
      q,
      t,
      storm: trace.some((step) => step.frozen),
      trace,
    },
    ...historyRuns.slice(0, 1),
  ];
  $("ticket").innerHTML = historyRuns
    .map(
      (r, i) =>
        "<article><b>" +
        (i ? "PREVIOUS" : "LATEST") +
        " · " +
        (r.storm ? "SQUALL" : "CLEAR") +
        "</b><br>" +
        r.name +
        " · <strong>" +
        r.n +
        "/20</strong><br>" +
        r.q +
        " mugs left · " +
        r.t +
        " seconds</article>",
    )
    .join("");
  reviewRun();
  $("train").classList.add("away");
}
function frame(now) {
  if (!running || paused) return;
  elapsed += Math.min(now - last, 100);
  last = now;
  if (elapsed >= 1000) {
    commit();
    elapsed -= 1000;
    if (n < 20 && (t < deadline() || (pending && !pending[5] && t < 12)))
      applyChanges();
    if (n === 20 || t >= deadline()) {
      finish();
      return;
    }
  }
  draw(elapsed / 1000);
  animationId = requestAnimationFrame(frame);
}
$("go").onclick = () => {
  globalThis.adventPulse?.("start");
  setup();
  lock(true);
  revealStand();
  paused = false;
  elapsed = 0;
  last = performance.now();
  words("pause", "Pause");
  words("liveNote", "Live · Toggle settings below. Changes start next second.");
  animationId = requestAnimationFrame(frame);
};
$("reset").onclick = () => {
  globalThis.adventPulse?.("reset");
  cancelAnimationFrame(animationId);
  lock(false);
  paused = false;
  elapsed = 0;
  $("motion").replaceChildren();
  for (const id of ["pot1", "extra", "maple", "pip"])
    $(id).removeAttribute("transform");
  setup();
  $("go").focus();
};
$("pause").onclick = () => {
  cancelAnimationFrame(animationId);
  paused = !paused;
  words("pause", paused ? "Resume" : "Pause");
  if (!paused) {
    last = performance.now();
    animationId = requestAnimationFrame(frame);
  }
};
function reviewRun() {
  words(
    "verdictTitle",
    "YOUR REVIEW · " +
      historyRuns[0].name.toUpperCase() +
      (historyRuns[0].storm ? " · SQUALL" : " · CLEAR"),
  );
  words(
    "verdict",
    n === 20
      ? "All 20 served in " + t + " seconds."
      : 20 - n + " passengers missed the deadline.",
  );
  const idle = trace.filter((step) => step.give < step.bears).length;
  const frozenSeconds = trace.filter((step) => step.frozen).length;
  const changes = $("changes");
  changes.hidden = !changeLog.length;
  changes.innerHTML = changeLog.length
    ? ["Started with " + initialSettings, ...changeLog]
        .map((entry) => "<li>" + entry + "</li>")
        .join("")
    : "";

  const reason =
    pick[0] && !pick[1]
      ? "The second kettle sat idle. Maple can operate only one kettle. Hire Pip to add a second producer and a second serving window."
      : n === 20
        ? storm
          ? "Your buffer carried service through the four-second outage. Would it last for a second train without a refill?"
          : "Throughput met the deadline. Test a shared failure next by switching on Snow squall."
        : "You finished " +
          n +
          " handoffs in " +
          t +
          " seconds with " +
          q +
          " mugs left. " +
          (hands() === 1
            ? "A single worker caps throughput at one passenger per second. A second bear can help if the queue stays supplied."
            : "The two bears ran below capacity for " +
              idle +
              " seconds. " +
              (storm
                ? "The frozen pipe stopped all producers. A buffer can keep workers busy."
                : batch
                  ? "Batching delayed the first handoff. Check second 1, then compare continuous brewing."
                  : "The kettle only produces one mug each second. Increase production or start with a reserve."));
  words(
    "evidence",
    changeLog.length
      ? "Average throughput was " +
          (n / t).toFixed(2) +
          " cups per second. The bears had spare capacity in " +
          idle +
          " of " +
          t +
          " seconds. Brewing was frozen for " +
          frozenSeconds +
          " seconds. " +
          (q
            ? "At departure, " + q + " mugs were still waiting for a handoff."
            : "No mugs were waiting at departure.") +
          " Use the slider to inspect each change."
      : reason,
  );
  $("second").max = t;
  const firstChange = trace.findIndex(
    (step) => step.design !== initialSettings,
  );
  $("second").value =
    firstChange >= 0 ? firstChange + 1 : storm ? 5 : batch ? 1 : t;
  inspectSecond();
}
function inspectSecond() {
  const run = historyRuns[0];
  const second = Number($("second").value);
  const { before, staffed, fresh, poured, give, ready, frozen } = (run?.trace ??
    sample)[second - 1];
  words(
    "traceTitle",
    (run
      ? "Last run · " + run.trace[second - 1].design
      : "Example · Two kettles and Maple") +
      " · Second " +
      second +
      " · " +
      staffed +
      " staffed " +
      (staffed === 1 ? "kettle" : "kettles") +
      (frozen ? " · Frozen pipes" : ""),
  );
  $("numbers").innerHTML = [
    ["Waiting mugs", before],
    ["Brewed", fresh],
    ["Flask", poured],
    ["Served", give],
    ["Left over", ready],
  ]
    .map(
      ([name, value]) =>
        "<div>" + name + "<br><strong>" + value + "</strong></div>",
    )
    .join("");
  words(
    "equation",
    before +
      " waiting + " +
      fresh +
      " brewed + " +
      poured +
      " poured from the flask − " +
      give +
      " served = " +
      ready +
      " left on the counter.",
  );
}
const sample = [];
for (let i = 0, waiting = 0, served = 0; i < 12; i++) {
  const step = service(i + 1, served, waiting, 2, 1, false);
  sample.push(step);
  waiting = step.ready;
  served += step.give;
}
$("second").oninput = inspectSecond;
inspectSecond();
setup();
