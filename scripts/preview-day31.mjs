import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { walkthroughData } from "./code-walkthroughs.mjs";
const root = resolve(import.meta.dirname, "..");
const web = "examples/day-31-midnight/web";
const read = (file) => readFile(resolve(root, file), "utf8");
const bundle = await build({
  absWorkingDir: root,
  entryPoints: [web + "/app.js"],
  write: false,
  bundle: true,
});
const data = JSON.stringify(await walkthroughData(31));
const code = (await read("hub/walkthrough/code.js")).replace(
  / let data;try.*$/m,
  () => " const data=" + data + ";",
);
const css = (
  await Promise.all(["hub/walkthrough/code.css", web + "/style.css"].map(read))
)
  .join("\n")
  .replace(
    "stars.svg",
    "data:image/svg+xml;base64," +
      Buffer.from(await read(web + "/stars.svg")).toString("base64"),
  )
  .replace(/@import[^\n]+/g, "");
const html = (await read(web + "/index.html"))
  .replace(
    /<link rel="stylesheet"[\s\S]*?<\/head>/,
    () => "<style>" + css + "</style></head>",
  )
  .replaceAll(
    'href="/"',
    'href="https://2026.devmaxx-advent.harperfabric.com/"',
  )
  .replace(
    "</body>",
    () =>
      "<script>" +
      (bundle.outputFiles[0].text + ";\n" + code).replace(
        /<\/script/gi,
        "<\\/script",
      ) +
      "</script></body>",
  );
await mkdir(resolve(root, "output/day31"), { recursive: true });
await writeFile(resolve(root, "output/day31/Midnight.html"), html);
