// On the existing cluster only, omit duplicate bootstrap bytes after verifying
// both nodes will serve this exact release from their persistent Harper Blobs.
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
const nodes = ["1ir-us-central1-a-1", "4hw-us-west4-a-1"];
export async function checkPublication(host, release, request = fetch) {
  const get = (path, method = "GET") =>
    request(host + "/day/12/" + path, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  const response = await get("api/catalog");
  if (!response.ok)
    throw Error("Could not verify the Premiere catalog on " + host);
  const catalog = await response.json();
  if (catalog.version !== release.version) return false;
  if (
    !catalog.publication?.ready ||
    catalog.publication.files !== release.files.length
  )
    throw Error("Premiere publication incomplete on " + host);
  for (const file of release.files) {
    const media = await get(
      "media/" + release.version + "--" + encodeURIComponent(file.name),
      "HEAD",
    );
    if (
      media.status !== 200 ||
      media.headers.get("etag") !== '"' + file.sha256 + '"' ||
      media.headers.get("x-media-store") !== "Harper Blob" ||
      media.headers.get("x-media-version") !== release.version ||
      (!file.name.endsWith(".m3u8") &&
        Number(media.headers.get("content-length")) !== file.bytes)
    ) {
      throw Error(
        "Cannot confirm stored Premiere asset " + file.name + " on " + host,
      );
    }
  }
  return true;
}
export async function reusePremiere(dest) {
  const dir = join(dest, "days/12/lib");
  const release = JSON.parse(await readFile(join(dir, "release.json"), "utf8"));
  const verified = await Promise.all(
    nodes.map((node) =>
      checkPublication(
        "https://" + node + ".2026.devmaxx-advent.harperfabric.com",
        release,
      ),
    ),
  );
  if (verified.every(Boolean)) {
    await rm(join(dir, "media"), { recursive: true });
    console.log(
      "Day 12: verified " +
        release.files.length +
        " existing Blob assets on both Fabric nodes. Skipping duplicate bootstrap media.",
    );
  } else console.log("Day 12: new media version, retaining bootstrap files.");
}
