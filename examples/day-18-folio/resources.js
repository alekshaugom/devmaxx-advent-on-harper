import { validRoom } from "./lib/catalog.js";
import { Resource, server, databases, transaction } from "harper";
import { hosts } from "../day-20-pulse/lib/model.js";
import { visitor, locationOf, createRoom, sync } from "./lib/room.js";
import { admit } from "./lib/seats.js";
import { routeSync } from "./lib/routing.js";
const peers = new Map(),
  listeners = new Set();
const bus = new BroadcastChannel("advent_day18:folio-v2");
function deliver(event) {
  if (event.peer) peers.set(event.peer.id, event.peer);
  if (event.left) peers.delete(event.left);
  if (peers.size > 20) peers.delete(peers.keys().next().value);
  for (const notify of listeners) notify(event);
}
function publish(event) {
  deliver(event);
  bus.postMessage(event);
}
bus.onmessage = ({ data }) => deliver(data);
bus.unref?.();
function presence(input) {
  const peer = {
    room: input.room ?? "world",
    ...visitor(input),
    point: locationOf(input.point),
    time: Date.now(),
  };
  publish({ peer });
  for (const [key, p] of peers)
    if (peer.time - p.time > 90000) peers.delete(key);
  return [...peers.values()].filter(
    (p) => p.id !== peer.id && p.room === peer.room,
  );
}
export class FolioSync extends Resource {
  static path = "/day/18/api/sync";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = await body;
    const headers = this.getContext().headers;
    if (headers.get?.("x-folio-relay") && server.hostname.includes("us-west"))
      return { status: 503, data: { message: "Wrong owner" } };
    const result = await dispatch(input);
    const route = result.data.route;
    if (route && route.entry !== route.owner)
      result.headers["x-pulse-peer"] = hosts[route.owner];
    return result;
  }
}
async function dispatch(input) {
  try {
    return await routeSync(server.hostname, input, commit);
  } catch {
    return {
      status: 503,
      data: { message: "Sync unavailable" },
      headers: { "Cache-Control": "no-store" },
    };
  }
}
async function commit(input) {
  const { FolioRoom } = databases.advent_day18;
  try {
    visitor(input);
    if (!validRoom(input.room ?? "world")) throw Error();
  } catch {
    return { status: 400, data: { message: "Invalid visitor" } };
  }
  if (input.probe === true) return { status: 200, data: { ready: true } };
  const outcome = await transaction({}, async () => {
    const seats = await FolioRoom.lock("seats", {
      scope: "node",
      timeout: 4000,
    });
    const list = JSON.parse(seats.payload || "[]");
    let grant;
    try {
      grant = admit(list, input, Date.now());
    } catch {
      return { status: 400, data: { message: "Invalid session" } };
    }
    const { seat, removed } = grant;
    const payload = JSON.stringify(list);
    if (payload !== seats.payload) {
      seats.update({ payload });
      await seats.save();
    }
    if (seat.status !== "editing" || input.leave)
      return { status: 200, data: { seat }, removed };
    const current =
      !input.action && (await FolioRoom.get(input.room ?? "world"));
    if (current) {
      const room = JSON.parse(current.payload);
      const result = sync(room, input);
      if (!result.dirty)
        return { status: 200, data: { seat, ...result.data }, removed };
    }
    const row = await FolioRoom.lock(input.room ?? "world", {
      scope: "node",
      timeout: 4000,
    });
    const room = row.payload ? JSON.parse(row.payload) : createRoom(input.room);
    let result;
    try {
      result = sync(room, input);
    } catch (e) {
      return { status: 422, data: { message: e.message }, removed };
    }
    if (result.dirty) {
      row.update({ payload: JSON.stringify(room) });
      await row.save();
    }
    return {
      status: 200,
      data: { seat, ...result.data },
      removed,
      changed: result.dirty,
    };
  });
  for (const left of outcome.removed || []) publish({ left });
  if (outcome.data.seat?.status === "editing")
    outcome.data.online = presence(input);
  if (outcome.changed)
    publish({ changed: true, by: input.id, room: input.room ?? "world" });
  return { status: outcome.status, data: outcome.data };
}

export class FolioLive extends Resource {
  static path = "/day/18/api/live";
  allowRead() {
    return true;
  }
  connect(incoming) {
    const { signal, headers, ip } = this.getContext();
    return liveStream(incoming, signal, headers, ip);
  }
}
async function* liveStream(incoming, signal, headers, ip) {
  if (listeners.size >= 100) return;
  let closed = false,
    wake,
    session,
    validUntil = 0,
    pending = false,
    lastPoint = 0,
    lastSync = 0;
  const events = new Map();
  function close() {
    closed = true;
    wake?.();
  }
  function send(key, msg) {
    events.set(key, msg);
    wake?.();
  }
  function notify(event) {
    if (event.left === session?.id) {
      validUntil = 0;
      return;
    }
    if (!session || Date.now() >= validUntil) return;
    if (
      (event.peer || event.changed) &&
      (event.peer?.room ?? event.room) !== session.room
    )
      return;
    if (event.peer?.id === session.id || event.by === session.id) return;
    send(event.peer?.id || event.left || "changed", event);
  }
  async function receive(msg) {
    if (!msg || closed) return;
    const now = Date.now();
    if (msg.type === "point") {
      if (!session || now >= validUntil || now - lastPoint < 30) return;
      lastPoint = now;
      if (JSON.stringify(msg).length <= 1600)
        presence({ ...session, point: msg.point });
      return;
    }
    if (
      msg.type !== "sync" ||
      pending ||
      now - lastSync < 5 ||
      JSON.stringify(msg).length > 196608
    )
      return close();
    const input = msg.input;
    if (
      !input ||
      input.probe ||
      (session &&
        (input.id !== session.id ||
          input.token !== session.token ||
          (input.room ?? "world") !== session.room))
    )
      return close();
    pending = true;
    lastSync = now;
    const started = performance.now();
    const response = await dispatch(input);
    if (typeof input.action?.type === "string") {
      try {
        FolioLive.onAction?.(
          headers,
          input.action.type,
          response.status,
          performance.now() - started,
          ip,
          response.data.route?.owner,
        );
      } catch {
        // Telemetry must never interrupt document sync.
      }
    }
    pending = false;
    if (closed) return;
    const seat = response.data.seat;
    if (seat?.status === "editing") {
      session = {
        ...visitor(input),
        room: input.room ?? "world",
        token: input.token,
      };
      validUntil = now + Math.min(15000, seat.remaining);
    } else if (seat) validUntil = 0;
    send("reply", { reply: response });
  }
  const onData = (msg) => receive(msg).catch(close);
  const watchdog = setInterval(() => {
    if (Date.now() - lastSync > 95000) close();
  }, 10000);
  lastSync = Date.now() - 10;
  listeners.add(notify);
  incoming.on("close", close);
  signal?.addEventListener("abort", close, { once: true });
  try {
    yield { ready: true };
    incoming.on("data", onData);
    while (!closed) {
      if (!events.size) await new Promise((resolve) => (wake = resolve));
      if (closed) break;
      for (const [key, value] of events) {
        events.delete(key);
        yield value;
      }
    }
  } finally {
    clearInterval(watchdog);
    listeners.delete(notify);
    incoming.off("data", onData);
    incoming.off("close", close);
    signal?.removeEventListener("abort", close);
  }
}
