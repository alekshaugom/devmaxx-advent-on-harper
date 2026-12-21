import { catalog, validRoom } from "./lib/catalog.js";
import { liveRoom } from "./live.js";
import { workbench } from "./workbench.js";
import { Editor } from "@tiptap/core";
import Collaboration from "@tiptap/extension-collaboration";
import {
  absolutePositionToRelativePosition as relative,
  relativePositionToAbsolutePosition as absolute,
  ySyncPluginKey,
} from "@tiptap/y-tiptap";
import * as Y from "yjs";
import { kit, encode, decode, visitor, createRoom, sync } from "./lib/room.js";
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const driveLink = $("[data-drive-link]");
if (driveLink) {
  const showDrive = async () => {
    const response = await fetch("/days.json", { cache: "no-store" });
    if (!response.ok) return;
    const day = (await response.json()).find((d) => d.day === 22);
    if (day?.href) driveLink.hidden = false;
    else if (day?.opensAt) {
      const delay = Number(response.headers.get("X-Advent-Refresh-Ms"));
      if (delay > 0)
        setTimeout(
          () => showDrive().catch(() => {}),
          Math.min(delay + 100, 86400000),
        );
    }
  };
  showDrive().catch(() => {});
}
const make = (parent, tag, text) => {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  parent.append(e);
  return e;
};
const button = (p, text, fn) => {
  const b = make(p, "button", text);
  b.onclick = fn;
  return b;
};
const uuid = () => crypto.randomUUID();
const doc = new Y.Doc(),
  fragment = doc.getXmlFragment("default");
const me = visitor({
  id: uuid(),
  zone: Math.round(-new Date().getTimezoneOffset() / 60),
});
const local = location.protocol === "file:";
if (!local && location.search === "?local")
  history.replaceState(null, "", location.pathname + location.hash);
const key = new URLSearchParams(location.search).get("doc");
const roomKey = validRoom(key) ? key : "world";
const storage = "folio18-" + (local ? "preview-" + roomKey : roomKey);
$(".mast a").href = location.href;
if (roomKey !== "world") {
  const title = catalog[roomKey]?.[0] || "Workshop note " + roomKey.slice(5);
  $(".mast h1").textContent = title;
  document.title = title + " · North Pole Docs";
}
const queue = JSON.parse(sessionStorage.getItem(storage) || "[]");
const save = () => sessionStorage.setItem(storage, JSON.stringify(queue));
const channel = local ? new BroadcastChannel(storage) : null;
let state = {
    rev: -1,
    meta: -1,
    online: [],
    threads: [],
    history: [],
    drafts: [],
    visits: [],
  },
  editor,
  tab = "Comments",
  composition,
  point = null,
  menu = null,
  busy = false,
  timer,
  stopped = false,
  forcedLabel = false;
const nearby = new Map();
const status = (s) => ($("#status").textContent = s);
const indicator = make($(".bar"), "span", "Connecting");
indicator.className = "transport";
$("#people").before(indicator);
if (local) indicator.hidden = true;
const note = (s) => ($("#info").textContent = s);
if (local) {
  note(
    "Browser preview · This copy is shared only between tabs in this browser. Use sample text only.",
  );
  $(".mast a").href = location.href;
}
$("#identity").textContent = me.name + " · You";
$("#identity").style.color = me.color;
$("#copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $("#copy").textContent = "Copied";
    setTimeout(() => ($("#copy").textContent = "Copy link"), 1800);
  } catch {
    note(location.href);
  }
};
function soon(delay = 30) {
  clearTimeout(timer);
  timer = setTimeout(run, delay);
}
function add(action) {
  queue.push({ ...action, key: uuid() });
  save();
  status("Saving…");
  soon();
}
function anchors() {
  const { from, to } = editor.state.selection;
  const map = ySyncPluginKey.getState(editor.state).binding.mapping;
  return [from, to].map((n) =>
    encode(Y.encodeRelativePosition(relative(n, fragment, map))),
  );
}
function positions(selection) {
  if (!selection) return;
  try {
    const map = ySyncPluginKey.getState(editor.state).binding.mapping;
    const pair = selection.map((s) =>
      absolute(doc, fragment, Y.decodeRelativePosition(decode(s)), map),
    );
    if (
      pair.every(
        (n) =>
          Number.isInteger(n) && n >= 0 && n <= editor.state.doc.content.size,
      )
    )
      return pair;
  } catch {}
}
function start() {
  for (const a of queue)
    if (a.update) Y.applyUpdate(doc, decode(a.update), "sync");
  doc.on("update", (u, origin) => {
    if (origin === "sync") return;
    const last = queue.at(-1);
    if (
      last?.type === "edit" &&
      !last.restore &&
      !forcedLabel &&
      last !== sending
    ) {
      last.update = encode(Y.mergeUpdates([decode(last.update), u]));
      save();
      status("Saving…");
      soon();
    } else add({ type: "edit", update: encode(u), restore: forcedLabel });
  });
  editor = new Editor({
    element: $("#paper"),
    extensions: [kit, Collaboration.configure({ document: doc })],
    editorProps: {
      attributes: {
        "aria-label": "Shared notebook",
        role: "textbox",
        "aria-multiline": "true",
      },
    },
  });
  workbench(editor, {
    compose,
    switchTo,
    move,
    draw,
    rich: state.formatVersion === 2,
  });
  editor.on("selectionUpdate", () => live?.point());
  editor.on("transaction", refresh);
  refresh();
  $("#tools").onmousedown = (e) => {
    if (e.target.closest("button")) e.preventDefault();
  };
  for (const b of all("[data-mark]")) {
    const m = b.dataset.mark;
    b.onclick = () =>
      editor
        .chain()
        .focus()
        ["toggle" + m[0].toUpperCase() + m.slice(1)]()
        .run();
  }
  for (const cmd of ["undo", "redo"])
    $("#" + cmd).onclick = () => editor.chain().focus()[cmd]().run();
  $("#style").onchange = (e) => {
    const level = +e.target.value;
    const c = editor.chain().focus();
    if (level) c.setHeading({ level }).run();
    else c.setParagraph().run();
    menu = null;
  };
  $("#style").onfocus = () => (menu = "Text style");
  $("#style").onblur = () => (menu = null);
  $("#up").onclick = () => move(-1);
  $("#down").onclick = () => move(1);
  $("#comment").onclick = () => compose("comment");
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.altKey && e.key.toLowerCase() === "m") {
      e.preventDefault();
      compose("comment");
    }
  });
}
function move(step) {
  const { doc, selection } = editor.state;
  const i = selection.$from.index(0),
    j = i + step;
  if (j < 0 || j >= doc.childCount) return;
  const first = Math.min(i, j),
    nodes = Array.from({ length: doc.childCount }, (_, k) => doc.child(k));
  const offset = nodes.slice(0, first).reduce((n, x) => n + x.nodeSize, 0);
  const [a, b] = nodes.slice(first, first + 2);
  editor
    .chain()
    .focus()
    .command(({ tr }) => {
      tr.replaceWith(offset, offset + a.nodeSize + b.nodeSize, [b, a]);
      return true;
    })
    .setTextSelection(offset + 1 + (step > 0 ? b.nodeSize : 0))
    .run();
}
function refresh() {
  $("#words").textContent =
    (editor.getText().match(/\S+/g) || []).length + " words";
  for (const b of all("[data-mark]"))
    b.setAttribute("aria-pressed", editor.isActive(b.dataset.mark));
  $("#style").value = editor.getAttributes("heading").level || 0;
  requestAnimationFrame(draw);
}
function paint(layer, cls, x, y, color, name) {
  const el = make(layer, "div");
  el.className = cls;
  Object.assign(el.style, { left: x + "px", top: y + "px", color });
  if (name) make(el, "span", name).style.background = color;
  return el;
}
function draw() {
  if (!editor) return;
  const layer = $("#layer"),
    box = layer.getBoundingClientRect(),
    paper = $("#paper").getBoundingClientRect();
  layer.replaceChildren();
  function highlight(sel, color, name) {
    const pair = positions(sel);
    if (!pair) return;
    const [a, b] = pair.sort((x, y) => x - y);
    if (a !== b) {
      const r = document.createRange(),
        start = editor.view.domAtPos(a),
        end = editor.view.domAtPos(b);
      r.setStart(start.node, start.offset);
      r.setEnd(end.node, end.offset);
      for (const rect of r.getClientRects()) {
        if (!rect.width || rect.height > 85) continue;
        const s = paint(
          layer,
          "shade",
          rect.left - box.left,
          rect.top - box.top,
          color,
        );
        Object.assign(s.style, {
          background: color,
          width: rect.width + "px",
          height: rect.height + "px",
        });
      }
    }
    if (name) {
      const c = editor.view.coordsAtPos(b);
      paint(
        layer,
        "caret",
        c.left - box.left,
        c.top - box.top,
        color,
        name,
      ).style.height = c.bottom - c.top + "px";
    }
  }
  for (const t of state.threads)
    if (!t.resolved) highlight(t.selection, "#efad00");
  for (const p of state.online) {
    const pt = p.point;
    if (!pt) continue;
    highlight(pt.selection, p.color, p.name);
    if (pt.menu) {
      const target =
        pt.menu === "Text style"
          ? $("#style")
          : pt.menu === "Format"
            ? $("#tools")
            : pt.menu === "Move"
              ? $("#up")
              : all("#tabs button").find((b) => b.textContent === pt.menu);
      const r = target.getBoundingClientRect();
      paint(
        layer,
        "pointer",
        r.x - box.x + 14,
        r.y - box.y + 12,
        p.color,
        p.name + " · " + pt.menu,
      );
    } else if (pt.x != null)
      paint(
        layer,
        "pointer",
        paper.left - box.left + pt.x * paper.width,
        paper.top - box.top + pt.y * paper.height,
        p.color,
        p.name + (pt.drag ? " · moving" : ""),
      );
  }
}
new ResizeObserver(draw).observe($("#folio"));
function pointer(e) {
  const r = $("#paper").getBoundingClientRect();
  if (e.target.closest("aside,dialog")) point = { menu: tab };
  else if (e.target.closest("#tools"))
    point = {
      menu: e.target.closest("#style")
        ? "Text style"
        : e.target.closest("#up,#down")
          ? "Move"
          : "Format",
    };
  else if (e.target.closest("#paper"))
    point = {
      x: (e.clientX - r.left) / r.width,
      y: (e.clientY - r.top) / r.height,
      drag: e.type === "dragover",
    };
  else point = null;
}
$("#folio").onpointermove = pointer;
$("#folio").ondragover = pointer;
$("#folio").onpointerleave = () => (point = null);
function awareness() {
  if (!editor) return null;
  const selection =
    !$("#composer").hidden && composition?.selection
      ? composition.selection
      : editor.isFocused || menu || !editor.state.selection.empty
        ? anchors()
        : null;
  return menu
    ? { menu, selection }
    : point || selection
      ? { ...point, selection }
      : null;
}
function switchTo(name) {
  $("#folio").classList.remove("wide");
  tab = name;
  for (const b of all("#tabs button"))
    b.setAttribute("aria-pressed", b.textContent === tab);
  render();
  if (innerWidth <= 850) $("aside").scrollIntoView({ block: "nearest" });
}
for (const b of all("#tabs button")) b.onclick = () => switchTo(b.textContent);
$("#people").onclick = () => switchTo("People");
function compose(type, target) {
  const { from, to } = editor.state.selection;
  composition = { type, target };
  if (type === "comment" && from !== to)
    Object.assign(composition, {
      selection: anchors(),
      quote: editor.state.doc.textBetween(from, to, " ").slice(0, 180),
    });
  switchTo(type === "draft" ? "Drafts" : "Comments");
  $("#composer").hidden = false;
  $("#composer blockquote").textContent =
    composition.quote ||
    {
      draft: "Name this shared draft",
      comment: "Note on the whole page",
      reply: "Reply to thread",
    }[type];
  $("textarea").maxLength = type === "draft" ? 64 : 800;
  $("textarea").value = "";
  $("#post").textContent = type === "draft" ? "Save draft" : "Post";
  $("textarea").focus();
}
$("#cancel").onclick = () => ($("#composer").hidden = true);
$("#post").onclick = () => {
  const text = $("textarea").value.trim();
  if (!text) return;
  add({ ...composition, text });
  $("#composer").hidden = true;
};
function byline(parent, p) {
  make(parent, "b", p.name + (p.id === me.id ? " · You" : "")).style.color =
    p.color || "#185743";
  if (p.time) make(parent, "time", new Date(p.time).toLocaleString());
}
function preview(item) {
  const d = $("#folio > dialog");
  $("#folio > dialog h2").textContent = item.label || "Revision " + item.rev;
  $("#preview").replaceChildren();
  const view = new Editor({
    element: $("#preview"),
    extensions: [kit],
    editable: false,
    content: item.body,
  });
  d.onclose = () => view.destroy();
  $("#restore").onclick = () => {
    forcedLabel = true;
    editor.commands.setContent(item.body);
    forcedLabel = false;
    d.close();
  };
  d.showModal();
}
function render() {
  const list = $("#list");
  list.replaceChildren();
  if (tab === "Comments") {
    button(list, "＋ Add a note", () => compose("comment"));
    if (!state.threads.length) {
      const card = make(list, "section");
      make(card, "b", "In the margins");
      make(
        card,
        "p",
        "Select a phrase and click + Comment. Your note stays with the words as the page changes.",
      );
      button(card, "Try with a second writer ↗", () =>
        window.open(location.href, "_blank", "noopener"),
      );
    }
    for (const t of state.threads) {
      const card = make(list, "section");
      byline(card, t);
      if (t.quote) {
        make(card, "blockquote", t.quote);
        const pair = positions(t.selection);
        if (pair && pair[0] !== pair[1])
          button(card, "Show in text", () =>
            editor
              .chain()
              .focus()
              .setTextSelection({ from: pair[0], to: pair[1] })
              .scrollIntoView()
              .run(),
          );
        else make(card, "small", "Original passage removed");
      }
      make(card, "p", t.text);
      for (const reply of t.replies) {
        byline(card, reply);
        make(card, "p", reply.text);
      }
      if (t.resolved) make(card, "small", "Resolved by " + t.resolved);
      else button(card, "Reply", () => compose("reply", t.key));
      button(card, t.resolved ? "Reopen" : "Resolve", () =>
        add({ type: "resolve", target: t.key, resolved: !t.resolved }),
      );
    }
  } else if (tab === "People") {
    make(list, "p", "Guest aliases · Approximate UTC offsets");
    for (const v of [
      me,
      ...state.online,
      ...state.visits.filter(
        (v) => v.id !== me.id && !state.online.some((p) => p.id === v.id),
      ),
    ]) {
      const card = make(list, "section");
      const live = v === me || state.online.includes(v);
      byline(card, { ...v, time: live ? null : v.time });
      make(
        card,
        "small",
        (live ? "Online" : "Last visited above") +
          " · UTC" +
          (v.zone >= 0 ? "+" : "") +
          v.zone +
          (v.point?.menu ? " · " + v.point.menu : ""),
      );
    }
  } else {
    if (tab === "Drafts") {
      button(list, "＋ Save named draft", () => compose("draft"));
      make(
        list,
        "p",
        "Keep up to ten shared snapshots. Restoring one creates a new revision.",
      );
    }
    for (const item of tab === "History" ? state.history : state.drafts) {
      const card = make(list, "section");
      byline(card, item);
      make(
        card,
        "p",
        item.label ||
          "Revision " +
            item.rev +
            (!item.added && !item.removed ? " · Formatting" : ""),
      );
      if (item.removed) make(card, "del", item.removed);
      if (item.added) make(card, "ins", item.added);
      button(card, "Preview & restore", () => preview(item));
    }
  }
}
if (channel)
  channel.onmessage = ({ data }) => {
    if (data.changed) {
      soon();
      return;
    }
    if (data.id !== me.id) nearby.set(data.id, { ...data, time: Date.now() });
  };
async function request(input) {
  if (local)
    return navigator.locks.request(storage, () => {
      const room =
        JSON.parse(localStorage.getItem(storage)) || createRoom(roomKey);
      const result = sync(room, input);
      if (result.dirty) localStorage.setItem(storage, JSON.stringify(room));
      return result.data;
    });
  const res = await fetch("/day/18/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(6000),
  });
  if (res.status === 413)
    throw Object.assign(Error("Change too large"), { invalid: true });
  if (res.status === 422)
    throw Object.assign(Error((await res.json()).message), { invalid: true });
  if (!res.ok) throw Error("Connection unavailable");
  return res.json();
}
let sending,
  again = false;
function receivedPeer(p) {
  if (!editor || p.id === me.id) return;
  const old = state.online.find((x) => x.id === p.id);
  state.online = state.online.filter((x) => x.id !== p.id).concat(p);
  if (!old || (tab === "People" && old.point?.menu !== p.point?.menu)) render();
  $("#people").textContent = state.online.length + 1 + " / 10 online";
  requestAnimationFrame(draw);
}
const live = local
  ? null
  : liveRoom({
      me,
      awareness,
      refresh: () => {
        if (busy) again = true;
        else soon(10);
      },
      peer: receivedPeer,
      left: (id) => {
        state.online = state.online.filter((p) => p.id !== id);
        if (editor) {
          draw();
          render();
        }
        soon();
      },
    });

async function run() {
  if (busy || stopped) return;
  busy = true;
  let delay = 125;
  try {
    sending = editor ? queue[0] : null;
    const input = {
      ...me,
      room: roomKey,
      point: awareness(),
      rev: state.rev,
      meta: state.meta,
      action: sending,
    };
    channel?.postMessage({ ...me, point: input.point });
    const started = performance.now();
    const result = live
      ? await live.request(input, request)
      : await request(input);
    if (!result) {
      delay = 1500;
      status("Session paused");
      return;
    }
    if (live) {
      delay = live.delay();
      indicator.textContent = live.mode();
      indicator.classList.toggle("connected", live.mode() === "WebSocket");
    }
    if (result.route) {
      const { entry, owner } = result.route;
      const region = {
        local: "Local Harper",
        central: "US Central",
        west: "US West",
      };
      const el = $("#route");
      el.hidden = false;
      el.textContent =
        live.mode() +
        " · " +
        (entry === owner
          ? region[owner]
          : region[entry] + " → " + region[owner]) +
        " · " +
        Math.round(performance.now() - started) +
        " ms round trip · Revision " +
        result.rev;
    }
    if (sending) {
      queue.shift();
      save();
      channel?.postMessage({ changed: true });
    }
    for (const u of result.updates) Y.applyUpdate(doc, decode(u), "sync");
    const online = new Map((result.online || []).map((p) => [p.id, p]));
    for (const [id, p] of nearby)
      if (Date.now() - p.time < 4500) online.set(id, p);
      else nearby.delete(id);
    const menus = (peers) =>
      peers
        .map((p) => p.id + (p.point?.menu || ""))
        .sort()
        .join();
    const changed =
      (tab === "People" &&
        menus([...online.values()]) !== menus(state.online)) ||
      result.meta !== state.meta ||
      [...online.keys()].sort().join() !==
        state.online
          .map((p) => p.id)
          .sort()
          .join();
    const incomingNote =
      editor &&
      result.threads?.[0] &&
      result.threads[0].id !== me.id &&
      result.threads[0].key !== state.threads[0]?.key;
    state = { ...state, ...result, online: [...online.values()] };
    if (incomingNote) {
      const t = state.threads[0];
      const n =
        $("#new-note") ||
        button($(".bar"), "", () => {
          switchTo("Comments");
          $("#list").scrollTop = 0;
          n.remove();
        });
      n.id = "new-note";
      n.textContent = t.name + " commented · View";
      n.setAttribute("aria-live", "polite");
      setTimeout(() => {
        if (state.threads[0]?.key === t.key) n.remove();
      }, 7000);
    }
    if (!editor) {
      start();
      switchTo(tab);
    }
    if (changed) render();
    $("#people").textContent =
      online.size + 1 + (live ? " / 10 online" : " online");
    draw();
    status(
      queue.length ? "Saving…" : local ? "Saved in browser" : "Saved on Harper",
    );
    if (queue.length) delay = 10;
    else if (live) delay = live.delay();
    else if (document.hidden) delay = 900;
    else if (!online.size) delay = 350;
  } catch (e) {
    console.error(e);
    indicator.textContent = "Reconnecting";
    indicator.classList.remove("connected");
    delay = 1400;
    if (e.invalid || local) {
      status(e.message);
      if (sending && sending.type !== "edit") {
        queue.shift();
        save();
        note(e.message);
      } else {
        stopped = true;
        note(
          "Sync paused. Copy any unsaved text before reloading the shared page. ",
        );
        button($("#info"), "Discard pending edits and reload", () => {
          if (confirm("Discard unsaved changes in this tab?")) {
            sessionStorage.removeItem(storage);
            location.reload();
          }
        });
      }
    } else status("Offline · retrying…");
  } finally {
    sending = null;
    busy = false;
    if (!stopped) soon(again ? 10 : delay);
    again = false;
  }
}
run();
