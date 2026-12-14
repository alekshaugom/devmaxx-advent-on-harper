import { Resource, databases, transaction, createBlob } from "harper";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import release from "./lib/release.json" with { type: "json" };
import {
  rangeFor,
  networkLimit,
  pacedBlob,
  reportInput,
} from "./lib/delivery.js";
const {
  PremiereAsset: Asset,
  PremiereRelease: Publication,
  PremiereReport: Report,
} = databases.advent_day12;
const files = new Map(
  release.files.map((file) => [`${release.version}--${file.name}`, file]),
);
const fail = (message, statusCode = 400) => {
  throw Object.assign(new Error(message), { statusCode });
};
const json = (data) => ({ data, headers: { "Cache-Control": "no-store" } });
let importing;
async function ready() {
  if (!importing)
    importing = (async () => {
      if (
        await transaction({}, async () =>
          Boolean((await Publication.get(release.version))?.ready),
        )
      )
        return;
      // Per-asset transactions are restartable. Saving bytes precedes publication;
      // concurrent local workers converge on identical, content-versioned keys.
      for (const [id, file] of files) {
        await transaction({}, async () => {
          // Immutable keys converge on the same verified bytes on every node.
          // Only local import workers need serialization, not cluster consensus.
          const entry = await Asset.lock(id, { timeout: 30000, scope: "node" });
          if (entry.digest === file.sha256 && entry.bytes === file.bytes)
            return;
          const bytes = await readFile(
            new URL(`./lib/media/${file.name}`, import.meta.url),
          );
          if (
            bytes.length !== file.bytes ||
            createHash("sha256").update(bytes).digest("hex") !== file.sha256
          )
            fail("Media release failed integrity verification.", 503);
          entry.update({
            content: createBlob(bytes, {
              type: file.type,
              size: bytes.length,
              saveBeforeCommit: true,
            }),
            bytes: file.bytes,
            digest: file.sha256,
            mime: file.type,
          });
          await entry.save();
        });
      }
      // Verify in a fresh transaction. A request snapshot opened before the
      // per-asset commits must not be reused to decide publication readiness.
      await transaction({}, async () => {
        const publication = await Publication.lock(release.version, {
          timeout: 30000,
          scope: "node",
        });
        for (const [id, file] of files) {
          const row = await Asset.get(id);
          if (row?.digest !== file.sha256 || row.content?.size !== file.bytes)
            fail("Media is not ready on this node. Retry shortly.", 503);
        }
        publication.update({
          ready: true,
          publishedAt: Date.now(),
          files: files.size,
        });
        await publication.save();
      });
    })().catch((error) => {
      importing = null;
      throw error;
    });
  return importing;
}
export class PremiereCatalog extends Resource {
  static path = "/day/12/api/catalog";
  allowRead() {
    return true;
  }
  async get() {
    await ready();
    return json({
      version: release.version,
      title: release.title,
      duration: release.duration,
      segmentSeconds: 6,
      levels: release.levels,
      totalBytes: release.files.reduce((n, f) => n + f.bytes, 0),
      assetCount: files.size,
      publication: await Publication.get(release.version),
      manifest: `/day/12/media/${release.version}--master.m3u8`,
      original: `/day/12/media/${release.version}--original.mp4`,
      processing: release.processing,
    });
  }
}
let pacedActive = 0;
export class PremiereMedia extends Resource {
  static path = "/day/12/media/:id";
  allowRead() {
    return true;
  }
  async get(target) {
    const id = this.getId(),
      file = files.get(id);
    if (!file) fail("Media not found.", 404);
    const mbps = networkLimit(target?.get?.("mbps"));
    await ready();
    const row = await Asset.get(id);
    if (!row?.content)
      fail("This asset is not yet available on this node. Retry shortly.", 503);
    const ctx = this.getContext(),
      tag = `"${file.sha256}${mbps ? "-" + mbps : ""}"`;
    const headers = {
      "Content-Type": file.type,
      "Cache-Control": mbps
        ? "no-store"
        : "public, max-age=31536000, immutable",
      ETag: tag,
      "Accept-Ranges": "bytes",
      "X-Media-Store": "Harper Blob",
      "X-Media-Version": release.version,
    };
    if (ctx.headers?.get?.("if-none-match") === tag)
      return { status: 304, headers };
    if (file.name.endsWith(".m3u8")) {
      const raw = await row.content.text();
      const body = raw.replace(
        /^(?!#)(\S+)$/gm,
        (name) =>
          `/day/12/media/${release.version}--${name}${mbps ? "?mbps=" + mbps : ""}`,
      );
      return { status: 200, headers, body };
    }
    const range = rangeFor(ctx.headers?.get?.("range"), row.bytes);
    if (range === false)
      return {
        status: 416,
        headers: { ...headers, "Content-Range": `bytes */${row.bytes}` },
        body: "",
      };
    let blob = row.content;
    if (range) {
      blob = blob.slice(range.start, range.end + 1, file.type);
      headers["Content-Range"] =
        `bytes ${range.start}-${range.end}/${row.bytes}`;
    }
    headers["Content-Length"] = String(blob.size);
    let body = blob;
    if (mbps && ctx.method !== "HEAD") {
      if (pacedActive >= 12)
        fail("Playback experiments are busy. Try again shortly.", 429);
      pacedActive++;
      let released = false;
      const releaseSlot = () => {
        if (!released) {
          released = true;
          pacedActive--;
        }
      };
      body = pacedBlob(blob, mbps, releaseSlot);
      body.once("close", releaseSlot);
      body.once("error", releaseSlot);
      headers["X-Experiment-Mbps"] = String(mbps);
    }
    return { status: range ? 206 : 200, headers, body };
  }
}
export class PremiereMeasurements extends Resource {
  static path = "/day/12/api/measurements";
  allowCreate() {
    return true;
  }
  async post(body) {
    const row = reportInput(await body);
    await Report.put(row.id, row);
    return json({
      saved: true,
      expiresInSeconds: 3600,
      measurements: JSON.parse(row.payload),
    });
  }
}

export { BoothState, BoothPublish, BoothDelete, BoothInfo, BoothMedia, BoothThumbnail } from './lib/booth-resources.js';
