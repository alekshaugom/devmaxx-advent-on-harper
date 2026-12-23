import { Resource, databases, server, transaction } from "harper";
import { regionOf, hosts } from "./lib/regions.js";
import { createHash } from "node:crypto";
import { store as bankStore } from "../day-15-christmas-market/resources.js";
import { pay } from "./lib/bank.js";
import { operate, fresh, agentAccount } from "./lib/town.js";
import { rpc } from "./lib/mcp.js";

// One owner and one transaction cover construction, the wallet and its receipt.
async function execute(q, agent) {
  const table = databases.advent_day28.CommonsState;
  const wallets = bankStore.Wallet;
  const digest = (v) => createHash("sha256").update(v).digest("hex");
  // No payment reads from the client. Agents can read only the current total.
  async function run(town, write) {
    const account = agent ? agentAccount(town, q.code, Date.now()) : q.key;
    const row =
      q.action === "commit"
        ? await wallets.lock(account, { timeout: 5000 })
        : await wallets.get(account);
    if (!row?.payload) throw new RangeError("Open the shared wallet first.");
    const wallet = JSON.parse(row.payload);
    const before = town.version,
      now = Date.now();
    const result = operate(town, q, now, agent, wallet.balance);
    if (write && town.version !== before) {
      pay(wallet, result.cost, now);
      row.update({ payload: JSON.stringify(wallet) });
      await row.save();
    }
    return result;
  }
  if ((agent && q.action !== "preview") || q.action === "state") {
    const row = await table.get("town");
    const town = row?.payload ? JSON.parse(row.payload) : fresh();
    if (
      agent ||
      town.players[digest(q.key)]?.date === Math.floor(Date.now() / 86400000)
    )
      return run(town, false);
  }
  return transaction({}, async () => {
    const row = await table.lock("town", { scope: "node", timeout: 4000 });
    const town = row.payload ? JSON.parse(row.payload) : fresh();
    const result = await run(town, true);
    row.update({ payload: JSON.stringify(town) });
    await row.save();
    return result;
  });
}
async function respond(resource, body, agent) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const region = regionOf(server.hostname);
    const input = await body,
      request = resource.getContext().headers;
    const origin = request.get("origin");
    const host = request.get("host");
    const local =
      region === "local" && /^(localhost|127\.0\.0\.1):10426$/.test(host);
    const trusted =
      local ||
      [
        "2026.devmaxx-advent.harperfabric.com",
        hosts.central,
        hosts.west,
      ].includes(host);
    if (
      !trusted ||
      ((!agent || origin) && origin !== (local ? "http://" : "https://") + host)
    )
      return {
        headers,
        status: 403,
        data: { message: "Use the village on this site." },
      };
    const cookie = /(?:^|;\s*)christmas_wallet=([a-f0-9]{48})(?:;|$)/.exec(
      request.get("cookie") || "",
    )?.[1];
    if (!agent && !cookie)
      return {
        headers,
        status: 401,
        data: { message: "Open the shared wallet first." },
      };
    if (
      !agent &&
      ![
        "state",
        "preview",
        "commit",
        "cancel",
        "replay",
        "pair",
        "revoke",
      ].includes(input?.action)
    )
      throw new RangeError("Unknown browser action.");
    if (!region) throw Error();
    if (region === "west") {
      if (request.get("x-commons-relay")) throw Error();
      const response = await fetch(
        "https://" +
          hosts.central +
          (agent ? CommonsMCP.path : CommonsTown.path),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-commons-relay": "1",
            ...(!agent
              ? {
                  origin: "https://" + hosts.central,
                  cookie: "christmas_wallet=" + cookie,
                }
              : {}),
          },
          body: JSON.stringify(input),
          redirect: "error",
          signal: AbortSignal.timeout(7000),
        },
      );
      return {
        headers: { ...headers, "x-pulse-peer": hosts.central },
        status: response.status,
        data: response.status === 202 ? undefined : await response.json(),
      };
    }
    const data = agent
      ? await rpc(input, (q) => execute(q, true))
      : await execute(
          { ...input, key: createHash("sha256").update(cookie).digest("hex") },
          false,
        );
    return {
      headers,
      status: data === null ? 202 : 200,
      data: data ?? undefined,
    };
  } catch (e) {
    return {
      headers,
      status: e instanceof RangeError ? 422 : 503,
      data: {
        message:
          e instanceof RangeError
            ? e.message
            : "Village unavailable. Try again shortly.",
      },
    };
  }
}
export class CommonsTown extends Resource {
  static path = "/day/28/api/town";
  allowCreate() {
    return true;
  }
  post(body) {
    return respond(this, body, false);
  }
}
export class CommonsMCP extends Resource {
  static path = "/day/28/mcp";
  allowCreate() {
    return true;
  }
  allowRead() {
    return true;
  }
  get() {
    return {
      status: 405,
      headers: { Allow: "POST" },
      data: { message: "Use POST." },
    };
  }
  post(body) {
    return respond(this, body, true);
  }
}
