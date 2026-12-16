// Real pipeline domain logic. No factory simulation or fabricated server metrics.
export const IDS = [
  "cut",
  "stitch",
  "stuff",
  "bearbox",
  "mill",
  "shape",
  "assemble",
  "toybox",
  "wrap",
];
export const METRICS = [
  "temperature",
  "queue",
  "speed",
  "produced",
  "rejects",
  "power",
];
export const LIMITS = {
  frames: 1800,
  pending: 300,
  raw: 120,
  batch: 6,
  lifetime: 3600000,
};
export function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
export function initial(now = Date.now()) {
  return {
    createdAt: now,
    expiresAt: now + LIMITS.lifetime,
    accepted: 0,
    stored: 0,
    checkpoint: 0,
    replayed: 0,
    retried: 0,
    receipts: {},
    log: [],
    raw: [],
    rollups: {},
    paused: false,
    capacity: 4,
    nextAt: 0,
    crashNext: false,
    restartAt: 0,
    events: [],
  };
}
export function note(s, message, now) {
  s.events.unshift({ at: now, message });
  s.events.length = Math.min(s.events.length, 16);
}
export function validateFrames(frames, now = Date.now()) {
  if (!Array.isArray(frames) || !frames.length || frames.length > LIMITS.batch)
    fail("Send 1–6 sensor frames per batch.");
  return frames.map((f) => {
    if (
      !f ||
      typeof f !== "object" ||
      !Number.isSafeInteger(f.seq) ||
      f.seq < 1 ||
      f.seq > 100000 ||
      !Number.isSafeInteger(f.at) ||
      f.at < now - LIMITS.lifetime ||
      f.at > now + 30000
    )
      fail("Invalid sequence or collection time.");
    if (!Array.isArray(f.readings) || f.readings.length !== IDS.length)
      fail("Each frame needs the nine fixed workshop machines.");
    const readings = f.readings.map((r, i) => {
      if (!r || typeof r !== "object" || r.id !== IDS[i])
        fail(
          "Use the fixed machine IDs in order. High-cardinality labels are not accepted.",
        );
      const clean = { id: r.id };
      for (const key of METRICS) {
        const max = {
          temperature: 150,
          queue: 24,
          speed: 200,
          produced: 100000,
          rejects: 100000,
          power: 100,
        }[key];
        if (!Number.isFinite(r[key]) || r[key] < 0 || r[key] > max)
          fail(`Invalid ${key} reading.`);
        clean[key] = r[key];
      }
      if (Object.keys(r).some((key) => !["id", ...METRICS].includes(key)))
        fail("Additional labels and fields are not accepted.");
      return clean;
    });
    return { seq: f.seq, at: f.at, readings };
  });
}
export function ingest(s, frames, digest, now = Date.now()) {
  const fresh = [];
  let retries = 0;
  const seen = new Map();
  for (const f of frames) {
    const hash = digest(JSON.stringify(f));
    const prior = s.receipts[f.seq] || seen.get(f.seq);
    if (prior) {
      if (prior !== hash)
        fail("A sequence cannot be reused for different readings.", 409);
      retries++;
    } else {
      fresh.push(f);
      seen.set(f.seq, hash);
    }
  }
  if (s.accepted + fresh.length > LIMITS.frames)
    fail("This shift reached its 1,800-frame budget. Start a new shift.", 429);
  if (s.log.length + fresh.length > LIMITS.pending)
    fail(
      "Harper backlog full. Readings remain in the browser until space is available.",
      429,
    );
  // Admission is limited as well as retention; retries do not consume new slots.
  if (fresh.length > 0 && s.lastIngest && now - s.lastIngest < 500)
    fail("Slow down: send at most two new batches per second.", 429);
  for (const f of fresh) {
    s.receipts[f.seq] = seen.get(f.seq);
    s.log.push({ ...f, receivedAt: now });
  }
  s.lastIngest = fresh.length ? now : s.lastIngest;
  s.accepted += fresh.length;
  s.retried += retries;
  return { accepted: fresh.length, duplicates: retries };
}
function aggregate(s, frame) {
  const bucket = Math.floor(frame.at / 60000) * 60000;
  const hour = Math.floor(frame.at / 3600000) * 3600000;
  for (const [resolution, at] of [
    ["minute", bucket],
    ["hour", hour],
  ]) {
    const key = `${resolution}:${at}`;
    const row = (s.rollups[key] ||= { at, resolution, machines: {} });
    for (const reading of frame.readings) {
      const machine = (row.machines[reading.id] ||= {});
      for (const metric of METRICS) {
        const value = reading[metric];
        const stat = (machine[metric] ||= {
          sum: 0,
          count: 0,
          min: value,
          max: value,
        });
        stat.sum += value;
        stat.count++;
        stat.min = Math.min(stat.min, value);
        stat.max = Math.max(stat.max, value);
      }
    }
  }
}
export function processBatch(s, now = Date.now()) {
  if (s.paused || s.nextAt > now || s.restartAt > now || !s.log.length)
    return false;
  s.nextAt = now + 1000;
  const batch = s.log.slice(0, s.capacity);
  for (const frame of batch) {
    // The receipt is immutable; the separate saved marker fences duplicate rollup effects.
    s.saved ||= {};
    if (s.saved[frame.seq]) {
      s.replayed++;
      continue;
    }
    s.saved[frame.seq] = true;
    s.raw.push(frame);
    s.raw.sort((a, b) => a.at - b.at || a.seq - b.seq);
    s.raw = s.raw.slice(-LIMITS.raw);
    aggregate(s, frame);
    s.stored++;
  }
  if (s.crashNext) {
    s.crashNext = false;
    s.restartAt = now + 6000;
    note(
      s,
      `Worker interrupted after saving ${batch.length} frames, before checkpoint. Restart in 6 seconds.`,
      now,
    );
    // Commit stored points and rollups, deliberately leaving the durable log unacknowledged.
    return true;
  }
  if (s.restartAt) {
    note(
      s,
      "Worker recovered. Replayed saved frames without counting them twice.",
      now,
    );
    s.restartAt = 0;
  }
  s.log.splice(0, batch.length);
  s.checkpoint += batch.length;
  return true;
}
export function control(s, input, now = Date.now()) {
  if (input.action === "pause") {
    if (typeof input.value !== "boolean") fail("Choose paused or running.");
    s.paused = input.value;
    note(
      s,
      s.paused
        ? "Metric-store processing paused. Durable ingestion remains open."
        : "Processing resumed. Draining the saved backlog.",
      now,
    );
  } else if (input.action === "capacity") {
    if (![1, 4, 8].includes(input.value))
      fail("Choose 1, 4 or 8 frames/second.");
    s.capacity = input.value;
  } else if (input.action === "crash") {
    s.crashNext = true;
    note(
      s,
      "Armed: interrupt the next batch after save, before checkpoint.",
      now,
    );
  } else fail("Unknown pipeline action.");
}
export function snapshot(s, now = Date.now()) {
  const outstanding = s.log.filter((f) => !s.saved?.[f.seq]).length;
  return {
    expiresAt: s.expiresAt,
    accepted: s.accepted,
    stored: s.stored,
    checkpoint: s.checkpoint,
    replayed: s.replayed,
    retried: s.retried,
    pending: s.log.length,
    outstanding,
    accounted: s.accepted === s.stored + outstanding,
    oldestSeconds: s.log.length
      ? Math.max(0, (now - Math.min(...s.log.map((f) => f.at))) / 1000)
      : 0,
    paused: s.paused,
    capacity: s.capacity,
    restartAt: s.restartAt,
    crashNext: s.crashNext,
    raw: s.raw,
    rollups: Object.values(s.rollups).sort((a, b) => a.at - b.at),
    events: s.events,
    serverTime: now,
    limits: LIMITS,
  };
}
