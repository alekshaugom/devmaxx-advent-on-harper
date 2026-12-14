import { Readable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
export function rangeFor(value, size) {
  if (!value) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return false;
  let start, end;
  if (!match[1]) {
    const tail = Number(match[2]);
    if (!tail) return false;
    start = Math.max(0, size - tail);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  }
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start >= size ||
    start > end
  )
    return false;
  return { start, end, length: end - start + 1 };
}
export function networkLimit(value) {
  if (value == null || value === "") return 0;
  const n = Number(value);
  if (![2, 5, 20].includes(n))
    throw Object.assign(new Error("Choose a 2, 5 or 20 Mbps connection."), {
      statusCode: 400,
    });
  return n;
}
// Pace the actual HTTP body. Each request is limited independently; this is a
// per-player segment exercise, not a shared-link or distributed bandwidth limiter.
export function pacedBlob(blob, mbps, release = () => {}) {
  return Readable.from(
    (async function* () {
      const started = performance.now();
      let sent = 0;
      try {
        for (let offset = 0; offset < blob.size; offset += 16384) {
          const bytes = new Uint8Array(
            await blob.slice(offset, offset + 16384).arrayBuffer(),
          );
          sent += bytes.length;
          await delay(
            Math.max(
              0,
              (sent * 8) / (mbps * 1000) - (performance.now() - started),
            ),
          );
          yield bytes;
        }
      } finally {
        release();
      }
    })(),
  );
}
export function reportInput(body) {
  if (!body || !/^[a-f0-9]{32}$/.test(body.id || ""))
    throw Object.assign(new Error("Invalid playback identifier."), {
      statusCode: 400,
    });
  const result = {};
  for (const [key, max] of Object.entries({
    startupMs: 120000,
    stallMs: 600000,
    playedSeconds: 3600,
    segments: 10000,
    bytes: 1e10,
    quality: 2160,
  })) {
    if (
      typeof body[key] !== "number" ||
      !Number.isFinite(body[key]) ||
      body[key] < 0 ||
      body[key] > max
    )
      throw Object.assign(new Error("Invalid playback measurement."), {
        statusCode: 400,
      });
    result[key] = Math.round(body[key] * 100) / 100;
  }
  return {
    id: body.id,
    payload: JSON.stringify({
      ...result,
      reportedAt: Date.now(),
      source: "browser-reported",
    }),
  };
}
