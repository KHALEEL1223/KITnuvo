// Working with tables: column types, summaries, cleaning and export to other formats.
import { parseCsv } from "@/tools/basic";

export type Table = { head: string[]; rows: string[][] };
export const csvCell = (v: unknown, d = ",") => {
  const s = v === null || v === undefined ? "" : String(v);
  return s.includes(d) || /["\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csvOf = (t: Table, d = ",") => [t.head, ...t.rows].map((r) => r.map((c) => csvCell(c, d)).join(d)).join("\n");

/** Reads "1,20,000", "₹45.50", "12%" and "(300)" as numbers. */
export function num(s: string): number {
  const t = s.trim().replace(/^[₹$€£]\s*/, "").replace(/%$/, "");
  if (!t) return NaN;
  const neg = /^\(.*\)$/.test(t), u = neg ? t.slice(1, -1) : t;
  if (!/^[-+]?(\d{1,3}(,\d{2,3})+|\d+)?(\.\d+)?(e[-+]?\d+)?$/i.test(u) || !/\d/.test(u)) return NaN;
  return Number(u.replace(/,/g, "")) * (neg ? -1 : 1);
}
const DATE = /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}([ T]\d{1,2}:\d{2}.*)?|\d{1,2}[-/ ](\d{1,2}|[A-Za-z]{3,9})[-/ ]\d{2,4})$/;
export type ColType = "number" | "date" | "yes/no" | "text" | "empty";
export type Col = { name: string; type: ColType; filled: number; missing: number; unique: number; min?: number; max?: number; sum?: number; mean?: number; median?: number; sd?: number; q1?: number; q3?: number; top: [string, number][]; bad: number; nums: number[]; short?: string; long?: string };

export function profile(t: Table, i: number): Col {
  const v = t.rows.map((r) => (r[i] ?? "").trim());
  const full = v.filter(Boolean);
  const count = new Map<string, number>();
  for (const x of full) count.set(x, (count.get(x) ?? 0) + 1);
  const n = full.map(num), ok = n.filter((x) => !Number.isNaN(x));
  const dates = full.filter((x) => DATE.test(x)).length;
  const bool = full.every((x) => /^(true|false|yes|no|y|n)$/i.test(x));
  const type: ColType = !full.length ? "empty" : bool ? "yes/no" : ok.length >= full.length * 0.8 ? "number" : dates >= full.length * 0.8 ? "date" : "text";
  const c: Col = { name: t.head[i], type, filled: full.length, missing: v.length - full.length, unique: count.size, top: [...count].sort((a, b) => b[1] - a[1]).slice(0, 8), bad: type === "number" ? full.length - ok.length : type === "date" ? full.length - dates : 0, nums: type === "number" ? ok : [] };
  if (type === "number") {
    const s = [...ok].sort((a, b) => a - b), q = (p: number) => { const k = (s.length - 1) * p, lo = Math.floor(k); return s[lo] + ((s[lo + 1] ?? s[lo]) - s[lo]) * (k - lo); };
    c.sum = s.reduce((a, b) => a + b, 0);
    c.mean = c.sum / s.length;
    Object.assign(c, { min: s[0], max: s.at(-1), median: q(0.5), q1: q(0.25), q3: q(0.75), sd: s.length > 1 ? Math.sqrt(s.reduce((a, b) => a + (b - c.mean!) ** 2, 0) / (s.length - 1)) : 0 });
  } else if (full.length) {
    const l = [...full].sort((a, b) => a.length - b.length);
    c.short = l[0];
    c.long = l.at(-1);
  }
  return c;
}

/** Any delimited text, JSON array or pasted sheet, as a table. */
export function readTable(src: string): Table {
  const s = src.replace(/^\uFEFF/, "").trim();
  if (!s) throw new Error("There's nothing to read yet. Paste a table or open a file.");
  if (/^[[{]/.test(s)) {
    try {
      let j = JSON.parse(s) as unknown;
      if (!Array.isArray(j) && j && typeof j === "object") j = Object.values(j).find(Array.isArray) ?? [j];
      const list = (j as unknown[]).map((x) => (x && typeof x === "object" ? (Array.isArray(x) ? Object.fromEntries(x.map((v, i) => [`column${i + 1}`, v])) : flat(x as Record<string, unknown>)) : { value: x }));
      const head = [...new Set(list.flatMap((o) => Object.keys(o)))];
      return { head, rows: list.map((o) => head.map((h) => { const v = (o as Record<string, unknown>)[h]; return v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); })) };
    } catch (e) {
      if (s[0] === "[" || /"\s*:/.test(s)) throw new Error("This JSON has a mistake in it: " + (e as Error).message);
    }
  }
  return fromRows(parseCsv(s));
}
export function flat(o: Record<string, unknown>, pre = ""): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? Object.entries(flat(v as Record<string, unknown>, `${pre}${k}.`)) : [[pre + k, v]])));
}
export function fromRows(rows: string[][]): Table {
  const w = Math.max(...rows.map((r) => r.length), 1);
  const used = new Map<string, number>();
  const head = Array.from({ length: w }, (_, i) => {
    const h = (rows[0]?.[i] ?? "").trim() || `Column ${i + 1}`, n = (used.get(h) ?? 0) + 1;
    used.set(h, n);
    return n > 1 ? `${h} (${n})` : h;
  });
  return { head, rows: rows.slice(1).map((r) => Array.from({ length: w }, (_, i) => r[i] ?? "")) };
}

export const typed = (v: string): unknown => {
  const t = v.trim();
  if (!t) return null;
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === "true";
  return /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(t) ? Number(t) : v;
};
export const toJson = (t: Table) => JSON.stringify(t.rows.map((r) => Object.fromEntries(t.head.map((h, i) => [h, typed(r[i] ?? "")]))), null, 2);
export const toMarkdown = (t: Table) => {
  const e = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, "<br>");
  return [`| ${t.head.map(e).join(" | ")} |`, `| ${t.head.map(() => "---").join(" | ")} |`, ...t.rows.map((r) => `| ${r.map(e).join(" | ")} |`)].join("\n");
};
export type Dialect = "mysql" | "postgres" | "sqlite";
export const sqlName = (s: string) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "_$1") || "col";
export function toSql(t: Table, name: string, dialect: Dialect = "mysql", create = true): string {
  const q = (s: string) => (dialect === "mysql" ? `\`${s}\`` : `"${s}"`);
  const seen = new Map<string, number>();
  const cols = t.head.map((h) => { const n = sqlName(h), k = (seen.get(n) ?? 0) + 1; seen.set(n, k); return k > 1 ? `${n}_${k}` : n; });
  const info = t.head.map((_, i) => profile(t, i));
  const iso = (i: number) => info[i].type === "date" && info[i].bad === 0 && t.rows.every((r) => !r[i]?.trim() || /^\d{4}-\d{2}-\d{2}$/.test(r[i].trim()));
  const plain = info.map((c, i) => c.type === "number" && !c.bad && t.rows.every((r) => !r[i]?.trim() || /^-?(0|[1-9]\d*)(\.\d+)?$/.test(r[i].trim())));
  const isInt = info.map((c, i) => plain[i] && c.nums.every(Number.isInteger));
  const type = (i: number) => {
    if (isInt[i]) return Math.max(...info[i].nums.map(Math.abs)) > 2147483647 ? "BIGINT" : dialect === "mysql" ? "INT" : "INTEGER";
    if (plain[i]) return dialect === "sqlite" ? "REAL" : "DECIMAL(18,4)";
    if (iso(i)) return dialect === "sqlite" ? "TEXT" : "DATE";
    const max = Math.max(1, ...t.rows.map((r) => (r[i] ?? "").length));
    return dialect === "mysql" && max <= 255 ? `VARCHAR(${max <= 50 ? 100 : 255})` : "TEXT";
  };
  const esc = (v: string, i: number) => (!v.trim() ? "NULL" : plain[i] ? v.trim() : `'${(dialect === "mysql" ? v.replace(/\\/g, "\\\\") : v).replace(/'/g, "''")}'`);
  const tb = q(sqlName(name) || "data");
  const out = create ? [`CREATE TABLE ${tb} (\n${cols.map((c, i) => `  ${q(c)} ${type(i)}${info[i].missing ? "" : " NOT NULL"}`).join(",\n")}\n);`] : [];
  for (let k = 0; k < t.rows.length; k += 200) out.push(`INSERT INTO ${tb} (${cols.map(q).join(", ")}) VALUES\n${t.rows.slice(k, k + 200).map((r) => `  (${t.head.map((_, i) => esc(r[i] ?? "", i)).join(", ")})`).join(",\n")};`);
  return out.join("\n\n") + "\n";
}

/* ---------- cleaning ---------- */
export const CLEAN: [string, string, (t: Table) => Table][] = [
  ["trim", "Trim extra spaces", (t) => ({ head: t.head.map((h) => h.trim()), rows: t.rows.map((r) => r.map((c) => c.replace(/\s+/g, " ").trim())) })],
  ["dupes", "Remove duplicate rows", (t) => { const s = new Set<string>(); return { ...t, rows: t.rows.filter((r) => { const k = r.join("\u0001"); return s.has(k) ? false : (s.add(k), true); }) }; }],
  ["empty", "Remove empty rows and columns", (t) => { const keep = t.head.map((_, i) => t.rows.some((r) => r[i]?.trim())); const f = <T,>(r: T[]) => r.filter((_, i) => keep[i]); return keep.some(Boolean) ? { head: f(t.head), rows: t.rows.filter((r) => r.some((c) => c.trim())).map(f) } : t; }],
  ["fill", "Fill gaps (average or “Unknown”)", (t) => { const c = t.head.map((_, i) => profile(t, i)); return { ...t, rows: t.rows.map((r) => r.map((v, i) => (v.trim() ? v : c[i].type === "number" ? String(Number((c[i].mean ?? 0).toFixed(2))) : c[i].type === "empty" ? v : "Unknown"))) }; }],
  ["numbers", "Turn “₹1,20,000” into plain numbers", (t) => { const c = t.head.map((_, i) => profile(t, i).type === "number"); return { ...t, rows: t.rows.map((r) => r.map((v, i) => { const n = c[i] ? num(v) : NaN; return Number.isNaN(n) ? v : String(n); })) }; }],
  ["heads", "Tidy column names (snake_case)", (t) => fromRows([t.head.map(sqlName), ...t.rows])],
];
export const count = (n: number, s: string) => `${n.toLocaleString("en-IN")} ${s}${n === 1 ? "" : "s"}`;
export const short = (x: number | undefined) => (x === undefined || !isFinite(x) ? "–" : Math.abs(x) >= 1e7 ? `${(x / 1e7).toFixed(2)} Cr` : Math.abs(x) >= 1e5 ? `${(x / 1e5).toFixed(2)} L` : Number(x.toFixed(2)).toLocaleString("en-IN"));

/** Sheets often start with a title such as “Class 10 marks” or blank lines: start at the row with the column names. */
export function fromHeader(rows: string[][]) {
  const full = (r: string[]) => r.filter((c) => c?.trim()).length, most = Math.max(0, ...rows.slice(0, 50).map(full));
  if (most < 3) return rows.slice(Math.max(0, rows.findIndex((r) => full(r) > 0)));
  return rows.slice(Math.max(0, rows.findIndex((r) => full(r) > 1)));
}
