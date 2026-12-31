import { deflateRawSync, inflateRawSync } from "node:zlib";

// One snapshot per active second goes through the store and replication log.
// Keep the atomic record and read pre-compression shifts without a migration.
const prefix = "deflate1:";
export function encodeShift(state) {
  return (
    prefix +
    deflateRawSync(JSON.stringify(state), { level: 1 }).toString("base64")
  );
}
export function decodeShift(payload) {
  if (!payload) return null;
  if (!payload.startsWith(prefix)) return JSON.parse(payload);
  const bytes = Buffer.from(payload.slice(prefix.length), "base64");
  return JSON.parse(
    inflateRawSync(bytes, { maxOutputLength: 4 * 1024 * 1024 }).toString(),
  );
}
