// Data family: CSV, Excel, JSON tables, contacts and statistics.
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { baseName, file, needFiles, text } from "@/lib/helpers";
import type { Tool } from "@/lib/types";
import { parseCsv } from "../basic";
import { mockRows } from "./dev";
import { nf, sel, statsItem, textStats, textTool, tog, txt } from "./factory";

type X = Partial<Parameters<typeof textTool>[0]>;
const SAMPLE = "name,dept,cgpa,city\nAsha,CSE,8.9,Chennai\nRavi,ECE,7.6,Madurai\nMeena,CSE,9.2,Coimbatore\nArjun,MECH,6.8,Chennai\nAsha,CSE,8.9,Chennai";
const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: unknown[][], delim = ",") => rows.map((r) => r.map(csvCell).join(delim)).join("\n");
const table = (t: string) => {
  const rows = parseCsv(t.trim());
  if (rows.length < 1) throw new Error("Paste CSV with a header row.");
  return { head: rows[0], body: rows.slice(1) };
};
const colIndex = (head: string[], name: string) => {
  const n = String(name).trim().toLowerCase();
  const i = /^\d+$/.test(n) ? Number(n) - 1 : head.findIndex((h) => h.trim().toLowerCase() === n);
  if (i < 0 || i >= head.length) throw new Error(`No column “${name}”. Columns: ${head.join(", ")}`);
  return i;
};
const tableView = (head: string[], body: (string | number)[][], csv?: string) => text(csv ?? toCsv([head, ...body]), { view: { type: "table", head, rows: body.slice(0, 500) } });
const C = (id: string, name: string, blurb: string, keywords: string[], fn: (t: string, o: Record<string, unknown>) => string | ReturnType<typeof text>, extra: X = {}) =>
  textTool({ id, name, category: "data", blurb, keywords, fn: fn as never, sample: SAMPLE, placeholder: "Paste CSV (or drop a .csv file)…", ...extra });

/* ---------- Minimal XLSX read / write (no dependencies) ---------- */
const colName = (i: number) => {
  let s = "";
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};
const xe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function writeXlsx(sheets: { name: string; rows: unknown[][] }[]): Blob {
  const f: Record<string, Uint8Array> = {};
  f["[Content_Types].xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
  f["_rels/.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  f["xl/workbook.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xe(s.name.slice(0, 31) || `Sheet${i + 1}`)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  f["xl/_rels/workbook.xml.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  f["xl/styles.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE1ECE2"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`);
  sheets.forEach((s, si) => {
    const widths = (s.rows[0] ?? []).map((_, c) => Math.min(50, Math.max(8, ...s.rows.slice(0, 200).map((r) => String(r[c] ?? "").length + 2))));
    const rows = s.rows
      .map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
        const ref = `${colName(ci)}${ri + 1}`, st = ri === 0 ? ' s="1"' : "";
        if (v === null || v === undefined || v === "") return "";
        const num = typeof v === "number" ? v : /^-?\d+(\.\d+)?$/.test(String(v).trim()) && String(v).length < 15 && !/^0\d/.test(String(v)) ? Number(v) : null;
        return num !== null && ri > 0 ? `<c r="${ref}"${st}><v>${num}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xe(String(v))}</t></is></c>`;
      }).join("")}</row>`)
      .join("");
    f[`xl/worksheets/sheet${si + 1}.xml`] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows}</sheetData></worksheet>`);
  });
  return new Blob([zipSync(f) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
export async function readXlsx(blob: Blob): Promise<{ name: string; rows: string[][] }[]> {
  let z: Record<string, Uint8Array>;
  try {
    z = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  } catch {
    throw new Error("That isn't an .xlsx file. (Old .xls files aren't supported; save as .xlsx first.)");
  }
  const P = (s: string) => new DOMParser().parseFromString(s, "application/xml");
  const get = (p: string) => (z[p] ? strFromU8(z[p]) : "");
  const shared = [...P(get("xl/sharedStrings.xml")).getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((t) => t.textContent ?? "").join(""));
  const rels = Object.fromEntries([...P(get("xl/_rels/workbook.xml.rels")).getElementsByTagName("Relationship")].map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]));
  // Dates and percentages are stored as plain numbers; the cell style says which is which.
  const book = P(get("xl/workbook.xml")), st = P(get("xl/styles.xml")), shift = book.getElementsByTagName("workbookPr")[0]?.getAttribute("date1904") === "1" ? 1462 : 0;
  const codes = Object.fromEntries([...st.getElementsByTagName("numFmt")].map((n) => [n.getAttribute("numFmtId"), n.getAttribute("formatCode") ?? ""]));
  const looks = [...(st.getElementsByTagName("cellXfs")[0]?.getElementsByTagName("xf") ?? [])].map((x) => {
    const id = Number(x.getAttribute("numFmtId") ?? 0), c = (codes[id] ?? "").replace(/"[^"]*"|\\.|\[[^\]]*\]/g, "");
    if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (id > 163 && /[ymdhs]/i.test(c) && !/[#0]/.test(c.replace(/\.0+/g, "")))) return id === 14 || id === 15 || id === 16 || id === 17 || (id > 163 && !/[hs]/i.test(c)) ? "d" : (id >= 18 && id <= 21) || (id >= 45 && id <= 47) || (id > 163 && !/[yd]/i.test(c)) ? "t" : "dt";
    return id === 9 || id === 10 || c.includes("%") ? "%" : "";
  });
  const shown = (v: string, k: string) => {
    const n = Number(v);
    if (!k || v === "" || Number.isNaN(n)) return v;
    if (k === "%") return `${Number((n * 100).toFixed(4))}%`;
    const s = new Date(Math.round((n + shift - 25569) * 86400) * 1000).toISOString();
    return k === "d" ? s.slice(0, 10) : k === "t" ? s.slice(11, 19) : `${s.slice(0, 10)} ${s.slice(11, 16)}`;
  };
  const sheets = [...P(get("xl/workbook.xml")).getElementsByTagName("sheet")];
  return sheets.map((s) => {
    const target = String(rels[s.getAttribute("r:id") ?? ""] ?? "").replace(/^\/?(xl\/)?/, "");
    const doc = P(get(`xl/${target}`));
    const rows: string[][] = [];
    for (const r of doc.getElementsByTagName("row")) {
      const ri = Number(r.getAttribute("r")) - 1;
      const row: string[] = [];
      for (const c of r.getElementsByTagName("c")) {
        const ref = c.getAttribute("r") ?? "";
        const ci = [...ref.replace(/\d+/g, "")].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0]?.textContent ?? "";
        row[ci] = t === "s" ? shared[Number(v)] ?? "" : t === "inlineStr" ? [...c.getElementsByTagName("t")].map((x) => x.textContent).join("") : t === "b" ? (v === "1" ? "TRUE" : "FALSE") : t === "str" || t === "e" ? v : shown(v, looks[Number(c.getAttribute("s") ?? -1)] ?? "");
      }
      rows[ri] = [...row].map((x) => x ?? "");
    }
    const width = Math.max(0, ...rows.filter(Boolean).map((r) => r.length));
    return { name: s.getAttribute("name") ?? "Sheet", rows: [...rows].map((r) => Array.from({ length: width }, (_, i) => r?.[i] ?? "")).filter((r) => r.some((x) => x !== "")) };
  });
}

/* ---------- vCard ---------- */
function parseVcf(t: string) {
  return t.split(/END:VCARD/i).filter((c) => /BEGIN:VCARD/i.test(c)).map((card) => {
    const un = card.replace(/\r?\n[ \t]/g, "");
    const g = (k: string) => (un.match(new RegExp(`^${k}[^:\\n]*:(.*)$`, "im"))?.[1] ?? "").trim();
    const all = (k: string) => [...un.matchAll(new RegExp(`^${k}[^:\\n]*:(.*)$`, "gim"))].map((m) => m[1].trim());
    return { name: g("FN") || g("N").split(";").reverse().join(" ").trim(), phone: all("TEL").join(" / "), email: all("EMAIL").join(" / "), org: g("ORG").replace(/;/g, " "), title: g("TITLE"), address: g("ADR").split(";").filter(Boolean).join(", "), note: g("NOTE") };
  });
}

/* ---------- Stats ---------- */
const numbers = (t: string) => (t.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) ?? []).map(Number);
function describe(n: number[]) {
  const s = [...n].sort((a, b) => a - b), N = s.length, sum = s.reduce((a, b) => a + b, 0), mean = sum / N;
  const q = (p: number) => {
    const i = (N - 1) * p, lo = Math.floor(i);
    return s[lo] + (s[Math.min(N - 1, lo + 1)] - s[lo]) * (i - lo);
  };
  const freq = new Map<number, number>();
  s.forEach((x) => freq.set(x, (freq.get(x) ?? 0) + 1));
  const maxF = Math.max(...freq.values());
  const modes = maxF > 1 ? [...freq].filter(([, f]) => f === maxF).map(([x]) => x) : [];
  const v = s.reduce((a, x) => a + (x - mean) ** 2, 0);
  return { N, sum, mean, median: q(0.5), modes, min: s[0], max: s[N - 1], range: s[N - 1] - s[0], q1: q(0.25), q3: q(0.75), sdP: Math.sqrt(v / N), sdS: N > 1 ? Math.sqrt(v / (N - 1)) : 0, varS: N > 1 ? v / (N - 1) : 0 };
}

export const DATA_GEN_TOOLS: Tool[] = [
  C("csv-viewer", "CSV Viewer", "Open any CSV as a clean, scrollable table.", ["view csv", "open csv", "csv table", "csv reader"], (t) => {
    const { head, body } = table(t);
    return tableView(head, body);
  }),
  C("csv-to-markdown", "CSV to Markdown Table", "Turn CSV into a GitHub-ready Markdown table.", ["markdown table", "csv markdown", "readme table"], (t) => {
    const { head, body } = table(t);
    const w = head.map((_, i) => Math.max(3, ...[head, ...body].map((r) => (r[i] ?? "").length)));
    const row = (r: string[]) => `| ${head.map((_, i) => (r[i] ?? "").replace(/\|/g, "\\|").padEnd(w[i])).join(" | ")} |`;
    return [row(head), `| ${w.map((x) => "-".repeat(x)).join(" | ")} |`, ...body.map(row)].join("\n");
  }),
  C("csv-to-html-table", "CSV to HTML Table", "Clean HTML <table> markup from CSV, optionally with styling.", ["html table", "csv html", "table markup"], (t, o) => {
    const { head, body } = table(t);
    const e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const css = o.style ? `<style>table{border-collapse:collapse;font:14px system-ui}th,td{border:1px solid #d6e2d8;padding:6px 10px;text-align:left}th{background:#e1ece2}tr:nth-child(even) td{background:#f6f9f6}</style>\n` : "";
    return `${css}<table>\n  <thead><tr>${head.map((h) => `<th>${e(h)}</th>`).join("")}</tr></thead>\n  <tbody>\n${body.map((r) => `    <tr>${head.map((_, i) => `<td>${e(r[i] ?? "")}</td>`).join("")}</tr>`).join("\n")}\n  </tbody>\n</table>`;
  }, { options: [tog("style", "Include simple styling", true)], format: "code" }),
  C("csv-sort", "Sort CSV", "Sort rows by any column, A→Z or by number.", ["sort csv", "order rows", "csv order by"], (t, o) => {
    const { head, body } = table(t);
    const i = colIndex(head, String(o.col));
    const num = body.every((r) => !r[i] || !isNaN(Number(r[i])));
    body.sort((a, b) => (num ? Number(a[i]) - Number(b[i]) : (a[i] ?? "").localeCompare(b[i] ?? "", undefined, { numeric: true })) * (o.desc ? -1 : 1));
    return tableView(head, body);
  }, { options: [txt("col", "Column (name or number)", "cgpa"), tog("desc", "Descending", true)] }),
  C("csv-filter", "Filter CSV Rows", "Keep only rows where a column matches, contains, or is above / below a value.", ["filter csv", "where", "search rows", "csv query"], (t, o) => {
    const { head, body } = table(t);
    const i = colIndex(head, String(o.col)), v = String(o.val).toLowerCase();
    const keep = body.filter((r) => {
      const c = (r[i] ?? "").toLowerCase();
      return o.op === "eq" ? c === v : o.op === "contains" ? c.includes(v) : o.op === "gt" ? Number(c) > Number(v) : o.op === "lt" ? Number(c) < Number(v) : c !== v;
    });
    return tableView(head, keep);
  }, { options: [txt("col", "Column", "dept"), sel("op", "Condition", "eq", [["eq", "equals"], ["ne", "not equal"], ["contains", "contains"], ["gt", "greater than"], ["lt", "less than"]]), txt("val", "Value", "CSE")] }),
  C("csv-dedupe", "Remove Duplicate Rows", "Drop repeated rows, either fully identical or by a key column.", ["duplicates", "dedupe csv", "unique rows"], (t, o) => {
    const { head, body } = table(t);
    const i = String(o.col).trim() ? colIndex(head, String(o.col)) : -1;
    const seen = new Set<string>();
    const out = body.filter((r) => {
      const k = i < 0 ? r.join("\u0001") : (r[i] ?? "").trim().toLowerCase();
      return seen.has(k) ? false : (seen.add(k), true);
    });
    return tableView(head, out);
  }, { options: [txt("col", "Key column (blank = whole row)", "")] }),
  C("csv-columns", "Pick & Reorder CSV Columns", "Keep only the columns you need, in the order you want.", ["select columns", "remove columns", "reorder columns", "csv columns"], (t, o) => {
    const { head, body } = table(t);
    const idx = String(o.cols).split(",").map((c) => c.trim()).filter(Boolean).map((c) => colIndex(head, c));
    return tableView(idx.map((i) => head[i]), body.map((r) => idx.map((i) => r[i] ?? "")));
  }, { options: [txt("cols", "Columns, in order", "name, cgpa")] }),
  C("csv-transpose", "Transpose CSV", "Swap rows and columns.", ["transpose", "pivot rows columns", "flip table"], (t) => {
    const rows = parseCsv(t.trim());
    const w = Math.max(...rows.map((r) => r.length));
    const out = Array.from({ length: w }, (_, c) => rows.map((r) => r[c] ?? ""));
    return tableView(out[0], out.slice(1));
  }),
  C("csv-delimiter", "Change CSV Delimiter", "Convert between comma, semicolon, tab (TSV) and pipe separated files.", ["tsv", "semicolon csv", "tab separated", "delimiter", "excel europe csv"], (t, o) => toCsv(parseCsv(t.trim()), String(o.to) === "tab" ? "\t" : String(o.to)), { options: [sel("to", "Convert to", ";", [[",", "Comma ,"], [";", "Semicolon ;"], ["tab", "Tab (TSV)"], ["|", "Pipe |"]])] }),
  C("csv-group-by", "Group & Summarise CSV", "Like a pivot: count, sum or average a column for each group.", ["group by", "pivot", "summary", "aggregate", "subtotal"], (t, o) => {
    const { head, body } = table(t);
    const g = colIndex(head, String(o.by)), vi = String(o.val).trim() ? colIndex(head, String(o.val)) : -1;
    const m = new Map<string, number[]>();
    body.forEach((r) => m.set(r[g] ?? "", [...(m.get(r[g] ?? "") ?? []), vi < 0 ? 1 : Number(r[vi]) || 0]));
    const agg = (a: number[]) => (o.fn === "sum" ? a.reduce((x, y) => x + y, 0) : o.fn === "avg" ? a.reduce((x, y) => x + y, 0) / a.length : o.fn === "max" ? Math.max(...a) : o.fn === "min" ? Math.min(...a) : a.length);
    const rows = [...m].map(([k, a]) => [k, Number(agg(a).toFixed(2))] as (string | number)[]).sort((a, b) => Number(b[1]) - Number(a[1]));
    return tableView([head[g], `${o.fn}${vi >= 0 && o.fn !== "count" ? ` of ${head[vi]}` : ""}`], rows);
  }, { options: [txt("by", "Group by column", "dept"), sel("fn", "Calculate", "avg", [["count", "Count rows"], ["sum", "Sum"], ["avg", "Average"], ["min", "Min"], ["max", "Max"]]), txt("val", "Value column", "cgpa")] }),
  textStats({ id: "csv-column-stats", name: "CSV Column Summary", category: "data", blurb: "For every column: type, empty cells, unique values, min, max and average.", keywords: ["csv summary", "describe data", "data profile", "column stats", "eda"], sample: SAMPLE, fn: (t) => {
    const { head, body } = table(t);
    return head.map((h, i) => {
      const vals = body.map((r) => (r[i] ?? "").trim());
      const filled = vals.filter(Boolean), nums = filled.map(Number).filter((x) => !isNaN(x));
      const isNum = filled.length > 0 && nums.length === filled.length;
      return { label: h, value: isNum ? `number · min ${nf(Math.min(...nums))} · max ${nf(Math.max(...nums))} · avg ${nf(nums.reduce((a, b) => a + b, 0) / nums.length)} · empty ${vals.length - filled.length}` : `text · ${new Set(filled).size} unique · empty ${vals.length - filled.length} · top “${[...filled.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "–"}”` };
    });
  } }),
  C("csv-remove-empty", "Clean CSV (Empty Rows & Spaces)", "Remove blank rows and columns and trim stray spaces in every cell.", ["clean csv", "empty rows", "trim cells", "tidy data"], (t) => {
    const rows = parseCsv(t).map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
    const keep = (rows[0] ?? []).map((_, i) => rows.some((r, ri) => ri > 0 && r[i]));
    const out = rows.map((r) => r.filter((_, i) => keep[i]));
    return tableView(out[0] ?? [], out.slice(1));
  }),
  C("csv-sample", "Random Sample of Rows", "Pick N random rows from a large CSV, for testing or surveys.", ["sample", "random rows", "subset"], (t, o) => {
    const { head, body } = table(t);
    const b = [...body];
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return tableView(head, b.slice(0, Number(o.n)));
  }, { options: [{ key: "n", label: "Rows", type: "number", min: 1, default: 3 }] }),
  C("json-to-table", "JSON to Table", "See a JSON array of objects as a table, and copy it as CSV.", ["json table", "json viewer", "view json array"], (t) => {
    let v = JSON.parse(t);
    if (!Array.isArray(v)) v = Array.isArray(Object.values(v)[0]) ? Object.values(v)[0] : [v];
    const head = [...new Set((v as object[]).flatMap((o) => Object.keys(o ?? {})))];
    return tableView(head, (v as Record<string, unknown>[]).map((o) => head.map((h) => (typeof o?.[h] === "object" ? JSON.stringify(o[h]) : String(o?.[h] ?? "")))));
  }, { sample: '[{"name":"Asha","cgpa":8.9},{"name":"Ravi","cgpa":7.6,"city":"Madurai"}]', placeholder: "Paste a JSON array…" }),
  C("json-flatten", "Flatten / Unflatten JSON", "Nested JSON ↔ dotted keys like address.city, handy for spreadsheets.", ["flatten json", "unflatten", "dot notation", "nested json"], (t, o) => {
    const v = JSON.parse(t);
    if (o.mode === "unflatten") {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) {
        const parts = k.split(".");
        let cur = out;
        parts.slice(0, -1).forEach((p, i) => (cur = (cur[p] ??= /^\d+$/.test(parts[i + 1]) ? [] : {}) as Record<string, unknown>));
        cur[parts.at(-1)!] = x;
      }
      return JSON.stringify(out, null, 2);
    }
    const out: Record<string, unknown> = {};
    const walk = (x: unknown, p: string) => (x && typeof x === "object" && Object.keys(x).length ? Object.entries(x).forEach(([k, y]) => walk(y, p ? `${p}.${k}` : k)) : (out[p] = x));
    walk(v, "");
    return JSON.stringify(out, null, 2);
  }, { options: [sel("mode", "Mode", "flatten", [["flatten", "Flatten"], ["unflatten", "Unflatten"]])], sample: '{"name":"Asha","address":{"city":"Chennai","pin":"600001"},"skills":["py","sql"]}', placeholder: "Paste JSON…", format: "json" }),
  C("jsonl-json", "JSON Lines ↔ JSON Array", "Convert .jsonl / NDJSON logs into a JSON array, or back.", ["jsonl", "ndjson", "json lines", "log files"], (t) => {
    const s = t.trim();
    if (s.startsWith("[")) return (JSON.parse(s) as unknown[]).map((x) => JSON.stringify(x)).join("\n");
    return JSON.stringify(s.split("\n").filter((l) => l.trim()).map((l, i) => {
      try {
        return JSON.parse(l);
      } catch {
        throw new Error(`Line ${i + 1} isn't valid JSON.`);
      }
    }), null, 2);
  }, { sample: '{"user":"asha","event":"login"}\n{"user":"ravi","event":"logout"}', placeholder: "Paste JSON Lines or an array…", format: "code" }),
  C("sql-insert-to-csv", "SQL INSERTs to CSV", "Extract the rows from INSERT INTO statements into a CSV table.", ["sql to csv", "insert to csv", "mysql dump to csv"], (t) => {
    const m = t.match(/INSERT\s+INTO\s+[`"]?\w+[`"]?\s*(?:\(([^)]*)\))?\s*VALUES\s*([\s\S]*?);/i);
    if (!m) throw new Error("No INSERT INTO … VALUES statement found.");
    const head = m[1] ? m[1].split(",").map((c) => c.trim().replace(/[`"]/g, "")) : [];
    const rows: string[][] = [];
    for (const tup of m[2].matchAll(/\(((?:'(?:[^']|'')*'|[^)])*)\)/g)) rows.push([...tup[1].matchAll(/'((?:[^']|'')*)'|([^,\s][^,]*)/g)].map((x) => (x[1] !== undefined ? x[1].replace(/''/g, "'") : x[2].trim() === "NULL" ? "" : x[2].trim())));
    const h = head.length ? head : rows[0].map((_, i) => `col${i + 1}`);
    return tableView(h, rows);
  }, { sample: "INSERT INTO students (name, cgpa) VALUES ('Asha', 8.9), ('Ravi', 7.6), ('D''Souza', 9.1);", placeholder: "Paste SQL…" }),
  textTool({ id: "mock-data-csv", name: "Fake Data Generator (CSV)", category: "data", blurb: "Indian names, emails, phones, cities, students or orders as CSV for practice.", keywords: ["fake data", "dummy data", "test data", "sample csv", "mock data"], fn: (_t, o) => {
    const rows = mockRows(String(o.kind), Number(o.n));
    const head = Object.keys(rows[0]);
    return tableView(head, rows.map((r) => head.map((h) => r[h] as string)));
  }, options: [sel("kind", "Data", "students", ["users", "students", "products", "orders"]), { key: "n", label: "Rows", type: "number", min: 1, max: 1000, default: 25 }] }),
  textStats({ id: "statistics-calculator", name: "Statistics Calculator", category: "data", blurb: "Mean, median, mode, standard deviation, quartiles and more for a list of numbers.", keywords: ["mean", "median", "mode", "standard deviation", "variance", "quartile", "statistics", "average"], sample: "12, 15, 15, 18, 20, 22, 25, 30", fn: (t) => {
    const n = numbers(t);
    if (n.length < 1) throw new Error("Enter some numbers.");
    const d = describe(n);
    return [
      { label: "Count", value: String(d.N) }, { label: "Sum", value: nf(d.sum, 4) }, { label: "Mean", value: nf(d.mean, 4) }, { label: "Median", value: nf(d.median, 4) },
      { label: "Mode", value: d.modes.length ? d.modes.join(", ") : "none" }, { label: "Min / Max", value: `${d.min} / ${d.max}` }, { label: "Range", value: nf(d.range, 4) },
      { label: "Q1 / Q3", value: `${nf(d.q1, 4)} / ${nf(d.q3, 4)}` }, { label: "IQR", value: nf(d.q3 - d.q1, 4) }, { label: "Std dev (sample)", value: nf(d.sdS, 4) }, { label: "Std dev (population)", value: nf(d.sdP, 4) }, { label: "Variance (sample)", value: nf(d.varS, 4) },
    ];
  } }),
  textStats({ id: "correlation-calculator", name: "Correlation & Regression", category: "data", blurb: "Pearson r, R² and the best-fit line y = mx + c from two columns of numbers.", keywords: ["correlation", "pearson", "regression", "line of best fit", "r squared", "linear regression"], sample: "x,y\n1,2\n2,4.1\n3,5.9\n4,8.2\n5,9.9", fn: (t) => {
    const rows = parseCsv(t.trim()).filter((r) => r.length >= 2 && !isNaN(Number(r[0])) && !isNaN(Number(r[1])) && r[0] !== "");
    if (rows.length < 3) throw new Error("Need at least 3 rows of x,y numbers.");
    const x = rows.map((r) => +r[0]), y = rows.map((r) => +r[1]), n = x.length;
    const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) (sxy += (x[i] - mx) * (y[i] - my)), (sxx += (x[i] - mx) ** 2), (syy += (y[i] - my) ** 2);
    const r = sxy / Math.sqrt(sxx * syy), m = sxy / sxx, c = my - m * mx;
    const strength = Math.abs(r) > 0.8 ? "very strong" : Math.abs(r) > 0.6 ? "strong" : Math.abs(r) > 0.4 ? "moderate" : Math.abs(r) > 0.2 ? "weak" : "none";
    return [{ label: "Pearson r", value: nf(r, 4) }, { label: "R²", value: nf(r * r, 4) }, { label: "Relationship", value: `${strength}${Math.abs(r) > 0.2 ? (r > 0 ? ", positive" : ", negative") : ""}` }, { label: "Best-fit line", value: `y = ${nf(m, 4)}x ${c >= 0 ? "+" : "−"} ${nf(Math.abs(c), 4)}` }, { label: "Points", value: String(n) }];
  } }),
  {
    id: "excel-to-csv",
    name: "Excel to CSV",
    category: "data",
    blurb: "Convert .xlsx sheets to CSV, one file per sheet. No Excel needed.",
    keywords: ["xlsx to csv", "excel csv", "convert excel", "spreadsheet"],
    input: { kind: "files", accept: ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", label: "Excel (.xlsx)" },
    output: "text",
    async run(items) {
      const [f] = needFiles(items, "an .xlsx file");
      const sheets = await readXlsx(f.blob);
      if (!sheets.length) throw new Error("No sheets found.");
      const first = sheets[0];
      return [tableView(first.rows[0] ?? [], first.rows.slice(1)), ...sheets.map((s) => file(new Blob([toCsv(s.rows)], { type: "text/csv" }), `${baseName(f.name)}-${s.name}.csv`))];
    },
  },
  {
    id: "excel-to-json",
    name: "Excel to JSON",
    category: "data",
    blurb: "Every sheet of an .xlsx as an array of row objects keyed by the header.",
    keywords: ["xlsx to json", "excel json", "spreadsheet to json"],
    input: { kind: "files", accept: ".xlsx", label: "Excel (.xlsx)" },
    output: "text",
    async run(items) {
      const [f] = needFiles(items, "an .xlsx file");
      const sheets = await readXlsx(f.blob);
      const obj = Object.fromEntries(sheets.map((s) => [s.name, s.rows.slice(1).map((r) => Object.fromEntries((s.rows[0] ?? []).map((h, i) => [h || `col${i + 1}`, /^-?\d+(\.\d+)?$/.test(r[i]) ? Number(r[i]) : r[i]])))]));
      return [text(JSON.stringify(sheets.length === 1 ? Object.values(obj)[0] : obj, null, 2), { format: "json" })];
    },
  },
  {
    id: "csv-to-excel",
    name: "CSV to Excel",
    category: "data",
    blurb: "Make a real .xlsx with a bold, frozen header row and sized columns.",
    keywords: ["csv to xlsx", "csv excel", "make excel", "spreadsheet"],
    input: { kind: "text", placeholder: "Paste CSV (or drop a .csv file)…", sample: SAMPLE },
    output: "files",
    async run(items) {
      const t = items.map((i) => (i.kind === "text" ? i.text : "")).join("\n");
      return [file(writeXlsx([{ name: "Sheet1", rows: parseCsv(t.trim()) }]), "data.xlsx")];
    },
  },
  {
    id: "json-to-excel",
    name: "JSON to Excel",
    category: "data",
    blurb: "A JSON array of objects to a formatted .xlsx spreadsheet.",
    keywords: ["json to xlsx", "json excel", "export excel"],
    input: { kind: "text", placeholder: "Paste a JSON array…", sample: '[{"name":"Asha","cgpa":8.9},{"name":"Ravi","cgpa":7.6}]' },
    output: "files",
    async run(items) {
      const v = JSON.parse(items.map((i) => (i.kind === "text" ? i.text : "")).join(""));
      const arr: Record<string, unknown>[] = Array.isArray(v) ? v : [v];
      const head = [...new Set(arr.flatMap((o) => Object.keys(o ?? {})))];
      return [file(writeXlsx([{ name: "Sheet1", rows: [head, ...arr.map((o) => head.map((h) => (typeof o[h] === "object" ? JSON.stringify(o[h]) : o[h])))] }]), "data.xlsx")];
    },
  },
  {
    id: "merge-csv",
    name: "Merge CSV Files",
    category: "data",
    blurb: "Stack several CSV files with the same columns into one.",
    keywords: ["merge csv", "combine csv", "append csv", "join files"],
    input: { kind: "files", accept: ".csv,text/csv", multiple: true, label: "CSV files" },
    output: "text",
    async run(items) {
      const fs = needFiles(items, "two or more CSV files");
      const tables = await Promise.all(fs.map(async (f) => parseCsv((await f.blob.text()).trim())));
      const head = [...new Set(tables.flatMap((t) => t[0] ?? []))];
      const body = tables.flatMap((t) => t.slice(1).map((r) => head.map((h) => r[(t[0] ?? []).indexOf(h)] ?? "")));
      return [tableView(head, body)];
    },
  },
  {
    id: "split-csv",
    name: "Split CSV File",
    category: "data",
    blurb: "Break a big CSV into smaller files of N rows each (header kept), zipped.",
    keywords: ["split csv", "chunk csv", "large csv", "divide file"],
    input: { kind: "text", placeholder: "Paste CSV (or drop a .csv file)…", sample: SAMPLE },
    output: "files",
    options: [{ key: "n", label: "Rows per file", type: "number", min: 1, default: 1000 }],
    async run(items, o) {
      const rows = parseCsv(items.map((i) => (i.kind === "text" ? i.text : "")).join("\n").trim());
      const n = Math.max(1, Number(o.n)), z: Record<string, Uint8Array> = {};
      for (let i = 1, k = 1; i < rows.length; i += n, k++) z[`part-${String(k).padStart(3, "0")}.csv`] = strToU8(toCsv([rows[0], ...rows.slice(i, i + n)]));
      return [file(new Blob([zipSync(z) as BlobPart], { type: "application/zip" }), "csv-parts.zip")];
    },
  },
  {
    id: "vcf-to-csv",
    name: "Contacts (VCF) to CSV / Excel",
    category: "data",
    blurb: "Export phone contacts (.vcf) to a spreadsheet you can edit.",
    keywords: ["vcf", "vcard", "contacts to excel", "phone contacts", "export contacts"],
    input: { kind: "files", accept: ".vcf,text/vcard,text/x-vcard", label: "Contacts .vcf" },
    output: "text",
    async run(items) {
      const [f] = needFiles(items, "a .vcf file");
      const cs = parseVcf(await f.blob.text());
      if (!cs.length) throw new Error("No contacts found in that file.");
      const head = ["name", "phone", "email", "org", "title", "address", "note"];
      const rows = cs.map((c) => head.map((h) => c[h as keyof typeof c]));
      return [tableView(head, rows), file(writeXlsx([{ name: "Contacts", rows: [head, ...rows] }]), `${baseName(f.name)}.xlsx`)];
    },
  },
  C("csv-to-vcf", "CSV / Excel to Contacts (VCF)", "Turn a name, phone, email list into a .vcf you can import on any phone.", ["csv to vcf", "import contacts", "bulk contacts", "vcard"], (t, o) => {
    const { head, body } = table(t);
    const f = (re: RegExp) => head.findIndex((h) => re.test(h));
    const ni = f(/name/i), pi = f(/phone|mobile|tel|number/i), ei = f(/mail/i), oi = f(/org|company/i);
    if (ni < 0) throw new Error("Need a column called name.");
    const vcf = body.map((r) => ["BEGIN:VCARD", "VERSION:3.0", `FN:${r[ni]}`, `N:${r[ni].split(" ").slice(1).join(" ")};${r[ni].split(" ")[0]};;;`, pi >= 0 && r[pi] ? `TEL;TYPE=CELL:${String(o.cc) && !/^\+/.test(r[pi]) && r[pi].replace(/\D/g, "").length === 10 ? `${o.cc}${r[pi].replace(/\D/g, "")}` : r[pi]}` : "", ei >= 0 && r[ei] ? `EMAIL:${r[ei]}` : "", oi >= 0 && r[oi] ? `ORG:${r[oi]}` : "", "END:VCARD"].filter(Boolean).join("\r\n")).join("\r\n");
    return text(vcf, { name: "contacts.vcf" });
  }, { options: [txt("cc", "Add country code to 10-digit numbers", "+91")], sample: "name,phone,email\nAsha Iyer,9876543210,asha@example.com\nRavi Kumar,+91 91234 56789," }),
];

// csv-to-vcf: deliver a real .vcf file as well as the text
{
  const t = DATA_GEN_TOOLS.find((x) => x.id === "csv-to-vcf")!;
  const run = t.run!;
  t.output = "files";
  t.run = async (items, o, ctx) => {
    const [r] = await run(items, o, ctx);
    const body = r.kind === "text" ? r.text : "";
    return [file(new Blob([body], { type: "text/vcard" }), "contacts.vcf")];
  };
}

export { statsItem };
