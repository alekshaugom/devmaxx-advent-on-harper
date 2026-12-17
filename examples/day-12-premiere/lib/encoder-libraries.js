// Existing Fabric updates carry the same pinned libraries compressed. Share
// one verified copy per host across workers, using the private booth directory.
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createGunzip } from "node:zlib";

export async function loadLibraries(
  dir = fileURLToPath(new URL("./encoder/lib/", import.meta.url)),
  root = join(process.env.ROOTPATH || tmpdir(), "booth-temp"),
) {
  let manifest;
  try {
    manifest = await readFile(join(dir, "libraries.json"));
  } catch (error) {
    if (error.code === "ENOENT") return dir;
    throw error;
  }
  const dest = join(
    root,
    "libs-" + createHash("sha256").update(manifest).digest("hex"),
  );
  await mkdir(dest, { recursive: true, mode: 0o700 });
  for (const { name, size, sha256 } of JSON.parse(manifest)) {
    if (!/^lib[a-z]+\.so\.\d+$/.test(name))
      throw Error("Invalid encoder library");
    const path = join(dest, name);
    const temp = path + "." + randomUUID();
    try {
      if ((await stat(path).catch(() => null))?.size === size) {
        const hash = createHash("sha256");
        for await (const chunk of createReadStream(path)) hash.update(chunk);
        if (hash.digest("hex") === sha256) continue;
      }
      const unzip = createGunzip();
      const hash = createHash("sha256");
      unzip.on("data", (chunk) => hash.update(chunk));
      await pipeline(
        createReadStream(join(dir, name + ".gz")),
        unzip,
        createWriteStream(temp, { flags: "wx", mode: 0o600 }),
      );
      if (hash.digest("hex") !== sha256)
        throw Error("Encoder library checksum mismatch");
      await rename(temp, path);
    } finally {
      await rm(temp, { force: true });
    }
  }
  return dest;
}

let loading;
export function encoderLibraries() {
  return (loading ??= loadLibraries().catch((error) => {
    loading = undefined;
    throw error;
  }));
}
