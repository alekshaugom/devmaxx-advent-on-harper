import {
  flightClock,
  flightTime,
  baseGear,
  maxGear,
  shiftGear,
  advance,
  initial,
  drop,
  lives,
  cooldown,
} from "./game.js";
import { draw, faces } from "./scene.js";
const $ = (selector) => document.querySelector(selector);
const name = $("#name"),
  go = $("#go"),
  message = $("#message"),
  list = $("#list");
const random = (items) => items[Math.floor(Math.random() * items.length)];
let key = Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) =>
  x.toString(16).padStart(2, "0"),
).join("");
let mine;
name.value =
  random(["Jolly", "Frosty", "Merry", "Cozy", "Snowy"]) +
  random(["Moose", "Elf", "Yeti", "Puff", "Pine"]) +
  Math.floor(Math.random() * 100);
try {
  key = localStorage.chimneyKey ||= key;
  mine = localStorage.chimneyId;
  name.value = localStorage.chimneyName || name.value;
} catch {}
let sound;
$("#sound").onclick = () => {
  if (sound) {
    sound.close();
    sound = null;
  } else sound = new AudioContext();
  $("#sound").textContent = sound ? "Sound on" : "Sound off";
  $("#sound").setAttribute("aria-pressed", Boolean(sound));
  tone(600);
};
function tone(hz, delay = 0) {
  if (!sound) return;
  const osc = sound.createOscillator(),
    gain = sound.createGain(),
    at = sound.currentTime + delay;
  osc.type = "triangle";
  osc.frequency.value = hz;
  gain.gain.setValueAtTime(0.16, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.24);
  osc.connect(gain).connect(sound.destination);
  osc.start(at);
  osc.stop(at + 0.25);
}
let board,
  offset = 0,
  onlyLive = false,
  retries = 0,
  expiry;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
function tick(el, to) {
  if (el.target === to) return;
  cancelAnimationFrame(el.frame);
  const from = el.value ?? 0,
    start = performance.now();
  el.target = to;
  function step(now) {
    const p = reduced ? 1 : Math.min(1, (now - start) / 350);
    el.value = Math.round(from + (to - from) * (1 - (1 - p) ** 3));
    el.textContent = el.value.toLocaleString("en-US");
    if (p < 1) el.frame = requestAnimationFrame(step);
  }
  step(start);
}
function render() {
  if (!board) return;
  const now = Date.now() + offset;
  const active = board.rows.filter((r) => r.level === level && r.end > now);
  clearTimeout(expiry);
  if (active.length)
    expiry = setTimeout(
      render,
      Math.min(...active.map((r) => r.end)) - now + 10,
    );
  const players = new Map();
  if (!onlyLive) {
    for (const r of [
      ...board.bests,
      ...board.rows.filter((r) => r.end <= now && r.score),
    ])
      if (r.level === level && (players.get(r.id)?.score ?? 0) < r.score)
        players.set(r.id, r);
  }
  for (const r of active) players.set(r.id, r);
  const rows = [...players.values()].sort(
    (a, b) =>
      b.score - a.score || a.start - b.start || a.id.localeCompare(b.id),
  );
  $("#live span").textContent = active.length;
  $("#empty").hidden = rows.length > 0;
  $("#empty b").textContent = onlyLive
    ? "No sleighs in the air"
    : "The first spot is yours to take";
  $("#empty small").textContent = onlyLive
    ? "Start a run to get things moving."
    : "Land a gift to set the first score.";
  const old = new Map(
    [...list.children].map((el) => [
      el.id,
      { el, y: el.getBoundingClientRect().top },
    ]),
  );
  for (const { el } of old.values()) if (!players.has(el.id)) el.remove();
  rows.forEach((r, i) => {
    const el = old.get(r.id)?.el ?? document.createElement("div");
    if (!el.id) {
      el.id = r.id;
      el.innerHTML =
        '<span class="rank"></span><span class="handle"></span><span class="points"></span>';
    }
    el.className =
      "row" + (mine === r.id ? " mine" : "") + (r.end > now ? " playing" : "");
    el.firstChild.textContent = "#" + (i + 1);
    el.children[1].textContent = r.name;
    tick(el.lastChild, r.score);
    if (list.children[i] !== el)
      list.insertBefore(el, list.children[i] ?? null);
  });
  const pos = rows.findIndex((r) => r.id === mine);
  $("#note").textContent =
    pos >= 0 && rows[pos].end > now
      ? "You’re #" +
        (pos + 1) +
        (pos
          ? " · " +
            (rows[pos - 1].score - rows[pos].score + 1) +
            " pts to pass " +
            rows[pos - 1].name
          : " · Leading the pack!")
      : "Live scores during play. Best scores between runs.";
  if (pos >= 0 && rows[pos].end > now) {
    const top = pos * 54;
    if (top < list.scrollTop || top + 54 > list.scrollTop + list.clientHeight)
      list.scrollTop = Math.max(0, top - list.clientHeight / 2);
  }
  if (!reduced)
    for (const el of list.children) {
      el.motion?.cancel();
      const delta = old.get(el.id)?.y - el.getBoundingClientRect().top;
      if (delta > 0 && el.classList.contains("playing")) {
        el.querySelector(".rank").animate(
          [
            { color: "#64eac3", transform: "translateY(-4px)" },
            { transform: "translateY(0)" },
          ],
          900,
        );
      }
      if (delta)
        el.motion = el.animate(
          [
            { transform: "translateY(" + delta + "px)" },
            { transform: "translateY(0)" },
          ],
          { duration: 520, easing: "cubic-bezier(.2,.8,.25,1)" },
        );
      else if (!old.has(el.id))
        el.animate([{ opacity: 0 }, { opacity: 1 }], 350);
    }
}
for (const id of ["all", "live"])
  $("#" + id).onclick = () => {
    onlyLive = id === "live";
    $("#all").setAttribute("aria-pressed", !onlyLive);
    $("#live").setAttribute("aria-pressed", onlyLive);
    list.scrollTop = 0;
    render();
  };
function connect() {
  const ws = new WebSocket(
    location.origin.replace(/^http/, "ws") + "/day/19/api/live",
  );
  const timer = setTimeout(() => ws.close(), 10000);
  ws.onmessage = (e) => {
    board = JSON.parse(e.data);
    offset = board.now - Date.now();
    clearTimeout(timer);
    retries = 0;
    $("#status").textContent = "Live";
    $("#status").className = "on";
    render();
  };
  ws.onclose = () => {
    clearTimeout(timer);
    $("#status").textContent = "Reconnecting";
    $("#status").className = "";
    setTimeout(connect, Math.min(15000, 800 * 2 ** retries++));
  };
}
connect();
async function post(data) {
  const r = await fetch("/day/19/api/play", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...data, key }),
    signal: AbortSignal.timeout(4000),
  });
  if (!r.ok) throw Error("Unable to save");
  return r.json();
}
let level = 0,
  round,
  state = initial(),
  event,
  seed = 0,
  stoppedAt = 0;
const villages = [...document.querySelectorAll(".villages button")];
function hud() {
  if (round && document.querySelector("#projected"))
    $("#projected").textContent =
      "This round · " + (state.score / 100).toFixed(2) + " SB";
  $("#score").textContent = state.score.toLocaleString("en-US");
  $("#count").textContent = state.hits;
  $("#combo").textContent = "×" + Math.min(5, state.streak || 1);
  faces(state.misses);
}
hud();
villages.forEach(
  (button, i) =>
    (button.onclick = () => {
      if (round) return;
      level = i;
      villages.forEach((b, j) => b.setAttribute("aria-pressed", j === level));
      state = initial();
      event = null;
      stoppedAt = 0;
      message.textContent = "";
      $("#level-tip").textContent = "Choose a level";
      go.textContent = "Play now";
      list.scrollTop = 0;
      hud();
      render();
    }),
);
// Keep a short queue of unacknowledged inputs. A slow request never blocks gameplay.
async function sync(run) {
  if (run.busy) return;
  run.busy = true;
  try {
    do {
      const { seq, queue, start, finished } = run;
      const action = finished ? "finish" : "update";
      const data = {
        action,
        start,
        seq,
        elapsed: run.elapsed,
        inputs: [...queue],
      };
      let ack;
      for (let attempt = 0; attempt < 2 && !ack; attempt++) {
        try {
          ack = await post(data);
        } catch {}
      }
      if (!ack) {
        if (run.finished) void wallet();
        message.textContent = run.finished
          ? "Couldn’t confirm the final score."
          : "Live scoring interrupted. Retrying…";
        if (run.queue.length >= 128) {
          end(false);
          message.textContent =
            "Connection lost. Your last confirmed score will stay on the board.";
        }
        return;
      }
      queue.splice(0, ack.seq - seq);
      run.seq = ack.seq;
      if (ack.award || finished) {
        await wallet(ack.award ?? ack.score ?? 0);
        return;
      }
      if (!run.finished) message.textContent = "";
    } while (run.queue.length || run.finished);
  } finally {
    run.busy = false;
    if (run.finished) go.disabled = false;
  }
}
const earnings = document.createElement("p");
earnings.style.cssText =
  "font:600 14px/1.5 system-ui;color:#fff3d1;background:#182c48;padding:12px 14px;border:1px solid #577691;border-radius:10px;display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin:8px 0";
earnings.setAttribute("aria-live", "polite");
const target = Number(new URLSearchParams(location.search).get("goal"));
let baseline,
  confirmedTotal = 0;
$("#message").after(earnings);
async function wallet(award) {
  try {
    const r = await fetch("/day/15/api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw Error();
    const w = await r.json();
    baseline ??= w.balance;
    const goal =
      Number.isSafeInteger(target) && target > 0
        ? Math.max(0, target - (w.balance - baseline))
        : 0;
    const left = document.createElement("span");
    left.textContent =
      award !== undefined
        ? "+" + (award / 100).toFixed(2) + " SB earned"
        : "100 points = 1 Santa Buck";
    left.style.color = "#ffda83";
    const balance = document.createElement("strong");
    balance.textContent = "Wallet · " + (w.balance / 100).toFixed(2) + " SB";
    const link = document.createElement("a");
    link.href = target ? "/day/23/#bag" : "/day/23/";
    link.textContent = target ? "Back to bag →" : "Spend at Santa & Co. →";
    const bank = document.createElement("a");
    bank.href = "/day/15/";
    bank.textContent = "View bank";
    bank.style.color = "#fff3d1";
    const credit = w.ledger.find((j) => j.kind === "game");
    const added = (credit?.amount || 0) - confirmedTotal;
    confirmedTotal = credit?.amount || 0;
    if (award > 0 && added < award) {
      left.textContent =
        "Score saved · wallet credit unconfirmed. Check your bank.";
    }
    if (award > 0 && credit && added >= award) {
      left.textContent =
        award.toLocaleString("en-US") +
        " points · +" +
        (award / 100).toFixed(2) +
        " SB deposited";
      try {
        localStorage.setItem(
          "santa.lastCredit",
          JSON.stringify({
            amount: award,
            at: credit.at,
            total: credit.amount,
          }),
        );
      } catch {}
    }
    link.style.cssText = "color:#92ffdf;margin-left:auto";
    const projected = document.createElement("span");
    projected.id = "projected";
    earnings.replaceChildren(left, balance, bank, link, projected);
    if (target > 0) {
      const note = document.createElement("span");
      note.textContent = goal
        ? goal.toLocaleString("en-US") + " more points to cover your bag"
        : "Your bag is covered!";
      note.style.flexBasis = "100%";
      earnings.append(note);
    }
  } catch {
    earnings.textContent =
      "Wallet unavailable. Open Santa’s Bank to check your balance.";
  }
}
const ready = navigator.locks
  ? navigator.locks.request("santa-wallet", () => wallet())
  : wallet();
async function start() {
  if (go.disabled || round) return;
  go.disabled = true;
  message.textContent = "";
  name.value = name.value.trim();
  villages.forEach((b) => (b.disabled = true));
  try {
    await ready;
    const data = await post({ action: "start", name: name.value, level });
    mine = data.id;
    seed = data.seed;
    try {
      localStorage.chimneyName = name.value;
      localStorage.chimneyId = mine;
    } catch {}
    earnings.querySelectorAll("a").forEach((a) => (a.hidden = true));
    earnings.firstChild.textContent = "Finish the round to bank these points.";
    round = {
      start: data.start,
      clock: performance.now(),
      queue: [],
      staged: [],
      flight: flightClock(),
      seq: 0,
      elapsed: 0,
    };
    state = initial();
    event = null;
    $("#penalty").textContent = "";
    hud();
    $("#level-tip").textContent = "← Slow down · Speed up →";
    $("#pace").hidden = false;
    showSpeed();
    $("#player").hidden = true;
    $("#quit").hidden = false;
    go.textContent = "Drop gift";
    name.blur();
    render();
    tone(440);
    tone(660, 0.1);
  } catch {
    villages.forEach((b) => (b.disabled = false));
    message.textContent =
      "Couldn’t start a run. Check your connection and try again.";
  } finally {
    go.disabled = false;
  }
}
function end(save = true) {
  if (!round) return;
  stoppedAt = flightTime(
    round.flight,
    Math.floor(performance.now() - round.clock),
  );
  stopChanging();
  $("#pace").hidden = true;
  round.finished = true;
  go.disabled = true;
  if (save) {
    earnings.firstChild.textContent = "Confirming wallet credit…";
    sync(round);
  } else void wallet();
  round = null;
  event = null;
  villages.forEach((b) => (b.disabled = false));
  $("#level-tip").textContent = "Try a different level";
  $("#player").hidden = false;
  $("#quit").hidden = true;
  go.textContent = "Play again";
  if (save)
    message.textContent =
      (state.misses === lives ? "Game over! " : "") +
      state.score.toLocaleString("en-US") +
      " points · " +
      state.hits +
      " delivered · Best streak " +
      state.best;
  tone(660);
  tone(520, 0.14);
  tone(880, 0.28);
}
$("#quit").onclick = () => end();
function showSpeed() {
  const { gear } = round.flight;
  $("#speed").textContent = "×" + gear / baseGear;
  $("#slower").disabled = gear === baseGear;
  $("#faster").disabled = gear === maxGear;
}
let repeat;
function stopChanging() {
  clearInterval(repeat);
  repeat = null;
}
function changeSpeed(direction) {
  if (!round) return;
  const { gear } = round.flight;
  if (gear + direction < baseGear || gear + direction > maxGear) {
    stopChanging();
    return;
  }
  const at = Math.floor(performance.now() - round.clock);
  round.flight = shiftGear(round.flight, at, direction);
  round.staged.push({ at, direction });
  showSpeed();
  tone(240 + round.flight.gear * 50);
}
function startChanging(direction) {
  stopChanging();
  changeSpeed(direction);
  repeat = setInterval(() => changeSpeed(direction), 350);
}
window.addEventListener("blur", stopChanging);
for (const [id, direction] of [
  ["#slower", -1],
  ["#faster", 1],
]) {
  const button = $(id);
  button.onpointerdown = (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    startChanging(direction);
  };
  button.onlostpointercapture = stopChanging;
  button.onclick = (e) => {
    if (!e.detail) changeSpeed(direction);
  };
}
function release() {
  if (!round) return;
  const at = Math.floor(performance.now() - round.clock);
  const t = flightTime(round.flight, at);
  if (t - state.last < cooldown || event?.next.seq > state.seq) return;
  event = drop(level, seed, state, t, round.flight.gear);
  round.staged.push(at);
  tone(320);
}
$("form").onsubmit = (e) => {
  e.preventDefault();
  round ? release() : start();
};
$("canvas").onpointerdown = (e) => {
  if (round) {
    e.preventDefault();
    release();
  }
};
window.onkeydown = (e) => {
  if (!round || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
    e.preventDefault();
    if (!e.repeat) startChanging(e.code === "ArrowRight" ? 1 : -1);
    return;
  }
  if (e.code !== "Space") return;
  e.preventDefault();
  if (!e.repeat) release();
};
window.onkeyup = (e) => {
  if (["ArrowLeft", "ArrowRight"].includes(e.code)) stopChanging();
};
setInterval(() => {
  if (round && !(event?.next.seq > state.seq)) sync(round);
}, 12000);
let lastFrame = -100;
function frame(now) {
  requestAnimationFrame(frame);
  if (!round && now - lastFrame < 50) return;
  lastFrame = now;
  const elapsed = round ? Math.floor(performance.now() - round.clock) : 0;
  const t = round ? flightTime(round.flight, elapsed) : stoppedAt;
  if (round) {
    const pending = event?.next.seq > state.seq;
    const landed = pending && t >= event.t + event.delay;
    const before = state;
    if (landed) {
      state = event.next;

      if (event.points) {
        tone(520 + Math.min(5, state.streak) * 60);
        if (event.perfect) tone(1040, 0.08);
      }
    }
    if (!pending || landed) {
      // Include a release and all mid-flight gear changes in the same replay.
      round.queue.push(...round.staged);
      round.staged.length = 0;
      round.elapsed = elapsed;
      state = advance(level, seed, state, t);
    }
    if (landed || before.misses !== state.misses) {
      if (before.misses !== state.misses) {
        tone(130);
        const penalty = Math.min(
          before.score,
          50 * (state.misses - before.misses),
        );
        $("#penalty").textContent = penalty ? "−" + penalty + " pts" : "Miss";
        clearTimeout(round.hidePenalty);
        round.hidePenalty = setTimeout(
          () => ($("#penalty").textContent = ""),
          900,
        );
      }
      hud();
      if (state.misses === lives) end();
      else sync(round);
    }
  }
  draw(
    t,
    reduced && !round ? 0 : now,
    level,
    seed,
    state,
    event,
    round ? round.flight.gear / baseGear : 1,
  );
}
requestAnimationFrame(frame);
