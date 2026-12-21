import { nameFor } from "./names.js";
import { reasonFor } from "./reasons.js";
import { digest, from64, to64 } from "./bytes.js";
export const block = 32768,
  capacity = 5 * 1024 * 1024;

const day = 86400000;
function check(ok, message = "Invalid request") {
  if (!ok) throw new RangeError(message);
}
function blocks(hashes) {
  check(
    Array.isArray(hashes) &&
      hashes.length > 0 &&
      hashes.length <= 32 &&
      hashes.every((h) => typeof h === "string" && /^[a-f0-9]{64}$/.test(h)),
  );
  return [...new Set(hashes)];
}
function label(name) {
  check(
    typeof name === "string" &&
      /^[\p{L}\p{N}][\p{L}\p{N} _.,()&’'-]{0,62}$/u.test(name),
    "Use a short name starting with a letter or number.",
  );
  return name;
}
export function directory(now) {
  const entries = [];
  function add(id, name, kind, parent = "", doc) {
    entries.push({
      id,
      name,
      kind,
      parent,
      doc,
      fixed: true,
      versions: [],
      time: now,
    });
  }
  for (const [id, name] of Object.entries({
    hr: "Human Resources",
    ops: "Sleigh Operations",
    secret: "Highly Confidential",
    inbox: "Elf Submissions",
  }))
    add(id, name, "folder");
  for (const [id, name, parent] of [
    ["handbook", "Employee Handbook", "hr"],
    ["union", "Elf Union Demands", "hr"],
    ["review", "Santa’s Performance Review", "secret"],
    ["incident", "Reindeer Incident Report", "ops"],
    ["world", "Community Field Guide", "inbox"],
  ])
    add(id, name, "doc", parent, id);
  add("list", "Naughty & Nice.csv", "file", "secret");
  add("budget", "Christmas Budget FINAL v9.csv", "file", "ops");
  return { entries, revision: 1, index: {}, log: [] };
}
export function seed(id) {
  if (id === "budget")
    return "Item,Approved USD,Spent USD\nSleigh fuel,1200,15\nCarrots,500,4320\nSilent bells,800,0\nCookie research,90,8714\nHR mediation,150,12000\n";
  return (
    "Name,Status,Reason\n" +
    Array.from({ length: 6500 }, (_, i) =>
      [
        nameFor(i),
        i % 2 ? "Nice" : "Naughty",
        reasonFor(i, i % 2 ? "Nice" : "Naughty"),
      ]
        .join(",")
        .padEnd(86),
    ).join("\n") +
    "\n"
  );
}
function revision(file, hashes, size, now) {
  const next = {
    number: (file.versions[0]?.number || 0) + 1,
    hashes,
    size,
    time: now,
  };
  file.versions.unshift(next);
  file.versions.length = Math.min(file.versions.length, 6);
  file.time = now;
}
async function put(state, store, b, now) {
  const hash = await digest(b);
  if (!state.index[hash]) {
    check(
      b.length > 0 &&
        b.length <= block &&
        Object.keys(state.index).length < 3800 &&
        usage(state) + b.length <= capacity,
      "Storage limit reached or invalid block size.",
    );
    await store.put(hash, { id: hash, payload: to64(b) });
    state.index[hash] = { bytes: b.length, at: now };
  }
  return hash;
}
const usage = (s) => Object.values(s.index).reduce((n, x) => n + x.bytes, 0);
export async function initialize(store, now) {
  const state = directory(now);
  for (const f of state.entries.filter((f) => f.kind === "file")) {
    const b = new TextEncoder().encode(seed(f.id)),
      hashes = [];
    for (let i = 0; i < b.length; i += block)
      hashes.push(await put(state, store, b.subarray(i, i + block), now));
    revision(f, hashes, b.length, now);
  }
  return state;
}
export async function collect(s, store, now) {
  const old = s.entries.length;
  s.entries = s.entries.filter(
    (f) => f.fixed || f.kind !== "file" || now - f.time < day,
  );
  if (s.discussions)
    for (const id of Object.keys(s.discussions))
      if (!s.entries.some((f) => f.id === id)) delete s.discussions[id];
  const live = new Set(
    s.entries.flatMap((f) => f.versions.flatMap((v) => v.hashes)),
  );
  let count = 0;
  for (const [h, x] of Object.entries(s.index)) {
    if (!live.has(h) && now - x.at > 900000) {
      await store.delete(h);
      delete s.index[h];
      if (++count === 64) break;
    }
  }
  if (old !== s.entries.length) s.revision++;
  s.swept = now;
}
export async function operate(s, store, q, now = Date.now()) {
  const { action, id, hashes } = q;
  if (q.sheet && action === "list") {
    const file = s.entries.find(
      (f) =>
        f.id === q.sheet &&
        !f.trash &&
        f.kind === "file" &&
        /\.csv$/i.test(f.name),
    );
    check(file, "Sheet unavailable. Check the recycle bin.");
    return { file, comments: s.discussions?.[file.id] || [], sheetReady: true };
  }
  if (action === "list")
    return q.revision === s.revision
      ? { same: true }
      : {
          entries: s.entries,
          revision: s.revision,
          used: usage(s),
          capacity,
          log: s.log,
        };
  if (action === "need")
    return { missing: blocks(hashes).filter((h) => !s.index[h]) };
  if (action === "read") {
    const data = {};
    for (const h of blocks(hashes)) {
      check(s.index[h], "That version expired.");
      data[h] = (await store.get(h)).payload;
    }
    return { data };
  }
  if (action === "stage") {
    check(typeof q.data === "string" && q.data.length <= 43700);
    const b = from64(q.data);
    check((await digest(b)) === q.hash, "Chunk failed verification.");
    return { hash: await put(s, store, b, now) };
  }
  let file = s.entries.find((f) => f.id === id);
  if (["comment", "resolve"].includes(action)) {
    check(file?.kind === "file" && !file.trash && /\.csv$/i.test(file.name));
    s.discussions ??= {};
    const threads = (s.discussions[id] ??= []);
    const thread = threads.find((t) => t.id === q.thread);
    if (action === "resolve") {
      check(thread);
      thread.resolved = !thread.resolved;
    } else {
      check(
        typeof q.text === "string" && q.text.trim() && q.text.length <= 500,
        "Enter up to 500 characters.",
      );
      const note = { author: alias(q.viewer), text: q.text.trim(), time: now };
      if (q.thread) {
        check(
          thread && thread.notes.length < 12,
          "Thread unavailable or full.",
        );
        thread.notes.push(note);
        thread.resolved = false;
      } else {
        check(
          typeof q.cell === "string" && /^[A-Z]{1,3}[1-9]\d{0,5}$/.test(q.cell),
        );
        check(threads.length < 60, "This sheet has reached 60 threads.");
        threads.unshift({
          id: crypto.randomUUID(),
          cell: q.cell,
          notes: [note],
          resolved: false,
        });
      }
    }
    return { comments: threads };
  }
  function parent(p) {
    check(
      p === "" ||
        s.entries.some((f) => f.id === p && f.kind === "folder" && !f.trash),
      "Choose an existing folder.",
    );
    return p;
  }
  function add(name, kind, p) {
    check(s.entries.length < 96, "The drive is full.");
    const f = {
      id: crypto.randomUUID(),
      name: label(name),
      kind,
      parent: parent(p),
      versions: [],
      time: now,
    };
    s.entries.push(f);
    return f;
  }
  if (action === "folder" || action === "doc") {
    file = add(q.name, action, action === "folder" ? "" : q.parent);
    if (action === "doc") {
      file.doc = Array.from({ length: 12 }, (_, i) => "note-" + (i + 1)).find(
        (k) => !s.entries.some((f) => f.doc === k),
      );
      check(file.doc, "All twelve shared notebooks are in use.");
    }
  } else if (action === "save") {
    const unique = blocks(hashes);
    check(
      unique.every((h) => s.index[h]),
      "Upload missing blocks first.",
    );
    const size = hashes.reduce((n, h) => n + s.index[h].bytes, 0);
    check(
      hashes.slice(0, -1).every((h) => s.index[h].bytes === block),
      "Invalid boundaries.",
    );
    if (id) {
      check(file?.kind === "file" && !file.trash, "File unavailable.");
      if (file.versions[0].number !== q.base) return { conflict: file };
    } else file = add(q.name, "file", q.parent);
    check(
      /\.(csv|txt)$/i.test(file.name),
      "Only CSV and TXT files are supported.",
    );
    const bytes = new Uint8Array(size);
    const parts = new Map();
    for (const h of unique) parts.set(h, from64((await store.get(h)).payload));
    hashes.forEach((h, i) => bytes.set(parts.get(h), i * block));
    let value;
    try {
      value = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      check(false, "Use UTF-8 text.");
    }
    check(!value.includes("\0"), "Use plain text.");
    if (file.id === "list") {
      const rows = value.replace(/\n$/, "").split("\n");
      check(
        rows.shift() === "Name,Status,Reason" &&
          rows.length >= 1 &&
          rows.length <= 8000 &&
          rows.every((r) =>
            /^[\p{L}\d][\p{L}\d '_-]{0,35},(?:Naughty|Nice),[\p{L}\d][\p{L}\d '.!?_-]{0,78}$/u.test(
              r,
            ),
          ),
        "Invalid list. Use a short name without punctuation.",
      );
    }
    revision(file, hashes, size, now);
    if (q.viewer) file.versions[0].author = alias(q.viewer);
    if (typeof q.cell === "string" && /^[A-Z]{1,3}[1-9]\d{0,5}$/.test(q.cell))
      file.versions[0].cell = q.cell;
  } else {
    check(file, "Choose a file.");
    if (action === "restore") {
      const v = file.versions.find((v) => v.number === q.number);
      check(
        v && file.versions[0].number === q.base,
        "Refresh before restoring.",
      );
      revision(file, v.hashes, v.size, now);
    } else if (action === "copy") {
      check(file.kind === "file");
      const v = file.versions[0];
      file = add("Copy " + file.name.slice(-56), "file", file.parent);
      revision(file, v.hashes, v.size, now);
    } else {
      check(!file.fixed, "Built-in items stay in place.");
      if (action === "rename") {
        const name = label(q.name);
        check(
          file.kind !== "file" || /\.(csv|txt)$/i.test(name),
          "Keep the TXT or CSV extension.",
        );
        file.name = name;
      } else if (action === "move" && file.kind !== "folder")
        file.parent = parent(q.parent);
      else if (action === "trash") {
        check(
          !s.entries.some((f) => f.parent === id),
          "Empty the folder first.",
        );
        file.trash = !file.trash;
      } else check(false);
    }
  }
  s.revision++;
  s.log.unshift({ action, name: file.name, time: now });
  s.log = s.log.slice(0, 10);
  return { file };
}

export function alias(id) {
  check(typeof id === "string" && /^[a-f0-9-]{36}$/.test(id));
  return (
    ["Pip", "Holly", "Juniper", "Clover", "Spruce", "Cocoa", "Fig", "Frost"][
      parseInt(id[0], 16) % 8
    ] +
    " " +
    id.slice(1, 4)
  );
}
