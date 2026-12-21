// Keep Day 16 independently publishable until Day 21 is included.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
export async function workshopPages(dayRoot, sandbox) {
  const day16 = resolve(dayRoot, "16");
  const shared = await readFile(resolve(dayRoot, "21/index.html"), "utf8");
  const metadata = /<meta\s+name="description"[\s\S]*?(?=<link rel="stylesheet")/;
  const metrics = shared
    .replace(metadata, () => sandbox.match(metadata)[0])
    .replace(
      "Job scheduler · Santa’s Workshop · Day 21",
      "Metrics pipeline · Santa’s Workshop · Day 16",
    )
    .replace('advent/day/21"', 'advent/day/16"')
    .replace('data-code-walkthrough="21"', 'data-code-walkthrough="16"')
    .replace("/day/21/code.js", "/day/16/code.js");
  for (const dir of ["sandbox", "live"])
    await mkdir(resolve(day16, dir), { recursive: true });
  await writeFile(
    resolve(day16, "sandbox/index.html"),
    sandbox.replace(
      'href="/day/16/" aria-current',
      'href="/day/16/sandbox/" aria-current',
    ),
  );
  for (const file of ["index.html", "live/index.html"])
    await writeFile(resolve(day16, file), metrics);
}
