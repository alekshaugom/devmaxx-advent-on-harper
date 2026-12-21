// All shared-city decisions go through one authoritative Harper node.
export const NIGHT_PRIMARY =
  "1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com";
export const NIGHT_SECONDARY =
  "4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com";
export function nightNode(hostname) {
  return hostname === "advent-local"
    ? "local"
    : hostname === NIGHT_PRIMARY
      ? "primary"
      : hostname === NIGHT_SECONDARY
        ? "secondary"
        : "unknown";
}
export async function forwardNight(request, hostname, fetcher = fetch) {
  const workshop = ["/day/21/api/command", "/day/21/api/state", "/day/16/api/factory"].includes(request.pathname)
  if (
    (!workshop && !request.pathname.startsWith("/day/13/api/")) ||
    nightNode(hostname) !== "secondary"
  )
    return null;
  const headers = new Headers({"x-advent-relay":"1"});
  for (const name of [workshop ? "origin" : "x-night-key", "content-type", "accept"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 35000);
  const abort = () => controller.abort();
  request.signal?.addEventListener("abort", abort, { once: true });
  try {
    const response = await fetcher(
      `https://${NIGHT_PRIMARY}${request.pathname}`,
      {
        method: request.method,
        headers,
        ...(request.method === "POST"
          ? { body: request.body, duplex: "half" }
          : {}),
        signal: controller.signal,
        redirect: "error",
      },
    );
    const outgoing = {};
    for (const name of [
      "content-type",
      "cache-control",
      "x-robots-tag",
      "retry-after",
    ]) {
      const value = response.headers.get(name);
      if (value) outgoing[name] = value;
    }
    const reader = response.body?.getReader();
    const body = reader
      ? new ReadableStream({
          async pull(c) {
            try {
              const { done, value } = await reader.read();
              if (done) {
                clearTimeout(timeout);
                request.signal?.removeEventListener("abort", abort);
                c.close();
              } else c.enqueue(value);
            } catch (e) {
              clearTimeout(timeout);
              c.error(e);
            }
          },
          async cancel() {
            clearTimeout(timeout);
            request.signal?.removeEventListener("abort", abort);
            controller.abort();
            await reader.cancel();
          },
        })
      : null;
    return { status: response.status, headers: outgoing, body };
  } catch {
    clearTimeout(timeout);
    request.signal?.removeEventListener("abort", abort);
    return {
      status: 503,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Retry-After": "5",
      },
      body: JSON.stringify({
        title:
          workshop ? "The workshop is reconnecting." : "The shared city is reconnecting. No backup city will be created.",
      }),
    };
  }
}
