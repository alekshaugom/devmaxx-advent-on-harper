import { sessionLock, ownsSessions } from "../../shared/session-owner.js";
import { Resource, server, databases, transaction } from "harper";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { TTL, active, append, fail, roleOf } from "./lib/domain.js";
const { SupportRoom: Room, SupportControl: Control } = databases.advent_day07;
const unpack = (row) => (row?.payload ? JSON.parse(row.payload) : null);
const secret = () => randomBytes(24).toString("hex");
const hash = (s) => createHash("sha256").update(s).digest("hex");
const equal = (a, b) =>
  typeof a === "string" &&
  typeof b === "string" &&
  a.length === b.length &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
const header = (ctx, name) =>
  ctx.headers?.get?.(name) ??
  ctx.headers?.[name] ??
  ctx.requestContext?.headers?.get?.(name);
function credential(ctx, role) {
  roleOf(role);
  const cookie = header(ctx, "cookie") || "";
  const value = cookie
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`sb_${role}=`))
    ?.split("=")[1];
  const match = /^([a-f0-9]{24})\.([a-f0-9]{48})$/.exec(value || "");
  if (!match)
    fail(
      "Open your private support link or start a customer conversation.",
      403,
    );
  return { id: match[1], token: match[2] };
}
function cookie(ctx, role, value, maxAge = 86400) {
  const host = header(ctx, "host") || "";
  const secure = /^(localhost|127\.0\.0\.1):10426$/.test(host)
    ? ""
    : "; Secure";
  return `sb_${role}=${value}; Path=/day/7/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}
const json = (data, cookieValue) => ({
  status: 200,
  data,
  headers: {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
    ...(cookieValue ? { "Set-Cookie": cookieValue } : {}),
  },
});
function authorize(room, cred, role) {
  if (!active(room)) fail("This conversation expired or was deleted.", 410);
  if (!equal(room[`${role}Hash`], hash(cred.token)))
    fail("This browser cannot access this conversation.", 403);
}
async function load(ctx, role) {
  const cred = credential(ctx, role),
    room = unpack(await Room.get(cred.id));
  authorize(room, cred, role);
  return { cred, room };
}
function publicRoom(room, role) {
  return {
    id: room.id,
    role,
    messages: room.messages,
    ended: room.ended,
    expiresAt: room.expiresAt,
    peerOnline:
      Date.now() -
        (room.presence?.[role === "customer" ? "support" : "customer"] || 0) <
      45000,
  };
}
async function change(ctx, role, fn) {
  const cred = credential(ctx, role);
  return transaction({}, async () => {
    const row = await Room.lock(cred.id, sessionLock(server.hostname, 5000)),
      room = unpack(row);
    authorize(room, cred, role);
    const result = await fn(room, cred);
    if (result?.deleted) await Room.delete(cred.id);
    else {
      row.update({ payload: JSON.stringify(room) });
      await row.save();
    }
    return result;
  });
}
export class ChatStart extends Resource {
  static path = "/day/7/api/start";
  allowCreate() {
    return true;
  }
  async post() {
    const ctx = this.getContext();
    // Repeated starts in a returning browser restore its existing conversation.
    try {
      const { room, cred } = await load(ctx, "customer");
      return json(
        publicRoom(room, "customer"),
        cookie(
          ctx,
          "customer",
          `${cred.id}.${cred.token}`,
          Math.ceil((room.expiresAt - Date.now()) / 1000),
        ),
      );
    } catch (e) {
      if (![401, 403, 410].includes(e.statusCode)) throw e;
    }
    return transaction({}, async () => {
      const control = await Control.lock("creation", sessionLock(server.hostname, 5000));
      let meter = unpack(control) || { day: 0, count: 0 };
      const day = Math.floor(Date.now() / 86400000);
      if (meter.day !== day) meter = { day, count: 0 };
      if (meter.count >= 100)
        fail("The daily demo conversation allowance is full.", 429);
      let count = 0;
      for await (const row of Room.search({ limit: 101 }))
        if (active(unpack(row))) count++;
      if (count >= 100)
        fail("This demo has 100 active conversations. Try later.", 429);
      meter.count++;
      control.update({ payload: JSON.stringify(meter) });
      await control.save();
      const id = randomBytes(12).toString("hex"),
        token = secret();
      const room = {
        id,
        customerHash: hash(token),
        supportHash: null,
        messages: [],
        presence: {},
        ended: false,
        expiresAt: Date.now() + TTL,
      };
      await Room.put(id, { id, payload: JSON.stringify(room) });
      return json(
        publicRoom(room, "customer"),
        cookie(ctx, "customer", `${id}.${token}`),
      );
    });
  }
}
export class ChatState extends Resource {
  static path = "/day/7/api/state/:id";
  allowRead() {
    return true;
  }
  async get() {
    const role = roleOf(this.getId()),
      ctx = this.getContext(),
      { room, cred } = await load(ctx, role);
    return json(
      publicRoom(room, role),
      cookie(
        ctx,
        role,
        `${cred.id}.${cred.token}`,
        Math.ceil((room.expiresAt - Date.now()) / 1000),
      ),
    );
  }
}
export class ChatAction extends Resource {
  static path = "/day/7/api/action";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = await body,
      role = roleOf(input.role),
      ctx = this.getContext();
    const result = await change(ctx, role, async (room) => {
      if (input.action === "send")
        return { message: append(room, role, input) };
      if (input.action === "resume") {
        room.expiresAt = Date.now() + TTL;
        room.presence[role] = Date.now();
        return { ok: true };
      }
      if (input.action === "heartbeat") {
        room.presence[role] = Date.now();
        return { ok: true };
      }
      if (input.action === "end") {
        room.ended = true;
        return { ok: true };
      }
      if (input.action === "delete") return { deleted: true };
      if (input.action === "invite") {
        if (role !== "customer")
          fail("Only the customer can create a support link.", 403);
        if (room.ended) fail("This conversation has ended.", 409);
        const token = secret();
        room.inviteHash = hash(token);
        room.supportHash = hash(token); // Replacing a link revokes older support access.
        delete room.inviteExpiresAt;
        return {
          pairing: `${room.id}.${token}`,
          expiresAt: room.expiresAt,
        };
      }
      fail("Unknown chat action.");
    });
    return json(result, result?.deleted ? cookie(ctx, role, "", 0) : undefined);
  }
}
export class ChatPair extends Resource {
  static path = "/day/7/api/pair";
  allowCreate() {
    return true;
  }
  async post(body) {
    const { pairing } = await body;
    const match = /^([a-f0-9]{24})\.([a-f0-9]{48})$/.exec(pairing || "");
    if (!match)
      fail(
        "This support link is incomplete. Copy a new link from the customer chat.",
      );
    return transaction({}, async () => {
      const row = await Room.lock(match[1], sessionLock(server.hostname, 5000)),
        room = unpack(row);
      if (!active(room)) fail("This conversation expired or was deleted.", 410);
      if (!equal(room.inviteHash, hash(match[2])))
        fail(
          "This support link was replaced. Ask for a new link from the customer chat.",
          403,
        );
      const token = match[2];
      room.supportHash = hash(token);
      room.presence.support = Date.now();
      room.expiresAt = Date.now() + TTL;
      row.update({ payload: JSON.stringify(room) });
      await row.save();
      return json(
        publicRoom(room, "support"),
        cookie(this.getContext(), "support", `${room.id}.${token}`),
      );
    });
  }
}
let streams = 0;
export class ChatEvents extends Resource {
  static path = "/day/7/api/events/:id";
  allowRead() {
    return true;
  }
  connect() {
    const ctx = this.getContext(),
      role = roleOf(this.getId());
    return (async function* () {
      if (streams >= 20)
        fail("Live chat is busy. Please reconnect shortly.", 429);
      const { cred } = await load(ctx, role);
      streams++;
      let iterator, timer;
      const close = () => iterator?.return?.();
      try {
        iterator = (await Room.subscribe({ id: cred.id, omitCurrent: true }))[
          Symbol.asyncIterator
        ]();
        timer = setTimeout(close, 30000);
        ctx.signal?.addEventListener("abort", close, { once: true });
        yield { data: { ready: true } };
        while (true) {
          const event = await iterator.next();
          if (event.done) break;
          // Recheck authorization after pairing rotation, expiry, and deletion.
          try {
            await load(ctx, role);
          } catch {
            yield { data: { unavailable: true } };
            break;
          }
          yield { data: { changed: true } };
        }
      } finally {
        clearTimeout(timer);
        ctx.signal?.removeEventListener("abort", close);
        await close();
        streams--;
      }
    })();
  }
}
// Expired transcripts disappear from reads immediately; physical application cleanup
// follows within a minute while running, or after startup. No transcript logging.
let sweeping = false;
async function sweep() {
  if (!ownsSessions(server.hostname)) return;
  if (sweeping) return;
  sweeping = true;
  try {
    const ids = [];
    for await (const row of Room.search({ limit: 1000 }))
      if (!active(unpack(row))) ids.push(row.id);
    for (const id of ids)
      await transaction({}, async () => {
        const row = await Room.lock(id, sessionLock(server.hostname, 5000));
        if (row.payload && !active(unpack(row))) await Room.delete(id);
      });
  } catch (e) {
    console.error("Day 7 cleanup failed:", e.statusCode || "storage error");
  } finally {
    sweeping = false;
  }
}
const cleanup = setInterval(sweep, 60000);
cleanup.unref();
void sweep();
