import { primary, secondary, ownsSessions } from "../../../shared/session-owner.js";

// Only Central (or the isolated local runtime) may open the exchange tables.
// Relay just the wallet token after the entry node has validated the origin.
export async function routeMarket(host, headers, order, send = fetch) {
  if (ownsSessions(host)) return null;
  if (host !== secondary || headers.get("x-advent-relay"))
    throw Error("Exchange writer unavailable");
  const wallet = /(?:^|;\s*)christmas_wallet=([a-f0-9]{48})(?:;|$)/.exec(
    headers.get("cookie") || "",
  )?.[1];
  if (!wallet) throw Error("Missing wallet");
  const origin = "https://" + primary;
  const response = await send(origin + "/day/29/api/market", {
    method: "POST",
    headers: {
      origin,
      cookie: "christmas_wallet=" + wallet,
      "content-type": "application/json",
      "x-advent-relay": "1",
    },
    body: JSON.stringify(order),
    redirect: "error",
    signal: AbortSignal.timeout(7500),
  });
  return {
    status: response.status,
    data: await response.json(),
    headers: { "Cache-Control": "no-store", "x-pulse-peer": primary },
  };
}
