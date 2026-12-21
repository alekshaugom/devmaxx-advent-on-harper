import { Resource, databases, transaction, server } from "harper";
import { alias, initialize, operate, collect } from "./lib/drive.js";
import { regionOf, hosts } from "./lib/regions.js";
// Share ephemeral selections between Harper workers without writing on every cursor movement.
const peers = new Map();
const channel = new BroadcastChannel("advent_day22:selections");
channel.unref?.();
function track(peer) {
  peers.set(peer.viewer, peer);
  if (peers.size > 200) peers.delete(peers.keys().next().value);
}
channel.onmessage = (e) => track(e.data);
function presence(q, now) {
  if (
    typeof q.sheet !== "string" ||
    q.sheet.length > 40 ||
    typeof q.cell !== "string" ||
    !/^[A-Z]{1,3}[1-9]\d{0,5}$/.test(q.cell)
  )
    return [];
  const peer = {
    sheet: q.sheet,
    viewer: q.viewer,
    cell: q.cell,
    name: alias(q.viewer),
    now,
  };
  track(peer);
  channel.postMessage(peer);
  return [...peers.values()]
    .filter((p) => p.sheet === q.sheet && now - p.now < 8000)
    .slice(-30);
}
export class PoleDrive extends Resource {
  static path = "/day/22/api/sync";
  allowCreate() {
    return true;
  }
  async post(body) {
    const headers = { "Cache-Control": "no-store" };
    try {
      const q = await body,
        region = regionOf(server.hostname);
      if (!region) throw Error();
      if (region === "west") {
        if (this.getContext().headers.get("x-drive-relay")) throw Error();
        const res = await fetch("https://" + hosts.central + PoleDrive.path, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-drive-relay": "1" },
          body: JSON.stringify(q),
          signal: AbortSignal.timeout(8000),
          redirect: "error",
        });
        headers["x-pulse-peer"] = hosts.central;
        return { status: res.status, data: await res.json(), headers };
      }
      const { PoleDirectory, PoleChunk } = databases.advent_day22;
      const now = Date.now();
      const extra =
        q.action === "list" && q.sheet ? { peers: presence(q, now) } : {};
      const read = ["list", "read", "need"].includes(q.action);
      if (read) {
        const current = await PoleDirectory.get("shared");
        if (current) {
          const state = JSON.parse(current.payload);
          if (now - state.swept < 60000)
            return {
              status: 200,
              data: { ...(await operate(state, PoleChunk, q, now)), ...extra },
              headers,
            };
        }
      }
      const data = await transaction({}, async () => {
        const row = await PoleDirectory.lock("shared", {
          scope: "node",
          timeout: 4000,
        });
        const state = row.payload
          ? JSON.parse(row.payload)
          : await initialize(PoleChunk, now);
        if (!state.swept || now - state.swept >= 60000)
          await collect(state, PoleChunk, now);
        const result = await operate(state, PoleChunk, q, now);
        row.update({ payload: JSON.stringify(state) });
        await row.save();
        return result;
      });
      return { status: 200, data: { ...data, ...extra }, headers };
    } catch (e) {
      return {
        status: e instanceof RangeError ? 422 : 503,
        data: {
          message:
            e instanceof RangeError
              ? e.message
              : "Drive unavailable. Retry shortly.",
        },
        headers,
      };
    }
  }
}
