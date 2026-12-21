import { nextReason } from "./reasons.js";
import { startSheet } from "./sheets.js";
import { api, download, upload } from "./sync.js";
const $ = (s) => document.querySelector(s),
  dialog = $("dialog"),
  panel = $("#panel");
let state = { entries: [] },
  folder = "",
  trash = false,
  busy = false,
  timer,
  activeId,
  dirty = false;
const get = (id) => state.entries.find((f) => f.id === id);
const size = (n) => (n < 1024 ? n + " B" : (n / 1024).toFixed(1) + " KiB");
const encode = (t) => new TextEncoder().encode(t);
function el(p, tag, t, cls) {
  const n = document.createElement(tag);
  if (t != null) n.textContent = t;
  if (cls) n.className = cls;
  p.append(n);
  return n;
}
function notice(t) {
  const n = $("#toast");
  (dialog.open ? dialog : document.body).append(n);
  n.hidden = false;
  n.textContent = t;
  clearTimeout(timer);
  timer = setTimeout(() => (n.hidden = true), 5000);
}
async function run(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    notice(e.message);
  } finally {
    busy = false;
  }
}
function btn(p, t, fn, cls) {
  const b = el(p, "button", t, cls);
  b.onclick = () => run(fn);
  return b;
}
function modal(t) {
  panel.replaceChildren();
  dirty = false;
  activeId = null;
  el(panel, "h2", t);
  if (!dialog.open) dialog.showModal();
}
const actions = () => el(panel, "div", null, "actions");
function field(hint, value = "") {
  const n = el(panel, "input");
  n.placeholder = hint;
  n.value = value;
  n.setAttribute("aria-label", hint);
  return n;
}
function close() {
  if (busy) return;
  if (dirty) {
    if ($("#discardChoice")) return;
    const choice = actions();
    choice.id = "discardChoice";
    el(choice, "strong", "Discard unsaved changes?");
    btn(choice, "Keep editing", () => choice.remove()).focus();
    btn(choice, "Discard", () => {
      dirty = false;
      dialog.close();
    });
    return;
  }
  dialog.close();
}
$("#close").onclick = close;
dialog.oncancel = (e) => {
  e.preventDefault();
  close();
};
window.onbeforeunload = (e) => {
  if (dialog.open && dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
function home(id = "", bin = false) {
  folder = id;
  trash = bin;
  $("#search").value = "";
  dialog.close();
  render();
}
$("#home").onclick = () => home();
$("#trash").onclick = () => home("", true);
$("#search").oninput = render;
function render() {
  const term = $("#search").value.toLowerCase();
  if (!get(folder) || get(folder).trash) folder = "";
  $("#heading").textContent = trash
    ? "Recycle bin"
    : term
      ? "Search"
      : get(folder)?.name || "All files";
  $("#trash").classList.toggle("active", trash);
  $("#home").classList.toggle("active", !trash && !folder);
  $(".cards").hidden = trash || !!folder || !!term;
  const list = $("#files");
  list.replaceChildren();
  if (folder) btn(list, "← All files", () => home());
  const entries = state.entries.filter(
    (f) =>
      !!f.trash === trash &&
      (!folder || term || f.parent === folder) &&
      f.name.toLowerCase().includes(term),
  );
  for (const f of entries.sort(
    (a, b) => Number(b.kind === "folder") - Number(a.kind === "folder"),
  )) {
    const r = el(list, "div", null, "row");
    btn(r, f.name, () => (trash ? options(f) : openFile(f)), "entry " + f.kind);
    el(
      r,
      "span",
      f.kind === "doc"
        ? "Live doc"
        : f.kind === "folder"
          ? state.entries.filter((x) => x.parent === f.id && !x.trash).length +
            " items"
          : size(f.versions[0].size) + " · v" + f.versions[0].number,
    );
    if (!f.fixed || f.kind === "file")
      btn(r, "•••", () => options(f)).ariaLabel = "Options for " + f.name;
  }
  if (!entries.length) el(list, "p", "No items here.");
}
async function refresh() {
  const next = await api("list", { revision: state.revision });
  $("#network").textContent = "● CONNECTED · 4s checks";
  if (next.same || next.revision <= state.revision) return;
  state = next;
  render();
  $("#meter").value = (state.used / state.capacity) * 100;
  const mb = (bytes) => bytes / (1024 * 1024);
  $("#usage").textContent =
    mb(state.used).toFixed(1) + " MB of " + mb(state.capacity) + " MB used";
  $("#meter").setAttribute("aria-label", $("#usage").textContent);
  const feed = $("#feed");
  feed.replaceChildren();
  if (!state.log.length) el(feed, "p", "No edits yet. Santa is watching.");
  for (const x of state.log.slice(0, 6))
    el(
      feed,
      "p",
      new Date(x.time).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }) +
        " · " +
        x.action +
        " · " +
        x.name,
    );
  if (dialog.open && activeId && !activeId.offline) {
    const file = get(activeId.id),
      current = file?.versions[0];
    if (!current || file.trash) {
      $("#version").textContent = "This file expired or moved to the bin.";
      return;
    }
    if (current.number === activeId.number) return;
    const info = $("#version");
    info.textContent =
      "Newer version available. Reopen to read or save to compare.";
    const area = panel.querySelector("textarea");
    if (!area || dirty || busy) return;
    const original = activeId;
    const { bytes, missing } = await download(current);
    if (
      dirty ||
      busy ||
      !dialog.open ||
      original !== activeId ||
      original.offline ||
      get(file.id) !== file
    )
      return;
    area.value = new TextDecoder().decode(bytes);
    activeId.number = current.number;
    activeId.params.base = current.number;
    info.textContent =
      "Synced v" + current.number + " · " + missing.length + " blocks fetched";
    inspect(current, missing, "Downloaded");
  }
}
function poll() {
  if (!busy && !(dialog.open && activeId?.offline))
    refresh().catch(() => ($("#network").textContent = "● OFFLINE · Retrying"));
}
const query = new URLSearchParams(location.search);
if (query.has("sheet")) {
  startSheet(query.get("sheet"), query.get("view"), async (f, view) =>
    openFile(f, view, true),
  );
} else {
  poll();
  setInterval(poll, 4000);
}
async function change(action, params) {
  const { file } = await api(action, params);
  dialog.close();
  await refresh();
  if (action === "doc") openFile(file);
  if (action === "copy" || action === "restore")
    inspect(file.versions[0], [], "Uploaded");
}
function options(f) {
  modal(f.name);
  const a = actions();
  if (f.trash) {
    btn(a, "Restore from bin", () => change("trash", { id: f.id }));
    return;
  }
  btn(a, "Open", () => openFile(f), "solid");
  if (f.kind === "file") {
    btn(a, "Duplicate", () => change("copy", { id: f.id }));
    btn(a, "Download as text", async () => {
      const { bytes } = await download(f.versions[0]);
      const link = el(panel, "a");
      link.href = URL.createObjectURL(
        new Blob([bytes], { type: "text/plain" }),
      );
      link.download = f.name + ".txt";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 3000);
    });
    el(panel, "h3", "Version history");
    for (const v of f.versions) {
      const row = actions();
      el(
        row,
        "span",
        "v" +
          v.number +
          " · " +
          size(v.size) +
          " · " +
          new Date(v.time).toLocaleString(),
      );
      if (v !== f.versions[0])
        btn(row, "Restore", () =>
          change("restore", {
            id: f.id,
            number: v.number,
            base: f.versions[0].number,
          }),
        );
    }
  }
  if (!f.fixed) {
    const name = field("Name", f.name);
    const row = actions();
    btn(row, "Rename", () => change("rename", { id: f.id, name: name.value }));
    btn(row, "Move to bin", () => change("trash", { id: f.id }));
    if (f.kind !== "folder") {
      const select = el(panel, "select");
      select.ariaLabel = "Destination";
      for (const x of [
        { name: "All files", id: "" },
        ...state.entries.filter((x) => x.kind === "folder" && !x.trash),
      ])
        el(select, "option", x.name).value = x.id;
      select.value = f.parent;
      btn(actions(), "Move here", () =>
        change("move", { id: f.id, parent: select.value }),
      );
    }
  }
}
$("#create").onclick = () => {
  modal("New in North Pole Drive");
  const input = field("Give it a name"),
    a = actions();
  btn(
    a,
    "Live document",
    () => change("doc", { name: input.value, parent: folder }),
    "solid",
  );
  btn(a, "Spreadsheet", async () => {
    const name = input.value.trim().replace(/\.csv$/i, "") + ".csv";
    const { file } = await upload(
      encode("Item,Quantity,Notes\n,,"),
      { name, parent: folder },
      () => {},
    );
    await openFile(file);
  });
  btn(a, "Top-level folder", async () => {
    await change("folder", { name: input.value });
    home();
  });
  el(
    panel,
    "p",
    "Documents open in the Day 18 editor. All visitors can edit them.",
  );
};
$("#upload").onclick = () => $("#picker").click();
$("#picker").onchange = () =>
  run(async () => {
    const input = $("#picker"),
      f = input.files[0];
    input.value = "";
    if (!f) return;
    if (!/\.(csv|txt)$/i.test(f.name) || !f.size || f.size > 1048576)
      throw Error("Select a TXT or CSV file up to 1 MiB.");
    modal("Upload to the public drive");
    const name = field("Filename", f.name);
    el(
      panel,
      "p",
      "Everyone can read and edit this file. Use sample data only. If interrupted, retry to send the remaining chunks.",
    );
    const bytes = new Uint8Array(await f.arrayBuffer());
    btn(
      actions(),
      "Upload " + size(f.size),
      () => save(bytes, { name: name.value, parent: folder }),
      "solid",
    );
  });
function inspect(v, missing, verb) {
  const p = $("#stats");
  p.replaceChildren();
  const line = el(p, "div", null, "blocks"),
    seen = new Set();
  for (const h of v.hashes) {
    const sent = missing.includes(h) && !seen.has(h);
    el(line, "b", null, sent ? "sent" : "").title = h;
    seen.add(h);
  }
  const bytes = v.hashes.reduce(
    (n, h, i) =>
      n +
      (missing.includes(h) && v.hashes.indexOf(h) === i
        ? Math.min(32768, v.size - i * 32768)
        : 0),
    0,
  );
  el(p, "strong", verb + " " + size(bytes) + " of " + size(v.size));
  el(
    p,
    "p",
    missing.length +
      " transferred · " +
      (v.hashes.length - missing.length) +
      " reused",
  );
  el(
    p,
    "div",
    "Red blocks moved. Each block holds up to 32 KiB. Hover to see its SHA-256 hash.",
    "muted",
  );
}
async function save(bytes, params) {
  const msg = el(panel, "p", "Checking for missing blocks…");
  let r;
  try {
    r = await upload(
      bytes,
      params,
      (n) => (msg.textContent = size(n) + " sent"),
    );
  } finally {
    msg.remove();
  }
  inspect({ hashes: r.hashes, size: bytes.length }, r.missing, "Uploaded");
  if (r.conflict) {
    const f = r.conflict;
    modal("Santa has a different copy");
    dirty = true;
    el(
      panel,
      "p",
      "You edited v" +
        params.base +
        ". The shared file is now v" +
        f.versions[0].number +
        ". Your changes are still in this tab.",
    );
    const a = actions();
    btn(
      a,
      "Keep both",
      () =>
        save(bytes, {
          name: "Conflict " + f.name.slice(-54),
          parent: f.parent,
        }),
      "solid",
    );
    btn(a, "Keep mine", () =>
      save(bytes, { id: f.id, base: f.versions[0].number }),
    );
    btn(a, "Keep shared", () => {
      dirty = false;
      dialog.close();
    });
    return;
  }
  dirty = false;
  dialog.close();
  await refresh();
  notice(
    "Saved v" +
      r.file.versions[0].number +
      " · " +
      size(r.sent) +
      " uploaded · " +
      (r.hashes.length - r.missing.length) +
      " blocks reused",
  );
}
async function openFile(f, filter = "", drill = false) {
  if (!f) throw Error("Waiting for the drive. Try again.");
  if (f.kind === "doc") {
    location.href = "/day/18/" + (f.doc === "world" ? "" : "?doc=" + f.doc);
    return;
  }
  if (f.kind === "folder") return home(f.id);
  if (!drill && /\.csv$/i.test(f.name)) {
    location.search = new URLSearchParams({ sheet: f.id, view: filter });
    return;
  }
  const v = f.versions[0],
    { bytes, missing } = await download(v);
  inspect(v, missing, "Downloaded");
  modal(f.id === "list" ? filter + " List" : f.name);
  activeId = { id: f.id, number: v.number };
  el(
    panel,
    "p",
    "v" +
      v.number +
      " · " +
      size(v.size) +
      " · " +
      missing.length +
      " blocks fetched",
    "muted",
  ).id = "version";
  const text = new TextDecoder().decode(bytes),
    params = { id: f.id, base: v.number };
  if (f.id === "list") return ledger(text, filter, params);
  activeId.params = params;
  const area = el(panel, "textarea");
  area.value = text;
  area.ariaLabel = "File contents";
  area.oninput = () => (dirty = true);
  const row = actions();
  let offline = false;
  const toggle = btn(row, "Work offline", () => {
    offline = !offline;
    activeId.offline = offline;
    $("#network").textContent = offline
      ? "● OFFLINE · Changes held here"
      : "● RECONNECTING";
    toggle.textContent = offline ? "Reconnect" : "Work offline";
    submit.disabled = offline;
    if (!offline && dirty) return save(encode(area.value), params);
    if (!offline) return refresh();
  });
  const submit = btn(
    row,
    "Save changes",
    () => save(encode(area.value), params),
    "solid",
  );
  el(
    panel,
    "p",
    "Reconnecting saves your draft. Offline edits stay in this tab. To test a conflict, save another edit in a second window before reconnecting.",
  );
}
function ledger(text, filter, params) {
  const [header, ...rows] = text.replace(/\n$/, "").split("\n");
  const lines = rows.map((x) => x.split(","));
  el(
    panel,
    "p",
    "Pick a name or add a fictional one. For a conflict, let Santa edit the same record while you’re offline.",
  );
  const name = field("Search a name or invent one"),
    results = el(panel, "div");
  results.id = "results";
  const verdict = el(panel, "p"),
    a = actions();
  const target = filter === "Naughty" ? "Nice" : "Naughty";
  let selected;
  function pick(i) {
    selected = i;
    verdict.textContent = i < 0 ? "New entry" : lines[i].join(" · ");
    for (const b of results.children)
      b.classList.toggle("selected", b.value === String(i));
  }
  name.oninput = () => {
    results.replaceChildren();
    const term = name.value.trim().toLowerCase();
    for (const [i, [who, status]] of lines.entries()) {
      if (status === filter && who.toLowerCase().includes(term)) {
        btn(results, who + " · " + status, () => pick(i)).value = i;
        if (results.children.length === 5) break;
      }
    }
    pick(results.children.length ? Number(results.firstChild.value) : -1);
  };
  name.oninput();
  function edit(status) {
    const copy = rows.slice();
    const who = selected < 0 ? name.value.trim() : lines[selected][0];
    if (
      selected < 0 &&
      lines.some(([n]) => n.toLowerCase() === who.toLowerCase())
    )
      throw Error("Already on the other list.");
    if (!/^[\p{L}\d][\p{L}\d '_-]{0,35}$/u.test(who))
      throw Error("Enter a short fictional name.");
    copy[selected < 0 ? copy.length : selected] = [
      who,
      status,
      nextReason(
        [[header], ...lines],
        selected < 0 ? copy.length + 1 : selected + 1,
        status,
      ),
    ]
      .join(",")
      .padEnd(86);
    return encode([header, ...copy, ""].join("\n"));
  }
  btn(a, "Move to " + target, () => save(edit(target), params), "solid");
  btn(a, "Try an offline conflict", () => {
    const mine = edit(target),
      santa = edit(filter);
    modal("You’re editing offline");
    dirty = true;
    el(
      panel,
      "p",
      "Your draft moves " +
        (selected < 0 ? name.value : lines[selected][0]) +
        " to " +
        target +
        ". Santa will save a competing " +
        filter +
        " verdict to the public list first.",
    );
    let committed = false;
    btn(
      actions(),
      "Save Santa’s edit & reconnect",
      async () => {
        if (!committed) {
          const r = await upload(santa, params, () => {});
          committed = true;
          if (r.conflict) notice("Another editor saved first.");
        }
        await save(mine, params);
      },
      "solid",
    );
  });
  el(
    panel,
    "p",
    "Naughty and Nice share one CSV. Switching lists updates one record.",
    "muted",
  );
}
$("#bad").onclick = () => run(() => openFile(get("list"), "Naughty"));
$("#good").onclick = () => run(() => openFile(get("list"), "Nice"));
