import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

// Each directory entry holds a network boundary and a compressed block offset.
// Cache blocks of public ranges only. No individual address becomes a cache key.
const data = readFileSync(new URL("./us-states.bin", import.meta.url));
const split = 8 + data.readUInt32BE(0),
  payload = 8 + data.readUInt32BE(4);
const blocks = new Map();
function floorOffset(bytes, table, start, end, stride) {
  let lo = 0,
    hi = (end - start) / stride;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    const at = start + mid * stride;
    if (bytes.compare(table, at, at + bytes.length) < 0) hi = mid;
    else lo = mid + 1;
  }
  return lo ? start + (lo - 1) * stride : -1;
}
function search(bytes) {
  const size = bytes.length;
  const at = floorOffset(
    bytes,
    data,
    size === 4 ? 8 : split,
    size === 4 ? split : payload,
    size + 4,
  );
  if (at < 0) return null;
  let block = blocks.get(at);
  if (!block) {
    const offset = payload + data.readUInt32BE(at + size);
    const next = at + size + 4;
    const end =
      next === payload
        ? data.length
        : payload + data.readUInt32BE(next + (next === split ? 16 : size));
    block = gunzipSync(data.subarray(offset, end), {
      maxOutputLength: 512 * 18,
    });
    if (blocks.size >= 64) blocks.delete(blocks.keys().next().value);
    blocks.set(at, block);
  }
  const pos = floorOffset(bytes, block, 0, block.length, size + 2);
  if (pos < 0) return null;
  const code = block.toString("ascii", pos + size, pos + size + 2);
  return code === "--" ? null : code;
}
export function stateFor(context) {
  const ip = context?.ip ?? context?.requestContext?.ip;
  if (typeof ip !== "string" || !isIP(ip)) return null;
  try {
    const addr = ipaddr.process(ip);
    return addr.range() === "unicast"
      ? search(Buffer.from(addr.toByteArray()))
      : null;
  } catch {
    return null;
  }
}
