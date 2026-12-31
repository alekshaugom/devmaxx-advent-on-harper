import { sessionLock, ownsSessions } from "../../shared/session-owner.js";
import { Resource, server, databases, transaction, createBlob } from "harper";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  ENTRY_CAP,
  EDGE_CAP,
  PROFILE_CAP,
  fail,
  validate,
  evictionIds,
  quota,
  pageEntries,
} from "./lib/domain.js";
import { profiles, schedule, liveComments, sources } from "./lib/editorial.js";
const {
  CommunityProfile: Profile,
  CommunityEntry: Entry,
  CommunityEdge: Edge,
  CommunityControl: Control,
  CommunityPhoto: Photo,
} = databases.advent_day06;
const json = (data, status = 200) => ({
  status,
  data,
  headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
});
const hash = (s) => createHash("sha256").update(s).digest("hex");
const unpack = (r) => (r?.payload ? JSON.parse(r.payload) : null);
async function list(table, limit) {
  const rows = [];
  for await (const r of table.search({ limit })) rows.push(unpack(r));
  return rows.filter(Boolean);
}
async function putEntry(e) {
  await Entry.put(e.id, {
    id: e.id,
    createdAt: e.createdAt,
    payload: JSON.stringify(e),
  });
}
async function putEdge(e) {
  await Edge.put(e.id, { id: e.id, payload: JSON.stringify(e) });
}
async function publish(e) {
  if (e.kind === "like") {
    if (await Entry.get(e.target))
      await putEdge({
        id: `like:${e.author}:${e.target}`,
        kind: "like",
        actor: e.author,
        target: e.target,
        createdAt: e.createdAt,
      });
  } else if (!e.root || (await Entry.get(e.root))) await putEntry(e);
}
let initializing;
async function ensure() {
  if (!initializing)
    initializing = transaction({}, async () => {
      const row = await Control.lock("community", sessionLock(server.hostname, 15000));
      if (row.payload) return;
      // Establish the locked record's replication version before other writes.
      // This provisional value is only visible if the whole transaction commits.
      row.update({ payload: "{}" });
      await row.save();
      const now = Date.now();
      for (const p of profiles)
        await Profile.put(p.id, { id: p.id, payload: JSON.stringify(p) });
      for (let i = 0; i < profiles.length; i++)
        for (let n = 1; n <= 6; n++)
          await putEdge({
            id: `follow:${profiles[i].id}:${profiles[(i + n) % 30].id}`,
            kind: "follow",
            actor: profiles[i].id,
            target: profiles[(i + n) % 30].id,
            createdAt: now,
          });
      for (const id of ["tree", "table", "walk"]) {
        const bytes = await readFile(
          new URL(`./lib/photos/${id}.webp`, import.meta.url),
        );
        await Photo.put(id, {
          id,
          content: createBlob(bytes, {
            type: "image/webp",
            saveBeforeCommit: true,
          }),
        });
      }
      let index = 0;
      for (const e of schedule) {
        if (e.createdAt > now) break;
        await publish(e);
        index++;
      }
      row.update({
        payload: JSON.stringify({
          revision: 1,
          index,
          nextScheduled: schedule[index]?.createdAt || null,
          seededAt: now,
          pruned: 0,
          live: null,
          events: [],
          day: 0,
          daily: 0,
          minute: 0,
          actions: 0,
          joins: 0,
          runs: 0,
        }),
      });
      await row.save();
    }).catch((e) => {
      initializing = null;
      throw e;
    });
  return initializing;
}
async function prune(control) {
  const entries = await list(Entry, ENTRY_CAP + 50),
    removed = evictionIds(entries);
  for (const id of removed) await Entry.delete(id);
  const edges = await list(Edge, EDGE_CAP + 50);
  const survivors = [];
  for (const e of edges) {
    if (removed.has(e.target)) await Edge.delete(e.id);
    else survivors.push(e);
  }
  // Like/follow records have their own bound; follows are preferred over old likes.
  survivors.sort(
    (a, b) =>
      (a.kind === "follow") - (b.kind === "follow") ||
      a.createdAt - b.createdAt,
  );
  for (const e of survivors.slice(0, Math.max(0, survivors.length - EDGE_CAP)))
    await Edge.delete(e.id);
  control.pruned += removed.size;
}
async function mutate(fn, { kind = "action", meter = true } = {}) {
  await ensure();
  return transaction({}, async () => {
    const row = await Control.lock("community", sessionLock(server.hostname, 5000));
    const c = unpack(row);
    if (meter) quota(c, Date.now(), kind);
    // Establish the holder's version before the callback writes other records.
    row.update({ payload: JSON.stringify(c) });
    await row.save();
    const result = await fn(c);
    if (result?.skip) return result;
    await prune(c);
    c.revision++;
    row.update({ payload: JSON.stringify(c) });
    await row.save();
    return result;
  });
}
async function actor(input) {
  const row = await Profile.get(input.actor);
  if (!row?.tokenHash) fail("Guest profile not found.", 401);
  const actual = Buffer.from(hash(input.token), "hex"),
    expected = Buffer.from(row.tokenHash, "hex");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    fail("This browser cannot edit that profile.", 403);
  return unpack(row);
}
function note(c, text) {
  c.events = [{ text, at: Date.now() }, ...(c.events || [])].slice(0, 8);
}
async function createAction(input, kind, c) {
  const p = await actor(input),
    now = Date.now();
  // Per-profile pacing is persisted, so multiple tabs cannot bypass it.
  if (now - (p.lastAction || 0) < 1000)
    fail("Give the conversation a moment, then try again.", 429);
  const row = await Profile.get(p.id);
  p.lastAction = now;
  await Profile.put(p.id, {
    id: p.id,
    tokenHash: row.tokenHash,
    payload: JSON.stringify(p),
  });
  if (kind === "follow") {
    if (p.id === input.target || !(await Profile.get(input.target)))
      fail("Choose another community member.");
    const id = `follow:${p.id}:${input.target}`;
    if (await Edge.get(id)) await Edge.delete(id);
    else
      await putEdge({
        id,
        kind,
        actor: p.id,
        target: input.target,
        createdAt: now,
      });
    note(c, `${p.name} updated their following list.`);
    return { ok: true };
  }
  const target = input.target ? unpack(await Entry.get(input.target)) : null;
  if (input.target && !target)
    fail("This conversation has left the retained feed.", 404);
  if (kind === "delete") {
    if (target.author !== p.id)
      fail("You can only delete your own contributions.", 403);
    const all = await list(Entry, ENTRY_CAP + 20);
    const removed = new Set([target.id]);
    let more = true;
    while (more) {
      more = false;
      for (const e of all)
        if (e.root && removed.has(e.root) && !removed.has(e.id)) {
          removed.add(e.id);
          more = true;
        }
    }
    for (const id of removed) await Entry.delete(id);
    for (const e of await list(Edge, EDGE_CAP + 20))
      if (removed.has(e.target)) await Edge.delete(e.id);
    note(c, `${p.name} removed a contribution.`);
    return { ok: true };
  }
  if (kind === "like") {
    const id = `like:${p.id}:${target.id}`,
      existing = await Edge.get(id);
    if (existing) await Edge.delete(id);
    else
      await putEdge({
        id,
        kind,
        actor: p.id,
        target: target.id,
        createdAt: now,
      });
    note(c, `${p.name} ${existing ? "removed a like" : "liked a post"}.`);
    return { ok: true };
  }
  if (kind === "reshare") {
    if (target.kind === "comment") fail("Choose a post to reshare.");
    const root = target.root || target.id,
      id = `reshare:${p.id}:${root}`;
    if (await Entry.get(id)) return { ok: true, id };
    await putEntry({
      id,
      kind,
      root,
      author: p.id,
      text: "Shared with the community.",
      createdAt: now,
      fictional: false,
    });
    note(c, `${p.name} reshared a post.`);
    return { ok: true, id };
  }
  if (kind === "comment" && target.kind === "comment")
    fail("Reply to the conversation, not an individual comment.");
  const id = `guest-${randomBytes(12).toString("hex")}`;
  await putEntry({
    id,
    kind,
    root: kind === "comment" ? target.id : null,
    author: p.id,
    text: input.text,
    link: input.link || "",
    photo: input.photo || "",
    createdAt: now,
    fictional: false,
  });
  note(
    c,
    `${p.name} ${kind === "comment" ? "joined a conversation" : "published a post"}.`,
  );
  return { ok: true, id };
}
export class CommunityJoin extends Resource {
  static path = "/day/6/api/join";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = validate(await body, "join");
    return json(
      await mutate(
        async (c) => {
          if ((await list(Profile, PROFILE_CAP + 1)).length >= PROFILE_CAP)
            fail("This small demo has reached its guest-profile limit.", 429);
          const id = `guest-${randomBytes(12).toString("hex")}`,
            token = randomBytes(24).toString("hex");
          const profile = {
            id,
            name: input.name,
            bio: input.bio,
            fictional: false,
            color: "#34796d",
            joinedAt: Date.now(),
          };
          await Profile.put(id, {
            id,
            tokenHash: hash(token),
            payload: JSON.stringify(profile),
          });
          for (const p of profiles.slice(0, 6))
            await putEdge({
              id: `follow:${id}:${p.id}`,
              kind: "follow",
              actor: id,
              target: p.id,
              createdAt: Date.now(),
            });
          note(c, `${profile.name} joined as a guest.`);
          return { profile, token };
        },
        { kind: "join" },
      ),
      201,
    );
  }
}
class Action extends Resource {
  allowCreate() {
    return true;
  }
  async post(body) {
    const data = validate(await body, this.constructor.action);
    return json(
      await mutate((c) => createAction(data, this.constructor.action, c)),
    );
  }
}
export class CommunityPost extends Action {
  static path = "/day/6/api/post";
  static action = "post";
}
export class CommunityComment extends Action {
  static path = "/day/6/api/comment";
  static action = "comment";
}
export class CommunityLike extends Action {
  static path = "/day/6/api/like";
  static action = "like";
}
export class CommunityFollow extends Action {
  static path = "/day/6/api/follow";
  static action = "follow";
}
export class CommunityReshare extends Action {
  static path = "/day/6/api/reshare";
  static action = "reshare";
}
export class CommunityDelete extends Action {
  static path = "/day/6/api/delete";
  static action = "delete";
}
let cached;
async function snapshot() {
  await ensure();
  const c = unpack(await Control.get("community"));
  if (cached && cached.revision === c.revision && Date.now() - cached.at < 3000)
    return cached;
  const [people, entries, edges] = await Promise.all([
    list(Profile, PROFILE_CAP),
    list(Entry, ENTRY_CAP + 20),
    list(Edge, EDGE_CAP + 20),
  ]);
  cached = {
    revision: c.revision,
    at: Date.now(),
    c,
    people: people.map(({ lastAction, ...p }) => p),
    entries,
    edges,
  };
  return cached;
}
function decorate(e, s, viewer) {
  const likes = s.edges.filter((x) => x.kind === "like" && x.target === e.id);
  return {
    ...e,
    likes: likes.length,
    liked: likes.some((x) => x.actor === viewer),
    comments: s.entries.filter((x) => x.kind === "comment" && x.root === e.id)
      .length,
    reshares: s.entries.filter((x) => x.kind === "reshare" && x.root === e.id)
      .length,
    original:
      e.kind === "reshare"
        ? s.entries.find((x) => x.id === e.root) || null
        : null,
  };
}
export class CommunityState extends Resource {
  static path = "/day/6/api/state";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = validate(await body, "state"),
      s = await snapshot(),
      page = pageEntries(s.entries, input, s.edges);
    return json({
      revision: s.revision,
      serverAt: Date.now(),
      profiles: s.people,
      entries: page.rows.map((e) =>
        decorate(e, s, input.actor || input.viewer),
      ),
      next: page.next,
      retainedIds: s.entries.map((e) => e.id),
      guestFollowing: s.edges
        .filter((e) => e.kind === "follow" && e.actor === input.actor)
        .map((e) => e.target),
      following: s.edges
        .filter((e) => e.kind === "follow" && e.actor === input.viewer)
        .map((e) => e.target),
      stats: {
        entries: s.entries.length,
        cap: ENTRY_CAP,
        edges: s.edges.length,
        edgeCap: EDGE_CAP,
        pruned: s.c.pruned,
        scheduledRemaining: schedule.length - s.c.index,
        scheduledThrough: "2026-12-31",
        live: s.c.live,
        events: s.c.events,
        feedStrategy: "Fan-out on read",
        candidateRecords: s.entries.length,
        returned: page.rows.length,
      },
      sources,
    });
  }
}
export class CommunityThread extends Resource {
  static path = "/day/6/api/thread/:id";
  allowRead() {
    return true;
  }
  async get() {
    const s = await snapshot(),
      id = this.getId(),
      entry = s.entries.find((e) => e.id === id);
    if (!entry) fail("Conversation no longer retained.", 404);
    return json({
      entry,
      comments: s.entries
        .filter((e) => e.root === id && e.kind === "comment")
        .sort((a, b) => a.createdAt - b.createdAt),
    });
  }
}
export class CommunityPhoto extends Resource {
  static path = "/day/6/api/photo/:id";
  allowRead() {
    return true;
  }
  async get() {
    if (!["tree", "table", "walk"].includes(this.getId()))
      fail("Photo not found.", 404);
    await ensure();
    const row = await Photo.get(this.getId());
    return {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
      body: Buffer.from(await row.content.arrayBuffer()),
    };
  }
}
export class CommunityLiveStart extends Resource {
  static path = "/day/6/api/live";
  allowCreate() {
    return true;
  }
  async post(body) {
    validate(await body, "live");
    return json(
      await mutate(
        async (c) => {
          const now = Date.now();
          if (c.live && c.live.remaining > 0 && now < c.live.until)
            return { skip: true, live: c.live };
          if (now < (c.cooldown || 0))
            fail(
              "The shared session is cooling down. Try again in a minute.",
              429,
            );
          quota(c, now, "live");
          c.live = {
            id: randomBytes(8).toString("hex"),
            remaining: 20,
            completed: 0,
            next: now + 3000,
            until: now + 90000,
          };
          c.cooldown = now + 150000;
          note(c, "A shared, bounded live session started.");
          return { live: c.live };
        },
        { meter: false },
      ),
    );
  }
}
let ticking = false;
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    // No initialization or writes while the demo has never been opened.
    const state = unpack(await Control.get("community"));
    if (!state) return;
    const now = Date.now();
    const due = state.nextScheduled && state.nextScheduled <= now,
      active = state.live && state.live.remaining > 0 && state.live.next <= now;
    if (!due && !active) return;
    await mutate(
      async (c) => {
        let changed = false;
        for (let n = 0; n < 4 && schedule[c.index]?.createdAt <= now; n++) {
          await publish(schedule[c.index]);
          c.index++;
          changed = true;
        }
        c.nextScheduled = schedule[c.index]?.createdAt || null;
        if (c.live && c.live.remaining > 0 && c.live.next <= now) {
          if (now >= c.live.until) c.live.remaining = 0;
          else {
            const entries = (await list(Entry, ENTRY_CAP + 10))
              .filter((e) => e.kind === "post" && e.fictional)
              .sort((a, b) => b.createdAt - a.createdAt);
            const n = c.live.completed,
              p = profiles[(n * 7 + 3) % 30],
              target = entries[n % Math.min(8, entries.length)];
            if (target) {
              if (n % 5 === 4) {
                const id = `live-${c.live.id}-${n}`;
                await putEntry({
                  id,
                  kind: "post",
                  author: p.id,
                  text: [
                    "A little live check-in: what is one good thing from your day?",
                    "Taking a break from the busy season to say hello. What are you making this week?",
                    "Our small community keeps finding new things to talk about. Any book recommendations?",
                    "One more idea for January: keep the small, kind routines going.",
                  ][Math.floor(n / 5)],
                  createdAt: now,
                  fictional: true,
                  liveDemo: true,
                });
              } else if (n % 3 === 0)
                await putEntry({
                  id: `live-${c.live.id}-${n}`,
                  kind: "comment",
                  root: target.id,
                  author: p.id,
                  text: liveComments[n % liveComments.length],
                  createdAt: now,
                  fictional: true,
                  liveDemo: true,
                });
              else if (n % 3 === 1)
                await putEdge({
                  id: `like:${p.id}:${target.id}`,
                  kind: "like",
                  actor: p.id,
                  target: target.id,
                  createdAt: now,
                });
              else
                await putEntry({
                  id: `live-${c.live.id}-${n}`,
                  kind: "reshare",
                  root: target.id,
                  author: p.id,
                  text: "Sharing this small bright spot.",
                  createdAt: now,
                  fictional: true,
                  liveDemo: true,
                });
              note(
                c,
                `${p.name} added a generated ${n % 5 === 4 ? "post" : n % 3 === 0 ? "comment" : n % 3 === 1 ? "like" : "reshare"}.`,
              );
            }
            c.live.completed++;
            c.live.remaining--;
            c.live.next = now + 3000;
          }
          changed = true;
        }
        if (!changed) return { skip: true };
        return { ok: true };
      },
      { meter: false },
    );
  } catch (e) {
    console.error("Commonroom scheduled activity:", e.message);
  } finally {
    ticking = false;
  }
}
if (ownsSessions(server.hostname)) setInterval(tick, 3000).unref();
let streams = 0;
export class CommunityEvents extends Resource {
  static path = "/day/6/api/events";
  allowRead() {
    return true;
  }
  connect() {
    const context = this.getContext();
    if (streams >= 8) fail("Live views are busy. Reconnect shortly.", 429);
    return (async function* () {
      streams++;
      let it, timer;
      const close = () => it?.return?.();
      try {
        await ensure();
        it = (await Control.subscribe({ omitCurrent: true }))[
          Symbol.asyncIterator
        ]();
        timer = setTimeout(close, 60000);
        context.signal?.addEventListener("abort", close, { once: true });
        yield { data: { ready: true } };
        while (true) {
          const e = await it.next();
          if (e.done) break;
          yield { data: { changed: true } };
        }
      } finally {
        clearTimeout(timer);
        context.signal?.removeEventListener("abort", close);
        await close();
        streams--;
      }
    })();
  }
}
