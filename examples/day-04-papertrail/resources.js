import { Resource, databases, transaction, createBlob } from "harper";
import { visibleUsage, visibleAdmissions } from "./lib/usage.js";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { validate, fail, budgetAllows, SAMPLE } from "./lib/input.js";
const { PasteMeta, PasteText, PasteCopy, PasteAdmission } =
  databases.advent_day04;
const hash = (key) => createHash("sha256").update(key).digest("hex");
const json = (data, status = 200) => ({
  status,
  data,
  headers: {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
  },
});
// Each worker queues only its own creates. Other workers and servers proceed independently.
// Recount records instead of updating a shared last-write-wins counter.
let createTail = Promise.resolve();
async function locallyQueued(fn) {
  const pending = createTail.then(fn);
  createTail = pending.catch(() => {});
  return pending;
}
async function remove(meta) {
  await PasteCopy.delete(meta.id);
  await PasteText.delete(meta.id);
  await PasteMeta.delete(meta.id);
}
async function cleanup() {
  const expired = [];
  for await (const m of PasteMeta.search({
    conditions: [
      {
        attribute: "expiresAt",
        comparator: "less_than_equal",
        value: Date.now(),
      },
    ],
    limit: 20,
  }))
    expired.push(m);
  for (const m of expired) await transaction(() => remove(m));
}
// Duplicate cleanup on different workers is harmless; deletes are idempotent.
const cleaner = setInterval(() => cleanup().catch(() => {}), 30000);
cleaner.unref();
async function create(input) {
  return locallyQueued(() =>
    transaction(async () => {
      const now = Date.now(),
        bytes = Buffer.byteLength(input.text);
      const usage = await visibleUsage(PasteMeta.search({ limit: 2000 }));
      const { minuteCount, dayCount } = await visibleAdmissions(
        PasteAdmission.search({
          conditions: [
            {
              attribute: "createdAt",
              comparator: "greater_than_equal",
              value: Math.floor(now / 86400000) * 86400000,
            },
          ],
          limit: 500,
        }),
        now,
      );
      if (minuteCount >= 30 || dayCount >= 500)
        return {
          ...json(
            { title: "Observed creation allowance reached. Please try later." },
            429,
          ),
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(
              minuteCount >= 30
                ? 60
                : Math.ceil((86400000 - (now % 86400000)) / 1000),
            ),
          },
        };
      if (!budgetAllows(usage.bytes, usage.count, bytes))
        return {
          ...json(
            {
              title:
                "Papertrail is full. Wait for expiration or delete one of your pastes.",
            },
            429,
          ),
          headers: { "Cache-Control": "no-store", "Retry-After": "60" },
        };
      let id;
      for (let attempt = 0; attempt < 5; attempt++) {
        id = randomBytes(16).toString("hex");
        if (!(await PasteMeta.get(id))) break;
        id = null;
      }
      if (!id) fail("Could not allocate a link.", 503);
      const key = randomBytes(24).toString("hex"),
        meta = {
          id,
          title: input.title,
          bytes,
          createdAt: now,
          expiresAt: now + input.ttl * 1000,
          deleteHash: hash(key),
        };
      await PasteText.put(id, {
        id,
        content: createBlob(input.text, {
          type: "text/plain; charset=utf-8",
          saveBeforeCommit: true,
        }),
      });
      await PasteMeta.put(id, meta);
      await PasteAdmission.put(id, { id, createdAt: now });
      return json(
        {
          id,
          title: meta.title,
          bytes,
          expiresAt: meta.expiresAt,
          key,
          path: `/day/4/p/${id}`,
        },
        201,
      );
    }),
  );
}
export class PasteCreate extends Resource {
  static path = "/day/4/api/create";
  allowCreate() {
    return true;
  }
  async post(body) {
    return create(validate(await body, "create"));
  }
}
export class PasteSample extends Resource {
  static path = "/day/4/api/sample";
  allowCreate() {
    return true;
  }
  async post() {
    return create({ title: "Hello, tomorrow", text: SAMPLE, ttl: 60 });
  }
}
async function read(id, raw = false) {
  validate({ id }, "read");
  const started = performance.now();
  const meta = await PasteMeta.get(id);
  if (!meta)
    return json(
      {
        title: "Paste unavailable. It may have expired or been deleted.",
        disposition: "unavailable",
      },
      404,
    );
  if (Date.now() >= meta.expiresAt) {
    await remove(meta);
    return json(
      { title: "This paste has expired.", disposition: "expired" },
      410,
    );
  }
  let copy = await PasteCopy.get(id),
    disposition = "cache hit";
  if (!copy) {
    let source = await PasteText.get(id);
    if (!source) fail("Content is temporarily unavailable.", 503);
    // Read legacy text without rewriting it: a concurrent delete must not recreate a body.
    const text =
      source.content && typeof source.content.text === "function"
        ? await source.content.text()
        : source.text;
    if (typeof text !== "string") fail("Stored content is unavailable.", 503);
    copy = { id, text, filledAt: Date.now() };
    await PasteCopy.put(id, copy);
    disposition = "storage → cache";
  }
  // Recheck local availability after an asynchronous Blob read/cache fill.
  // Another server can still lag behind deletion until replication catches up.
  if (!(await PasteMeta.get(id))) {
    await PasteCopy.delete(id);
    return json(
      { title: "Paste unavailable.", disposition: "unavailable" },
      404,
    );
  }
  // Do not return a body if a read crossed its expiration deadline.
  if (Date.now() >= meta.expiresAt)
    return json(
      { title: "This paste has expired.", disposition: "expired" },
      410,
    );
  if (raw)
    return {
      status: 200,
      body: copy.text,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "Content-Disposition": 'inline; filename="paste.txt"',
      },
    };
  return json({
    id,
    title: meta.title,
    bytes: meta.bytes,
    expiresAt: meta.expiresAt,
    text: copy.text,
    filledAt: copy.filledAt,
    disposition,
    serverMs: Math.round((performance.now() - started) * 100) / 100,
  });
}
export class PasteRead extends Resource {
  static path = "/day/4/api/paste/:id";
  allowRead() {
    return true;
  }
  get() {
    return read(this.getId());
  }
}
export class PasteRaw extends Resource {
  static path = "/day/4/raw/:id";
  allowRead() {
    return true;
  }
  get() {
    return read(this.getId(), true);
  }
}
export class PastePage extends Resource {
  static path = "/day/4/p/:id";
  allowRead() {
    return true;
  }
  get() {
    validate({ id: this.getId() }, "read");
    return {
      status: 302,
      headers: {
        Location: `/day/4/?paste=${this.getId()}`,
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
      },
      body: "",
    };
  }
}
export class PasteDelete extends Resource {
  static path = "/day/4/api/delete";
  allowCreate() {
    return true;
  }
  async post(body) {
    const { id, key } = validate(await body, "delete");
    return transaction(async () => {
      const meta = await PasteMeta.get(id);
      if (!meta) return json({ title: "Paste unavailable." }, 404);
      if (
        !timingSafeEqual(
          Buffer.from(meta.deleteHash, "hex"),
          Buffer.from(hash(key), "hex"),
        )
      )
        fail("The deletion credential does not match.", 403);
      await remove(meta);
      return json({ deleted: true, purged: true });
    });
  }
}

// Possession of each private deletion key proves which metadata may be listed.
// There is no public enumeration or endpoint that lists other visitors’ pastes.
export class PasteList extends Resource {
  static path = "/day/4/api/list";
  allowCreate() {
    return true;
  }
  async post(body) {
    const { links } = validate(await body, "list");
    return transaction(async () => {
      const pastes = [];
      for (const { id, key } of links) {
        const m = await PasteMeta.get(id);
        if (!m) {
          pastes.push({ id, state: "unavailable" });
          continue;
        }
        if (
          !timingSafeEqual(
            Buffer.from(m.deleteHash, "hex"),
            Buffer.from(hash(key), "hex"),
          )
        ) {
          pastes.push({ id, state: "unavailable" });
          continue;
        }
        pastes.push({
          id,
          title: m.title,
          bytes: m.bytes,
          createdAt: m.createdAt,
          expiresAt: m.expiresAt,
          state: Date.now() >= m.expiresAt ? "expired" : "active",
        });
      }
      return json({ pastes });
    });
  }
}
