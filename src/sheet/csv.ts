// CSV in and out. Codes such as 007 stay as written, and saved files can't start a formula in someone's spreadsheet.
import { newSheet, type Book, type Sheet, type State, type Style } from "./book";
import { isDateFormat, isErr, readTyped, show } from "./format";
import type { Val } from "./parse";

export function decode(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b).replace(/^\uFEFF/, ""); } catch { return new TextDecoder("windows-1252").decode(b); }
}
export function split(s: string, d: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], i = 0;
  const n = s.length;
  while (i <= n) {
    if (s[i] === '"') {
      let v = "", j = i + 1;
      for (;;) { const q = s.indexOf('"', j); if (q < 0) { v += s.slice(j); j = n; break; } v += s.slice(j, q); if (s[q + 1] === '"') { v += '"'; j = q + 2; } else { j = q + 1; break; } }
      // Anything between the closing quote and the next comma belongs to the cell too.
      let k = j;
      while (k < n && s[k] !== d && s[k] !== "\n" && s[k] !== "\r") k++;
      row.push(v + s.slice(j, k));
      i = k;
    } else { let k = i; while (k < n && s[k] !== d && s[k] !== "\n" && s[k] !== "\r") k++; row.push(s.slice(i, k)); i = k; }
    if (i >= n) { out.push(row); break; }
    if (s[i] === d) { i++; continue; }
    if (s[i] === "\r" && s[i + 1] === "\n") i++;
    i++;
    out.push(row);
    row = [];
    if (i >= n) break;
  }
  return out;
}
export function guess(s: string): string {
  const m = /^sep=(.)\r?\n/i.exec(s);
  if (m) return m[1];
  let best = ",", score = -1;
  for (const d of [",", ";", "\t", "|"]) {
    const r = split(s.slice(0, 20000), d).slice(0, 20), w = r[0]?.length ?? 1, same = r.filter((q) => q.length === w).length / r.length, x = w > 1 ? same * 100 + Math.min(w, 50) : 0;
    if (x > score) (score = x, (best = d));
  }
  return best;
}
/** Text into a sheet, with each column read the way it is meant. */
export function readCsv(text: string, name: string, delim?: string): { st: State; styles: Style[]; delim: string } {
  const d = delim ?? guess(text), rows = split(text.replace(/^sep=.\r?\n/i, ""), d), sh = newSheet(1, name.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet1"), styles: Style[] = [{}], ids = new Map<string, number>();
  const style = (n?: string) => { if (!n) return 0; let i = ids.get(n); if (i === undefined) (i = styles.push({ n }) - 1, ids.set(n, i)); return i; };
  while (rows.length && rows[rows.length - 1].every((x) => x === "")) rows.pop();
  const w = rows.reduce((a, r) => Math.max(a, r.length), 0);
  for (let c = 0; c < w; c++) {
    let codes = false, us = false, eu = false, long = 0;
    for (let r = 0; r < rows.length; r++) {
      const x = rows[r][c];
      if (!x) continue;
      if (r < 300) long = Math.max(long, x.length);
      if (/^\s*0\d+\s*$/.test(x)) codes = true;
      const m = /^\s*(\d{1,2})[-/](\d{1,2})[-/]\d{2,4}/.exec(x);
      if (m) { if (+m[1] > 12) eu = true; if (+m[2] > 12) us = true; }
    }
    const v: Val[] = new Array(rows.length).fill(null), s: number[] = [];
    let any = false;
    for (let r = 0; r < rows.length; r++) {
      const x = rows[r][c];
      if (x === undefined || x === "") continue;
      const t = x.trim();
      if (codes || !t || /^[=@+']/.test(t) || (/^\d{16,}$/.test(t))) { v[r] = x; continue; }
      const q = readTyped(x, us && !eu);
      if (typeof q.v === "string" || /^(d mmm|mmm yyyy)$/.test(q.nf ?? "")) { v[r] = x; continue; }
      v[r] = q.v;
      const id = style(q.nf);
      if (id) { any = true; while (s.length < r) s.push(0); s[r] = id; }
    }
    sh.cols[c] = { v, ...(any && { s }) };
    sh.w[c] = Math.min(320, Math.max(72, long * 7.4 + 22));
  }
  return { st: { sheets: [sh], names: {}, at: 0 }, styles, delim: d };
}
/** Numbers are written in full, dates as shown. `safe` puts an apostrophe before text a spreadsheet could run as a formula. */
export function writeCsv(b: Book, sh: Sheet, o: { delim: string; safe: boolean }): { text: string; guarded: number } {
  const { rows, cols } = b.size(sh), out: string[] = [], d = o.delim;
  let guarded = 0;
  for (let r = 0; r < rows; r++) {
    const line: string[] = [];
    for (let c = 0; c < cols; c++) {
      const v = b.get(sh, r, c);
      let s: string;
      if (v === null) s = "";
      else if (typeof v === "number") { const n = b.style(sh, r, c).n; s = n && (isDateFormat(n) || n.includes("%")) ? show(v, n).t : String(+v.toPrecision(15)); }
      else if (typeof v === "boolean") s = v ? "TRUE" : "FALSE";
      else if (isErr(v)) s = v.e;
      else { s = v; if (o.safe && /^[\s]*[=+\-@]|^[\t\r]/.test(s) && !/^[-+]?[\d\s().,-]+$/.test(s)) { s = "'" + s; guarded++; } }
      line.push(s.includes(d) || /["\n\r]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    }
    while (line.length > 1 && line[line.length - 1] === "" && r > 0) line.pop();
    out.push(line.join(d));
  }
  return { text: "\uFEFF" + out.join("\r\n") + "\r\n", guarded };
}
