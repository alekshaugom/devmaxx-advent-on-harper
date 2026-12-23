import { scene, icon } from "./scene.js";
const $ = (id) => document.getElementById(id),
  panel = $("panel"),
  content = $("content");
import { generatePlan } from "./provider.js";
import { brief, designBrief, readPlan, surprise, question } from "./brief.js";
const gameLink =
  '<a class="game" href="/day/19/" target="_blank" rel="noopener noreferrer">Play Chimney Drop ↗</a>';
let joined = false;
async function join() {
  const r = await fetch("/day/15/api/join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw Error("Shared wallet unavailable. Retrying…");
  joined = true;
}
let state = {},
  active,
  replay,
  toastTimer,
  seq = 0,
  pending = false,
  group = "Homes",
  color = "cranberry";
const view = scene($("world"), select);
const time = (t) =>
  new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const button = (id, label, cls = "") =>
  '<button class="' + cls + '" id="' + id + '">' + label + "</button>";
const row = (a, b) =>
  '<div class="row"><span>' + a + "</span><b>" + b + "</b></div>";
function toast(msg) {
  if (panel.open) {
    $("feedback").textContent = msg;
    return;
  }
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 3800);
}
function bind(id, fn) {
  $(id).onclick = async () => {
    try {
      await fn();
    } catch (e) {
      toast(e.message);
    }
  };
}
async function api(action, extra = {}) {
  const r = await fetch("./api/town", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...extra }),
    signal: AbortSignal.timeout(9000),
  });
  if (r.status === 401) joined = false;
  const v = await r.json();
  if (!r.ok) throw Error(v.message || v.title || "Try again later.");
  return v;
}
function show(title, body) {
  stopGeneration();
  content.innerHTML =
    "<h2>" + title + "</h2>" + body + '<div id="feedback" role="alert"></div>';
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
panel.onclose = () => {
  stopGeneration();
  if ($("sample")) $("sample").value = "";
};
bind("close", () => panel.close());
bind("plus", () => view.adjust(1.25));
bind("minus", () => view.adjust(0.8));
bind("reset", () => view.adjust(0));
function draw() {
  if (!state.items) return;
  const { plan, wallet, history } = state;
  $("balance").textContent = wallet.balance.toFixed(2) + " SB";
  $("allowance").textContent =
    wallet.remaining + " / 80 tile edits left · rolling 24h";
  $("notice").textContent = history.length
    ? history[0].name + " · " + history[0].label
    : "Tap a building to inspect it";
  $("live").textContent = "Shared village · " + state.items.length + " objects";
  const tip = $("tip");
  tip.hidden = false;
  if (replay) {
    tip.innerHTML =
      "Village #" +
      replay.version +
      " &nbsp; " +
      button("back", "← Earlier") +
      button("next", "Later →") +
      button("stop", "Live");
    bind("back", () => step(1));
    bind("next", () => step(-1));
    bind("stop", () => {
      replay = null;
      draw();
    });
    $("back").disabled = replay.index === replay.events.length;
    $("next").disabled = !replay.index;
  } else if (plan) {
    active = null;
    const tiles = plan.tiles + (plan.tiles === 1 ? " tile" : " tiles");
    const proposal =
      plan.agent ||
      plan.imported ||
      sessionStorage.getItem("commonsImported") === plan.id;
    const stale = state.version !== plan.version,
      missing = +(plan.cost - wallet.balance).toFixed(2);
    tip.innerHTML =
      "<b>" +
      (proposal ? "AI proposal" : "Your plan") +
      " · " +
      tiles +
      " · " +
      plan.cost +
      " SB</b><br>" +
      (stale
        ? "Village changed. Replan. "
        : missing > 0
          ? missing + " SB short. " + gameLink
          : button("approve", "Accept", "mint")) +
      button("cancel", "Discard") +
      button("details", "See itemized list");
    const approve = async () => {
      const res = await api("commit", { id: plan.id });
      panel.close();
      await sync();
      toast("Built plan #" + res.version + " · " + res.cost + " SB spent");
    };
    bind("details", () => {
      show(
        "Plan details",
        plan.changes
          .map(({ item, action, price, id }) => {
            const old = plan.removed.find((r) => r.id === id);
            const o = item || old;
            return row(
              action +
                " " +
                o.kind +
                " · " +
                (old && item ? old.x + ", " + old.y + " → " : "") +
                o.x +
                ", " +
                o.y,
              price + " SB",
            );
          })
          .join("") +
          row("Total · " + tiles, plan.cost + " SB") +
          "<p>Red marks original footprints. Green marks proposed placements.</p>" +
          (stale
            ? "Village changed. Discard this proposal."
            : missing > 0
              ? gameLink
              : button("confirm", "Accept for " + plan.cost + " SB", "mint")),
      );
      if ($("confirm")) bind("confirm", approve);
    });
    bind("cancel", async () => {
      await api("cancel", { id: plan.id });
      await sync();
    });

    if ($("approve")) bind("approve", approve);
  } else if (active) {
    tip.innerHTML =
      (active.id ? "Move " : "Place ") +
      active.kind +
      " · Tap open snow " +
      button("cancel", "Cancel");
    bind("cancel", () => {
      active = null;
      draw();
    });
  } else tip.hidden = true;
  view.update({
    ...state,
    plan: replay ? null : plan,
    items: replay?.items || state.items,
    active,
  });
}
async function sync() {
  const n = ++seq;
  try {
    if (!joined)
      await (navigator.locks
        ? navigator.locks.request("santa-wallet", join)
        : join());
    const v = await api("state", { version: state.version });
    if (n !== seq) return;
    const changed =
      v.items ||
      v.plan?.id !== state.plan?.id ||
      v.wallet.balance !== state.wallet?.balance ||
      v.wallet.remaining !== state.wallet?.remaining;
    if (v.plan?.agent && v.plan.id !== state.plan?.id) {
      replay = null;
      if (panel.open && $("endpoint")) panel.close();
    }
    if (
      panel.open &&
      v.wallet.balance !== state.wallet?.balance &&
      content.querySelector(".game")
    )
      panel.close();
    state = { ...state, ...v };
    if (changed) draw();
    for (const id of ["bank", "history", "build", "connect", "surprise"])
      $(id).disabled = false;
    $("live").textContent =
      "Shared village · " + state.items.length + " objects";
  } catch (e) {
    $("live").textContent = "Offline · retrying";
    if (!state.items) toast(e.message);
  }
}
async function preview(op) {
  if (pending) return;
  pending = true;
  try {
    await api("preview", { ops: [op] });
    active = null;
    panel.close();
    await sync();
  } catch (e) {
    toast(e.message);
  } finally {
    pending = false;
  }
}
function select(x, y) {
  if (!state.items || state.plan || replay) return;
  if (x < 0 || y < 0 || x >= 20 || y >= 20)
    return toast("Choose a tile inside the island.");
  if (active)
    return preview({ ...active, x, y, action: active.id ? "move" : "build" });
  const o = state.items.find((o) => {
    const s = state.catalog[o.kind].size;
    return x >= o.x && x < o.x + s && y >= o.y && y < o.y + s;
  });
  if (!o) return build({ x, y });
  const own = o.by === state.wallet.name,
    protectedNow = !own && o.until > Date.now();
  show(
    o.kind,
    row("Built by", o.by) +
      row("Position", o.x + ", " + o.y) +
      (protectedNow
        ? "<p>Protected until " + new Date(o.until).toLocaleString() + "</p>"
        : '<div class="actions">' +
          button("move", "Move · " + (own ? 3 : 15), "mint") +
          button(
            "remove",
            "Remove · " + (own ? 1 : 2 * state.catalog[o.kind].price),
            "danger",
          ) +
          "</div>") +
      "<p>Prices in Santa Bucks. Review before spending.</p>",
  );
  if (!protectedNow) {
    bind("move", () => {
      active = o;
      panel.close();
      draw();
    });
    bind("remove", () => preview({ action: "remove", id: o.id }));
  }
}
function build(at) {
  if (state.plan || replay) return toast("Finish the current preview first.");
  const groups = [...new Set(Object.values(state.catalog).map((v) => v.group))];
  const kinds = Object.keys(state.catalog).filter(
    (k) => state.catalog[k].group === group,
  );
  const colors = ["cranberry", "teal", "amber", "blue"];
  show(
    "Build" + (at ? " at " + at.x + ", " + at.y : ""),
    '<small>Choose an item. Prices in Santa Bucks.</small><div class="actions">' +
      groups.map((g) => button(g, g, g === group ? "chosen" : "")).join("") +
      '</div><div class="grid">' +
      kinds
        .map((k) => {
          const { price, size } = state.catalog[k];
          return button(
            "pick" + k,
            '<canvas id="icon' +
              k +
              '"></canvas>' +
              k +
              "<small>" +
              price +
              " SB · " +
              size +
              "×" +
              size +
              "</small>",
          );
        })
        .join("") +
      '</div><div class="actions">Roof ' +
      colors.map((v) => button(v, v, v === color ? "chosen" : "")).join("") +
      "</div>",
  );
  for (let g of groups)
    bind(g, () => {
      group = g;
      build(at);
    });
  for (let v of colors)
    bind(v, () => {
      color = v;
      build(at);
    });
  for (let k of kinds) {
    icon($("icon" + k), k, state.catalog[k].size, color);
    bind("pick" + k, () => {
      if (at) return preview({ action: "build", kind: k, color, ...at });
      active = { kind: k, color };
      panel.close();
      draw();
    });
  }
}
bind("build", () => build());
bind("bank", () =>
  show(
    "Santa Bucks",
    row("Available", state.wallet.balance.toFixed(2) + " SB") +
      `<a class="earn" href="/day/19/" target="_blank" rel="noopener noreferrer">
        <svg viewBox="0 0 100 124" aria-hidden="true" stroke="none">
          <path fill="#fff3b5" d="M15 39l2 7 7 2-7 2-2 7-2-7-7-2 7-2zm68-31 2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>
          <path stroke="#a9dbff" stroke-width="3" d="M24 9l3 10M34 4l2 6M78 38l1 8"/>
          <g transform="rotate(-14 50 36)">
            <path stroke="#ffdb70" stroke-width="4" d="M50 24c-32-1-14-24 0 0 14-24 32-1 0 0"/>
            <rect x="32" y="25" width="36" height="30" rx="3" fill="#f44a59"/>
            <path fill="#b62e50" d="M32 32h36v5H32z"/>
            <rect x="29" y="23" width="42" height="11" rx="3" fill="#ff7972"/>
            <path fill="#ffdf71" d="M46 23h8v32h-8z"/>
          </g>
          <path fill="#b84644" d="M20 84h60v40H20z"/>
          <path stroke="#ea8064" stroke-width="3" d="M21 104h58M39 91v13m20 0v17"/>
          <rect x="13" y="76" width="74" height="17" rx="5" fill="#ed6954"/>
          <path fill="#ecfbff" d="M11 80q-1-10 13-10h51q14 0 14 10c0 6-9 1-12 6s-10 5-11 0-29-6-33 0-10 4-11-1-11 1-11-5"/>
          <ellipse cx="50" cy="75" rx="26" ry="4" fill="#142741"/>
        </svg>
        <strong>Earn Santa Bucks</strong>
        <span>Drop gifts down chimneys and earn <b>1 SB for every 100 points.</b></span>
        <span class="play">Play Chimney Drop ↗</span>
      </a>`,
  ),
);
function step(delta) {
  const r = replay;
  r.index += delta;
  r.items = [...r.base];
  r.version = r.start - r.index;
  for (const h of r.events.slice(0, r.index))
    r.items = r.items
      .filter((o) => !h.changes.some((c) => c.id === o.id))
      .concat(h.removed);
  draw();
}
bind("history", async () => {
  const events = await api("replay");
  show(
    "Village history",
    events.length
      ? button("watch", "Replay edits", "mint") +
          events
            .map((e) =>
              row(
                e.name +
                  (e.agent ? " · AI" : "") +
                  "<br><small>" +
                  e.label +
                  " · " +
                  time(e.at) +
                  "</small>",
                e.cost + " SB",
              ),
            )
            .join("")
      : "<p>No edits yet. Be the first to build.</p>",
  );
  if (events.length)
    bind("watch", () => {
      if (events[0].version !== state.version)
        return toast("Village changed. Reopen History.");
      panel.close();
      active = null;
      replay = { events, index: 0, base: state.items, start: state.version };
      step(1);
    });
});
bind("surprise", async () => {
  if (replay || state.plan) return toast("Finish your current preview first.");
  if (pending) return;
  pending = true;
  try {
    await api("preview", { ops: surprise(state) });
    active = null;
    view.adjust(0);
    await sync();
  } finally {
    pending = false;
  }
});
let generation;
function stopGeneration() {
  generation?.abort();
  generation = undefined;
  if ($("providerKey")) $("providerKey").value = "";
}
window.addEventListener("pagehide", stopGeneration);
function designer(mode, body) {
  show(
    "Design with AI",
    `
  <div class="methods" role="group" aria-label="Design method">
   ${[
     ["chat", "Copy &amp; paste"],
     ["mcp", "Connect via MCP"],
     ["direct", "Use API key"],
   ]
     .map(
       ([id, label]) =>
         '<button id="mode-' +
         id +
         '" aria-pressed="' +
         (id === mode) +
         '">' +
         label +
         "</button>",
     )
     .join("")}
  </div>` + body,
  );
  bind("mode-chat", copyDesign);
  bind("mode-mcp", connectMcp);
  bind("mode-direct", directDesign);
}
function readyToDesign() {
  if (replay || state.plan) throw Error("Finish your preview or replay first.");
  if (state.wallet.remaining < 1)
    throw Error("Your tile allowance is used up for now.");
  if (state.wallet.balance < 1)
    throw Error("Earn a Santa Buck in Chimney Drop first.");
}
async function previewDesign(text) {
  readyToDesign();
  const ops = readPlan(text, state);
  await api("preview", { ops, imported: true });
  active = null;
  view.adjust(0);
  if (panel.open) panel.close();
  await sync();
}
bind("connect", copyDesign);
function copyDesign() {
  designer(
    "chat",
    `
 <div class="step"><span>1</span><div><h3>Copy your village prompt</h3>
 <p>It includes the map, your Santa Bucks balance and how much you can build.</p>
 <button id="copyMap" class="mint">Copy prompt</button><div id="copyNote" role="status"></div></div></div>
 <div class="step"><span>2</span><div><h3>Paste it into Claude or ChatGPT</h3>
 <p>Your assistant will ask one question.</p><blockquote>${question}</blockquote>
 <p>Type or dictate your answer, then copy the plan it returns.</p></div></div>
 <div class="step"><span>3</span><div><h3>Paste the plan here</h3>
 <textarea id="pastePlan" aria-label="Village plan" spellcheck="false" placeholder="Paste your assistant’s reply to preview it"></textarea>
 <small>Review it on the map before spending any Santa Bucks.</small>
 <div id="planError" role="alert"></div></div></div>`,
  );
  bind("copyMap", async () => {
    const note = $("copyNote"),
      prompt = designBrief(state),
      copy = $("copyMap");
    try {
      await navigator.clipboard.writeText(prompt);
      copy.textContent = "Copied ✓";
      note.textContent = "Now paste it into your chat.";
    } catch {
      const field = document.createElement("textarea");
      field.readOnly = true;
      field.value = prompt;
      note.replaceChildren("Select and copy this prompt.", field);
      field.select();
    }
  });
  const field = $("pastePlan"),
    error = $("planError");
  field.oninput = async () => {
    error.textContent = "";
    if (!field.value.trim() || pending) return;
    pending = true;
    field.readOnly = true;
    try {
      await previewDesign(field.value);
    } catch (e) {
      error.textContent = e.message;
      field.select();
    } finally {
      field.readOnly = false;
      pending = false;
    }
  };
}
function directDesign() {
  designer(
    "direct",
    `
 <div class="direct">
 <label for="wish">${question}</label>
 <textarea id="wish" maxlength="600" placeholder="A cozy bakery with a lamp by the door…"></textarea>
 <label for="provider">Provider</label>
 <select id="provider"><option value="anthropic">Anthropic · Claude Haiku 4.5</option><option value="openai">OpenAI · GPT-4.1 mini</option></select>
 <label for="providerKey">Your API key</label>
 <input type="password" autocomplete="off" spellcheck="false" id="providerKey" placeholder="Paste a limited-use key" maxlength="503">
 <p>Your browser sends the key, idea, map and balance directly to the selected provider. The village never saves your key. Use a restricted key on a trusted device.</p>
 <p class="warn">One API request may incur a charge, even if you discard the design. Your chat subscription does not cover API usage.</p>
 <button id="generate" class="mint">Generate preview</button>
 </div>`,
  );
  const submit = $("generate"),
    provider = $("provider"),
    key = $("providerKey"),
    wish = $("wish");
  provider.onchange = () => (key.value = "");
  bind("generate", async () => {
    if (generation || pending) return;
    readyToDesign();
    const controller = (generation = new AbortController());
    const secret = key.value.trim();
    key.value = "";
    submit.disabled = provider.disabled = wish.disabled = key.disabled = true;
    submit.textContent = "Designing…";
    $("feedback").textContent = "";
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const reply = await generatePlan(
        state,
        provider.value,
        secret,
        wish.value,
        controller.signal,
      );
      if (generation !== controller || !panel.open || !submit.isConnected)
        return;
      await previewDesign(reply);
    } catch (e) {
      if (generation === controller && panel.open) toast(e.message);
    } finally {
      clearTimeout(timeout);
      if (generation === controller) generation = undefined;
      submit.disabled =
        provider.disabled =
        wish.disabled =
        key.disabled =
          false;
      submit.textContent = "Generate preview";
    }
  });
}
function connectMcp() {
  const base = new URL("./", location.href),
    url = new URL("mcp", base).href;
  designer(
    "mcp",
    "<p>Your assistant designs the village with you. You review every change here before spending Santa Bucks.</p>" +
      "<h3>1. Add the connector once</h3><p>In your AI app, add a remote MCP server named North Pole Commons. Choose no sign-in and enable it in your chat.</p>" +
      '<code id="endpoint"></code><div class="actions">' +
      button("copyUrl", "Copy server URL") +
      "</div>" +
      (location.protocol === "http:"
        ? '<p class="warn">Local preview · Only a client on this computer can reach this address. Cloud chats need the public HTTPS version.</p>'
        : "") +
      "<h3>2. Copy your private prompt</h3><p>It includes a one-hour code for reading your balance and previewing designs. Only share it in a trusted chat. A new prompt replaces the old pairing.</p>" +
      '<div class="actions">' +
      button("pair", "Copy starter prompt", "mint") +
      button("revoke", "Disconnect") +
      '</div><div id="prompt"></div>' +
      "<p>Paste it into your connected chat. Tell your assistant what to build when it asks. Your preview will appear here.</p>",
  );
  $("endpoint").textContent = url;
  bind("copyUrl", async () => {
    await navigator.clipboard.writeText(url);
    $("copyUrl").textContent = "URL copied";
  });
  bind("revoke", async () => {
    await api("revoke");
    $("prompt").textContent = "Disconnected. The old code is invalid.";
    $("pair").textContent = "Copy starter prompt";
    await sync();
  });
  bind("pair", async () => {
    const area = $("prompt"),
      pair = $("pair"),
      revoke = $("revoke");
    pair.disabled = revoke.disabled = true;
    try {
      const text = api("pair").then(({ code }) => brief(code, base));
      let copied = false;
      try {
        if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write)
          await navigator.clipboard.write([
            new ClipboardItem({
              "text/plain": text.then(
                (v) => new Blob([v], { type: "text/plain" }),
              ),
            }),
          ]);
        else await navigator.clipboard.writeText(await text);
        copied = true;
      } catch {}
      const value = await text;
      if (!area.isConnected) return;
      area.innerHTML =
        '<p role="status">' +
        (copied
          ? "Prompt copied. Paste it in a new chat."
          : "Select and copy the prompt below.") +
        "</p><details " +
        (copied ? "" : "open") +
        '><summary>View private prompt</summary><textarea readonly id="sample" aria-label="Private starter prompt"></textarea></details>';
      $("sample").value = value;
      if (!copied) $("sample").select();
      pair.textContent = "Replace prompt";
      area.scrollIntoView({ block: "nearest" });
      await sync();
    } finally {
      pair.disabled = revoke.disabled = false;
    }
  });
}
bind("about", () => {
  show(
    "One shared island",
    '<p>Tap snow to build, or choose Build and place an object. Drag to pan. Tap existing buildings to move or remove them. Every plan gets a price before you approve it.</p><h3>Room for everyone</h3><p>400 tiles. Up to 80 tile edits per wallet in 24 hours, including AI plans. Moving counts both footprints. Other players can change your work after 12 hours. The big tree stays. Across the village, at most 80 tiles of other people’s property can be relocated or removed in 24 hours. Earn Santa Bucks by playing Chimney Drop from your wallet.</p><h3>How does AI work?</h3><p>Harper supports <a href="https://docs.harper.fast/reference/v5/models/overview">native AI models</a> and <a href="https://docs.harper.fast/reference/v5/mcp/overview">MCP</a>. Copy the map to your chat, connect via MCP or use your own API key for a direct request from this browser. Surprise me creates a layout in this browser without calling a model. A dedicated Harper resource serves only village tools. Harper checks every plan and saves the wallet and village together.</p><p><a href="https://www.devmaxx.dev/advent/day/28">Day 28 challenge ↗</a></p>' +
      button("source", "Explore the code"),
  );

  bind("source", async () => {
    const { sections } = await (await fetch("./code.json")).json();
    show(
      "Inside the village",
      sections
        .map(
          (s) =>
            "<details><summary>" +
            s.title +
            "</summary><p>" +
            s.summary +
            " " +
            s.why +
            "</p><small>" +
            s.file +
            "</small><pre></pre></details>",
        )
        .join(""),
    );
    content
      .querySelectorAll("pre")
      .forEach((el, i) => (el.textContent = sections[i].code));
  });
});
for (const id of ["bank", "history", "build", "connect", "surprise"])
  $(id).disabled = true;
sync();
setInterval(() => {
  if (!document.hidden) sync();
}, 3000);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) sync();
});
