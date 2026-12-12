// Snowflake v1: sign 0 | 41 timestamp bits | 10 worker bits | 12 sequence bits.
export const EPOCH = Date.UTC(2026, 0, 1);
export const MAX_ID = (1n << 63n) - 1n;
export const MAX_TIME = 2 ** 41 - 1;
export function fault(message, code, statusCode = 400, waitMs = 0) {
  return Object.assign(new Error(message), { code, statusCode, waitMs });
}
export function parseId(value) {
  if (typeof value !== "string" || !/^(0|[1-9][0-9]{0,18})$/.test(value))
    throw fault("Enter a decimal ID with at most 19 digits.", "INVALID_ID");
  const id = BigInt(value);
  if (id > MAX_ID)
    throw fault("This ID exceeds the positive 63-bit range.", "INVALID_ID");
  return id;
}
export function pack(timestamp, worker, sequence) {
  const elapsed = timestamp - EPOCH;
  if (!Number.isSafeInteger(elapsed) || elapsed < 0 || elapsed > MAX_TIME)
    throw fault(
      "Timestamp is outside this format’s lifetime.",
      "TIME_RANGE",
      503,
    );
  if (
    !Number.isInteger(worker) ||
    worker < 0 ||
    worker > 1023 ||
    !Number.isInteger(sequence) ||
    sequence < 0 ||
    sequence > 4095
  )
    throw fault("Invalid worker or sequence.", "INVALID_PART");
  return (
    (BigInt(elapsed) << 22n) |
    (BigInt(worker) << 12n) |
    BigInt(sequence)
  ).toString();
}
export function unpack(value) {
  const id = parseId(value);
  return {
    id: value,
    elapsed: Number(id >> 22n),
    timestamp: EPOCH + Number(id >> 22n),
    worker: Number((id >> 12n) & 1023n),
    sequence: Number(id & 4095n),
    bits: id.toString(2).padStart(63, "0"),
  };
}
export class Generator {
  constructor(worker) {
    this.worker = worker;
    this.lastMs = -1;
    this.sequence = -1;
  }
  next(now) {
    if (now < this.lastMs)
      throw fault(
        "Clock moved backward. Wait for it to recover.",
        "CLOCK_BACKWARD",
        503,
        this.lastMs - now + 1,
      );
    const sequence = now === this.lastMs ? this.sequence + 1 : 0;
    if (sequence > 4095)
      throw fault(
        "Sequence full. Wait for the next millisecond.",
        "SEQUENCE_FULL",
        503,
        1,
      );
    const id = pack(now, this.worker, sequence);
    this.lastMs = now;
    this.sequence = sequence;
    return id;
  }
}
// Isolated, deterministic experiments. These never alter a system clock or database.
export function experiment(kind) {
  const t = EPOCH + 1000;
  if (kind === "rollback") {
    const safe = new Generator(7);
    const first = safe.next(t);
    let blocked;
    try {
      safe.next(t - 5);
    } catch (error) {
      blocked = error.code;
    }
    const repeated = new Generator(7).next(t); // Forgetting state revisits the same bucket.
    const resumed = safe.next(t + 1);
    return {
      kind,
      before: first,
      unsafe: repeated,
      after: resumed,
      duplicate: first === repeated,
      blocked,
      steps: [
        "Worker 7 issues an ID at +1,000 ms.",
        "Its clock steps back to +995 ms.",
        "Unsafe reset: when the clock revisits +1,000 ms, the original ID repeats.",
        "Protected generator refuses the rollback, then resumes after its previous timestamp.",
      ],
    };
  }
  if (kind === "burst") {
    const safe = new Generator(7);
    const ids = Array.from({ length: 4096 }, () => safe.next(t));
    let blocked;
    try {
      safe.next(t);
    } catch (error) {
      blocked = error.code;
    }
    return {
      kind,
      before: ids[0],
      unsafe: pack(t, 7, 0),
      after: safe.next(t + 1),
      duplicate: true,
      blocked,
      steps: [
        "4,096 IDs fit in one worker’s millisecond.",
        "Request 4,097 exhausts the 12-bit sequence.",
        "Unsafe wraparound would reuse sequence 0 and repeat an ID.",
        "Protected generator waits for the next millisecond, then starts sequence 0.",
      ],
    };
  }
  if (kind === "worker") {
    const first = new Generator(7).next(t),
      duplicate = new Generator(7).next(t);
    return {
      kind,
      before: first,
      unsafe: duplicate,
      after: new Generator(8).next(t),
      duplicate: true,
      blocked: "DUPLICATE_WORKER",
      steps: [
        "Two generators start in the same millisecond.",
        "Both are mistakenly assigned worker 7.",
        "Timestamp, worker and sequence match: their IDs collide.",
        "Assign worker 8 to the second generator. Its ID and snowflake are now different.",
      ],
    };
  }
  throw fault("Choose a supported experiment.", "INVALID_EXPERIMENT");
}
