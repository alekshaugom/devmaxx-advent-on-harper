import { createReadStream } from "node:fs";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { fold } from "./search.js";
// No public import route. Explicit local/operator opt-in; interrupted imports resume in batches.
export async function importPilot(
  { River, Place, State, transaction },
  dataset,
  places,
) {
  let progress = await State.get("pilot");
  if (progress?.ready && progress.version === dataset.version) return;
  // Expansion is allowed only from the verified subset manifest. Reset the
  // checkpoint atomically; existing IDs are upserted through Harper normally.
  if (progress?.version && progress.version !== dataset.version) {
    await transaction({}, async () => {
      const state = await State.lock("pilot", { timeout: 30000 });
      if (state.version === dataset.version) return;
      if (!dataset.expandsVersions?.includes(state.version))
        throw Error("A different dataset exists; use an explicit migration.");
      state.update({ version: dataset.version, count: 0, ready: false });
      await state.save();
    });
  }
  let offset = 0,
    batch = [];
  const commit = async () => {
    const end = offset + batch.length;
    await transaction({}, async () => {
      const state = await State.lock("pilot", { timeout: 30000 });
      if ((state.count || 0) >= end) return;
      if ((state.count || 0) !== offset)
        throw Error("Import checkpoint mismatch.");
      for (const row of batch)
        await River.put(row.id, {
          ...row,
          searchName: fold(row.name),
          searchAliases: row.aliases.map(fold),
        });
      state.update({ version: dataset.version, count: end, ready: false });
      await state.save();
    });
    offset = end;
    batch = [];
  };
  const lines = createInterface({
    input: createReadStream(new URL("./rivers.jsonl.gz", import.meta.url)).pipe(
      createGunzip(),
    ),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (!line) continue;
    batch.push(JSON.parse(line));
    if (batch.length === 250) await commit();
  }
  if (batch.length) await commit();
  if (offset !== dataset.records)
    throw Error("Pilot count differs from the manifest.");
  await transaction({}, async () => {
    const state = await State.lock("pilot", { timeout: 30000 });
    if (state.ready) return;
    for (const row of places)
      await Place.put(row.id, { ...row, searchName: fold(row.name) });
    state.update({ ready: true, importedAt: new Date().toISOString() });
    await state.save();
  });
}
