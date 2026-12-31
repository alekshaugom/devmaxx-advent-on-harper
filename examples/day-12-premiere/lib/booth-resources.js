import { boothHost, boothNode } from './booth-routing.js';
import { Resource, databases, transaction, createBlob, server } from "harper";
import { randomBytes } from "node:crypto";
import {
  fresh,
  prune,
  reserve,
  publish,
  view,
  chargeDelivery,
  LIMITS,
  fault,
} from "./booth-domain.js";
import { encodeClip, cleanTemp, makeThumbnail } from "./booth-encode.js";
import { findPrompt } from "./booth-prompts.js";
import { rangeFor } from "./delivery.js";
const { BoothControl: Control, BoothClip: Clip } = databases.advent_day12;
const headers = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};
const json = (data) => ({ data, headers });
const token = () => randomBytes(24).toString("hex");
function gate(resource) {
  const ctx = resource.getContext();
  const host = ctx.headers?.get?.("host") || "";
  if (!boothHost(host) || !['local','primary'].includes(boothNode(server.hostname)))
    throw fault("The booth is temporarily unavailable.", 503);
  return ctx;
}
function owner(ctx) {
  return /(?:^|;\s*)booth_visitor=([a-f0-9]{48})(?:;|$)/.exec(
    ctx.headers?.get?.("cookie") || "",
  )?.[1];
}
async function control(fn) {
  return transaction({}, async () => {
    const row = await Control.lock(server.hostname === "advent-local" ? "local-booth-v1" : "public-booth-v1", {
      scope: "node",
      timeout: 5000,
    });
    const state = row.payload ? JSON.parse(row.payload) : fresh();
    const now = Date.now();
    for (const clip of prune(state, now)) await Clip.delete(clip.id);
    const result = await fn(state, now);
    // Polling and the periodic sweep usually leave the booth unchanged.
    const payload = JSON.stringify(state);
    if (payload !== row.payload) {
      row.update({ payload });
      await row.save();
    }
    return result;
  });
}
if (["local", "primary"].includes(boothNode(server.hostname))) {
  const timer = setInterval(() => {
    control(() => {}).catch(console.error);
    cleanTemp().catch(console.error);
  }, 30000);
  timer.unref();
}
export class BoothState extends Resource {
  static path = "/day/12/api/booth/state";
  allowRead() {
    return true;
  }
  async get() {
    const ctx = gate(this),
      existing = owner(ctx),
      visitor = existing || token();
    const data = await control((s, now) => view(s, visitor, now));
    return {
      ...json(data),
      headers: {
        ...headers,
        ...(!existing
          ? {
              "Set-Cookie": `booth_visitor=${visitor}; Path=/day/12/; HttpOnly; SameSite=Strict; Max-Age=604800${server.hostname === "advent-local" ? "" : "; Secure"}`,
            }
          : {}),
      },
    };
  }
}
export class BoothPublish extends Resource {
  static path = "/day/12/api/booth/publish";
  allowCreate() {
    return true;
  }
  async post(input) {
    const visitor = owner(gate(this));
    if (!visitor) throw fault("Open the booth first.", 403);
    const body = await input;
    if (
      !body ||
      !["video/webm", "video/mp4"].includes(body.type) ||
      typeof body.data !== "string" ||
      body.data.length > Math.ceil(LIMITS.sourceBytes / 3) * 4 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(body.data)
    )
      throw fault("Use the booth recorder to make a clip.");
    const prompt = findPrompt(body.promptId || "tiny-joy");
    if (!prompt) throw fault("Choose one of the booth prompts.");
    const bytes = Buffer.from(body.data, "base64");
    if (bytes.length > LIMITS.sourceBytes)
      throw fault("This recording is too large.", 413);
    const id = token();
    await control((s, now) => reserve(s, visitor, id, now));
    try {
      const encoded = await encodeClip(bytes, body.type);
      const clip = await control(async (s, now) => {
        const entry = publish(s, visitor, id, encoded.video.length, now);
        entry.prompt = prompt;
        entry.thumbnailBytes = encoded.thumbnail.length;
        await Clip.put(id, {
          thumbnail: createBlob(encoded.thumbnail, {
            type: "image/jpeg",
            size: encoded.thumbnail.length,
            saveBeforeCommit: true,
          }),
          content: createBlob(encoded.video, {
            type: "video/mp4",
            size: encoded.video.length,
            saveBeforeCommit: true,
          }),
        });
        return entry;
      });
      return json({
        id: clip.id,
        expiresAt: clip.expiresAt,
        bytes: clip.bytes,
      });
    } catch (e) {
      await control((s) => {
        if (s.job?.id === id) s.job = null;
      });
      throw e;
    }
  }
}
export class BoothDelete extends Resource {
  static path = "/day/12/api/booth/delete";
  allowCreate() {
    return true;
  }
  async post(input) {
    const visitor = owner(gate(this)),
      body = await input;
    if (!visitor || !/^[a-f0-9]{48}$/.test(body?.id || ""))
      throw fault("Open this clip in its original browser.", 403);
    await control(async (s) => {
      const clip = s.clips.find((c) => c.id === body.id);
      if (!clip || clip.owner !== visitor)
        throw fault("This browser does not own that clip.", 403);
      await Clip.delete(clip.id);
      s.clips = s.clips.filter((c) => c.id !== clip.id);
    });
    return json({ deleted: true });
  }
}
export class BoothInfo extends Resource {
  static path = "/day/12/api/booth/info/:id";
  allowRead() {
    return true;
  }
  async get() {
    gate(this);
    const id = this.getId();
    const clip = await control((s) => s.clips.find((c) => c.id === id));
    if (!clip)
      throw fault(
        "This clip expired or was deleted. Its curtain has closed.",
        410,
      );
    return json({
      id,
      expiresAt: clip.expiresAt,
      bytes: clip.bytes,
      prompt: clip.prompt || null,
    });
  }
}
export class BoothMedia extends Resource {
  static path = "/day/12/api/booth/media/:id";
  allowRead() {
    return true;
  }
  async get() {
    const ctx = gate(this),
      id = this.getId();
    const result = await control(async (s, now) => {
      const clip = s.clips.find((c) => c.id === id);
      if (!clip) throw fault("This clip expired or was deleted.", 410);
      const range = rangeFor(ctx.headers?.get?.("range"), clip.bytes);
      if (range === false) throw fault("Invalid video range.", 416);
      if (ctx.method !== "HEAD")
        chargeDelivery(s, range ? range.length : clip.bytes, now);
      const row = await Clip.get(id);
      if (!row?.content) throw fault("This clip is unavailable.", 410);
      return { clip, range, blob: row.content };
    });
    const { clip, range, blob } = result;
    return {
      status: range ? 206 : 200,
      headers: {
        ...headers,
        "Content-Type": "video/mp4",
        "Accept-Ranges": "bytes",
        "Content-Length": String(range ? range.length : clip.bytes),
        ...(range
          ? {
              "Content-Range": `bytes ${range.start}-${range.end}/${clip.bytes}`,
            }
          : {}),
      },
      body: range ? blob.slice(range.start, range.end + 1, "video/mp4") : blob,
    };
  }
}

export class BoothThumbnail extends Resource {
  static path = "/day/12/api/booth/thumbnail/:id";
  allowRead() {
    return true;
  }
  async get() {
    const ctx = gate(this),
      id = this.getId();
    const thumbnail = await control(async (s, now) => {
      const clip = s.clips.find((c) => c.id === id);
      if (!clip) throw fault("This clip expired or was deleted.", 410);
      const row = await Clip.get(id);
      if (!row?.content) throw fault("This clip is unavailable.", 410);
      let image = row.thumbnail;
      if (!image) {
        // Upgrade existing clips on demand, serialized by the local control lock.
        const bytes = await makeThumbnail(
          Buffer.from(await row.content.arrayBuffer()),
        );
        image = createBlob(bytes, {
          type: "image/jpeg",
          size: bytes.length,
          saveBeforeCommit: true,
        });
        await Clip.put(id, { content: row.content, thumbnail: image });
        clip.thumbnailBytes = bytes.length;
      }
      if (ctx.method !== "HEAD") chargeDelivery(s, image.size, now);
      return image;
    });
    return {
      status: 200,
      headers: {
        ...headers,
        "Content-Type": "image/jpeg",
        "Content-Length": String(thumbnail.size),
      },
      body: thumbnail,
    };
  }
}
