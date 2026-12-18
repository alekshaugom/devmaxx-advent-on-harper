import { hosts, regionOf } from "../../day-20-pulse/lib/model.js";

// A node lock only serializes one host. Never fall back to a second writer.
export async function routeSync(hostname, input, commit, send = fetch) {
  const entry = regionOf(hostname);
  if (!entry) throw Error("Unknown Folio host");
  const owner = entry === "local" ? "local" : "central";
  let response;
  if (entry === owner) response = await commit(input);
  else {
    const res = await send("https://" + hosts[owner] + "/day/18/api/sync", {
      method: "POST",
      headers: { "content-type": "application/json", "x-folio-relay": "1" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    if (![200, 400, 422].includes(res.status)) throw Error("Owner unavailable");
    response = { status: res.status, data: await res.json() };
    if (res.ok && response.data.route?.entry !== owner)
      throw Error("Wrong owner");
  }
  return {
    ...response,
    data: { ...response.data, route: { entry, owner } },
    headers: { "Cache-Control": "no-store" },
  };
}
