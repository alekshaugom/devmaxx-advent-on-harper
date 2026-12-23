import { seed } from "./seed.js";
export const sources = [
  ["2912", "President Chain Store"],
  ["2603", "Evergreen Marine"],
  ["2317", "Hon Hai"],
  ["2882", "Cathay Financial"],
  ["2207", "Hotai Motor"],
  ["2330", "TSMC"],
];
export const feed =
  "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL";
export function parseCloses(raw, now) {
  const records = sources.map(([code]) => raw.find((r) => r.Code === code));
  const date = records[0]?.Date;
  if (
    !/^\d{7}$/.test(date) ||
    records.some(
      (r) =>
        r?.Date !== date ||
        !/^\d{1,7}(\.\d{1,2})?$/.test(r.ClosingPrice) ||
        Number(r.ClosingPrice) <= 0,
    )
  )
    throw Error("Incomplete closes");
  const iso =
    Number(date.slice(0, 3)) +
    1911 +
    "-" +
    date.slice(3, 5) +
    "-" +
    date.slice(5);
  const t = Date.parse(iso);
  if (
    !Number.isFinite(t) ||
    t > now ||
    new Date(t).toISOString().slice(0, 10) !== iso
  )
    throw Error("Invalid session date");
  return [iso, ...records.map((r) => Math.round(Number(r.ClosingPrice) * 100))];
}
export function append(rows, row) {
  if (row[0] <= rows.at(-1)[0]) return rows;
  return [...rows, row].slice(-31);
}
export function series(rows, i, base) {
  return rows.map((r) =>
    Math.max(30, Math.round((r[i + 1] * base) / seed.at(-1)[i + 1])),
  );
}
// One daily refresh across workers. Claim the interval before doing network I/O.
export async function prices(table, transaction, now, load = fetch) {
  const key = "twse-v1",
    period = Math.floor((now - 10 * 3600000) / 86400000);
  const unpack = (r) =>
    r?.payload ? JSON.parse(r.payload) : { rows: seed, period: -1 };
  let cached = unpack(await table.get(key));
  if (cached.period >= period) return cached.rows;
  const save = async (row, data) => {
    row.update({ payload: JSON.stringify(data) });
    await row.save();
  };
  try {
    const claimed = await transaction({}, async () => {
      const row = await table.lock(key, { scope: "node", timeout: 3000 });
      cached = unpack(row);
      if (cached.period >= period) return false;
      cached.period = period;
      await save(row, cached);
      return true;
    });
    if (!claimed) return cached.rows;
    const response = await load(feed, {
      signal: AbortSignal.timeout(4500),
      redirect: "error",
    });
    if (!response.ok) throw Error("No TWSE update");
    const close = parseCloses(await response.json(), now);
    if (close[0] > cached.rows.at(-1)[0])
      await transaction({}, async () => {
        const row = await table.lock(key, { scope: "node", timeout: 3000 });
        const current = unpack(row);
        current.rows = append(current.rows, close);
        await save(row, current);
        cached = current;
      });
  } catch {
    console.warn("Day 29 retained the last complete TWSE close.");
  }
  return cached.rows;
}
