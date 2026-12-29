// Text-to-SQL, fully on-device.
// 1) Loads MySQL dumps / CSV / SQLite files into an in-browser SQLite database (sql.js).
// 2) Turns an English question into SQL with a schema-aware rule engine (instant, no download).

import { parseCsv } from "@/tools/basic";
import { fromHeader } from "./table";

type SqlJs = { Database: new (data?: Uint8Array) => Db };
export type Db = {
  exec: (sql: string) => { columns: string[]; values: (string | number | null | Uint8Array)[][] }[];
  run: (sql: string, params?: unknown[]) => void;
  prepare: (sql: string) => { run: (p: unknown[]) => void; free: () => void };
  close: () => void;
};

let sqlPromise: Promise<SqlJs> | null = null;
export function loadSqlJs(): Promise<SqlJs> {
  sqlPromise ??= new Promise((resolve, reject) => {
    const w = window as unknown as { initSqlJs?: (o: object) => Promise<SqlJs> };
    const go = () => w.initSqlJs!({ locateFile: (f: string) => `/vendor/sql/${f}` }).then(resolve, reject);
    if (w.initSqlJs) return go();
    const s = document.createElement("script");
    s.src = "/vendor/sql/sql-wasm.js";
    s.onload = go;
    s.onerror = () => reject(new Error("Couldn't load the SQL engine."));
    document.head.appendChild(s);
  });
  return sqlPromise;
}

/* ---------- MySQL → SQLite ---------- */

export function mysqlToSqlite(dump: string): string {
  let s = dump.replace(/\r\n/g, "\n");
  s = s.replace(/\/\*![\s\S]*?\*\/;?/g, ""); // version comments
  s = s.replace(/^\s*(--|#).*$/gm, "");
  s = s.replace(/^\s*(LOCK|UNLOCK) TABLES.*$/gim, "");
  s = s.replace(/^\s*(SET|USE|START TRANSACTION|COMMIT|DROP DATABASE|CREATE DATABASE|DELIMITER)\b.*$/gim, "");
  // Table options after the closing parenthesis.
  s = s.replace(/\)\s*(ENGINE|DEFAULT CHARSET|CHARSET|AUTO_INCREMENT|COLLATE|ROW_FORMAT|COMMENT)[^;]*;/gi, ");");
  s = s.replace(/\s+(UNSIGNED|ZEROFILL)\b/gi, "");
  s = s.replace(/\bAUTO_INCREMENT\b/gi, "");
  s = s.replace(/\s+CHARACTER SET \w+/gi, "").replace(/\s+COLLATE\s+\w+/gi, "");
  s = s.replace(/\s+COMMENT\s+'(?:[^'\\]|\\.)*'/gi, "");
  s = s.replace(/\s+ON UPDATE CURRENT_TIMESTAMP(\(\))?/gi, "");
  s = s.replace(/\benum\s*\([^)]*\)/gi, "TEXT").replace(/\bset\s*\(('[^']*',?\s*)+\)/gi, "TEXT");
  s = s.replace(/\b(tiny|medium|long)?(text|blob)\b/gi, "TEXT");
  s = s.replace(/\b(tinyint|smallint|mediumint|bigint|int)\s*\(\d+\)/gi, "INTEGER");
  // Index lines inside CREATE TABLE (SQLite doesn't support inline KEY definitions).
  s = s.replace(/,\s*\n\s*(UNIQUE |FULLTEXT |SPATIAL )?(KEY|INDEX)\s+`?\w+`?\s*\([^)]*\)(\s*USING \w+)?/gi, "");
  s = s.replace(/,\s*\n\s*CONSTRAINT\s+`?\w+`?\s+FOREIGN KEY[^\n]*/gi, "");
  s = s.replace(/,\s*\n\s*FOREIGN KEY[^\n]*/gi, "");
  // String escapes: MySQL uses \' and \\, SQLite uses ''.
  s = s.replace(/\\'/g, "''").replace(/\\"/g, '"').replace(/\\\\/g, "\\").replace(/\\n/g, "\n").replace(/\\r/g, "").replace(/\\0/g, "");
  s = s.replace(/INSERT\s+IGNORE/gi, "INSERT OR IGNORE");
  return s;
}

// Letters of every script are kept, so Hindi and Tamil headings stay readable.
const ident = (s: string, lead: string) => s.trim().replace(/[^\p{L}\p{M}\p{N}_]+/gu, "_").replace(/^(\d)/, `${lead}$1`).toLowerCase();
/** 0098765 and very long ids are names, not amounts. */
const amount = (s: string) => !isNaN(+s) && !/^\s*[-+]?0\d/.test(s) && s.replace(/\D/g, "").length < 16;
export function csvToTable(db: Db, name: string, text: string) {
  return rowsToTable(db, name, parseCsv(text));
}
export function rowsToTable(db: Db, name: string, all: string[][]) {
  // Excel's own error marks (#DIV/0!, #N/A) are empty here, so they don't turn a column of numbers into words.
  const rows = fromHeader(all).map((r) => r.map((c) => (/^#(DIV\/0!|N\/A|REF!|VALUE!|NAME\?|NUM!|NULL!)$/.test(c ?? "") ? "" : c)));
  if (rows.length < 2) throw new Error(`${name}: needs a header row and data.`);
  const table = ident(name.replace(/\.[^.]+$/, ""), "t_") || "data";
  const seen = new Set<string>();
  const head = rows[0].map((h, i) => {
    const base = ident(h, "c_") || `col${i + 1}`;
    let n = base;
    for (let k = 2; seen.has(n); k++) n = `${base}_${k}`;
    seen.add(n);
    return n;
  });
  const body = rows.slice(1);
  const types = head.map((_, i) => (body.every((r) => r[i] === undefined || r[i] === "" || amount(r[i])) ? "REAL" : "TEXT"));
  db.run(`DROP TABLE IF EXISTS "${table}"`);
  db.run(`CREATE TABLE "${table}" (${head.map((h, i) => `"${h}" ${types[i]}`).join(", ")})`);
  const st = db.prepare(`INSERT INTO "${table}" VALUES (${head.map(() => "?").join(",")})`);
  db.run("BEGIN");
  for (const r of body) st.run(head.map((_, i) => (r[i] === undefined || r[i] === "" ? null : types[i] === "REAL" ? +r[i] : r[i])));
  db.run("COMMIT");
  st.free();
  return table;
}

/* ---------- Schema ---------- */

export type Col = { name: string; type: "num" | "text" | "date"; values?: string[] };
export type Table = { name: string; cols: Col[]; rows: number };

export function readSchema(db: Db): Table[] {
  const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")[0]?.values.map((v) => String(v[0])) ?? [];
  return tables.map((t) => {
    const info = db.exec(`PRAGMA table_info("${t}")`)[0]?.values ?? [];
    const rows = Number(db.exec(`SELECT COUNT(*) FROM "${t}"`)[0]?.values[0][0] ?? 0);
    const cols: Col[] = info.map((r) => {
      const name = String(r[1]);
      const decl = String(r[2]).toUpperCase();
      let type: Col["type"] = /INT|REAL|DEC|NUM|FLOAT|DOUBLE/.test(decl) ? "num" : /DATE|TIME|YEAR/.test(decl) ? "date" : "text";
      if (type === "text") {
        const sample = db.exec(`SELECT "${name}" FROM "${t}" WHERE "${name}" IS NOT NULL LIMIT 50`)[0]?.values.map((v) => v[0]) ?? [];
        if (sample.length && sample.every((v) => typeof v === "number")) type = "num";
        else if (sample.length && sample.every((v) => /^\d{4}-\d{2}-\d{2}/.test(String(v)))) type = "date";
      }
      const col: Col = { name, type };
      if (type === "text") {
        const d = db.exec(`SELECT DISTINCT "${name}" FROM "${t}" WHERE "${name}" IS NOT NULL LIMIT 300`)[0]?.values.map((v) => String(v[0])) ?? [];
        if (d.length < 300) col.values = d;
      }
      return col;
    });
    return { name: t, cols, rows };
  });
}

/* ---------- English → SQL ---------- */

const sing = (w: string) => w.replace(/ies$/, "y").replace(/(ss|sh|ch|x)es$/, "$1").replace(/s$/, "");
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9_\s.]/g, " ").split(/\s+/).filter(Boolean);
const q = (id: string) => `"${id}"`;
const esc = (v: string) => `'${v.replace(/'/g, "''")}'`;

const SYN: Record<string, string[]> = {
  marks: ["score", "scores", "mark", "grade", "grades", "result", "results"],
  salary: ["pay", "income", "ctc", "package", "wage"],
  package_lpa: ["package", "salary", "ctc", "lpa", "offer"],
  name: ["who", "names", "person"],
  city: ["town", "place", "location", "from"],
  department: ["dept", "branch", "stream"],
  amount: ["price", "cost", "value", "spent", "spend", "revenue", "sales"],
  qty: ["quantity", "units"],
  created_at: ["date", "when", "time"],
};

function colMentioned(col: string, text: string, ws: string[]) {
  const parts = col.toLowerCase().split("_").filter((p) => p.length > 1 && p !== "id");
  if (!parts.length) return 0;
  let sc = 0;
  if (text.includes(col.toLowerCase().replace(/_/g, " "))) sc += 3;
  for (const p of parts) if (ws.some((w) => w === p || sing(w) === sing(p))) sc += 1.5;
  for (const syn of SYN[col.toLowerCase()] ?? []) if (ws.includes(syn)) sc += 1.2;
  return sc;
}

export type Plan = { sql: string; explain: string[] };

export function englishToSql(question: string, schema: Table[]): Plan {
  const text = ` ${question.toLowerCase()} `;
  const ws = words(question);
  const explain: string[] = [];
  if (!schema.length) throw new Error("Load a database first.");

  // 1. Pick the main table.
  const tScore = schema.map((t) => {
    let s = 0;
    const n = t.name.toLowerCase();
    if (ws.some((w) => w === n || sing(w) === sing(n) || w === sing(n))) s += 5;
    for (const c of t.cols) s += colMentioned(c.name, text, ws) * 0.6;
    for (const c of t.cols) for (const v of c.values ?? []) if (v.length > 2 && text.includes(` ${v.toLowerCase()} `)) s += 1;
    return { t, s };
  });
  tScore.sort((a, b) => b.s - a.s);
  const main = tScore[0].t;
  explain.push(`Main table: ${main.name}`);

  // 2. Columns, possibly from a related table (join).
  type Ref = { table: Table; col: Col; score: number };
  const refs: Ref[] = [];
  for (const t of schema) for (const c of t.cols) {
    const s = colMentioned(c.name, text, ws);
    if (s > 0) refs.push({ table: t, col: c, score: s + (t === main ? 0.5 : 0) });
  }
  refs.sort((a, b) => b.score - a.score);

  const joins: Table[] = [];
  const fk = (a: Table, b: Table) => {
    const bs = sing(b.name.toLowerCase());
    const as = sing(a.name.toLowerCase());
    const ac = a.cols.find((c) => c.name.toLowerCase() === `${bs}_id` || c.name.toLowerCase() === `${b.name.toLowerCase()}_id`);
    if (ac) return `${q(a.name)}.${q(ac.name)} = ${q(b.name)}.${q(b.cols.find((c) => c.name.toLowerCase() === "id")?.name ?? "id")}`;
    const bc = b.cols.find((c) => c.name.toLowerCase() === `${as}_id` || c.name.toLowerCase() === `${a.name.toLowerCase()}_id`);
    if (bc) return `${q(b.name)}.${q(bc.name)} = ${q(a.name)}.${q(a.cols.find((c) => c.name.toLowerCase() === "id")?.name ?? "id")}`;
    return null;
  };
  const joinOn: string[] = [];
  const useTable = (t: Table) => {
    if (t === main || joins.includes(t)) return true;
    const on = fk(main, t) ?? fk(t, main);
    if (on) {
      joins.push(t);
      joinOn.push(on);
      return true;
    }
    // One hop through a link table (e.g. students ← marks → courses).
    for (const mid of schema) {
      if (mid === main || mid === t) continue;
      const a = fk(mid, main) ?? fk(main, mid);
      const b = fk(mid, t) ?? fk(t, mid);
      if (a && b) {
        if (!joins.includes(mid)) joins.push(mid), joinOn.push(a);
        joins.push(t);
        joinOn.push(b);
        return true;
      }
    }
    return false;
  };
  const multi = () => joins.length > 0;
  const ref = (r: { table: Table; col: Col }) => (multi() ? `${q(r.table.name)}.${q(r.col.name)}` : q(r.col.name));

  // 3. Filters from values that appear in the question.
  const where: string[] = [];
  const whereRefs: { table: Table; col: Col; v: string }[] = [];
  for (const t of schema)
    for (const c of t.cols)
      for (const v of c.values ?? []) {
        const lv = v.toLowerCase();
        if (lv.length < 2 || /^\d+$/.test(lv)) continue;
        if (text.includes(` ${lv} `) || text.includes(` ${lv}?`) || text.includes(` ${lv},`) || text.includes(` ${lv}.`)) {
          whereRefs.push({ table: t, col: c, v });
        }
      }
  // Prefer the main table for a matched value.
  const filters = whereRefs
    .filter((w, i, arr) => !(w.table !== main && arr.some((x) => x.v === w.v && x.table === main)))
    .filter((w, i, arr) => arr.findIndex((x) => x.v.toLowerCase() === w.v.toLowerCase()) === i);
  filters.forEach((w) => useTable(w.table));

  // 4. Aggregation and metric.
  const has = (...k: string[]) => k.some((x) => new RegExp(`\\b${x}\\b`).test(text));
  const numRefs = refs.filter((r) => r.col.type === "num" && !/(^id$|_id$)/i.test(r.col.name));
  let agg: "COUNT" | "AVG" | "SUM" | "MAX" | "MIN" | null = null;
  if (has("how many", "number of", "count", "total number")) agg = "COUNT";
  else if (has("average", "avg", "mean")) agg = "AVG";
  else if (has("total", "sum", "overall")) agg = "SUM";
  else if (has("highest", "maximum", "max", "best", "most", "largest", "top")) agg = "MAX";
  else if (has("lowest", "minimum", "min", "least", "worst", "smallest", "bottom")) agg = "MIN";
  let metric = numRefs[0];
  if (!metric && agg && agg !== "COUNT") {
    const anyNum = [main, ...schema].flatMap((t) => t.cols.filter((c) => c.type === "num" && !/(^id$|_id$|year)/i.test(c.name)).map((c) => ({ table: t, col: c, score: 0 })))[0];
    metric = anyNum;
  }
  if (metric) useTable(metric.table);

  // 5. Grouping: "by X", "per X", "each X", "wise".
  let group: Ref | undefined;
  const gm = text.match(/\b(?:by|per|each|every|for each|across)\s+([a-z_ ]+?)(?:\s|$|\?)/) ?? text.match(/\b([a-z_]+)[- ]wise\b/);
  if (gm) {
    const gw = gm[1].trim().split(" ")[0];
    group = refs.find((r) => r.col.type !== "num" && colMentioned(r.col.name, ` ${gw} `, [gw]) > 0) ?? refs.find((r) => colMentioned(r.col.name, ` ${gw} `, [gw]) > 0 && r !== metric);
    if (group && /_id$/i.test(group.col.name)) group = undefined;
    if (!group) {
      // Group by a table's name column, e.g. "by course" → courses.title
      const t = schema.find((x) => sing(x.name.toLowerCase()) === sing(gw));
      const c = t?.cols.find((c) => /^(name|title|label)$/i.test(c.name)) ?? t?.cols.find((c) => c.type === "text");
      if (t && c) group = { table: t, col: c, score: 1 };
    }
    if (group) useTable(group.table);
  }

  // 6. Numeric comparisons.
  const cmp = [...text.matchAll(/\b(above|over|more than|greater than|at least|below|under|less than|at most|>=|<=|>|<|=)\s*(\d+(?:\.\d+)?)/g)];
  for (const m of cmp) {
    const op = { above: ">", over: ">", "more than": ">", "greater than": ">", "at least": ">=", below: "<", under: "<", "less than": "<", "at most": "<=", ">=": ">=", "<=": "<=", ">": ">", "<": "<", "=": "=" }[m[1]]!;
    const before = text.slice(0, m.index);
    const near = numRefs.map((r) => ({ r, i: Math.max(...r.col.name.toLowerCase().split("_").map((p) => before.lastIndexOf(p))) })).filter((x) => x.i >= 0).sort((a, b) => b.i - a.i)[0]?.r ?? metric;
    if (near) {
      useTable(near.table);
      where.push(`${ref(near)} ${op} ${m[2]}`);
    }
  }
  // Year filters on date columns.
  const year = text.match(/\b(?:in|during|for|of)\s+(19|20)(\d{2})\b/);
  if (year) {
    const dc = [main, ...joins].flatMap((t) => t.cols.filter((c) => c.type === "date" || /year/i.test(c.name)).map((c) => ({ table: t, col: c })))[0];
    if (dc) where.push(dc.col.type === "date" ? `strftime('%Y', ${ref(dc)}) = '${year[1]}${year[2]}'` : `${ref(dc)} = ${year[1]}${year[2]}`);
  }
  filters.forEach((w) => where.push(`${ref(w)} = ${esc(w.v)}`));

  // 7. Limit / order.
  const lim = text.match(/\b(?:top|first|bottom|last|best|worst)\s+(\d+)\b/) ?? text.match(/\b(\d+)\s+(?:highest|lowest|best|worst|top)\b/);
  const n = lim ? +lim[1] : null;
  const desc = !has("lowest", "least", "bottom", "worst", "minimum", "smallest", "ascending");

  // 8. Build SELECT.
  const from = `${q(main.name)}${joins.map((t, i) => ` JOIN ${q(t.name)} ON ${joinOn[i]}`).join("")}`;
  const label = (main.cols.find((c) => /^(name|title|label|full_name)$/i.test(c.name)) ?? main.cols.find((c) => c.type === "text"));
  const labelRef = label ? ref({ table: main, col: label }) : null;
  let sql: string;
  const W = where.length ? `\nWHERE ${where.join("\n  AND ")}` : "";
  if (group) {
    const g = ref(group);
    const val = agg === "COUNT" || !metric ? "COUNT(*)" : `ROUND(${agg ?? "AVG"}(${ref(metric)}), 2)`;
    const alias = agg === "COUNT" || !metric ? "count" : `${(agg ?? "AVG").toLowerCase()}_${metric.col.name}`;
    sql = `SELECT ${g} AS ${q(group.col.name)}, ${val} AS ${q(alias)}\nFROM ${from}${W}\nGROUP BY ${g}\nORDER BY ${q(alias)} ${desc ? "DESC" : "ASC"}${n ? `\nLIMIT ${n}` : ""};`;
    explain.push(`Grouped by ${group.col.name}`, `${agg ?? (metric ? "AVG" : "COUNT")} of ${metric?.col.name ?? "rows"}`);
  } else if (agg === "COUNT") {
    sql = `SELECT COUNT(*) AS ${q("count")}\nFROM ${from}${W};`;
    explain.push("Counting rows");
  } else if ((agg === "MAX" || agg === "MIN") && metric && (n || has("who", "which", "list", "show", "name"))) {
    const cols = [labelRef, ref(metric)].filter(Boolean).join(", ");
    sql = `SELECT ${cols}\nFROM ${from}${W}\nORDER BY ${ref(metric)} ${agg === "MAX" ? "DESC" : "ASC"}\nLIMIT ${n ?? 1};`;
    explain.push(`${agg === "MAX" ? "Highest" : "Lowest"} ${metric.col.name}`);
  } else if (agg && metric) {
    sql = `SELECT ROUND(${agg}(${ref(metric)}), 2) AS ${q(`${agg.toLowerCase()}_${metric.col.name}`)}\nFROM ${from}${W};`;
    explain.push(`${agg} of ${metric.col.name}`);
  } else {
    const picked = refs.filter((r) => (r.table === main || joins.includes(r.table)) && !/(^id$|_id$)/i.test(r.col.name)).slice(0, 5);
    const cols = picked.length ? [...new Set([labelRef, ...picked.map(ref)].filter(Boolean))].join(", ") : multi() ? `${q(main.name)}.*` : "*";
    sql = `SELECT ${cols}\nFROM ${from}${W}${metric && n ? `\nORDER BY ${ref(metric)} ${desc ? "DESC" : "ASC"}` : ""}\nLIMIT ${n ?? 100};`;
    explain.push("Listing matching rows");
  }
  if (joins.length) explain.push(`Joined ${joins.map((t) => t.name).join(", ")}`);
  if (where.length) explain.push(`Filters: ${where.length}`);
  return { sql, explain };
}

export function suggestQuestions(schema: Table[]): string[] {
  const out: string[] = [];
  for (const t of schema.slice(0, 4)) {
    const num = t.cols.find((c) => c.type === "num" && !/(^id$|_id$)/i.test(c.name));
    const cat = t.cols.find((c) => c.type === "text" && c.values && c.values.length > 1 && c.values.length < 25);
    out.push(`How many ${t.name} are there?`);
    if (num && cat) out.push(`Average ${num.name.replace(/_/g, " ")} by ${cat.name.replace(/_/g, " ")}`);
    if (num) out.push(`Top 5 ${t.name} by highest ${num.name.replace(/_/g, " ")}`);
    if (cat?.values?.[0]) out.push(`Show ${t.name} in ${cat.values[0]}`);
  }
  return [...new Set(out)].slice(0, 6);
}

/* ---------- Sample database ---------- */

export function sampleSql(): string {
  let seed = 7;
  const r = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const first = ["Aarav", "Diya", "Kabir", "Ananya", "Rohan", "Meera", "Arjun", "Sara", "Vihaan", "Ishita", "Zaid", "Fatima", "Karthik", "Nila", "Aditya", "Priya", "Rahul", "Sneha", "Imran", "Lakshmi"];
  const last = ["Sharma", "Iyer", "Khan", "Reddy", "Nair", "Patel", "Das", "Menon", "Singh", "Rao"];
  const depts = ["AI & DS", "CSE", "ECE", "Mechanical", "Civil"];
  const cities = ["Chennai", "Coimbatore", "Madurai", "Bengaluru", "Hyderabad", "Trichy"];
  const lines = [
    "CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT, department TEXT, year INTEGER, city TEXT, cgpa REAL);",
    "CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT, department TEXT, credits INTEGER);",
    "CREATE TABLE marks (id INTEGER PRIMARY KEY, student_id INTEGER, course_id INTEGER, marks INTEGER, semester INTEGER);",
    "CREATE TABLE placements (id INTEGER PRIMARY KEY, student_id INTEGER, company TEXT, package_lpa REAL, placed_on DATE);",
  ];
  const courses = [["Machine Learning", "AI & DS", 4], ["Data Structures", "CSE", 4], ["Database Systems", "CSE", 3], ["Deep Learning", "AI & DS", 3], ["Signals & Systems", "ECE", 4], ["Thermodynamics", "Mechanical", 4], ["Structural Analysis", "Civil", 3], ["Python Programming", "AI & DS", 3]] as const;
  courses.forEach((c, i) => lines.push(`INSERT INTO courses VALUES (${i + 1}, '${c[0]}', '${c[1]}', ${c[2]});`));
  let mid = 1,
    pid = 1;
  const companies = ["TCS", "Infosys", "Zoho", "Freshworks", "Google", "Microsoft", "Wipro", "Accenture"];
  for (let s = 1; s <= 80; s++) {
    const d = pick(depts);
    const cg = Math.round((6 + r() * 4) * 100) / 100;
    lines.push(`INSERT INTO students VALUES (${s}, '${pick(first)} ${pick(last)}', '${d}', ${1 + Math.floor(r() * 4)}, '${pick(cities)}', ${cg});`);
    for (const ci of [0, 1, 2, 3].map(() => Math.floor(r() * courses.length))) lines.push(`INSERT INTO marks VALUES (${mid++}, ${s}, ${ci + 1}, ${Math.round(40 + r() * 60)}, ${1 + Math.floor(r() * 8)});`);
    if (r() < 0.55) {
      const co = pick(companies);
      const pkg = Math.round(((co === "Google" || co === "Microsoft" ? 18 : co === "Zoho" || co === "Freshworks" ? 8 : 4) + r() * 6) * 10) / 10;
      lines.push(`INSERT INTO placements VALUES (${pid++}, ${s}, '${co}', ${pkg}, '202${3 + Math.floor(r() * 3)}-0${1 + Math.floor(r() * 9)}-1${Math.floor(r() * 9)}');`);
    }
  }
  return lines.join("\n");
}
