import { Resource, databases, server, transaction } from "harper";
import { initial, update } from "./lib/room.js";
import { owner, origin, store } from "../day-15-christmas-market/resources.js";
import { audit } from "../day-15-christmas-market/lib/domain.js";
import { discover } from "./lib/rewards.js";

// Settle at the browser-facing node. The village relay never receives a cookie.
async function settle(ctx, q, data) {
  if (q.collect !== true || q.text === undefined) return;
  const command = data.messages.at(-1)?.command;
  if (!command) return;
  try {
    origin(ctx);
    data.reward = await discover(store, audit, owner(ctx), command);
  } catch {
    // The public action already committed. A repeat is safe even after a lost reply.
    data.reward = { retry: true };
  }
}
const primary = "1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com";
const peers = new Map();
const channel = new BroadcastChannel("advent_day27:presence");
channel.unref?.();
function seen({ viewer, at }) {
  peers.set(viewer, at);
  if (peers.size > 200) peers.delete(peers.keys().next().value);
}
channel.onmessage = (e) => seen(e.data);
export class VillageRoom extends Resource {
  static path = "/day/27/api/room";
  allowCreate() {
    return true;
  }
  async post(body) {
    const headers = { "Cache-Control": "no-store" };
    try {
      const q = await body;
      if (
        server.hostname ===
        "4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com"
      ) {
        if (this.getContext().headers.get("x-village-relay")) throw Error();
        const r = await fetch("https://" + primary + VillageRoom.path, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-village-relay": "1",
          },
          body: JSON.stringify({ viewer: q.viewer, text: q.text }),
          signal: AbortSignal.timeout(6000),
          redirect: "error",
        });
        headers["x-pulse-peer"] = primary;
        const data = await r.json();
        if (r.ok && q.collect) await settle(this.getContext(), q, data);
        return { status: r.status, data, headers };
      }
      if (!["advent-local", primary].includes(server.hostname)) throw Error();
      const table = databases.advent_day27.VillageState;
      let data;
      if (q.text === undefined) {
        const record = await table.get("live"),
          now = Date.now();
        const room = record ? JSON.parse(record.payload) : initial(now);
        data = update(room, q, now);
      }
      if (!data)
        data = await transaction({}, async () => {
          const row = await table.lock("live", {
            scope: "node",
            timeout: 3000,
          });
          const now = Date.now(),
            room = row.payload ? JSON.parse(row.payload) : initial(now);
          const snapshot = update(room, q, now);
          row.update({ payload: JSON.stringify(room) });
          await row.save();
          return snapshot;
        });
      if (q.collect) await settle(this.getContext(), q, data);
      const peer = { viewer: q.viewer, at: data.now };
      seen(peer);
      channel.postMessage(peer);
      data.viewers = [...peers.values()].filter(
        (t) => data.now - t < 12000,
      ).length;
      return { status: 200, data, headers };
    } catch (e) {
      return {
        status: e instanceof RangeError ? 422 : 503,
        data: {
          message:
            e instanceof RangeError
              ? e.message
              : "Village unavailable. Reconnecting…",
        },
        headers,
      };
    }
  }
}
let streams = 0;
export class VillageEvents extends Resource {
  static path = "/day/27/api/events/:id";
  allowRead() {
    return true;
  }
  async *connect() {
    if (this.getId() !== "live" || streams >= 20) return;
    const ctx = this.getContext();
    const iterator = (
      await databases.advent_day27.VillageState.subscribe({
        id: "live",
        omitCurrent: true,
      })
    )[Symbol.asyncIterator]();
    streams++;
    const close = () => iterator.return?.();
    const timer = setTimeout(close, 30000);
    ctx.signal?.addEventListener("abort", close, { once: true });
    try {
      yield { data: { ready: true } };
      for (;;) {
        const event = await iterator.next();
        if (event.done) break;
        yield { data: { changed: true } };
      }
    } finally {
      streams--;
      clearTimeout(timer);
      ctx.signal?.removeEventListener("abort", close);
      await close();
    }
  }
}
