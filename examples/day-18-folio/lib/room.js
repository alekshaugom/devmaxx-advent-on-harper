import { catalog } from "./catalog.js";
import * as Y from "yjs";
import { formatting, validateFormat } from "./format.js";
import { Extension, getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import {
  prosemirrorJSONToYXmlFragment,
  yXmlFragmentToProseMirrorRootNode,
} from "@tiptap/y-tiptap";
const basic = StarterKit.configure({
  undoRedo: false,
  link: false,
  heading: { levels: [1, 2, 3] },
});
export const kit = Extension.create({
  name: "folioKit",
  addExtensions: () => [basic, formatting],
});
const schema = getSchema([kit]);
export const encode = (b) =>
  btoa(Array.from(b, (x) => String.fromCharCode(x)).join(""));
export const decode = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
const node = (text, level) => ({
  type: level ? "heading" : "paragraph",
  ...(level ? { attrs: { level } } : {}),
  content: [{ type: "text", text }],
});
export function createRoom(key = "world") {
  const doc = new Y.Doc();
  doc.clientID = 1;
  const body = {
    type: "doc",
    content:
      key !== "world"
        ? (catalog[key] || ["New workshop note", "Start writing here."]).map(
            (line, i) => node(line, i === 0 ? 1 : undefined),
          )
        : [
            node("A field guide to small wonders", 1),
            node(
              "What would a stranger miss on a walk through your neighborhood? Add a detail from your corner of the world. Leave the next writer something to look for.",
            ),
            node("The first snow", 2),
            node(
              "In Denver, listen for the hush before you open the blinds. Even the early bus sounds like it’s wearing socks.",
            ),
            node("After dark", 2),
            node(
              "Look up at the lit windows on the last train home. For a second, every carriage is a moving library.",
            ),
            node("Where to next?", 2),
            node("Start a new entry here, or help finish one above."),
          ],
  };
  prosemirrorJSONToYXmlFragment(schema, body, doc.getXmlFragment("default"));
  const snapshot = encode(Y.encodeStateAsUpdate(doc));
  return {
    snapshot,
    rev: 0,
    meta: 0,
    tail: [],
    visits: [],
    threads: [],
    drafts: [],
    history: [{ body, name: "Folio", label: "Opening page", rev: 0 }],
    seen: [],
  };
}
function requireValid(ok, message = "Invalid change") {
  if (!ok) throw new Error(message);
}
const validId = (x) =>
  typeof x === "string" &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const string = (s, n) => {
  requireValid(typeof s === "string" && s.trim() && s.length <= n);
  return s.trim();
};
export function visitor({ id, zone }) {
  requireValid(validId(id) && Number.isInteger(zone) && Math.abs(zone) <= 14);
  const n = parseInt(id.slice(0, 8), 16);
  const name =
    ["Blue", "Wild", "Red", "Quiet", "Golden", "Snow", "Swift", "Little"][
      n % 8
    ] +
    " " +
    ["Finch", "Fox", "Otter", "Robin", "Hare", "Wren", "Pine", "Lark"][
      (n >> 4) & 7
    ] +
    " " +
    id.slice(-3);
  return {
    id,
    name,
    zone,
    color: ["#2265c6", "#b33664", "#00766b", "#9153bd", "#b24c10", "#4355ab"][
      (n >>> 8) % 6
    ],
  };
}
export function locationOf(p) {
  if (!p) return null;
  const menu = [
    "Text style",
    "Format",
    "Comments",
    "History",
    "People",
    "Drafts",
    "Move",
  ].includes(p.menu)
    ? p.menu
    : null;
  const pos = (x) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);
  const selection =
    Array.isArray(p.selection) &&
    p.selection.length === 2 &&
    p.selection.every((x) => typeof x === "string" && x.length <= 256)
      ? p.selection
      : null;
  if (!menu && !Number.isFinite(p.x)) return { selection };
  return menu
    ? { menu, selection }
    : { x: pos(p.x), y: pos(p.y), selection, drag: !!p.drag };
}
function excerpt(a, b) {
  let i = 0,
    j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (
    j < Math.min(a.length, b.length) - i &&
    a[a.length - j - 1] === b[b.length - j - 1]
  )
    j++;
  return {
    removed: a.slice(i, a.length - j).slice(0, 140),
    added: b.slice(i, b.length - j).slice(0, 140),
  };
}
function mergeEdit(room, update, who, now, label) {
  const doc = new Y.Doc(),
    frag = doc.getXmlFragment("default");
  Y.applyUpdate(doc, decode(room.snapshot));
  const before = schema.nodeFromJSON(room.history[0].body);
  Y.applyUpdate(doc, decode(update));
  requireValid(!doc.store.pendingStructs, "Missing earlier edits");
  requireValid(!doc.store.pendingDs, "Missing deleted text");
  // Tiptap records position transfers when blocks move, split or change type.
  const migrations = "__tiptap_position_migrations:root:default";
  for (const key of doc.share.keys()) {
    requireValid(
      key === "default" || key === migrations,
      "Unknown document section",
    );
  }
  if (doc.share.has(migrations)) {
    for (const [key, m] of doc.getMap(migrations)) {
      requireValid(
        m?.version === 1 &&
          key === m.client + ":" + m.clock &&
          Array.isArray(m.seen) &&
          m.seen.every(
            (pair) =>
              Array.isArray(pair) &&
              pair.length === 2 &&
              pair.every(Number.isSafeInteger),
          ) &&
          Array.isArray(m.transfers) &&
          m.transfers.every(
            (t) =>
              Number.isSafeInteger(t?.source?.client) &&
              Number.isSafeInteger(t.source.clock),
          ),
        "Invalid position transfer",
      );
    }
  }
  const after = yXmlFragmentToProseMirrorRootNode(frag, schema);
  after.check();
  validateFormat(after);
  const body = after.toJSON();
  requireValid(
    after.textContent.length <= 12000 && JSON.stringify(body).length <= 48000,
    "Page limit reached",
  );
  room.snapshot = encode(Y.encodeStateAsUpdate(doc));
  requireValid(room.snapshot.length < 900000, "Room storage full");
  room.rev++;
  room.tail.push({ rev: room.rev, update });
  while (room.tail.length > 48 || JSON.stringify(room.tail).length > 160000)
    room.tail.shift();
  const prev = room.history[0];
  const group =
    !label &&
    !prev.label &&
    prev.id === who.id &&
    now - prev.time < 4500 &&
    room.history.length > 1;
  if (group) room.history.shift();
  const plain = (n) => n.textBetween(0, n.content.size, "\n");
  const base = group ? schema.nodeFromJSON(room.history[0].body) : before;
  room.history.unshift({
    ...who,
    body,
    time: now,
    rev: room.rev,
    label,
    ...excerpt(plain(base), plain(after)),
  });
  room.history.length = Math.min(room.history.length, 32);
}
function discuss(room, a, who, time) {
  if (a.type === "comment") {
    const selection = locationOf(a).selection;
    requireValid(!a.selection || selection);
    room.threads.unshift({
      key: a.key,
      ...who,
      time,
      selection,
      quote: String(a.quote || "").slice(0, 180),
      text: string(a.text, 800),
      replies: [],
    });
    room.threads.length = Math.min(40, room.threads.length);
  } else {
    const thread = room.threads.find((t) => t.key === a.target);
    requireValid(thread, "Thread no longer available");
    if (a.type === "reply") {
      requireValid(thread.replies.length < 20, "Thread full");
      thread.replies.push({ ...who, time, text: string(a.text, 800) });
    } else {
      requireValid(a.type === "resolve");
      thread.resolved = a.resolved ? who.name : null;
    }
  }
}
export function sync(room, input, time = Date.now()) {
  const who = visitor(input);
  const a = input.action;
  const visit = room.visits.find((v) => v.id === who.id);
  let dirty = false;
  if (!visit || time - visit.time > 30000) {
    room.visits = [
      { ...who, time },
      ...room.visits.filter((v) => v.id !== who.id),
    ].slice(0, 60);
    dirty = true;
  }
  if (a && !room.seen.includes(a.key)) {
    requireValid(validId(a.key));
    if (a.type === "edit")
      mergeEdit(
        room,
        string(a.update, 180000),
        who,
        time,
        a.restore ? "Restored version" : null,
      );
    else if (a.type === "draft") {
      requireValid(input.rev === room.rev, "Document changed. Save again.");
      room.drafts.unshift({
        ...who,
        time,
        label: string(a.text, 64),
        body: room.history[0].body,
        rev: room.rev,
      });
      room.drafts.length = Math.min(room.drafts.length, 10);
    } else discuss(room, a, who, time);
    room.seen = [a.key, ...room.seen.slice(0, 255)];
    dirty = true;
  }
  if (dirty) room.meta++;
  const delta = room.tail.filter((x) => x.rev > input.rev);
  const updates =
    input.rev === room.rev
      ? []
      : delta[0]?.rev === input.rev + 1
        ? delta.map((x) => x.update)
        : [room.snapshot];
  const { history, threads, drafts, visits, meta, rev } = room;
  return {
    dirty,
    data: {
      formatVersion: 2,
      rev,
      meta,
      updates,
      ...(input.meta === meta ? {} : { history, threads, drafts, visits }),
    },
  };
}
