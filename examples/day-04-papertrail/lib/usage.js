// Count independently keyed records: concurrent writers cannot overwrite one shared counter.
// Queries are capped by callers; replication lag still makes these estimates approximate.
export async function visibleUsage(records) {
  let bytes = 0,
    count = 0;
  for await (const record of records) {
    bytes += record.bytes || 0;
    count++;
  }
  return { bytes, count };
}
export async function visibleAdmissions(records, now) {
  let minuteCount = 0,
    dayCount = 0;
  for await (const record of records) {
    if (Math.floor(record.createdAt / 86400000) !== Math.floor(now / 86400000))
      continue;
    dayCount++;
    if (Math.floor(record.createdAt / 60000) === Math.floor(now / 60000))
      minuteCount++;
  }
  return { minuteCount, dayCount };
}
