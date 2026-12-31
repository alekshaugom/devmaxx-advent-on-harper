import { primary, secondary, ownsSessions } from "./session-owner.js";

const paths =
  /^\/day\/(?:2\/api\/(?:session|configure|request|state)|6\/api\/(?:state|join|post|comment|like|follow|reshare|delete|live|events|thread\/[a-zA-Z0-9_-]+|photo\/(?:tree|table|walk))|7\/api\/(?:start|pair|action|(?:state|events)\/(?:customer|support))|8\/api\/(?:start|action|(?:state|events)\/[a-f0-9]{24}))$/;
export const sessionPath = (path) => paths.test(path);
export function sessionMessage(path) {
  if (path.startsWith("/day/6/"))
    return "Commonroom is temporarily unavailable. Please try again in a moment.";
  if (path.startsWith("/day/7/"))
    return "Chat is temporarily unavailable. Please try again in a moment.";
  if (path.startsWith("/day/8/"))
    return "The delivery desk is temporarily unavailable. Please try again in a moment.";
  return "The rate limiter is temporarily unavailable. Please try again in a moment.";
}

export async function forwardSession(request, host, fetcher = fetch) {
  const path = request.pathname;
  if (!paths.test(path) || ownsSessions(host)) return null;
  if (host !== secondary) return { status: 503 };
  const headers = new Headers({"x-advent-relay":"1"});
  for (const key of ["accept", "content-type"]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (path.startsWith("/day/7/")) {
    const cookies = (request.headers.get("cookie") || "")
      .split(";")
      .map((c) => c.trim())
      .filter((c) =>
        /^sb_(customer|support)=[a-f0-9]{24}\.[a-f0-9]{48}$/.test(c),
      );
    if (cookies.length) headers.set("cookie", cookies.join("; "));
  }
  if (path.startsWith("/day/8/")) {
    const key = request.headers.get("x-dispatch-key");
    if (key) headers.set("x-dispatch-key", key);
  }
  const deadline = AbortSignal.timeout(
    path.endsWith("/events") ? 65000 : path.includes("/events/") ? 35000 : 8500,
  );
  const signal =
    request.signal instanceof AbortSignal
      ? AbortSignal.any([deadline, request.signal])
      : deadline;
  try {
    const response = await fetcher("https://" + primary + path, {
      method: request.method,
      headers,
      signal,
      redirect: "error",
      cache: "no-store",
      ...(request.method === "POST"
        ? { body: request.body, duplex: "half" }
        : {}),
    });
    const outgoing = { "Cache-Control": "no-store" };
    for (const key of [
      "content-type",
      "retry-after",
      "x-robots-tag",
      "x-ratelimit-limit",
      "x-ratelimit-remaining",
    ]) {
      const value = response.headers.get(key);
      if (value) outgoing[key] = value;
    }
    const cookie = response.headers.get("set-cookie");
    if (path.startsWith("/day/7/") && /^sb_(customer|support)=/.test(cookie))
      outgoing["Set-Cookie"] = cookie;
    return { status: response.status, headers: outgoing, body: response.body };
  } catch {
    // Never retry an ambiguous mutation on another writer.
    return { status: 503 };
  }
}
