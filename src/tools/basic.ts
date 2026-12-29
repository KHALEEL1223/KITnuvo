import { baseName, canvasBlob, decodeAudio, encodeWav, file, formatBytes, makeCanvas, needFiles, needText, text, withExt } from "@/lib/helpers";
import { keywords, sentences, textRank } from "@/lib/nlp";
import type { Item, Tool } from "@/lib/types";

/* ================= Text ================= */

const wordCount: Tool = {
  id: "word-counter",
  name: "Word & Character Counter",
  category: "text",
  blurb: "Words, characters, sentences, reading and speaking time.",
  keywords: ["word count", "character count", "count words", "letters", "reading time", "essay length"],
  input: { kind: "text", placeholder: "Type or paste text…" },
  output: "text",
  async run(items) {
    const t = needText(items);
    const w = t.split(/\s+/).filter(Boolean).length;
    const kw = keywords(t, 5).map((k) => k.word);
    const stats = [
      { label: "Words", value: w.toLocaleString() },
      { label: "Characters", value: [...t].length.toLocaleString() },
      { label: "No spaces", value: [...t.replace(/\s/g, "")].length.toLocaleString() },
      { label: "Sentences", value: String(sentences(t).length) },
      { label: "Paragraphs", value: String(t.split(/\n\s*\n/).filter((p) => p.trim()).length) },
      { label: "Reading time", value: `${Math.max(1, Math.round(w / 230))} min` },
      { label: "Speaking time", value: `${Math.max(1, Math.round(w / 140))} min` },
      { label: "Top words", value: kw.join(", ") || "–" },
    ];
    return [text(stats.map((s) => `${s.label}: ${s.value}`).join("\n"), { view: { type: "stats", stats } })];
  },
};

const caseConvert: Tool = {
  id: "case-converter",
  name: "Case Converter",
  category: "text",
  blurb: "UPPER, lower, Title, Sentence, camelCase, snake_case and more.",
  keywords: ["uppercase", "lowercase", "title case", "sentence case", "camel case", "snake case", "kebab", "capitalize"],
  input: { kind: "text", placeholder: "Type or paste text…" },
  output: "text",
  options: [
    {
      key: "to",
      label: "Convert to",
      type: "select",
      default: "title",
      choices: ["upper", "lower", "title", "sentence", "camel", "pascal", "snake", "kebab", "alternating"].map((v) => ({ value: v, label: { upper: "UPPER CASE", lower: "lower case", title: "Title Case", sentence: "Sentence case", camel: "camelCase", pascal: "PascalCase", snake: "snake_case", kebab: "kebab-case", alternating: "aLtErNaTiNg" }[v]! })),
    },
  ],
  async run(items, o) {
    const t = needText(items);
    const parts = (s: string) => s.replace(/(\p{Ll}|\d)(\p{Lu})/gu, "$1 $2").replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, "$1 $2").toLowerCase().replace(/['’]/g, "").split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
    const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
    const map: Record<string, (s: string) => string> = {
      upper: (s) => s.toUpperCase(),
      lower: (s) => s.toLowerCase(),
      title: (s) => s.toLowerCase().replace(/(?<![\p{L}\p{M}\p{N}]|\p{L}['’])\p{L}/gu, (m) => m.toUpperCase()),
      sentence: (s) => s.toLowerCase().replace(/(^[^\p{L}\p{N}]*|[.!?]["”’)]?\s+["“‘(]?|\n\s*)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\bi\b(?!\.)/g, "I"),
      camel: (s) => parts(s).map((w, i) => (i ? cap(w) : w)).join(""),
      pascal: (s) => parts(s).map(cap).join(""),
      snake: (s) => parts(s).join("_"),
      kebab: (s) => parts(s).join("-"),
      alternating: (s) => [...s].map((c, i) => (i % 2 ? c.toUpperCase() : c.toLowerCase())).join(""),
    };
    const fn = map[String(o.to)];
    return [text(["camel", "pascal", "snake", "kebab"].includes(String(o.to)) ? t.split("\n").map(fn).join("\n") : fn(t))];
  },
};

const cleanLines: Tool = {
  id: "clean-lines",
  name: "Sort, Dedupe & Clean Lines",
  category: "text",
  blurb: "Remove duplicates and blank lines, trim spaces, sort A–Z.",
  keywords: ["remove duplicates", "dedupe", "sort lines", "unique", "blank lines", "trim", "clean list", "alphabetical"],
  input: { kind: "text", placeholder: "One item per line…" },
  output: "text",
  options: [
    { key: "dedupe", label: "Remove duplicates", type: "toggle", default: true },
    { key: "blank", label: "Remove blank lines", type: "toggle", default: true },
    { key: "trim", label: "Trim spaces", type: "toggle", default: true },
    { key: "sort", label: "Sort", type: "select", default: "none", choices: [{ value: "none", label: "Keep order" }, { value: "az", label: "A → Z" }, { value: "za", label: "Z → A" }, { value: "len", label: "By length" }, { value: "shuffle", label: "Shuffle" }] },
  ],
  async run(items, o) {
    let lines = needText(items).split(/\r?\n/);
    const before = lines.length;
    if (o.trim) lines = lines.map((l) => l.trim().replace(/\s+/g, " "));
    if (o.blank) lines = lines.filter((l) => l.trim());
    if (o.dedupe) {
      const seen = new Set<string>();
      lines = lines.filter((l) => (seen.has(l.toLowerCase()) ? false : (seen.add(l.toLowerCase()), true)));
    }
    if (o.sort === "az") lines.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (o.sort === "za") lines.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    if (o.sort === "len") lines.sort((a, b) => a.length - b.length);
    if (o.sort === "shuffle") for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [lines[i], lines[j]] = [lines[j], lines[i]]; }
    return [text(lines.join("\n"), { view: { type: "stats", stats: [{ label: "Lines", value: `${before} → ${lines.length}` }] } })];
  },
};

/* ================= Data ================= */

export function parseCsv(src: string, delim?: string): string[][] {
  // Excel sometimes writes the separator on a line of its own.
  const sep = /^\uFEFF?sep=(.)\r?\n/i.exec(src);
  src = sep ? src.slice(sep[0].length) : src.replace(/^\uFEFF/, "");
  const first = src.slice(0, 20000).replace(/"(?:[^"]|"")*"/g, "").split("\n")[0];
  const d = delim || sep?.[1] || ([",", ";", "\t", "|"].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0]);
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"' && src[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === d) row.push(cell), (cell = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c !== "")) rows.push(row);
      (row = []), (cell = "");
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

const csvToJson: Tool = {
  id: "csv-to-json",
  name: "CSV to JSON",
  category: "data",
  blurb: "Turn spreadsheets into clean JSON, with numbers typed correctly.",
  keywords: ["csv to json", "convert csv", "spreadsheet to json", "excel to json", "table to json"],
  input: { kind: "text", placeholder: "Paste CSV or drop a .csv file…", sample: "name,marks,city\nAsha,91,Chennai\nRavi,84,Madurai\nMeera,77,Coimbatore" },
  output: "text",
  async run(items) {
    const rows = parseCsv(needText(items));
    if (rows.length < 2) throw new Error("Need a header row and at least one data row.");
    const { fromRows, toJson } = await import("@/lib/table"), t = fromRows(rows), { head, rows: body } = t;
    return [text(toJson(t), { format: "json", name: "data.json", view: { type: "table", head, rows: body.slice(0, 50) } })];
  },
};

const jsonToCsv: Tool = {
  id: "json-to-csv",
  name: "JSON to CSV",
  category: "data",
  blurb: "Flatten a JSON array into a CSV you can open in Excel.",
  keywords: ["json to csv", "json to excel", "export csv", "flatten json"],
  input: { kind: "text", placeholder: '[{"name":"Asha","marks":91}]', sample: '[{"name":"Asha","marks":91,"address":{"city":"Chennai"}},{"name":"Ravi","marks":84,"address":{"city":"Madurai"}}]' },
  output: "text",
  async run(items) {
    let data: unknown;
    try {
      data = JSON.parse(needText(items));
    } catch (e) {
      throw new Error(`Invalid JSON: ${(e as Error).message}`);
    }
    const arr = (Array.isArray(data) ? data : [data]) as Record<string, unknown>[];
    const flat = (o: Record<string, unknown>, p = ""): Record<string, unknown> =>
      Object.entries(o ?? {}).reduce((acc, [k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? { ...acc, ...flat(v as Record<string, unknown>, `${p}${k}.`) } : { ...acc, [`${p}${k}`]: Array.isArray(v) ? JSON.stringify(v) : v }), {});
    const rows = arr.map((r) => flat(r));
    const head = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    const esc = (v: unknown) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [head.join(","), ...rows.map((r) => head.map((h) => esc(r[h])).join(","))].join("\n");
    return [text(csv, { name: "data.csv", view: { type: "table", head, rows: rows.slice(0, 50).map((r) => head.map((h) => String(r[h] ?? ""))) } })];
  },
};

/* ================= Developer ================= */

const jsonFormat: Tool = {
  id: "json-formatter",
  name: "JSON Formatter & Validator",
  category: "developer",
  blurb: "Pretty-print, minify and validate JSON with exact error positions.",
  keywords: ["json", "format json", "beautify", "prettify", "minify", "validate json", "json lint"],
  input: { kind: "text", placeholder: "Paste JSON…", sample: '{"tool":"Kitnuvo","offline":true,"tools":[1,2,3]}' },
  output: "text",
  options: [
    { key: "mode", label: "Mode", type: "select", default: "2", choices: [{ value: "2", label: "Pretty (2 spaces)" }, { value: "4", label: "Pretty (4 spaces)" }, { value: "min", label: "Minify" }] },
    { key: "sort", label: "Sort keys A–Z", type: "toggle", default: false },
  ],
  async run(items, o) {
    const src = needText(items);
    let data: unknown;
    try {
      JSON.parse(src);
      // Long ids, 1.0 and 1e5 would change when read as numbers, so they travel as they were typed.
      data = JSON.parse(src.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (m) => (m[0] === '"' || String(Number(m)) === m ? m : `"\\u0001${m}"`)));
    } catch (e) {
      const m = /position (\d+)/.exec((e as Error).message);
      if (m) {
        const pos = +m[1];
        const line = src.slice(0, pos).split("\n").length;
        throw new Error(`Invalid JSON at line ${line}: ${(e as Error).message}`);
      }
      throw new Error(`Invalid JSON: ${(e as Error).message}`);
    }
    const sortKeys = (v: unknown): unknown => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])])) : v);
    if (o.sort) data = sortKeys(data);
    const keepNumbers = (json: string) => json.replace(/"\\u0001([^"]+)"/g, "$1");
    return [text(keepNumbers(o.mode === "min" ? JSON.stringify(data) : JSON.stringify(data, null, Number(o.mode))), { format: "json", name: "formatted.json" })];
  },
};

const base64: Tool = {
  id: "base64",
  name: "Base64 Encode / Decode",
  category: "developer",
  blurb: "Encode or decode Base64 text, Unicode-safe.",
  keywords: ["base64", "encode", "decode", "btoa", "atob"],
  input: { kind: "text", placeholder: "Text or Base64…" },
  output: "text",
  options: [{ key: "dir", label: "Direction", type: "select", default: "enc", choices: [{ value: "enc", label: "Encode" }, { value: "dec", label: "Decode" }] }],
  async run(items, o) {
    const t = needText(items);
    if (o.dir === "enc") return [text(btoa(Array.from(new TextEncoder().encode(t), (c) => String.fromCharCode(c)).join("")))];
    try {
      const bin = atob(t.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/"));
      return [text(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))))];
    } catch {
      throw new Error("That isn't valid Base64.");
    }
  },
};

const urlEncode: Tool = {
  id: "url-encode",
  name: "URL Encode / Decode",
  category: "developer",
  blurb: "Escape or unescape text for URLs and query strings.",
  keywords: ["url encode", "url decode", "percent encoding", "query string", "uri"],
  input: { kind: "text", placeholder: "Text or encoded URL…" },
  output: "text",
  options: [{ key: "dir", label: "Direction", type: "select", default: "enc", choices: [{ value: "enc", label: "Encode" }, { value: "dec", label: "Decode" }] }],
  async run(items, o) {
    const t = needText(items);
    try {
      return [text(o.dir === "enc" ? encodeURIComponent(t) : decodeURIComponent(t.replace(/\+/g, " ")))];
    } catch {
      throw new Error("That text has a broken % escape.");
    }
  },
};

const jwt: Tool = {
  id: "jwt-decoder",
  name: "JWT Decoder",
  category: "developer",
  blurb: "Read a token's header, payload and expiry. Nothing leaves your device.",
  keywords: ["jwt", "token", "decode jwt", "bearer", "auth token", "json web token"],
  input: { kind: "text", placeholder: "eyJhbGciOi…", sample: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJraGFsZWVsIiwibmFtZSI6IlRvb2x2ZXJzZSIsImlhdCI6MTc2NjIxMjAwMCwiZXhwIjoxOTk5OTk5OTk5fQ.signature" },
  output: "text",
  async run(items) {
    const parts = needText(items).replace(/^Bearer\s+/i, "").split(".");
    if (parts.length < 2) throw new Error("A JWT has three parts separated by dots.");
    const dec = (s: string) => {
      const b = atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0))));
    };
    let header, payload;
    try {
      header = dec(parts[0]);
      payload = dec(parts[1]);
    } catch {
      throw new Error("Couldn't decode this token.");
    }
    const when = (n?: number) => (n ? new Date(n * 1000).toLocaleString() : "–");
    const expired = payload.exp ? payload.exp * 1000 < Date.now() : false;
    return [
      text(JSON.stringify({ header, payload }, null, 2), {
        format: "json",
        view: { type: "stats", stats: [{ label: "Algorithm", value: header.alg ?? "–" }, { label: "Issued", value: when(payload.iat) }, { label: "Expires", value: when(payload.exp) }, { label: "Status", value: payload.exp ? (expired ? "Expired" : "Valid time") : "No expiry" }] },
      }),
    ];
  },
};

const SQL_KW = "select|from|where|and|or|group by|order by|having|limit|offset|insert into|values|update|set|delete from|join|left join|right join|inner join|outer join|full join|on|as|union all|union|create table|alter table|drop table|case|when|then|else|end|in|not|null|is|like|between|distinct|count|sum|avg|min|max|with";
const sqlFormat: Tool = {
  id: "sql-formatter",
  name: "SQL Formatter",
  category: "developer",
  blurb: "Turn one-line SQL into readable, indented queries.",
  keywords: ["sql", "format sql", "beautify sql", "mysql", "query", "prettify sql"],
  input: { kind: "text", placeholder: "select * from students where marks > 80 order by marks desc", sample: "select s.name, avg(m.marks) as avg_marks from students s left join marks m on m.student_id = s.id where s.year = 2 group by s.name having avg(m.marks) > 75 order by avg_marks desc limit 10" },
  output: "text",
  options: [{ key: "upper", label: "UPPERCASE keywords", type: "toggle", default: true }],
  async run(items, o) {
    let s = needText(items).replace(/\s+/g, " ").trim();
    const kw = new RegExp(`\\b(${SQL_KW})\\b`, "gi");
    s = s.replace(kw, (m) => (o.upper ? m.toUpperCase() : m.toLowerCase()));
    const breakBefore = /\s+\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|VALUES|SET|UNION ALL|UNION|LEFT JOIN|RIGHT JOIN|INNER JOIN|OUTER JOIN|FULL JOIN|JOIN)\b/gi;
    s = s.replace(breakBefore, (m, k) => `\n${k}`);
    s = s.replace(/\s+\b(AND|OR)\b\s+/gi, (m, k) => `\n  ${k} `);
    s = s.replace(/\n(ON)\b/gi, "\n  $1");
    s = s
      .split("\n")
      .map((line) => (/^(SELECT)\s/i.test(line) ? line.replace(/,\s*/g, ",\n  ").replace(/^(SELECT)\s+/i, "$1\n  ") : line))
      .join("\n");
    return [text(s.trim() + (s.trim().endsWith(";") ? "" : ";"), { format: "code" })];
  },
};

/* ================= Security ================= */

const password: Tool = {
  id: "password-generator",
  name: "Password Generator",
  category: "security",
  blurb: "Strong random passwords or easy-to-say passphrases, with strength score.",
  keywords: ["password", "generate password", "strong password", "passphrase", "random password", "secure"],
  input: { kind: "none" },
  output: "text",
  options: [
    { key: "type", label: "Type", type: "select", default: "random", choices: [{ value: "random", label: "Random characters" }, { value: "phrase", label: "Passphrase (words)" }] },
    { key: "len", label: "Length", type: "range", min: 8, max: 64, default: 18 },
    { key: "symbols", label: "Include symbols", type: "toggle", default: true },
    { key: "count", label: "How many", type: "range", min: 1, max: 20, default: 5 },
  ],
  async run(_i, o) {
    const rand = (n: number) => {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0] % n;
    };
    const WORDS = "tiger maple river orbit pixel mango cloud lotus ember comet quartz saffron monsoon chai banyan falcon nectar copper velvet glacier jasmine thunder atlas nova delta coral raven summit cedar zenith lumen".split(" ");
    const out: string[] = [];
    for (let k = 0; k < Number(o.count); k++) {
      if (o.type === "phrase") {
        const n = Math.max(3, Math.round(Number(o.len) / 5));
        out.push(Array.from({ length: n }, () => WORDS[rand(WORDS.length)]).join("-") + "-" + rand(100));
      } else {
        const sets = ["abcdefghijkmnopqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", ...(o.symbols ? ["!@#$%^&*-_=+?"] : [])];
        const all = sets.join("");
        const chars = sets.map((s) => s[rand(s.length)]);
        while (chars.length < Number(o.len)) chars.push(all[rand(all.length)]);
        for (let i = chars.length - 1; i > 0; i--) { const j = rand(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
        out.push(chars.join(""));
      }
    }
    const pool = o.type === "phrase" ? Math.log2(30) * Math.max(3, Math.round(Number(o.len) / 5)) + 6.6 : Math.log2(o.symbols ? 82 : 69) * Number(o.len);
    const label = pool > 100 ? "Excellent" : pool > 70 ? "Strong" : pool > 50 ? "Fair" : "Weak";
    return [text(out.join("\n"), { view: { type: "stats", stats: [{ label: "Strength", value: label }, { label: "Entropy", value: `${Math.round(pool)} bits` }, { label: "Crack time", value: pool > 80 ? "Centuries" : pool > 60 ? "Years" : "Days" }] } })];
  },
};

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

const hash: Tool = {
  id: "hash-generator",
  name: "Hash Generator",
  category: "security",
  blurb: "SHA-1, SHA-256, SHA-384 and SHA-512 of any text.",
  keywords: ["hash", "sha256", "sha-256", "sha1", "sha512", "digest", "checksum text"],
  input: { kind: "text", placeholder: "Text to hash…" },
  output: "text",
  async run(items) {
    const data = new TextEncoder().encode(needText(items));
    const rows = await Promise.all(["SHA-1", "SHA-256", "SHA-384", "SHA-512"].map(async (a) => `${a}: ${toHex(await crypto.subtle.digest(a, data))}`));
    return [text(rows.join("\n\n"), { format: "code" })];
  },
};

const aes: Tool = {
  id: "encrypt-text",
  name: "Encrypt / Decrypt Text",
  category: "security",
  blurb: "Lock a message with a password using AES-256-GCM.",
  keywords: ["encrypt", "decrypt", "aes", "secret message", "password protect text", "cipher"],
  input: { kind: "text", placeholder: "Message, or encrypted text to unlock…" },
  output: "text",
  options: [
    { key: "dir", label: "Action", type: "select", default: "enc", choices: [{ value: "enc", label: "Encrypt" }, { value: "dec", label: "Decrypt" }] },
    { key: "pass", label: "Password", type: "text", default: "", placeholder: "Choose a strong password" },
  ],
  async run(items, o) {
    const t = needText(items);
    const pass = String(o.pass);
    if (pass.length < 4) throw new Error("Enter a password of at least 4 characters.");
    const keyFrom = async (salt: Uint8Array) => {
      const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
      return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations: 250000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    };
    const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
    if (o.dir === "enc") {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFrom(salt), new TextEncoder().encode(t)));
      return [text(`TV1.${b64(salt)}.${b64(iv)}.${b64(ct)}`, { format: "code" })];
    }
    const [tag, s, i, c] = t.trim().split(".");
    if (tag !== "TV1" || !c) throw new Error("This doesn't look like text encrypted by Kitnuvo.");
    const un = (x: string) => Uint8Array.from(atob(x), (ch) => ch.charCodeAt(0));
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: un(i) }, await keyFrom(un(s)), un(c));
      return [text(new TextDecoder().decode(pt))];
    } catch {
      throw new Error("Wrong password, or the text was changed.");
    }
  },
};

/* ================= Files ================= */

const zip: Tool = {
  id: "zip-files",
  name: "Create ZIP",
  category: "files",
  blurb: "Bundle any files into one compressed .zip.",
  keywords: ["zip", "compress files", "archive", "bundle", "make zip"],
  input: { kind: "files", accept: "*/*", multiple: true, label: "Any files" },
  output: "files",
  options: [{ key: "name", label: "ZIP name", type: "text", default: "files" }],
  async run(items) {
    const fs = needFiles(items, "files");
    const { zipSync } = await import("fflate");
    const entries: Record<string, Uint8Array> = {};
    for (const f of fs) {
      let n = f.name,
        k = 1;
      while (entries[n]) n = `${baseName(f.name)} (${k++})${f.name.match(/\.[^.]+$/)?.[0] ?? ""}`;
      entries[n] = new Uint8Array(await f.blob.arrayBuffer());
    }
    const z = zipSync(entries, { level: 6 });
    return [file(new Blob([z as BlobPart], { type: "application/zip" }), "files.zip")];
  },
};

const unzip: Tool = {
  id: "unzip",
  name: "Extract ZIP",
  category: "files",
  blurb: "Open a .zip and download any file inside it.",
  keywords: ["unzip", "extract", "open zip", "decompress", "archive"],
  input: { kind: "files", accept: ".zip,application/zip", label: "ZIP file" },
  output: "files",
  async run(items) {
    const [f] = needFiles(items, "a .zip file");
    const { unzipSync } = await import("fflate");
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(new Uint8Array(await f.blob.arrayBuffer()));
    } catch {
      throw new Error("This ZIP is damaged or password-protected.");
    }
    const out: Item[] = Object.entries(entries)
      .filter(([n, d]) => !n.endsWith("/") && d.length >= 0 && !n.startsWith("__MACOSX"))
      .map(([n, d]) => file(new Blob([d as BlobPart], { type: mimeFor(n) }), n.split("/").pop()!));
    if (!out.length) throw new Error("This ZIP is empty.");
    return out;
  },
};

const mimeFor = (n: string) =>
  ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", pdf: "application/pdf", txt: "text/plain", json: "application/json", csv: "text/csv", mp3: "audio/mpeg", wav: "audio/wav", mp4: "video/mp4" })[n.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";

const checksum: Tool = {
  id: "file-checksum",
  name: "File Checksum",
  category: "files",
  blurb: "SHA-256 of any file, to verify downloads.",
  keywords: ["checksum", "verify file", "sha256 file", "file hash", "integrity"],
  input: { kind: "files", accept: "*/*", multiple: true, label: "Any files" },
  output: "text",
  async run(items) {
    const rows: string[] = [];
    for (const f of needFiles(items, "files")) rows.push(`${f.name} (${formatBytes(f.blob.size)})\nSHA-256: ${toHex(await crypto.subtle.digest("SHA-256", await f.blob.arrayBuffer()))}`);
    return [text(rows.join("\n\n"), { format: "code" })];
  },
};

/* ================= Utilities ================= */

const qr: Tool = {
  id: "qr-generator",
  name: "QR Code Generator",
  category: "utilities",
  blurb: "Links, text, Wi-Fi or UPI into a crisp QR code.",
  keywords: ["qr", "qr code", "barcode", "wifi qr", "upi qr", "link to qr"],
  input: { kind: "text", placeholder: "https://… or any text", sample: "https://github.com/KHALEEL1223" },
  output: "image",
  options: [
    { key: "kind", label: "Content", type: "select", default: "text", choices: [{ value: "text", label: "Text or link" }, { value: "wifi", label: "Wi-Fi (text = network name)" }, { value: "upi", label: "UPI payment (text = UPI ID)" }] },
    { key: "extra", label: "Wi-Fi password / UPI name", type: "text", default: "" },
    { key: "color", label: "Colour", type: "select", default: "#111827", choices: [{ value: "#111827", label: "Black" }, { value: "#6d28d9", label: "Violet" }, { value: "#0e7490", label: "Teal" }, { value: "#be123c", label: "Rose" }] },
    { key: "size", label: "Size", type: "range", min: 256, max: 1600, step: 64, default: 768, suffix: "px" },
  ],
  async run(items, o) {
    const t = needText(items);
    const data = o.kind === "wifi" ? `WIFI:T:WPA;S:${t};P:${o.extra};;` : o.kind === "upi" ? `upi://pay?pa=${encodeURIComponent(t)}&pn=${encodeURIComponent(String(o.extra) || t)}&cu=INR` : t;
    const QR = await import("qrcode");
    const url = await QR.toDataURL(data, { width: Number(o.size), margin: 2, errorCorrectionLevel: "M", color: { dark: String(o.color), light: "#ffffff" } });
    return [file(await (await fetch(url)).blob(), "qr-code.png")];
  },
};

const uuid: Tool = {
  id: "uuid-generator",
  name: "UUID & ID Generator",
  category: "utilities",
  blurb: "UUID v4, short IDs and random numbers in bulk.",
  keywords: ["uuid", "guid", "random id", "unique id", "nanoid", "random number"],
  input: { kind: "none" },
  output: "text",
  options: [
    { key: "kind", label: "Type", type: "select", default: "uuid", choices: [{ value: "uuid", label: "UUID v4" }, { value: "short", label: "Short ID (10 chars)" }, { value: "num", label: "Random number 1–100" }] },
    { key: "count", label: "How many", type: "range", min: 1, max: 100, default: 10 },
  ],
  async run(_i, o) {
    const A = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const one = () => (o.kind === "uuid" ? crypto.randomUUID() : o.kind === "short" ? Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => A[b % A.length]).join("") : String((crypto.getRandomValues(new Uint32Array(1))[0] % 100) + 1));
    return [text(Array.from({ length: Number(o.count) }, one).join("\n"), { format: "code" })];
  },
};

/* ================= Social ================= */

const hashtags: Tool = {
  id: "hashtag-generator",
  name: "Hashtag Generator",
  category: "social",
  blurb: "Smart hashtags from your caption or post, ranked by relevance.",
  keywords: ["hashtag", "hashtags", "instagram tags", "caption", "tags for post", "reels"],
  input: { kind: "text", placeholder: "Paste your caption or describe your post…", sample: "Sunset hike up the Nilgiri hills with friends, chai at the top and the clouds rolling below us. Best weekend trip from Coimbatore!" },
  output: "text",
  options: [{ key: "count", label: "How many", type: "range", min: 5, max: 30, default: 15 }],
  async run(items, o) {
    const t = needText(items);
    const kw = keywords(t, 40).map((k) => k.word.replace(/[^a-z0-9]/gi, ""));
    const pairs: string[] = [];
    const ws = t.toLowerCase().match(/[a-z]+/g) ?? [];
    for (let i = 0; i < ws.length - 1; i++) if (kw.includes(ws[i]) && kw.includes(ws[i + 1])) pairs.push(ws[i] + ws[i + 1]);
    const tags = [...new Set([...kw.slice(0, 12), ...pairs, ...kw.slice(12)])].filter((w) => w.length > 2).slice(0, Number(o.count));
    return [text(tags.map((w) => `#${w}`).join(" "))];
  },
};

/* ================= Student ================= */

const flashcards: Tool = {
  id: "flashcards",
  name: "Notes to Flashcards",
  category: "student",
  blurb: "Turn your notes into fill-in-the-blank flashcards to revise.",
  keywords: ["flashcards", "quiz", "revise", "revision", "study cards", "questions from notes", "memorize", "exam prep"],
  input: { kind: "text", placeholder: "Paste your notes or a chapter…", sample: "Photosynthesis is the process by which green plants make food using sunlight. It takes place in the chloroplasts of leaf cells. Chlorophyll is the green pigment that absorbs light energy. Carbon dioxide and water are converted into glucose and oxygen. The oxygen produced is released into the atmosphere through the stomata." },
  output: "text",
  badge: "new",
  options: [{ key: "count", label: "Cards", type: "range", min: 3, max: 30, default: 8 }],
  async run(items, o) {
    const t = needText(items);
    const kw = keywords(t, 60).map((k) => k.word);
    const cards: { q: string; a: string }[] = [];
    for (const s of textRank(t, Number(o.count) * 2)) {
      const target = kw.find((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(s));
      if (!target) continue;
      const q = s.replace(new RegExp(`\\b${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"), "_____");
      cards.push({ q, a: target });
      if (cards.length >= Number(o.count)) break;
    }
    if (!cards.length) throw new Error("Add a few more sentences of notes to make cards from.");
    return [text(cards.map((c, i) => `Q${i + 1}. ${c.q}\nA: ${c.a}`).join("\n\n"), { name: "flashcards.txt", view: { type: "flashcards", cards } })];
  },
};

/* ================= Media / Video / Audio ================= */

function loadMedia(blob: Blob, tag: "video" | "audio") {
  return new Promise<HTMLVideoElement | HTMLAudioElement>((res, rej) => {
    const el = document.createElement(tag);
    el.preload = "metadata";
    el.muted = true;
    (el as HTMLVideoElement).playsInline = true;
    el.onloadedmetadata = () => res(el);
    el.onerror = () => rej(new Error("Your browser can't open this file. Try MP4, WebM, MP3 or WAV."));
    el.src = URL.createObjectURL(blob);
  });
}

const mediaInfo: Tool = {
  id: "media-info",
  name: "Media File Inspector",
  category: "media",
  blurb: "Duration, resolution, type and size of any audio, video or image.",
  keywords: ["media info", "duration", "resolution", "file info", "video details", "metadata", "bitrate"],
  input: { kind: "files", accept: "audio/*,video/*,image/*", multiple: true, label: "Media files" },
  output: "text",
  async run(items) {
    const head = ["File", "Type", "Size", "Duration", "Resolution", "Bitrate"];
    const rows: string[][] = [];
    for (const f of needFiles(items, "media files")) {
      const type = f.blob.type || "unknown";
      let dur = "–",
        res = "–",
        br = "–";
      if (type.startsWith("image/")) {
        const b = await createImageBitmap(f.blob);
        res = `${b.width}×${b.height}`;
      } else if (type.startsWith("video/") || type.startsWith("audio/")) {
        const el = await loadMedia(f.blob, type.startsWith("video/") ? "video" : "audio");
        const d = el.duration;
        dur = Number.isFinite(d) ? `${Math.floor(d / 60)}:${String(Math.round(d % 60)).padStart(2, "0")}` : "–";
        if (el instanceof HTMLVideoElement && el.videoWidth) res = `${el.videoWidth}×${el.videoHeight}`;
        if (Number.isFinite(d) && d > 0) br = `${Math.round((f.blob.size * 8) / d / 1000)} kbps`;
        URL.revokeObjectURL(el.src);
      }
      rows.push([f.name, type, formatBytes(f.blob.size), dur, res, br]);
    }
    return [text(rows.map((r) => head.map((h, i) => `${h}: ${r[i]}`).join("\n")).join("\n\n"), { view: { type: "table", head, rows } })];
  },
};

const thumbs: Tool = {
  id: "video-frames",
  name: "Video to Frames / Thumbnails",
  category: "video",
  blurb: "Grab evenly spaced stills from a video, or a contact sheet.",
  keywords: ["video frames", "thumbnail", "screenshot video", "extract frames", "stills", "contact sheet", "video to image"],
  input: { kind: "files", accept: "video/*", label: "Video" },
  output: "image",
  options: [
    { key: "count", label: "Frames", type: "range", min: 1, max: 24, default: 6 },
    { key: "sheet", label: "Also make a contact sheet", type: "toggle", default: true },
  ],
  async run(items, o, ctx) {
    const [f] = needFiles(items, "a video");
    const v = (await loadMedia(f.blob, "video")) as HTMLVideoElement;
    const n = Number(o.count);
    const out: Item[] = [];
    const frames: HTMLCanvasElement[] = [];
    for (let i = 0; i < n; i++) {
      const t = (v.duration * (i + 0.5)) / n;
      ctx.progress(i / n, `Grabbing frame ${i + 1} of ${n}`);
      await new Promise<void>((r, j) => {
        v.onseeked = () => r();
        v.onerror = () => j(new Error("Couldn't seek in this video."));
        v.currentTime = t;
      });
      const { canvas, ctx: c } = makeCanvas(v.videoWidth, v.videoHeight);
      c.drawImage(v, 0, 0);
      frames.push(canvas);
      out.push(file(await canvasBlob(canvas, "image/jpeg", 0.9), `${baseName(f.name)}-frame-${i + 1}.jpg`));
    }
    if (o.sheet && n > 1) {
      const cols = Math.ceil(Math.sqrt(n));
      const rows = Math.ceil(n / cols);
      const tw = 480,
        th = Math.round((tw * v.videoHeight) / v.videoWidth);
      const { canvas, ctx: c } = makeCanvas(cols * tw + (cols + 1) * 8, rows * th + (rows + 1) * 8);
      c.fillStyle = "#0b0b12";
      c.fillRect(0, 0, canvas.width, canvas.height);
      frames.forEach((fr, i) => c.drawImage(fr, 8 + (i % cols) * (tw + 8), 8 + Math.floor(i / cols) * (th + 8), tw, th));
      out.unshift(file(await canvasBlob(canvas, "image/jpeg", 0.88), `${baseName(f.name)}-contact-sheet.jpg`));
    }
    URL.revokeObjectURL(v.src);
    return out;
  },
};

const audioWav: Tool = {
  id: "audio-to-wav",
  name: "Audio Converter (to WAV)",
  category: "audio",
  blurb: "Convert MP3, M4A, OGG or a video's sound to WAV.",
  keywords: ["mp3 to wav", "convert audio", "m4a to wav", "wav", "extract audio", "video to audio"],
  input: { kind: "files", accept: "audio/*,video/*", multiple: true, label: "Audio or video" },
  output: "audio",
  options: [{ key: "mono", label: "Mono (half the size)", type: "toggle", default: false }],
  async run(items, o, ctx) {
    const out: Item[] = [];
    for (const f of needFiles(items, "audio files")) {
      ctx.progress(0.3, `Decoding ${f.name}`);
      let buf = await decodeAudio(f.blob);
      if (o.mono && buf.numberOfChannels > 1) {
        const off = new OfflineAudioContext(1, buf.length, buf.sampleRate);
        const s = off.createBufferSource();
        s.buffer = buf;
        s.connect(off.destination);
        s.start();
        buf = await off.startRendering();
      }
      out.push(file(encodeWav(buf), withExt(f.name, "wav")));
    }
    return out;
  },
};

const audioTrim: Tool = {
  id: "audio-trimmer",
  name: "Audio Trimmer",
  category: "audio",
  blurb: "Cut a clip by start and end time, with fade in and out.",
  keywords: ["trim audio", "cut audio", "ringtone", "clip", "audio cutter", "shorten audio"],
  input: { kind: "files", accept: "audio/*,video/*", label: "Audio" },
  output: "audio",
  options: [
    { key: "start", label: "Start", type: "number", min: 0, default: 0, step: 0.5, suffix: "sec" },
    { key: "end", label: "End", type: "number", min: 0, default: 30, step: 0.5, suffix: "sec" },
    { key: "fade", label: "Fade in & out", type: "toggle", default: true },
  ],
  async run(items, o) {
    const [f] = needFiles(items, "an audio file");
    const buf = await decodeAudio(f.blob);
    const a = Math.max(0, Math.floor(Number(o.start) * buf.sampleRate));
    const b = Math.min(buf.length, Math.floor(Number(o.end) * buf.sampleRate));
    if (b <= a) throw new Error(`End must be after start. This file is ${buf.duration.toFixed(1)} s long.`);
    if (o.fade) {
      const fl = Math.min(Math.floor(buf.sampleRate * 0.6), Math.floor((b - a) / 4));
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < fl; i++) (d[a + i] *= i / fl), (d[b - 1 - i] *= i / fl);
      }
    }
    return [file(encodeWav(buf, a, b), `${baseName(f.name)}-trim.wav`)];
  },
};

export const BASIC_TOOLS = [wordCount, caseConvert, cleanLines, csvToJson, jsonToCsv, jsonFormat, sqlFormat, jwt, base64, urlEncode, password, hash, aes, zip, unzip, checksum, qr, uuid, hashtags, flashcards, mediaInfo, thumbs, audioWav, audioTrim];
