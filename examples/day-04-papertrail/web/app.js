import { MAX_BYTES } from "./input.js";
const $ = (id) => document.getElementById(id);
let current = null,
  busy = false,
  receipts = [],
  cooldownUntil = 0;
let keys = {};
try {
  keys = JSON.parse(localStorage.getItem("papertrail-keys") || "{}");
  if (!keys || typeof keys !== "object" || Array.isArray(keys)) keys = {};
} catch {}
function saveKey(id, key) {
  keys[id] = key;
  const entries = Object.entries(keys).slice(-100);
  keys = Object.fromEntries(entries);
  try {
    localStorage.setItem("papertrail-keys", JSON.stringify(keys));
  } catch {
    $("ownership").textContent =
      "Browser storage unavailable. Copy your deletion key before leaving.";
  }
}
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem("papertrail-history") || "{}");
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) saved = {};
} catch {}
function remember(paste) {
  if (!keys[paste.id]) return;
  saved[paste.id] = {
    ...saved[paste.id],
    id: paste.id,
    title: paste.title ?? saved[paste.id]?.title,
    expiresAt: paste.expiresAt ?? saved[paste.id]?.expiresAt,
    createdAt: paste.createdAt ?? (paste.state === "unavailable" && !saved[paste.id]?.title ? 0 : saved[paste.id]?.createdAt ?? Date.now()),
    state: paste.state || "active",
  };
  const allowed = new Set(Object.keys(keys));
  saved = Object.fromEntries(
    Object.entries(saved)
      .filter(([id]) => allowed.has(id))
      .slice(-100),
  );
  try {
    localStorage.setItem("papertrail-history", JSON.stringify(saved));
  } catch {}
  renderSaved();
}
function remaining(paste) {
  if (paste.state === "deleted") return "Deleted";
  if (paste.expiresAt && paste.expiresAt <= Date.now()) return "Expired";
  if (paste.state === "unavailable") return "Unavailable";
  if (!paste.expiresAt) return "Status not checked";
  let seconds = Math.max(0, Math.ceil((paste.expiresAt - Date.now()) / 1000));
  const days = Math.floor(seconds / 86400);
  seconds %= 86400;
  const hours = Math.floor(seconds / 3600);
  seconds %= 3600;
  const minutes = Math.floor(seconds / 60);
  seconds %= 60;
  return `${days ? days + "d " : ""}${hours ? hours + "h " : ""}${minutes}m ${String(seconds).padStart(2, "0")}s left`;
}
function tickSaved() {
  for (const label of $("saved-pastes").querySelectorAll("[data-expiry]")) {
    const paste = saved[label.dataset.expiry] || {};
    label.textContent = remaining(paste);
    label.classList.toggle(
      "retired",
      paste.state !== "active" || paste.expiresAt <= Date.now(),
    );
  }
}
function renderSaved() {
  const rows = Object.keys(keys)
    .filter((id) => /^[a-f0-9]{32}$/.test(id))
    .map((id) => saved[id] || { id })
    .sort(
      (a, b) =>
        Number(b.state === "active" && b.expiresAt > Date.now()) -
          Number(a.state === "active" && a.expiresAt > Date.now()) ||
        (b.createdAt || 0) - (a.createdAt || 0),
    );
  const root = $("saved-pastes");
  root.replaceChildren();
  if (!rows.length) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent =
      "Your created links will appear here, with time left before expiration.";
    root.append(p);
    return;
  }
  for (const paste of rows) {
    const row = document.createElement("article");
    row.className = "saved-row";
    row.classList.toggle("selected", paste.id === current?.id);
    const description = document.createElement("div"),
      title = document.createElement("strong"),
      link = document.createElement("a");
    title.textContent = paste.title || "Saved paste";
    link.href = "/day/4/p/" + paste.id;
    link.textContent = "/day/4/p/" + paste.id;
    link.title = "Open the saved paste";
    link.onclick = (e) => {
      e.preventDefault();
      work(async () => {
        select(paste.id);
        await read();
        $("paste-title").scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      });
    };
    description.append(title, link);
    if (paste.createdAt) {
      const date = document.createElement("small");
      date.textContent =
        "Created " + new Date(paste.createdAt).toLocaleString();
      description.append(date);
    }
    const time = document.createElement("span");
    time.className = "saved-expiry";
    time.dataset.expiry = paste.id;
    if (paste.expiresAt)
      time.title = "Expires " + new Date(paste.expiresAt).toLocaleString();
    const open = document.createElement("button");
    open.textContent = "Open paste";
    open.onclick = () =>
      work(async () => {
        select(paste.id);
        await read();
        $("paste-title").scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      });
    row.append(description, time, open);
    root.append(row);
  }
  tickSaved();
}
async function refreshSaved() {
  const links = Object.entries(keys)
    .filter(
      ([id, key]) => /^[a-f0-9]{32}$/.test(id) && /^[a-f0-9]{48}$/.test(key),
    )
    .slice(-100)
    .map(([id, key]) => ({ id, key }));
  if (!links.length) {
    renderSaved();
    return;
  }
  $("saved-status").textContent = "Checking your saved links…";
  try {
    const data = await request("api/list", { links }, "Check saved links");
    for (const paste of data.pastes) {
      if (saved[paste.id]?.state === "deleted" && paste.state === "unavailable")
        paste.state = "deleted";
      remember(paste);
    }
    $("saved-status").textContent =
      "Status checked. Countdowns update here without background requests.";
  } catch (e) {
    $("saved-status").textContent =
      "Could not refresh. Saved links remain available; " + e.message;
    renderSaved();
  }
}
$("refresh-pastes").onclick = () => work(refreshSaved);
function status(message) {
  $("status").textContent = message;
}
function controls() {
  for (const id of [
    "create",
    "sample",
    "read",
    "burst",
    "delete",
    "copy-key",
    "refresh-pastes",
  ])
    $(id).disabled =
      busy ||
      (["read", "burst", "delete", "copy-key"].includes(id) &&
        !current) ||
      (["delete", "copy-key"].includes(id) &&
        (!keys[current?.id] || current?.retired));
  for (const id of ["create", "sample"])
    $(id).disabled ||= Date.now() < cooldownUntil;
  $("create").disabled ||=
    new TextEncoder().encode($("text").value).length > MAX_BYTES;
}
function record(label, res, data, ms) {
  receipts.unshift({
    label,
    status: res.status,
    path:
      data.disposition ||
      data.title ||
      (data.deleted
        ? "deleted here · syncing"
        : data.pastes
          ? `${data.pastes.length} saved links checked`
          : "stored"),
    ms,
  });
  receipts = receipts.slice(0, 40);
  $("receipts").replaceChildren();
  for (const r of receipts) {
    const row = document.createElement("div");
    row.className = "receipt" + (r.status >= 400 ? " bad" : "");
    const left = document.createElement("span"),
      b = document.createElement("b"),
      small = document.createElement("small"),
      right = document.createElement("span");
    b.textContent = `${r.status} · ${r.label}`;
    small.textContent = r.path;
    left.append(b, small);
    right.textContent = `${r.ms} ms`;
    row.append(left, right);
    $("receipts").append(row);
  }
}
async function request(path, body, label) {
  const t = performance.now();
  const res = await fetch("/day/4/" + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json();
  record(label, res, data, Math.round(performance.now() - t));
  if (!res.ok) {
    const retry = Number(res.headers.get("retry-after")) || 0;
    if (res.status === 429 && ["api/create", "api/sample"].includes(path))
      cooldownUntil = Date.now() + retry * 1000;
    const err = Error(
      (data.detail || data.title || "Request failed.") +
        (retry ? ` Try again in ${retry} seconds.` : ""),
    );
    err.status = res.status;
    throw err;
  }
  return data;
}
async function work(fn) {
  if (busy) return;
  busy = true;
  controls();
  try {
    await fn();
  } catch (e) {
    status(e.message || "The request could not be completed.");
  } finally {
    busy = false;
    controls();
  }
}
function unavailable(message) {
  if (current) {
    current.retired = true;
    remember({
      ...current,
      state: saved[current.id]?.state === "deleted" ? "deleted" : "unavailable",
    });
  }
  $("content").textContent = "";
  $("paste-result").hidden = true;
  $("reader-empty").hidden = false;
  $("reader-empty").replaceChildren();
  const p = document.createElement("p");
  p.textContent = message;
  $("reader-empty").append(p);
  $("cache-state").textContent = "Not served";
  $("store-state").textContent = "Unavailable";
}
async function read() {
  try {
    const data = await request("api/paste/" + current.id, null, "Read paste");
    current = { ...current, ...data, retired: false };
    remember({ ...data, state: "active" });
    $("paste-title").textContent = data.title;
    $("paste-meta").textContent =
      `${data.bytes.toLocaleString()} bytes · expires ${new Date(data.expiresAt).toLocaleString()}`;
    $("content").textContent = data.text;
    $("reader-empty").hidden = true;
    $("paste-result").hidden = false;
    $("raw").href = "/day/4/raw/" + data.id;
    $("cache-state").textContent =
      data.disposition === "cache hit" ? "Copy served" : "Copy filled";
    $("store-state").textContent = "Available · expiry checked";
    $("flow-cache").classList.remove("pulse");
    requestAnimationFrame(() => $("flow-cache").classList.add("pulse"));
    $("ownership").textContent = keys[data.id]
      ? "This browser has the deletion key. Keep it separate from the shared link."
      : "Read-only link. Only someone with the separate deletion key can delete this paste.";
    status(
      `${data.disposition === "cache hit" ? "Served the cached text" : "Loaded text from storage"}. Harper checked expiration first.`,
    );
  } catch (e) {
    if ([404, 410].includes(e.status)) unavailable(e.message);
    throw e;
  }
}
function select(id) {
  current = { id };
  $("paste-link").value = location.origin + "/day/4/p/" + id;
  history.replaceState(null, "", "/day/4/?paste=" + id);
  controls();
  renderSaved();
}
function scan() {
  const bytes = new TextEncoder().encode($("text").value).length;
  $("byte-count").textContent = `${bytes.toLocaleString()} / 65,536 bytes`;
  $("size-warning").textContent = bytes > MAX_BYTES ? "Too large. Trim the snippet before sharing." : "";
  controls();
}
$("text").addEventListener("input", scan);
$("title").addEventListener("input", scan);
$("create-form").addEventListener("submit", (e) => {
  e.preventDefault();
  work(async () => {
    const data = await request(
      "api/create",
      {
        title: $("title").value,
        text: $("text").value,
        ttl: Number($("ttl").value),
      },
      "Create paste",
    );
    saveKey(data.id, data.key);
    remember(data);
    select(data.id);
    await read();
    status(
      "Paste created. Copy its link to share; keep the deletion key private.",
    );
  });
});
$("sample").onclick = () =>
  work(async () => {
    const data = await request("api/sample", {}, "Create 60s sample");
    saveKey(data.id, data.key);
    remember(data);
    select(data.id);
    await read();
    status(
      "Harmless sample created. It expires in 60 seconds; read again or delete it.",
    );
  });
$("open-form").onsubmit = (e) => {
  e.preventDefault();
  work(async () => {
    const value = $("paste-link").value.trim();
    let id = value;
    if (value.includes("/")) {
      const u = new URL(value, location.origin);
      if (u.origin !== location.origin)
        throw Error("Use a link from this Papertrail instance.");
      id =
        u.searchParams.get("paste") ||
        u.pathname.split("/").filter(Boolean).pop();
    }
    if (!/^[a-f0-9]{32}$/.test(id))
      throw Error("Enter a valid Papertrail link or ID.");
    select(id);
    await read();
  });
};
$("read").onclick = () => work(read);
$("burst").onclick = () =>
  work(async () => {
    for (let i = 0; i < 10; i++) await read();
    status("10 real reads completed, one at a time. See each response below.");
  });
$("delete").onclick = () =>
  work(async () => {
    await request(
      "api/delete",
      { id: current.id, key: keys[current.id] },
      "Delete paste",
    );
    remember({ ...current, state: "deleted" });
    unavailable(
      "Deleted. The text and its application-cache copy have been removed.",
    );
    status(
      "Deleted here. The other server may briefly show an older copy while updates travel. Saved or downloaded text cannot be recalled.",
    );
  });
async function copy(value, message) {
  try {
    await navigator.clipboard.writeText(value);
    status(message);
  } catch {
    status(
      "Clipboard unavailable. Select the text or link and copy it manually.",
    );
  }
}
$("copy-text").onclick = () => copy($("content").textContent, "Text copied.");
$("copy-link").onclick = () =>
  copy(
    location.origin + "/day/4/p/" + current.id,
    "Share link copied. No deletion key is included.",
  );
$("copy-key").onclick = () =>
  copy(keys[current.id], "Deletion key copied. Keep it private.");
$("use-key").onclick = () => {
  const key = $("delete-key").value.trim();
  if (!current || !/^[a-f0-9]{48}$/.test(key))
    return status("Open a paste and enter its 48-character deletion key.");
  saveKey(current.id, key);
  work(refreshSaved);
  $("delete-key").value = "";
  controls();
  status(
    "Key saved in this browser. The server will verify it when you delete.",
  );
};
setInterval(() => {
  tickSaved();
  controls();
  if (cooldownUntil > Date.now()) {
    $("countdown").textContent =
      `CREATION REOPENS IN ${Math.ceil((cooldownUntil - Date.now()) / 1000)}s`;
    return;
  }
  if (current?.retired) {
    $("countdown").textContent = "UNAVAILABLE";
    return;
  }
  if (!current?.expiresAt) {
    $("countdown").textContent = "READY TO SHARE";
    return;
  }
  const seconds = Math.max(
    0,
    Math.ceil((current.expiresAt - Date.now()) / 1000),
  );
  $("countdown").textContent =
    seconds > 0
      ? `EXPIRES IN ${seconds >= 3600 ? Math.ceil(seconds / 3600) + "h" : seconds + "s"}`
      : "EXPIRED · READ TO VERIFY";
  if (seconds === 0 && !$("paste-result").hidden)
    unavailable(
      "Expiration time reached. Read again to verify the server response.",
    );
}, 1000);
$("model-delete").onclick = () => {
  $("model-origin").textContent = "Original removed";
  $("model-delete").disabled = true;
  $("model-purge").disabled = false;
  $("model-note").textContent =
    "The origin is gone. The edge and browser still have copies because their cache lifetimes have not elapsed.";
};
$("model-purge").onclick = () => {
  $("model-edge").textContent = "Copy purged";
  $("model-purge").disabled = true;
  $("model-expire").disabled = false;
  $("model-note").textContent =
    "An edge purge removes the CDN copy. It cannot erase content already cached by a reader’s browser.";
};
$("model-expire").onclick = () => {
  $("model-browser").textContent = "Next read rechecks";
  $("model-expire").disabled = true;
  $("model-note").textContent =
    "After its freshness lifetime ends, the browser must recheck before reuse. Text already displayed, copied, or downloaded can still remain with the reader.";
};
$("model-reset").onclick = () => {
  $("model-origin").textContent = "Sample available";
  $("model-edge").textContent = "Sample cached";
  $("model-browser").textContent = "Sample cached";
  $("model-delete").disabled = false;
  $("model-purge").disabled = true;
  $("model-expire").disabled = true;
  $("model-note").textContent =
    "Illustration reset. No real paste or cached content was changed.";
};
const initial = new URL(location.href).searchParams.get("paste");
if (initial && /^[a-f0-9]{32}$/.test(initial)) {
  select(initial);
  work(async () => {
    await refreshSaved();
    await read();
  });
} else {
  renderSaved();
  work(refreshSaved);
}
