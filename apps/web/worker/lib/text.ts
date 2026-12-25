/** Letters and digits of any script stay, so Cyrillic names get a usable address too. */
export const slugify = (name: string) =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+/, "").slice(0, 120).replace(/-+$/, "");

/** Rounds halves to the even neighbour, as the original (Python) service did. */
export function roundHalfEven(value: number) {
  const floor = Math.floor(value);
  if (value - floor !== 0.5) return Math.round(value);
  return floor % 2 === 0 ? floor : floor + 1;
}

export const round2 = (value: number) => Math.round(value * 100) / 100 || 0;

/** The most frequent values first; equal counts keep the order they were first seen in. */
export function mostCommon(values: string[], limit: number): [string, number][] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

/** RFC 4180 CSV with a header row. Returns null when a quoted field never ends. */
export function parseCsv(text: string): Record<string, string>[] | null {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const endRow = () => {
    row.push(field);
    if (row.length > 1 || row[0]) rows.push(row);
    row = [];
    field = "";
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') field += text[++i];
      else quoted = false;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else field += char;
  }
  if (quoted) return null;
  endRow();
  const [header = [], ...data] = rows;
  return data.map((cells) => Object.fromEntries(header.map((name, i) => [name.trim(), cells[i] ?? ""])));
}

/** Accepts 2025-01-31, 2025/01/31, 31/01/2025 and 01/31/2025, tried in that order. */
export function parseDate(raw: string | null): string | null {
  const iso = raw?.match(/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/);
  if (iso) return calendarDate(+iso[1], +iso[3], +iso[4]);
  const other = raw?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!other) return null;
  return calendarDate(+other[3], +other[2], +other[1]) ?? calendarDate(+other[3], +other[1], +other[2]);
}

function calendarDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = year >= 1000 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? date.toISOString().slice(0, 10) : null;
}
