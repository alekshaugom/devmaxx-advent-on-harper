import { createReadStream } from "node:fs";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
export async function importEndpoints(
  { Endpoint, State, transaction },
  manifest,
  { stateKey = "endpoints", filename = "endpoints.jsonl.gz" } = {},
) {
  const existing = await State.get(stateKey);
  if (existing?.version === manifest.version && existing.ready) return;
  if (existing?.version && existing.version !== manifest.version) {
    await transaction({}, async () => {
      const state = await State.lock(stateKey, { timeout: 30000 });
      if (state.version === manifest.version) return;
      if (!manifest.replacesVersions?.includes(state.version))
        throw Error("Endpoint manifest changed; an explicit migration is required.");
      state.update({ version: manifest.version, count: 0, ready: false });
      await state.save();
    });
  }
  let offset = 0,
    batch = [];
  async function commit() {
    const end = offset + batch.length;
    await transaction({}, async () => {
      const state = await State.lock(stateKey, { timeout: 30000 });
      if ((state.count || 0) >= end) return;
      if ((state.count || 0) !== offset)
        throw Error("Endpoint checkpoint mismatch.");
      for (const row of batch) await Endpoint.put(row.id, row);
      state.update({ version: manifest.version, count: end, ready: false });
      await state.save();
    });
    offset = end;
    batch = [];
  }
  const lines = createInterface({
    input: createReadStream(new URL("./" + filename, import.meta.url)).pipe(
      createGunzip(),
    ),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (!line) continue;
    batch.push(JSON.parse(line));
    if (batch.length === 500) await commit();
  }
  if (batch.length) await commit();
  if (offset !== manifest.records)
    throw Error("Endpoint count differs from manifest.");
  await transaction({}, async () => {
    const state = await State.lock(stateKey, { timeout: 30000 });
    state.update({ ready: true, importedAt: new Date().toISOString() });
    await state.save();
  });
}
