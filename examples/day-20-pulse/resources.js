import { stateFor } from "./lib/location.js";
import { Resource, databases, transaction } from "harper";
import { randomUUID } from "node:crypto";
import { hosts, personalize, checkMarker } from "./lib/model.js";
import { snapshot, region, owner, digest } from "./lib/collector.js";
const { PulseTab: Tab, PulseMarker: Marker } = databases.advent_day20;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const header = (ctx, key) => ctx.headers?.get?.(key) ?? ctx.headers?.[key];
function fail(statusCode, message) {
  throw Object.assign(Error(message), { statusCode });
}
function guard(ctx) {
  const origin = header(ctx, "origin"),
    host = header(ctx, "host");
  if (
    !region ||
    !host ||
    origin !== (region === "local" ? "http://" : "https://") + host
  )
    fail(403, "Use the Advent site.");
}
const json = (data, headers = {}) => ({
  data,
  headers: { "Cache-Control": "no-store", ...headers },
});
export class PulsePresence extends Resource {
  static path = "/day/20/api/presence";
  allowCreate() {
    return true;
  }
  async post(body) {
    guard(this.getContext());
    const { tab, day } = await body;
    if (
      typeof tab !== "string" ||
      !/^[a-f0-9]{32}$/.test(tab) ||
      !Number.isInteger(day) ||
      day < 1 ||
      day > 31 || day === 20
    )
      fail(400, "Invalid tab.");
    const id = digest(tab);
    await Tab.put(id, {
      id,
      day,
      region,
      state: stateFor(this.getContext()),
      at: Date.now(),
    });
    return json({ ok: true });
  }
}
export class PulseFollow extends Resource {
  static path = "/day/20/api/follow";
  allowCreate() {
    return true;
  }
  async post(body) {
    guard(this.getContext());
    const { enabled } = await body;
    if (typeof enabled !== "boolean") fail(400, "Choose a highlight setting.");
    return json(
      { enabled },
      {
        "Set-Cookie":
          "pulse_follow=" +
          (enabled ? randomUUID().replaceAll("-", "") : "") +
          "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
          (enabled ? 1800 : 0) +
          (region === "local" ? "" : "; Secure"),
      },
    );
  }
}
let streams = 0;
export class PulseFeed extends Resource {
  static path = "/day/20/api/feed";
  allowRead() {
    return true;
  }
  connect() {
    const ctx = this.getContext(),
      tag = owner(header(ctx, "cookie")),
      viewerState = stateFor(ctx);
    return (async function* () {
      if (!region || streams >= 48) fail(503, "Feed unavailable.");
      streams++;
      try {
        let seen = new Set();
        for (let i = 0; i < 90 && !ctx.signal?.aborted; i++) {
          const data = await snapshot();
          yield {
            data: {
              ...personalize(data, tag, seen),
              following: !!tag,
              viewerState,
            },
          };
          seen = new Set(data.events.map((e) => e.id));
          await wait(1000);
        }
      } finally {
        streams--;
      }
    })();
  }
}
async function read(id) {
  const row = await Marker.get(id);
  return { region, id, source: row?.source ?? null };
}
export class PulseReadback extends Resource {
  static path = "/day/20/api/read/:id";
  allowRead() {
    return true;
  }
  async get() {
    const id = this.getId();
    if (!/^[a-f0-9-]{36}$/.test(id)) fail(400, "Invalid marker.");
    return json(await read(id));
  }
}
export class PulseProbe extends Resource {
  static path = "/day/20/api/probe";
  allowCreate() {
    return true;
  }
  async post() {
    guard(this.getContext());
    const id = randomUUID(),
      peer =
        region === "local" ? "local" : region === "west" ? "central" : "west";
    const start = performance.now();
    // The outer HTTP transaction commits only after post() returns. Give
    // this write its own commit so the peer can observe it during the probe.
    await transaction({}, () => Marker.put(id, { id, source: region }));
    const committed = performance.now();
    let confirmed = false;
    try {
      const signal = AbortSignal.timeout(4500);
      confirmed = await checkMarker({
        id,
        source: region,
        peer,
        wait,
        read:
          peer === "local"
            ? (key) => transaction({}, () => read(key))
            : async (key) => {
                const result = await fetch(
                  "https://" + hosts[peer] + "/day/20/api/read/" + key,
                  { signal, redirect: "error", cache: "no-store" },
                );
                if (!result.ok) throw Error("Peer unavailable");
                return result.json();
              },
      });
    } catch {
      /* An unreachable or mismatched peer cannot confirm replication. */
    }
    return json({
      id,
      source: region,
      peer,
      confirmed,
      writeMs: Math.round((committed - start) * 10) / 10,
      observedMs: Math.round((performance.now() - committed) * 10) / 10,
    });
  }
}
