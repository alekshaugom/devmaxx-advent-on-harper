import {
  flightClock,
  flightTime,
  shiftGear,
  advance,
  initial,
  drop,
  levels,
  lives,
} from "./game.js";
const fail = (message, statusCode = 400) => {
  throw Object.assign(Error(message), { statusCode });
};
export const order = (a, b) =>
  b.score - a.score || a.start - b.start || a.id.localeCompare(b.id);
const publicRun = ({ id, name, start, level, state }) => ({
  id,
  name,
  start,
  level,
  score: state.score,
});
export function change(
  board,
  input,
  id,
  now,
  seed,
  wallet = null,
  payouts = [],
) {
  const { active, bests } = board;
  function finish(run) {
    if (run.wallet && run.state.score > 0)
      payouts.push({ wallet: run.wallet, cents: run.state.score });
    active.splice(active.indexOf(run), 1);
    const old = bests.find((r) => r.id === run.id && r.level === run.level);
    if (run.state.score && (!old || old.score < run.state.score)) {
      if (old) bests.splice(bests.indexOf(old), 1);
      bests.push(publicRun(run));
      bests.sort(order);
      const overflow = bests.filter((r) => r.level === run.level)[50];
      if (overflow) bests.splice(bests.indexOf(overflow), 1);
    }
  }
  for (const run of [...active]) if (now >= run.end) finish(run);
  const run = active.find((r) => r.id === id);
  if (input.action === "start") {
    const { level, name } = input;
    if (
      !Number.isInteger(level) ||
      !levels[level] ||
      typeof name !== "string" ||
      !/^\w[\w -]{0,13}$/.test(name)
    )
      fail("Invalid player or village.");
    if (run && now - run.start < 1500) fail("Already playing.", 409);
    if (run) finish(run);
    if (active.length >= 50)
      fail("All sleighs are out. Try again shortly.", 429);
    active.push({
      id,
      name,
      level,
      wallet,
      state: initial(),
      clock: flightClock(),
      cursor: 0,
      elapsed: 0,
      seed,
      start: now,
      end: now + 40000,
    });
    return { id, seed, start: now };
  }
  if (!run || input.start !== run.start) fail("Round expired.", 409);
  const { seq, action, elapsed } = input;
  // A number is a release time. Speed changes carry a time and a direction.
  const inputs = input.inputs ?? input.drops;
  if (
    !["update", "finish"].includes(action) ||
    !Array.isArray(inputs) ||
    inputs.length > 128 ||
    !Number.isSafeInteger(seq) ||
    seq < 0 ||
    seq > run.cursor ||
    seq + inputs.length < run.cursor
  )
    fail("Invalid input history.");
  if (
    !Number.isSafeInteger(elapsed) ||
    elapsed < run.elapsed ||
    elapsed > now - run.start + 100 ||
    elapsed < now - run.start - 30000
  )
    fail("Invalid play time.");
  let { state, clock } = run;
  let previous = run.elapsed;
  // A retry may include inputs already committed by an earlier request.
  for (const input of inputs.slice(run.cursor - seq)) {
    const at = typeof input === "number" ? input : input?.at;
    if (!Number.isSafeInteger(at) || at < previous || at > elapsed)
      fail("Invalid input time.");
    previous = at;
    if (typeof input === "number") {
      state = drop(
        run.level,
        run.seed,
        state,
        flightTime(clock, at),
        clock.gear,
      ).next;
    } else clock = shiftGear(clock, at, input.direction);
  }
  const t = flightTime(clock, elapsed);
  if (t < state.elapsed) fail("Gift still in flight.");
  state = advance(run.level, run.seed, state, t);
  run.clock = clock;
  run.cursor = seq + inputs.length;
  run.elapsed = elapsed;
  run.state = state;
  run.end = now + 40000;
  if (action === "finish" || state.misses === lives) finish(run);
  return { score: state.score, seq: run.cursor };
}
export function snapshot(board, now) {
  const rows = board.active.map((run) => ({ ...publicRun(run), end: run.end }));
  return { now, rows, bests: board.bests };
}
