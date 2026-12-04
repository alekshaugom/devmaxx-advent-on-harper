import { Resource, databases, transaction, createBlob } from "harper";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { validate, fail, budgetAllows, SAMPLE } from "./lib/input.js";
const { PasteMeta, PasteText, PasteCopy, PasteBudget } = databases.advent_day04;
const hash = (key) => createHash("sha256").update(key).digest("hex");
const json = (data, status = 200) => ({
  status,
  data,
  headers: {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
  },
});
// All mutation and read paths share this lock: deletion cannot race a cache fill.
// This deliberately bounded demo serializes reads; it is not a CDN or throughput benchmark.
async function locked(fn) {
  return transaction(async () =>
    fn(await PasteBudget.lock("shared", { timeout: 3000 })),
  );
}
async function remove(meta, q) {
  await PasteCopy.delete(meta.id);
  await PasteText.delete(meta.id);
  await PasteMeta.delete(meta.id);
  q.update({
    bytes: Math.max(0, (q.bytes || 0) - meta.bytes),
    count: Math.max(0, (q.count || 0) - 1),
  });
  await q.save();
}
async function cleanup(q) {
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
  for (const m of expired) await remove(m, q);
}
// Bounded background reclamation, coordinated across workers with the same record lock.
const cleaner = setInterval(
  () =>
    locked(cleanup).catch(() => {
      /* Retry next interval; expiry reads still fail closed. */
    }),
  30000,
);
cleaner.unref();
async function create(input) {
  return locked(async (q) => {
    const now = Date.now(),
      bytes = Buffer.byteLength(input.text),
      minute = Math.floor(now / 60000),
      day = Math.floor(now / 86400000);
    const minuteCount = q.minute === minute ? q.minuteCount || 0 : 0,
      dayCount = q.day === day ? q.dayCount || 0 : 0;
    if (minuteCount >= 30 || dayCount >= 500)
      return {
        ...json(
          { title: "Shared creation allowance reached. Please try later." },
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
    if (!budgetAllows(q.bytes || 0, q.count || 0, bytes))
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
    q.update({
      bytes: (q.bytes || 0) + bytes,
      count: (q.count || 0) + 1,
      minute,
      minuteCount: minuteCount + 1,
      day,
      dayCount: dayCount + 1,
    });
    await q.save();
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
  });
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
  return locked(async (q) => {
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
      await remove(meta, q);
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
      // Preserve earlier local links while moving their content out of the record.
      if (!source.content && typeof source.text === "string") {
        await PasteText.put(id, {
          id,
          content: createBlob(source.text, {
            type: "text/plain; charset=utf-8",
            saveBeforeCommit: true,
          }),
        });
        source = await PasteText.get(id);
      }
      if (!source.content || typeof source.content.text !== "function")
        fail("Stored content is unavailable.", 503);
      copy = { id, text: await source.content.text(), filledAt: Date.now() };
      await PasteCopy.put(id, copy);
      disposition = "storage → cache";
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
    return locked(async (q) => {
      const meta = await PasteMeta.get(id);
      if (!meta) return json({ title: "Paste unavailable." }, 404);
      if (
        !timingSafeEqual(
          Buffer.from(meta.deleteHash, "hex"),
          Buffer.from(hash(key), "hex"),
        )
      )
        fail("The deletion credential does not match.", 403);
      await remove(meta, q);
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
    return locked(async () => {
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
