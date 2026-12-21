export function parseCSV(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false,
    fields = 0;
  function push() {
    if (++fields > 300000 || row.length >= 512)
      throw Error(
        "Sheet exceeds 512 columns or 300,000 cells. Download the CSV from Drive.",
      );
    row.push(field);
    field = "";
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' && quoted && text[i + 1] === '"') {
      field += '"';
      i++;
    } else if (c === '"' && (quoted || !field)) quoted = !quoted;
    else if (!quoted && c === ",") push();
    else if (!quoted && (c === "\n" || c === "\r")) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      push();
      rows.push(row);
      row = [];
    } else field += c;
  }
  if (quoted) throw Error("Unclosed quoted CSV field.");
  if (field || row.length || !rows.length || text.endsWith('"')) {
    push();
    rows.push(row);
  }
  return rows;
}
export function serialize(rows, ledger = false) {
  return (
    rows
      .map((row, i) => {
        const line = Array.from(row, (v) => v ?? "")
          .map((v) =>
            /[",\r\n]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v,
          )
          .join(",");
        return ledger && i ? line.padEnd(86) : line;
      })
      .join("\n") + "\n"
  );
}
export function col(c) {
  let label = "";
  for (c++; c; c = Math.floor((c - 1) / 26))
    label = String.fromCharCode(65 + ((c - 1) % 26)) + label;
  return label;
}
export function address(r, c) {
  return col(c) + (r + 1);
}
export function coordinates(cell) {
  const [, letters, n] = /^([A-Z]+)(\d+)$/.exec(cell);
  return [
    Number(n) - 1,
    [...letters].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1,
  ];
}
export function calculate(value, rows) {
  const match =
    /^=(SUM|AVERAGE|COUNT|MIN|MAX)\(([A-Z]{1,3}\d{1,6}):([A-Z]{1,3}\d{1,6})\)$/i.exec(
      value,
    );
  if (!match) return value;
  const [r, c] = coordinates(match[2].toUpperCase()),
    [end, last] = coordinates(match[3].toUpperCase());
  if (r < 0 || end < r || last < c || (end - r + 1) * (last - c + 1) > 50000)
    return "#RANGE";
  let sum = 0,
    n = 0,
    min = Infinity,
    max = -Infinity;
  for (let i = r; i <= end; i++)
    for (let j = c; j <= last; j++) {
      const x = rows[i]?.[j]?.trim();
      if (!x || !Number.isFinite(+x)) continue;
      sum += +x;
      n++;
      min = Math.min(min, +x);
      max = Math.max(max, +x);
    }
  return String(
    {
      SUM: sum,
      COUNT: n,
      AVERAGE: n ? sum / n : 0,
      MIN: n ? min : 0,
      MAX: n ? max : 0,
    }[match[1].toUpperCase()],
  );
}
export function patch(rows, edit) {
  const { r, c, before, after } = edit;
  if ((rows[r]?.[c] ?? "") !== before) return null;
  const next = rows.slice();
  while (next.length <= r) next.push([]);
  next[r] = [...next[r]];
  while (next[r].length <= c) next[r].push("");
  next[r][c] = after;
  return next;
}
