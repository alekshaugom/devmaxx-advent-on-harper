import { Resource, databases, server, transaction } from "harper";
import { initial, update } from "./lib/sky.js";
const primary = "1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com";
const peers = new Map();
const channel = new BroadcastChannel("advent_day31:presence");
channel.unref?.();
function seen({ viewer, at }) {
  peers.set(viewer, at);
  if (peers.size > 200) peers.delete(peers.keys().next().value);
}
channel.onmessage = (e) => seen(e.data);
export class MidnightRoom extends Resource {
  static path = "/day/31/api/room";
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
        if (this.getContext().headers.get("x-midnight-relay")) throw Error();
        const r = await fetch("https://" + primary + MidnightRoom.path, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-midnight-relay": "1",
          },
          body: JSON.stringify(q),
          signal: AbortSignal.timeout(6000),
          redirect: "error",
        });
        return { status: r.status, data: await r.json(), headers: { ...headers, "x-pulse-peer": primary } };
      }
      if (!["advent-local", primary].includes(server.hostname)) throw Error();
      const table = databases.advent_day31.MidnightState;
      let data;
      if (q.launch === undefined) {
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
              : "Midnight unavailable. Reconnecting…",
        },
        headers,
      };
    }
  }
}
let streams = 0;
export class MidnightEvents extends Resource {
  static path = "/day/31/api/events/:id";
  allowRead() {
    return true;
  }
  async *connect() {
    if (this.getId() !== "live" || streams >= 20) return;
    const ctx = this.getContext();
    const iterator = (
      await databases.advent_day31.MidnightState.subscribe({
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
