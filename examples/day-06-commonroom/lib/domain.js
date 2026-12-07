export const ENTRY_CAP = 1000,
  EDGE_CAP = 5000,
  PROFILE_CAP = 200;
export function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
export const hashId = (value) => /^[a-zA-Z0-9:_-]{1,100}$/.test(value || "");
export function text(value, max = 800) {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    fail(`Use 1–${max} characters.`);
  return value.trim();
}
export function safeLink(value) {
  if (!value) return "";
  let u;
  try {
    u = new URL(value);
  } catch {
    fail("Use a full HTTPS link.");
  }
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    u.hostname === "localhost" ||
    !u.hostname.includes(".") ||
    /^(\d+\.){3}\d+$/.test(u.hostname) ||
    u.hostname.includes(":")
  )
    fail("Use a public HTTPS link without credentials.");
  if (value.length > 1000) fail("Link is too long.");
  return u.href;
}
export function validate(value, action) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail("Send a JSON object.");
  if (action === "join")
    return {
      name: text(value.name, 40),
      bio: typeof value.bio === "string" ? value.bio.slice(0, 120) : "",
    };
  if (action === "state")
    return {
      actor: hashId(value.actor) ? value.actor : null,
      viewer: hashId(value.viewer) ? value.viewer : "all",
      before:
        typeof value.before === "string" ? value.before.slice(0, 120) : "",
      filter: ["all", "following", "news", "photos"].includes(value.filter)
        ? value.filter
        : "all",
    };
  if (action === "live") return {};
  if (!hashId(value.actor) || !/^[a-f0-9]{48}$/.test(value.token || ""))
    fail("Create a guest profile in this browser first.", 401);
  const clean = { actor: value.actor, token: value.token };
  if (["like", "follow", "reshare", "comment", "delete"].includes(action)) {
    if (!hashId(value.target)) fail("Choose an existing post or person.");
    clean.target = value.target;
  }
  if (["post", "comment"].includes(action)) clean.text = text(value.text);
  if (action === "post") {
    clean.link = safeLink(value.link);
    clean.photo = ["tree", "table", "walk"].includes(value.photo)
      ? value.photo
      : "";
  }
  return clean;
}
// Evict a whole oldest conversation, including reshares and comments on reshares.
export function evictionIds(entries, cap = ENTRY_CAP) {
  const removed = new Set();
  const sorted = [...entries].sort(
    (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id),
  );
  for (const candidate of sorted) {
    if (entries.length - removed.size <= cap) break;
    if (removed.has(candidate.id)) continue;
    let root = candidate;
    const byId = new Map(entries.map((e) => [e.id, e]));
    while (root.root && byId.has(root.root)) root = byId.get(root.root);
    removed.add(root.id);
    let changed = true;
    while (changed) {
      changed = false;
      for (const e of entries)
        if (e.root && removed.has(e.root) && !removed.has(e.id)) {
          removed.add(e.id);
          changed = true;
        }
    }
  }
  return removed;
}
export function quota(control, now, kind = "action") {
  const day = Math.floor(now / 86400000),
    minute = Math.floor(now / 60000);
  if (control.day !== day) {
    control.day = day;
    control.daily = 0;
    control.joins = 0;
    control.runs = 0;
  }
  if (control.minute !== minute) {
    control.minute = minute;
    control.actions = 0;
  }
  if (control.daily >= 800 || control.actions >= 40)
    fail("The community is resting. Please try again later.", 429);
  if (kind === "join" && control.joins >= 20)
    fail("Today’s guest-profile allowance is full.", 429);
  if (kind === "live" && control.runs >= 12)
    fail("Today’s live-session allowance is full.", 429);
  control.actions++;
  control.daily++;
  if (kind === "join") control.joins++;
  if (kind === "live") control.runs++;
}
export const cursor = (e) => `${e.createdAt}:${e.id}`;
export function pageEntries(
  entries,
  { viewer = "all", filter = "all", before = "" },
  edges,
) {
  const followed = new Set(
    edges
      .filter((e) => e.kind === "follow" && e.actor === viewer)
      .map((e) => e.target),
  );
  let rows = entries.filter((e) => e.kind !== "comment");
  if (filter === "following")
    rows = rows.filter((e) => e.author === viewer || followed.has(e.author));
  if (filter === "news") rows = rows.filter((e) => e.link);
  if (filter === "photos") rows = rows.filter((e) => e.photo);
  rows.sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
  if (before) {
    const split = before.indexOf(":"),
      time = Number(before.slice(0, split)),
      id = before.slice(split + 1);
    rows = rows.filter(
      (e) => e.createdAt < time || (e.createdAt === time && e.id < id),
    );
  }
  return {
    rows: rows.slice(0, 20),
    next: rows.length > 20 ? cursor(rows[19]) : null,
  };
}
