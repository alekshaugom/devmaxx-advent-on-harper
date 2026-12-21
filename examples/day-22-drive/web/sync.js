import { digest, from64, to64 } from "./bytes.js";
export async function api(action, params = {}) {
  const r = await fetch("/day/22/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...params }),
    signal: AbortSignal.timeout(12000),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.message || result.title || "Please retry.");
  return result;
}
const cache = new Map();
function remember(h, b) {
  cache.set(h, b);
  if (cache.size > 160) cache.delete(cache.keys().next().value);
}
export async function download(version) {
  const missing = [...new Set(version.hashes)].filter((h) => !cache.has(h));
  const parts = new Map(version.hashes.map((h) => [h, cache.get(h)]));
  if (missing.length) {
    const { data } = await api("read", { hashes: missing });
    for (const h of missing) {
      const b = from64(data[h]);
      if ((await digest(b)) !== h)
        throw Error("Damaged block. Reopen this file.");
      parts.set(h, b);
      remember(h, b);
    }
  }
  return {
    bytes: new Uint8Array(
      await new Blob(version.hashes.map((h) => parts.get(h))).arrayBuffer(),
    ),
    missing,
  };
}
export async function upload(bytes, params, progress) {
  if (!bytes.length || bytes.length > 1048576)
    throw Error("Choose a nonempty file up to 1 MiB.");
  const hashes = [],
    parts = new Map();
  for (let i = 0; i < bytes.length; i += 32768) {
    const b = bytes.slice(i, i + 32768),
      h = await digest(b);
    hashes.push(h);
    parts.set(h, b);
  }
  const { missing } = await api("need", { hashes });
  let sent = 0;
  for (const h of missing) {
    const b = parts.get(h);
    await api("stage", { hash: h, data: to64(b) });
    sent += b.length;
    progress(sent);
  }
  for (const [h, b] of parts) remember(h, b);
  const result = await api("save", { ...params, hashes });
  return { ...result, hashes, missing, sent };
}
