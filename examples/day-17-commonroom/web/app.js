import {
  atSlot,
  hash,
  owner,
  workload,
  plan,
  position,
  slots,
} from "./placement.js";
const $ = (s) => document.querySelector(s);
const colors = [
  "#97e6c4",
  "#b4afff",
  "#f5b7ce",
  "#f3ce89",
  "#89d6fa",
  "#d09be7",
  "#c2e897",
];
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const number = (n) => Math.round(n).toLocaleString("en-US");
let guest,
  feed,
  mirror,
  key,
  mode = "live",
  stage = 0,
  method = "ring",
  pages = [""],
  seq = 0,
  busy = false;
try {
  guest = JSON.parse(localStorage.getItem("commonroom-guest"));
} catch {}
const author = (id) =>
  feed.profiles.find((p) => p.id === id)?.name || "Former neighbor";
const label = (i) => "S" + (i + 1);
const notice = (s) => ($("#notice").textContent = s);
async function request(path, body) {
  const r = await fetch(
    path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "content-type": "application/json", "X-Advent-Day": "17" },
          body: JSON.stringify(body),
        },
  );
  const data = await r.json();
  if (!r.ok)
    throw Error(
      data.message || data.title || "Request failed. Try again shortly.",
    );
  return data;
}
const api = (action, data = {}) => request("/day/6/api/" + action, data);
const heart =
  '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path d="M12 21 3 12C-3 4 7 0 12 6 17 0 27 4 21 12Z"/></svg>';
const comment =
  '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none"><path d="M21 11a9 9 0 0 1-12 8.5L3 21l1.5-5A9 9 0 1 1 21 11Z"/></svg>';
function renderFeed() {
  const focus = document.activeElement;
  const old = focus.closest("article")?.dataset.id,
    action = focus.dataset.action;
  $("#profile").textContent = guest ? "New post +" : "Join as guest";
  $("#feed").innerHTML =
    feed.entries
      .map((p) => {
        const i = owner(p.id),
          name = author(p.author),
          initials = name
            .split(" ")
            .slice(0, 2)
            .map((w) => w[0])
            .join("");
        return `<article data-id="${esc(p.id)}" style="--tone:${colors[i]}" class="${key === p.id ? "selected" : ""}">
 <div class="row"><button class="person" data-action="inspect"><span class="avatar" style="--tone:${colors[hash(p.author) % 6]}">${esc(initials)}</span><span class="name">${esc(name)}<small>${new Date(p.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</small></span></button><span class="tag">${label(i)}</span></div>
 <p class="story">${p.kind === "reshare" ? "Reshared · " : ""}${esc(p.text || p.original?.text || p.link || "Shared a photo")}</p>
 ${p.photo ? `<img loading="lazy" alt="Commonroom illustration" src="/day/6/api/photo/${encodeURIComponent(p.photo)}">` : ""}
 <div class="actions"><button data-action="like" aria-label="${p.liked ? "Unlike" : "Like"} · ${p.likes}" aria-pressed="${p.liked}" class="${p.liked ? "liked" : ""}" style="fill:${p.liked ? "currentColor" : "none"}">${heart} ${p.likes}</button><button data-action="thread" aria-label="Comments · ${p.comments}">${comment} ${p.comments}</button><button data-action="trace">${key === p.id ? "Tracing ✓" : "Trace →"}</button></div></article>`;
      })
      .join("") || "No posts yet.";
  if (old)
    Array.from($("#feed").children)
      .find((a) => a.dataset.id === old)
      ?.querySelector('[data-action="' + action + '"]')
      ?.focus({ preventScroll: true });
  $("#prev").disabled = pages.length === 1;
  $("#next").disabled = !feed.next;
  $("#page").textContent = "Page " + pages.length;
}
let previousGuest;
async function refresh() {
  const ticket = ++seq;
  try {
    const data = await api("state", {
      before: pages.at(-1),
      actor: guest?.profile.id,
    });
    const view = await request("/day/17/api/partitions", {});
    if (seq !== ticket) return;
    if (view.revision !== data.revision) {
      setTimeout(refresh, 500);
      return;
    }
    const unchanged =
      feed?.revision === data.revision &&
      feed.entries[0]?.id === data.entries[0]?.id &&
      guest?.profile.id === previousGuest;
    previousGuest = guest?.profile.id;
    if (unchanged && !$("#sync").textContent.includes("Retrying")) return;
    feed = data;
    mirror = view;
    if (!feed.entries.some((p) => p.id === key)) {
      key = feed.entries[0]?.id;
      if (mode !== "grow") selectedServer = selectedSlot = null;
    }
    if ($("#sync").textContent.includes("Retrying")) notice("");
    $("#sync").textContent = "● Feed synced";
    renderFeed();
    inspect();
  } catch (e) {
    if (seq === ticket) {
      $("#sync").textContent = "Retrying…";
      notice(e.message);
      setTimeout(refresh, 5000);
    }
  }
}
const sum = (list) => list.reduce((a, b) => a + b, 0);
const pct = (a, b) => ((100 * a) / (b || 1)).toFixed(1) + "%";
const btn = (id, text, primary = false) =>
  `<button class="${primary ? "primary" : ""}" data-choice="${id}">${text}</button>`;
const statusLine = (text) =>
  `<div class="eyeline ${["hot", "grow"].includes(mode) ? "model" : "real"}">${text}</div>`;
const colorText = (i, text) =>
  `<strong style="color:${colors[i]}">${text}</strong>`;
let selectedServer = null,
  selectedSlot = null;
const currentOwner = (s) => (run?.copied.has(s.slot) ? s.to : s.from);
function machines(counts, active, large = false, unit = "likes", base = null) {
  return `<div class="servers ${base ? "traffic" : ""} ${large ? "large" : ""}" style="--count:${counts.length}" aria-label="Illustrated servers">${counts
    .map(
      (count, i) => `
 <button data-server="${i}" class="${base && count > 10000 ? "overload" : base && count > 8000 ? "warning" : ""}" style="--t:${colors[i]}" aria-pressed="${active === i}" aria-label="Server ${i + 1}, ${number(count)} ${unit}${base ? ", " + count / 100 + "% capacity, " + number(count - base) + " extra per second" : ""}">
 <span class="rack" aria-hidden="true">${"<i><b></b></i>".repeat(3)}</span>
 <strong>Server ${i + 1}</strong>${base ? `<b>${count / 100}%</b><span class="track"><i style="width:${base / 160}%"></i><i style="width:${(count - base) / 160}%"></i></span><small>+${number(count - base)}/s</small>` : `<small>${number(count)} ${unit}</small>`}
 </button>`,
    )
    .join("")}</div>`;
}
function arc(slot, r, width, color) {
  const length = (2 * Math.PI * r) / slots;
  return `<circle cx="150" cy="150" r="${r}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="${length - 1.7} ${length * (slots - 1) + 1.7}" transform="rotate(${(360 * slot) / slots - 90 + 0.4} 150 150)"/>`;
}
function ring(
  slices,
  active,
  caption,
  headline,
  sub,
  focusSlot = selectedSlot,
  traffic = false,
) {
  const point = (a, r) =>
    [150 + r * Math.sin(a), 150 - r * Math.cos(a)].join(" ");
  const pieces = slices
    .map((s) => {
      const i = currentOwner(s),
        chosen = focusSlot === s.slot,
        lit = active === null || i === active;
      const start = (2 * Math.PI * s.slot) / slots,
        end = (2 * Math.PI * (s.slot + 1)) / slots;
      const target = `M${point(start, 81)} L${point(start, 148)} A148 148 0 0 1 ${point(end, 148)} L${point(end, 81)} Z`;
      const [nx, ny] = point((start + end) / 2, run ? 118 : 111).split(" ");
      const desc =
        "Spot " +
        (s.slot + 1) +
        ", Server " +
        (i + 1) +
        ", " +
        (run ? run.source[s.slot] : s.likes) +
        (traffic ? " extra likes per second" : " likes");
      return `<g role="button" aria-label="${desc}" aria-pressed="${chosen}" data-slot="${s.slot}" tabindex="${s.slot === (focusSlot ?? 0) ? 0 : -1}">
 <title>${desc}</title>
 <g opacity="${lit ? 1 : 0.22}">${arc(s.slot, run ? 118 : 111, run ? 21 : 37, colors[i])}
 ${run ? arc(s.slot, 94, 10, colors[s.from]) : ""}
 <text x="${nx}" y="${ny}" fill="#191424" font-size="10" text-anchor="middle" dominant-baseline="central" font-weight="bold">${s.slot + 1}</text></g>
 ${run && s.from !== s.to ? arc(s.slot, 134, 4, run.copied.has(s.slot) ? "#fff" : "#ff9cbd") : ""}
 ${traffic && s.likes ? `<circle cx="150" cy="66" r="6" opacity="${lit ? 1 : 0.3}" fill="#ff95b5" stroke="#301633" stroke-width="2" transform="rotate(${(360 * (s.slot + 0.5)) / slots} 150 150)"/>` : ""}
 ${chosen ? arc(s.slot, 141, 7, "#fff") : ""}
 <path class="slice" d="${target}" fill="transparent"/></g>`;
    })
    .join("");
  return `<svg class="ring" viewBox="0 0 300 300" role="group" aria-label="42 numbered spots. Select a spot or use the arrow keys.">
 <circle cx="150" cy="150" r="79" fill="#201a2e" stroke="#493957"/>${pieces}
 <g text-anchor="middle" fill="#c9bcd7"><text x="150" y="123" font-size="12">${esc(caption)}</text><text x="150" y="160" fill="${active === null ? "white" : colors[active]}" font-size="26" font-weight="500">${esc(headline)}</text><text x="150" y="185" font-size="12">${esc(sub)}</text></g></svg>`;
}
function slotList(slices, active, focusSlot) {
  const owned = slices.filter((s) => currentOwner(s) === active);
  const list = owned
    .map(
      (s) =>
        `<button data-slot="${s.slot}" aria-label="Inspect spot ${s.slot + 1}" aria-pressed="${focusSlot === s.slot}">${s.slot + 1}</button>`,
    )
    .join("");
  return `<div class="slotlist" style="--t:${colors[active]}">${list || "No spots here yet."}</div>`;
}
function selection(slices, active, counts, focusSlot = selectedSlot) {
  const s = slices[focusSlot];
  const likes = s ? (run ? run.source[s.slot] : s.likes) : counts[active];
  const matched = feed.entries.filter((p) =>
    s
      ? position(p.id) === s.slot
      : currentOwner(slices[position(p.id)]) === active,
  );
  const text = s
    ? `Spot ${s.slot + 1} · ${likes} ${likes === 1 ? "like" : "likes"}`
    : `${counts[active]} likes across ${slices.filter((v) => currentOwner(v) === active).length} spots`;
  return `<div class="mapinfo"><strong style="color:${colors[active]}">Server ${active + 1}</strong><p>${text}</p>
 ${slotList(slices, active, focusSlot)}
 <p>${run ? (s ? (s.from === s.to ? "This spot stays put." : `Server ${s.from + 1} → Server ${s.to + 1} · ${run.copied.has(s.slot) ? "copied" : "planned"}`) : "Select a number to check its move.") : matched.length ? `${matched.length} matching ${matched.length === 1 ? "post" : "posts"} on this feed page.` : "No posts on this feed page match. Counts include replies and older posts."}</p></div>`;
}
function tracePost(p) {
  return `<div class="postref"><span>Post by <b>${esc(author(p.author))}</b> · ${p.likes} ${p.likes === 1 ? "like" : "likes"}</span><button data-choice="another">Next post →</button></div>`;
}
function live(p, entries) {
  const i = owner(key),
    slot = position(key),
    counts = mirror.groups.map((g) => sum(Object.values(g)));
  const { slices } = plan(entries, "ring");
  const active =
    selectedSlot !== null ? slices[selectedSlot].from : (selectedServer ?? i);
  const group = mirror.groups[active];
  const total = sum(counts);
  const start = statusLine("Real counts · Illustrated servers");
  if (mode === "live") {
    const examples = feed.entries.filter((e) => owner(e.id) === active);
    return (
      start +
      `<h3>Six computers share one job</h3>
 <p class="introtext">We split ${total} likes into six groups. Pick a server to see the posts in its group. Each post’s likes stay together, so one server can answer “How many?”</p>
 ${machines(counts, active, true)}
 <div class="lesson"><strong>${colorText(active, "Server " + (active + 1))} · ${counts[active]} likes</strong>
 <p>${Object.keys(group).length} posts and replies have likes in this group. ${examples.length ? "Look for the highlighted posts in the feed. Choose one below to trace it." : "This page has no posts in this group. Try another server or browse older posts."}</p>
 <div class="samples">${examples
   .slice(0, 3)
   .map(
     (e) =>
       `<button data-post="${esc(e.id)}">${esc(author(e.author))} · ${esc((e.text || "Shared post").slice(0, 38))} →</button>`,
   )
   .join("")}</div></div>
 <div class="controls">${btn("numbers", "How does a post find its server? →", true)}</div>`
    );
  }
  if (mode === "numbers") {
    const h = hash(key);
    return (
      start +
      `<h3>How does a post find its server?</h3>
 <p class="introtext">We give each server seven numbered spots, making 42 in all. A post always lands on the same spot, even when its like count changes.</p>
 ${tracePost(p)}
 <ol class="math">
 <li><small>Post ID</small><code>${esc(key)}</code></li>
 <li><small>Turn the ID into a number using a rule called a hash</small><b>${number(h)}</b></li>
 <li><small>Divide by 42. The remainder is ${h % 42}. Add 1 to count from 1.</small><b>Spot ${slot + 1} of 42</b></li>
 <li><small>Look up who owns spot ${slot + 1}</small>${colorText(i, "Server " + (i + 1))}</li>
 </ol>
 ${machines(counts, i)}
 <p class="keynote">Each server owns seven numbers. Choose a server to see its numbers on the ring.</p>
 <div class="controls">${btn("map", "Show this post on the ring →", true)}</div>`
    );
  }
  const overview = selectedServer === null && selectedSlot === null;
  const focus = overview ? slot : selectedSlot;
  const selected = focus === null ? null : slices[focus];
  const matches = feed.entries.filter((e) =>
    selected ? position(e.id) === focus : owner(e.id) === active,
  );
  const example = overview
    ? p
    : (matches.find((e) => e.id === key) ?? matches[0]);
  return (
    start +
    `<h3>One circle, six servers</h3>
 <p class="introtext">Bend the numbers 1–42 into a circle, starting at the top and counting clockwise. Each color belongs to one server. Select a server to light up all seven of its spots, or tap a spot to find its server.</p>
 ${overview ? tracePost(p) : `<div class="postref"><span>Inspecting <b>${selected ? "spot " + (focus + 1) : "Server " + (active + 1)}</b></span>${btn("all", "Show all colors")}</div>`}
 <div class="chart">${ring(slices, overview ? null : active, selected ? "Spot " + (focus + 1) : "Seven spots", "Server " + (active + 1), (selected ? selected.likes : counts[active]) + " likes", focus)}${selection(slices, active, counts, focus)}</div>
 ${machines(counts, active)}
 ${
   !overview && matches.length
     ? `<div class="samples"><span class="tiny">MATCHING POSTS ON THIS PAGE</span>${matches
         .slice(0, 3)
         .map(
           (e) =>
             `<button data-post="${esc(e.id)}">Trace ${esc(author(e.author))} · ${esc((e.text || "Shared post").slice(0, 30))} →</button>`,
         )
         .join("")}</div>`
     : ""
 }
 <p class="keynote">${overview ? "The white mark traces this post. The center counts all likes at this spot, including other posts." : "The lit spots belong to the same server. Select a number to see the likes there."} Scattered spots let each server hand off a small share when another joins.</p>
 <div class="controls">${example ? `<button class="primary" data-viral="${esc(example.id)}">Make ${esc(author(example.author))}’s post go viral →</button>` : btn("all", "Return to the original post →", true)}</div>`
  );
}
function viral(p) {
  const n = stage === 3 ? 7 : 6;
  const { base, counters, rates, reads, slow } = workload(
    key,
    n,
    stage >= 2,
    stage > 0,
  );
  const home = position(key);
  const slices = Array.from({ length: slots }, (_, slot) => ({
    slot,
    from: atSlot(slot, n),
    likes: 0,
  }));
  for (const c of counters) slices[c.slot].likes = c.rate;
  const focus = selectedSlot ?? (selectedServer === null ? home : null);
  const active = selectedServer ?? slices[focus].from;
  const rate = rates[active];
  const here = counters.filter((c) => c.server === active);
  const hot = rates.flatMap((r, i) => (r > 8000 ? [i + 1] : []));
  const steps = [
    [
      "Start with an ordinary day",
      "Each server handles 5,600 likes a second. Its limit is 10,000. Aim for less than 80% to leave room for spikes.",
      "Send 10,000 extra likes/s",
    ],
    [
      `Server ${hot[0]} is overloaded at 156%`,
      `All 10,000 extra likes per second go to one counter at spot ${home + 1}. That’s 5,600 more than Server ${hot[0]} can handle each second.`,
      "Split the count into 8 parts",
    ],
    [
      `Servers ${hot.join(" and ")} are at 81%`,
      "Each new like goes to just one of eight counters. We assign them to servers in turn. Two servers get a second counter, putting them just above our 80% target.",
      "Share the load across 7 shards",
    ],
    [
      "All seven servers are below 80%",
      "After rebalancing, each server handles 4,800 ordinary likes per second. The busiest takes two counters and reaches 73%. Readers add up all eight counts to get one total.",
      "Next · Watch the move →",
    ],
  ];
  const [title, copy, next] = steps[stage];
  const detail =
    selectedSlot !== null
      ? `Spot ${selectedSlot + 1} gets ${number(slices[selectedSlot].likes)} extra likes/s.`
      : here.length
        ? `${here.length} counter${here.length > 1 ? "s" : ""} on this server`
        : "No extra likes on this server.";
  return (
    statusLine("Simulation · No likes are saved") +
    `<h3>${title}</h3>
 <p class="introtext">${copy}</p>
 ${tracePost(p)}
 <div class="chart">
 ${ring(slices, selectedSlot === null && selectedServer === null ? null : active, "Server " + (active + 1), rate / 100 + "%", "+" + number(rate - base) + " likes/s", focus, true)}
 <div class="mapinfo" aria-live="polite">
 ${colorText(active, "Server " + (active + 1))}<p>${number(base)} ordinary + ${number(rate - base)} extra<br><b>= ${number(rate)} likes/s</b></p>
 <p>${detail}</p>
 <div class="counterspots">${here.map((c) => `<button data-slot="${c.slot}" aria-pressed="${c.slot === focus}">Spot ${c.slot + 1} · +${number(c.rate)}/s</button>`).join("")}</div>
 </div></div>
 <p class="keynote">${stage ? `<span>● Each pink dot</span> counts ${number(counters[0].rate)} extra likes/s for this post.` : `The white mark shows this post at spot ${home + 1} on Server ${slices[home].from + 1}.`} Tap a spot or server to follow the likes. The dashed line marks 80%.</p>
 ${machines(rates, active, false, "likes per second", base)}
 <div class="controls">${btn("advance", next, true)}${stage ? btn("reset", "Start over") : ""}</div>
 <details><summary>What changes for readers?</summary><p>Opening this post needs ${reads} shard${reads === 1 ? "" : "s"}. About ${slow.toFixed(2)}% of all pages would be slow if this post got 10% of visits and each shard independently responded slowly 1% of the time. A page waits for the last answer.</p><p>These are calculated loads after each change. The next experiment shows how long moving data can take.</p></details>`
  );
}
let run = null,
  clock;
function newRun(entries) {
  clearTimeout(clock);
  const layout = plan(entries, method);
  return {
    ...layout,
    entries,
    copied: new Map(),
    phase: "ready",
    paused: false,
    extra: 0,
    source: layout.slices.map((s) => s.likes),
    destination: layout.slices.map((s) => (s.from === s.to ? s.likes : 0)),
  };
}
function tick() {
  if (!run || run.paused || mode !== "grow") return;
  if (run.phase === "copy") {
    const s = run.changes[run.copied.size];
    if (s) {
      run.destination[s.slot] = run.source[s.slot];
      run.copied.set(s.slot, s.likes);
    }
    if (run.copied.size === run.changes.length) run.phase = "check";
  } else if (run.phase === "check") {
    run.phase = run.source.every((v, i) => v === run.destination[i])
      ? "switch"
      : "failed";
  } else if (run.phase === "switch") run.phase = "done";
  inspect();
  schedule();
}
function schedule() {
  clearTimeout(clock);
  if (!run || run.paused || mode !== "grow") return;
  if (["copy", "check", "switch"].includes(run.phase))
    clock = setTimeout(
      tick,
      run.phase === "copy"
        ? Math.min(950, 240 + run.changes[run.copied.size].likes * 50)
        : 1400,
    );
}

function growth(entries) {
  if (!run) run = newRun(entries);
  const { slices, phase, copied, total, moving, paused, extra } = run;
  const complete = phase === "done",
    ready = phase === "ready",
    active = !complete && !ready && phase !== "failed";
  const moved = sum([...copied.values()]);
  const counts = Array(7).fill(0);
  for (const s of slices)
    counts[copied.has(s.slot) ? s.to : s.from] += run.source[s.slot];
  const activeServer =
    selectedSlot !== null ? currentOwner(slices[selectedSlot]) : selectedServer;
  const messages = {
    ready: [
      "Plan the move",
      method === "ring"
        ? "Each shard gives one of its seven spots to the new shard. All other spots keep their owners."
        : "This shortcut divides each post’s number by the shard count and uses the remainder. Switching from six to seven changes most answers.",
    ],
    copy: [
      "Copying groups · " + copied.size + " of " + run.changes.length,
      "The old layout still answers reads. Try a test like. The simulation records it in the old layout and carries it into the new one.",
    ],
    check: [
      "Checking every count",
      "The model compares all 42 positions, including any test likes you added. Reads still use the original layout.",
    ],
    switch: [
      "Counts match. Switching reads…",
      "The new layout is ready. Once readers switch, the old copies can be retired.",
    ],
    done: [
      "All " + number(total + extra) + " likes accounted for",
      "The new layout now answers reads in this simulation. " +
        number(total - moving) +
        " original likes stayed put. Try the other method with the same starting data.",
    ],
    failed: [
      "Counts differ",
      "The original layout is still in use. Reset to try again.",
    ],
  };
  const [title, copy] = messages[phase];
  return (
    statusLine("Simulation · Snapshot of " + total + " real likes") +
    `<h3>How much needs to move?</h3>
 <p class="introtext">Adding a seventh shard takes work. Pick a rule to preview the plan, then start the move. Nothing in Day 6 changes.</p>
 <div class="methods">${[
   ["ring", "Consistent hashing"],
   ["modulo", "Hash mod N"],
 ]
   .map(
     ([id, name]) =>
       `<button data-choice="${id}" aria-pressed="${method === id}" ${active ? "disabled" : ""}>${name}<small>${pct(plan(run.entries, id).moving, total)} would move</small></button>`,
   )
   .join("")}</div>
 <div class="chart">${ring(slices, activeServer, "Spots copied", copied.size + " / " + run.changes.length, moved + " of " + moving + " likes")}
 ${activeServer === null ? '<div class="mapinfo"><strong>Watch Server 7</strong><p>Pick a server below to see its current spots. Select a spot on the ring to see its old and new owners.</p></div>' : selection(slices, activeServer, counts)}</div>
 ${machines(counts, activeServer)}
  <p class="keynote">Inner ring = original. Outer ring = new copies. <span>Pink marks</span> show spots to move. They turn white as each group is copied.</p>
 <div class="lesson"><strong>${paused ? "Paused · " : ""}${title}</strong><p>${copy}</p>${extra ? `<p>Test likes received: ${extra} · New layout total: ${sum(run.destination)} / ${total + extra}</p>` : ""}</div>
 <div class="controls">${ready ? btn("start", "Start rebalancing →", true) : active ? btn("pause", paused ? "Resume" : "Pause", true) + (phase === "copy" ? btn("extra", "Add a test like") : "") : btn("again", "Replay", true)}${!ready ? btn("restart", "Reset") : ""}${complete ? btn("live", "Back to the feed") : ""}</div>
 <p class="keynote">Time is compressed for learning. The browser copies counts from a snapshot. A real move takes longer and must catch every new write.</p>`
  );
}
function inspect() {
  const p = feed?.entries.find((e) => e.id === key);
  if (!p) return;
  const entries = mirror.groups.flatMap((g) => Object.entries(g));
  const prev = document.activeElement;
  const focus = prev?.dataset.choice;
  const target =
    prev?.dataset.server !== undefined
      ? '[data-server="' + prev.dataset.server + '"]'
      : prev?.dataset.slot !== undefined
        ? (prev.matches("g") ? "g" : "button") +
          '[data-slot="' +
          prev.dataset.slot +
          '"]'
        : null;
  const idx = selectedServer ?? owner(key);
  const highlightedSlot =
    mode === "map" && selectedServer === null
      ? (selectedSlot ?? position(key))
      : null;
  for (const el of $("#feed").querySelectorAll("article")) {
    const id = el.dataset.id;
    const highlight = mode === "live" || mode === "map";
    const match =
      highlightedSlot !== null
        ? position(id) === highlightedSlot
        : owner(id) === idx;
    el.classList.toggle("belongs", highlight && match);
    el.classList.toggle("selected", id === key && (!highlight || match));
    el.querySelector('[data-action="trace"]').textContent =
      id === key && (!highlight || match) ? "Tracing ✓" : "Trace →";
  }
  const opened = $("#inspect details")?.open;
  $("#inspect").innerHTML = ["live", "numbers", "map"].includes(mode)
    ? live(p, entries)
    : mode === "hot"
      ? viral(p)
      : growth(entries);
  if (opened && $("#inspect details")) $("#inspect details").open = true;
  if (target) $("#inspect " + target)?.focus({ preventScroll: true });
  if (focus)
    $('#inspect [data-choice="' + focus + '"]')?.focus({ preventScroll: true });
}
function setMode(m) {
  if (!feed) return;
  if (mode !== m) {
    clearTimeout(clock);
    run = null;
    selectedServer = selectedSlot = null;
    stage = 0;
    notice("");
  }
  mode = m;
  for (const b of $("#modes").children)
    b.setAttribute("aria-pressed", b.dataset.mode === mode);
  inspect();
}
$("#modes").onclick = (e) => {
  if (e.target.dataset.mode) setMode(e.target.dataset.mode);
};
function selectSpot(slot) {
  selectedSlot = slot;
  selectedServer = null;
  inspect();
}
$("#inspect").onkeydown = (e) => {
  const item = e.target.closest("g[data-slot]");
  if (!item) return;
  if (["Enter", " "].includes(e.key)) {
    e.preventDefault();
    selectSpot(Number(item.dataset.slot));
    return;
  }
  const delta = { ArrowRight: 1, ArrowDown: 1, ArrowUp: -1, ArrowLeft: -1 }[
    e.key
  ];
  if (!delta) return;
  e.preventDefault();
  const slot = (Number(item.dataset.slot) + delta + slots) % slots;
  selectSpot(slot);
  $('g[data-slot="' + slot + '"]').focus({ preventScroll: true });
};
function follow(id, m) {
  key = id;
  selectedServer = selectedSlot = null;
  setMode(m);
}
$("#inspect").onclick = (e) => {
  const viralPost = e.target.closest("[data-viral]");
  if (viralPost) {
    follow(viralPost.dataset.viral, "hot");
    $(".lab").scrollIntoView({ block: "start" });
    return;
  }
  const hit = e.target.closest("[data-slot],[data-server],[data-post]");
  if (hit) {
    if (hit.dataset.post) {
      follow(hit.dataset.post, mode === "map" ? "map" : "numbers");
      $(".lab").scrollIntoView({ block: "start" });
      return;
    }
    if (hit.dataset.slot !== undefined)
      return selectSpot(Number(hit.dataset.slot));
    if (mode === "numbers") setMode("map");
    selectedSlot = null;
    selectedServer =
      selectedServer === Number(hit.dataset.server)
        ? null
        : Number(hit.dataset.server);
    if (mode === "live" && selectedServer !== null)
      key = feed.entries.find((e) => owner(e.id) === selectedServer)?.id ?? key;
    inspect();
    if (mode === "hot")
      $("#inspect .chart").scrollIntoView({ block: "nearest" });
    return;
  }
  const c = e.target.closest("button")?.dataset.choice;
  if (!c) return;
  if (c === "all") return follow(key, "map");
  if (c === "another")
    return follow(
      feed.entries[
        (feed.entries.findIndex((e) => e.id === key) + 1) % feed.entries.length
      ].id,
      mode,
    );
  if (c === "numbers" || c === "map") {
    const post =
      c === "numbers" && selectedServer != null
        ? feed.entries.find((e) => owner(e.id) === selectedServer)
        : null;
    follow(post?.id || key, c);
    $(".lab").scrollIntoView({ block: "nearest" });
    return;
  }
  if (c === "hot" || c === "live" || (c === "advance" && stage === 3)) {
    setMode(c === "advance" ? "grow" : c);
    $(".lab").scrollIntoView({ block: "nearest" });
    return;
  }
  if (c === "advance" || c === "reset") selectedSlot = selectedServer = null;
  if (c === "advance") stage++;
  if (c === "reset") stage = 0;
  if (c === "ring" || c === "modulo") {
    selectedSlot = selectedServer = null;
    method = c;
    run = newRun(run.entries);
  }
  if (c === "restart") run = null;
  if (c === "again") run = newRun(run.entries);
  if (c === "start" || c === "again") run.phase = "copy";
  if (c === "pause") run.paused = !run.paused;
  if (c === "extra") {
    const slot = run.changes[run.extra % run.changes.length].slot;
    run.source[slot]++;
    if (run.copied.has(slot)) run.destination[slot]++;
    run.extra++;
  }
  inspect();
  if (mode === "hot" && (c === "advance" || c === "reset"))
    $("#inspect h3").scrollIntoView({ block: "nearest" });
  if (c !== "extra") schedule();
};

const dlg = $("#dialog");
function modal(html) {
  $("#content").innerHTML = html;
  $("#error").textContent = "";
  if (!dlg.open) dlg.showModal();
}
function compose(action, target, extra = "") {
  const join = action === "join";
  modal(`<h2>${join ? "Join Commonroom" : action === "post" ? "New post" : "Conversation"}</h2>${extra}<form id="write"><p>${join ? "Your name will be public on Day 6 and Day 17. This browser holds your guest key." : "Posting to Day 6 as " + esc(guest.profile.name)}</p>
 ${join ? '<input required name="value" maxlength="40" aria-label="Display name" placeholder="Display name">' : '<textarea required name="value" rows="3" maxlength="400" aria-label="Message" placeholder="Write something…"></textarea>'}
 <button class="primary">${join ? "Create guest profile" : action === "post" ? "Publish" : "Reply"}</button></form>`);
  $("#write").onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button"),
      value = e.target.elements.value.value;
    btn.disabled = true;
    try {
      if (join) {
        guest = await api("join", { name: value });
        localStorage.setItem("commonroom-guest", JSON.stringify(guest));
      } else
        await api(action, {
          actor: guest.profile.id,
          token: guest.token,
          target,
          text: value,
        });
      dlg.close();
      if (action === "post") {
        pages = [""];
        key = null;
        $("#feed").scrollTop = 0;
      }
      notice(
        join
          ? "Joined. You can now like or reply to a post."
          : "Saved in Commonroom.",
      );
      await refresh();
    } catch (err) {
      $("#error").textContent = err.message;
      btn.disabled = false;
    }
  };
}
$("#profile").onclick = () => compose(guest ? "post" : "join");
$("#feed").onclick = async (e) => {
  const article = e.target.closest("article");
  if (!article || busy) return;
  const id = article.dataset.id,
    action = e.target.closest("button")?.dataset.action;
  key = id;
  selectedSlot = selectedServer = null;
  notice("");
  for (const a of $("#feed").children) {
    a.classList.toggle("selected", a === article);
    a.querySelector('[data-action="trace"]').textContent =
      a === article ? "Tracing ✓" : "Trace →";
  }
  if (action === "trace") setMode(mode === "map" ? "map" : "numbers");
  else inspect();
  if (action === "trace" && innerWidth <= 920)
    $(".lab").scrollIntoView({ behavior: "smooth" });
  try {
    if (action === "thread") {
      const thread = await request(
        "/day/6/api/thread/" + encodeURIComponent(id),
      );
      const html = [thread.entry, ...thread.comments]
        .map(
          (p) =>
            `<p><strong>${esc(author(p.author))}</strong><br>${esc(p.text || p.original?.text || "Shared a post")}</p>`,
        )
        .join("");
      if (guest) compose("comment", id, html);
      else {
        modal(
          "<h2>Conversation</h2>" +
            html +
            '<button class="primary" id="join">Join to reply</button>',
        );
        $("#join").onclick = () => compose("join");
      }
    }
    if (action === "like") {
      if (!guest) return compose("join");
      busy = true;
      const start = performance.now();
      await api("like", {
        actor: guest.profile.id,
        token: guest.token,
        target: id,
      });
      const elapsed = Math.round(performance.now() - start);
      await refresh();
      notice(
        "Day 6 saved your reaction in " +
          elapsed +
          " ms · " +
          label(owner(id)) +
          " owns this count.",
      );
    }
  } catch (err) {
    notice(err.message);
  } finally {
    busy = false;
  }
};
$("#next").onclick = () => {
  if (feed.next) {
    pages.push(feed.next);
    $("#feed").scrollTop = 0;
    refresh();
  }
};
$("#prev").onclick = () => {
  if (pages.length > 1) {
    pages.pop();
    $("#feed").scrollTop = 0;
    refresh();
  }
};
let events, timer;
function connect() {
  events?.close();
  if (document.hidden) return;
  refresh();
  events = new EventSource("/day/6/api/events");
  events.onmessage = () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 200);
  };
}
document.addEventListener("visibilitychange", connect);
window.addEventListener("storage", (e) => {
  if (e.key === "commonroom-guest") location.reload();
});
setInterval(() => {
  if (!document.hidden) refresh();
}, 30000);
connect();
