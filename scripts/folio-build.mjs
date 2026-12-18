import { build } from "esbuild";
import { resolve } from "node:path";
export async function buildFolio(source, dest) {
  for (const [entry, out, platform] of [
    ["resources.js", "days/18/resources.js", "node"],
    ["client.js", "web/day/18/app.js", "browser"],
  ]) {
    await build({
      entryPoints: [resolve(source, entry)],
      outfile: resolve(dest, out),
      bundle: true,
      platform,
      format: "esm",
      external: ["harper"],
      minify: true,
      legalComments: "inline",
    });
  }
}
