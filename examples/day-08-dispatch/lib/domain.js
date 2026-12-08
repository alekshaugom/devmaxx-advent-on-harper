export const TTL = 3600000;
export function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
export function initial(now = Date.now()) {
  return {
    version: 2,
    orderId: "1042",
    activeRequestId: null,
    acknowledgedAt: null,
    expiresAt: now + TTL,
    jobs: [],
    inbox: [],
    log: [],
    quiet: false,
    campaigns: true,
    paused: false,
    failures: 0,
    interrupt: false,
    duplicates: 0,
    nextCampaign: now,
  };
}
export function note(s, text, now) {
  s.log.unshift({ text, at: now });
  s.log = s.log.slice(0, 40);
}
export function enqueue(s, input, now) {
  if (!/^[a-zA-Z0-9-]{1,60}$/.test(input.eventId || ""))
    fail("Provide a stable event ID.");
  if (!["campaign", "routine", "urgent"].includes(input.kind))
    fail("Choose routine or urgent.");
  const previous = s.jobs.find((j) => j.eventId === input.eventId);
  if (previous) {
    if (previous.kind !== input.kind)
      fail("That event ID belongs to a different notification.", 409);
    s.duplicates++;
    note(s, "Duplicate event ignored. Original delivery retained.", now);
    return;
  }
  const count =
    input.kind === "urgent" ? 1 : input.kind === "routine" ? 36 : 12;
  if (
    input.kind !== "urgent" &&
    s.version === 2 &&
    s.jobs.filter((j) => j.kind !== "urgent").length + count > 108
  )
    fail(
      "Routine allowance reached. Twelve places remain reserved for urgent work. Start a new demo for another rush.",
      429,
    );
  const routineOffset = s.jobs.filter((j) => j.kind === "routine").length;
  if (s.jobs.length + count > 120)
    fail("This demo has reached 120 deliveries. Start a new demo.", 429);
  for (let i = 0; i < count; i++)
    s.jobs.push({
      id: `${input.eventId}-${i}`,
      eventId: input.eventId,
      kind: input.kind,
      orderId:
        input.kind === "routine"
          ? String(1042 + routineOffset + i)
          : s.orderId || "1042",
      title:
        input.kind === "urgent"
          ? s.version === 2
            ? "Your driver is at the gate. Can you meet them?"
            : "Your sign-in code is 482019"
          : input.kind === "routine"
            ? `Order #${1042 + routineOffset + i} · Driver picked up dinner`
            : `Community update · ${i + 1} of 12`,
      status: "pending",
      attempts: 0,
      createdAt: now,
      nextAt: now,
    });
  if (input.kind === "urgent") {
    s.activeRequestId = `${input.eventId}-0`;
    s.acknowledgedAt = null;
  }
  note(
    s,
    input.kind === "urgent"
      ? "Driver access request accepted."
      : input.kind === "routine"
        ? "Dinner rush: 36 order updates accepted."
        : "Campaign accepted: 12 demo notifications.",
    now,
  );
}
// One urgent slot and four routine slots; claims enforce this across workers.
export function claim(s, now, claimId) {
  let changed = false;
  for (const j of s.jobs)
    if (j.status === "processing" && j.leaseUntil <= now) {
      j.status = "pending";
      j.nextAt = now;
      note(s, "Expired processing claim recovered.", now);
      changed = true;
    }
  if (s.paused) return { changed, batch: [] };
  const batch = [];
  for (const kind of ["urgent", "routine"]) {
    const inLane = (j) =>
      kind === "urgent" ? j.kind === "urgent" : j.kind !== "urgent";
    const capacity =
      kind === "urgent" ? 1 : s.jobs.some((j) => j.kind === "routine") ? 4 : 1;
    const occupied = s.jobs.filter(
      (j) => inLane(j) && j.status === "processing",
    ).length;
    if (kind === "routine" && now < s.nextCampaign) continue;
    const available = s.jobs
      .filter(
        (j) =>
          inLane(j) &&
          j.status === "pending" &&
          j.nextAt <= now &&
          !(j.kind === "campaign" && s.quiet),
      )
      .slice(0, Math.max(0, capacity - occupied));
    for (const j of available) {
      changed = true;
      if (j.kind === "campaign" && !s.campaigns) {
        j.status = "suppressed";
        note(s, "Campaign suppressed by recipient preference.", now);
        continue;
      }
      j.status = "processing";
      j.claimId = claimId;
      j.leaseUntil = now + 5000;
      j.attempts++;
      if (kind === "routine")
        s.nextCampaign = now + (j.kind === "routine" ? 400 : 1500);
      if (s.interrupt) {
        s.interrupt = false;
        note(s, "Delivery interrupted. Its claim expires in 5 seconds.", now);
        continue;
      }
      batch.push({ id: j.id, claimId });
    }
  }
  return { changed, batch };
}
export function finish(s, work, now, jitter = Math.random()) {
  const j = s.jobs.find((j) => j.id === work.id);
  if (
    !j ||
    j.status !== "processing" ||
    j.claimId !== work.claimId ||
    j.leaseUntil <= now
  )
    return false;
  if (j.kind === "campaign" && (s.quiet || !s.campaigns)) {
    j.status = s.campaigns ? "pending" : "suppressed";
    j.nextAt = now;
    return true;
  }
  if (s.failures > 0) {
    s.failures--;
    j.status = j.attempts >= 4 ? "failed" : "pending";
    j.nextAt =
      now +
      Math.min(8000, 1000 * 2 ** (j.attempts - 1)) +
      Math.floor(jitter * 500);
    note(
      s,
      j.status === "failed"
        ? "Retry limit reached. Delivery stopped."
        : "Simulated provider 503. Retry scheduled with backoff.",
      now,
    );
    return true;
  }
  // The inbox entry and completion are committed together in the same locked record.
  if (!s.inbox.some((item) => item.id === j.id))
    s.inbox.unshift({
      id: j.id,
      title: j.title,
      kind: j.kind,
      orderId: j.orderId,
      at: now,
      latency: now - j.createdAt,
    });
  j.status = "delivered";
  j.deliveredAt = now;
  note(
    s,
    j.kind === "urgent"
      ? "Urgent message delivered to the inbox."
      : "Routine order update delivered.",
    now,
  );
  return true;
}
export function acknowledge(s, input, now = Date.now()) {
  const request = s.inbox.find(
    (j) =>
      j.id === input.requestId &&
      j.kind === "urgent" &&
      j.orderId === s.orderId,
  );
  if (!request || input.requestId !== s.activeRequestId)
    fail("Wait for the current driver request to arrive.", 409);
  if (!s.acknowledgedAt) {
    s.acknowledgedAt = now;
    note(s, "Customer is coming down. Driver request resolved.", now);
  }
}
export function action(s, input, now = Date.now()) {
  if (input.action === "acknowledge") return acknowledge(s, input, now);
  if (input.action === "send") return enqueue(s, input, now);
  if (["quiet", "campaigns", "paused"].includes(input.action)) {
    if (typeof input.value !== "boolean") fail("Choose on or off.");
    s[input.action] = input.value;
    note(s, `${input.action}: ${input.value ? "on" : "off"}.`, now);
    return;
  }
  if (input.action === "failure") {
    s.failures = 2;
    note(s, "Next two delivery attempts will simulate a provider 503.", now);
    return;
  }
  if (input.action === "interrupt") {
    s.interrupt = true;
    note(s, "Next delivery will stop after claiming its work.", now);
    return;
  }
  fail("Unknown action.");
}
