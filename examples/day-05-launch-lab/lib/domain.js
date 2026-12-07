export const LIMIT = 60;
export const REQUEST_INTERVAL = 1800;
export function admitRequest(run, now = Date.now()) {
  const tokens = Math.min(
    4,
    (run.requestTokens ?? 4) +
      Math.max(0, now - (run.tokensUpdatedAt ?? now)) / REQUEST_INTERVAL,
  );
  if (tokens < 1)
    fail(
      "Burst allowance is refilling. Wait for the countdown; no experiment allowance was used.",
      429,
    );
  run.requestTokens = tokens - 1;
  run.tokensUpdatedAt = now;
  run.nextRequestAt =
    run.requestTokens < 1
      ? now + Math.ceil((1 - run.requestTokens) * REQUEST_INTERVAL)
      : 0;
}
export function policy(run) {
  return run.experiment === "explore"
    ? { limit: LIMIT, allowance: LIMIT }
    : { limit: 12, allowance: 8 };
}
export function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}
export function input(value, action) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail("Send a JSON object.");
  if (action === "start") {
    if (!["direct", "ttl", "invalidate"].includes(value.mode))
      fail("Choose a cache strategy.");
    const experiment = value.experiment ?? "explore";
    if (!["explore", "rejection"].includes(experiment))
      fail("Choose an experiment.");
    return { mode: value.mode, experiment };
  }
  if (!/^[a-f0-9]{32}$/.test(value.run || "")) fail("Start a run first.");
  return { run: value.run };
}
export function admitBudget(previous = {}, now = Date.now()) {
  const minute = Math.floor(now / 60000),
    day = Math.floor(now / 86400000);
  const count = previous.minute === minute ? previous.count : 0,
    daily = previous.day === day ? previous.daily : 0;
  if (count >= 80 || daily >= 1500)
    fail("The shared lab allowance is resting. Try later.", 429);
  return { minute, day, count: count + 1, daily: daily + 1 };
}
export function resolveCopy(run, origin, now) {
  const hit = run.mode !== "direct" && run.cache && now < run.cache.expiresAt;
  const copy = hit ? run.cache : { ...origin, expiresAt: now + 15000 };
  return { hit: Boolean(hit), copy, stale: copy.version !== run.version };
}
