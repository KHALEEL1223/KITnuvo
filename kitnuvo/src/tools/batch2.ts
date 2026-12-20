// Batch 2: fills the thinner categories. All tools run fully in the browser.
import { strToU8, zipSync } from "fflate";
import { baseName, canvasBlob, decodeAudio, encodeWav, file, loadBitmap, makeCanvas, needFiles, needText, parseRanges, pdfLib, text, withExt } from "@/lib/helpers";
import type { Tool } from "@/lib/types";

const mkc = (w: number, h: number) => makeCanvas(w, h).canvas;
const IMG = "image/*";
const PDF = "application/pdf,.pdf";
const pdfBlob = (b: Uint8Array) => new Blob([b as BlobPart], { type: "application/pdf" });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* ================= Text ================= */

const textDiff: Tool = {
  id: "text-diff",
  name: "Text Compare (Diff)",
  category: "text",
  blurb: "See exactly which lines were added, removed or kept between two texts.",
  keywords: ["diff", "compare text", "difference", "changes", "compare two", "plagiarism check"],
  input: { kind: "text", placeholder: "Original text\n===\nChanged text", sample: "apples\nbananas\ncherries\n===\napples\nblueberries\ncherries\ndates" },
  output: "text",
  async run(items) {
    const t = needText(items);
    const parts = t.split(/^\s*={3,}\s*$/m);
    if (parts.length < 2) throw new Error("Put a line with === between the original and the changed text.");
    const a = parts[0].replace(/\n$/, "").split("\n");
    const b = parts[1].replace(/^\n/, "").split("\n");
    // LCS table
    const n = a.length, m = b.length;
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out: string[] = [];
    let i = 0, j = 0, add = 0, del = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) out.push(`  ${a[i++]}`), j++;
      else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) out.push(`+ ${b[j++]}`), add++;
      else out.push(`- ${a[i++]}`), del++;
    }
    return [text(`${add} added, ${del} removed, ${out.length - add - del} unchanged\n\n${out.join("\n")}`, { format: "code" })];
  },
};

const findReplace: Tool = {
  id: "find-replace",
  name: "Find & Replace",
  category: "text",
  blurb: "Replace words or regex patterns across a whole text at once.",
  keywords: ["find and replace", "replace", "substitute", "search replace", "bulk replace"],
  input: { kind: "text", placeholder: "Paste text…" },
  output: "text",
  options: [
    { key: "find", label: "Find", type: "text", default: "", placeholder: "word or pattern" },
    { key: "replace", label: "Replace with", type: "text", default: "" },
    { key: "regex", label: "Use regex", type: "toggle", default: false },
    { key: "case", label: "Match case", type: "toggle", default: false },
  ],
  async run(items, o) {
    const t = needText(items);
    if (!String(o.find)) throw new Error("Type what to find.");
    const src = o.regex ? String(o.find) : String(o.find).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(src, o.case ? "g" : "gi");
    const n = (t.match(re) || []).length;
    return [text(t.replace(re, String(o.replace)), { name: `${n} replaced` })];
  },
};

const LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum".split(" ");
const lorem: Tool = {
  id: "lorem-ipsum",
  name: "Lorem Ipsum Generator",
  category: "text",
  blurb: "Placeholder paragraphs, sentences or words for mock-ups.",
  keywords: ["lorem ipsum", "dummy text", "placeholder text", "filler"],
  input: { kind: "none" },
  output: "text",
  options: [
    { key: "n", label: "How many", type: "number", min: 1, max: 50, default: 3 },
    { key: "unit", label: "Of", type: "select", default: "p", choices: [{ value: "p", label: "Paragraphs" }, { value: "s", label: "Sentences" }, { value: "w", label: "Words" }] },
  ],
  async run(_, o) {
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280), seed / 233280);
    const words = (k: number) => Array.from({ length: k }, () => LOREM[Math.floor(rnd() * LOREM.length)]);
    const sentence = () => {
      const w = words(8 + Math.floor(rnd() * 8)).join(" ");
      return w[0].toUpperCase() + w.slice(1) + ".";
    };
    const n = Number(o.n);
    let out = "";
    if (o.unit === "w") out = ["Lorem", "ipsum", ...words(Math.max(0, n - 2))].slice(0, n).join(" ");
    else if (o.unit === "s") out = Array.from({ length: n }, sentence).join(" ");
    else out = Array.from({ length: n }, (_, i) => (i ? "" : "Lorem ipsum dolor sit amet. ") + Array.from({ length: 4 + Math.floor(rnd() * 3) }, sentence).join(" ")).join("\n\n");
    return [text(out)];
  },
};

const slugify: Tool = {
  id: "slugify",
  name: "Slug Generator",
  category: "text",
  blurb: "Turn titles into clean URL slugs, one per line.",
  keywords: ["slug", "url slug", "permalink", "seo url", "kebab"],
  input: { kind: "text", placeholder: "My Blog Post Title!", sample: "10 Best Study Tips for Exams (2026)\nCafé & Résumé Guide" },
  output: "text",
  async run(items) {
    return [text(needText(items).split("\n").map((l) => l.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")).join("\n"))];
  },
};

/* ================= Data / Developer ================= */

function parseCsvLite(s: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") row.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell), rows.push(row), (row = []), (cell = "");
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((c) => c.trim()));
}

const csvToSql: Tool = {
  id: "csv-to-sql",
  name: "CSV to SQL Inserts",
  category: "data",
  blurb: "CREATE TABLE plus INSERT statements from any CSV, ready for MySQL.",
  keywords: ["csv to sql", "insert statements", "mysql import", "create table", "csv mysql"],
  input: { kind: "text", placeholder: "Paste CSV with a header row…", sample: "name,dept,cgpa\nAsha,CSE,8.9\nRavi,ECE,7.6" },
  output: "text",
  options: [{ key: "table", label: "Table name", type: "text", default: "my_table" }],
  async run(items, o) {
    const [head, ...rows] = parseCsvLite(needText(items));
    if (!head || !rows.length) throw new Error("Need a header row and at least one data row.");
    const cols = head.map((h) => h.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_") || "col");
    const isNum = cols.map((_, c) => rows.every((r) => r[c] === undefined || r[c] === "" || /^-?\d+(\.\d+)?$/.test(r[c].trim())));
    const isInt = cols.map((_, c) => isNum[c] && rows.every((r) => !r[c] || /^-?\d+$/.test(r[c].trim())));
    const tb = String(o.table).replace(/[^A-Za-z0-9_]/g, "_") || "my_table";
    const create = `CREATE TABLE \`${tb}\` (\n${cols.map((c, i) => `  \`${c}\` ${isInt[i] ? "INT" : isNum[i] ? "DECIMAL(12,2)" : "VARCHAR(255)"}`).join(",\n")}\n);`;
    const val = (v: string | undefined, c: number) => (v === undefined || v === "" ? "NULL" : isNum[c] ? v.trim() : `'${v.replace(/'/g, "''")}'`);
    const ins = `INSERT INTO \`${tb}\` (${cols.map((c) => `\`${c}\``).join(", ")}) VALUES\n${rows.map((r) => `  (${cols.map((_, c) => val(r[c], c)).join(", ")})`).join(",\n")};`;
    return [text(`${create}\n\n${ins}`, { format: "code", name: `${tb}.sql` })];
  },
};

const timestamp: Tool = {
  id: "timestamp-converter",
  name: "Unix Timestamp Converter",
  category: "developer",
  blurb: "Epoch seconds or milliseconds to dates (IST, UTC, ISO), and back.",
  keywords: ["unix time", "epoch", "timestamp", "date to timestamp", "convert time"],
  input: { kind: "text", placeholder: "1735000000 or 2026-12-20 18:30", sample: "1766253000" },
  output: "text",
  async run(items) {
    const s = needText(items).trim();
    let d: Date;
    if (/^-?\d+(\.\d+)?$/.test(s)) {
      const n = Number(s);
      d = new Date(Math.abs(n) < 1e11 ? n * 1000 : n);
    } else d = new Date(s);
    if (isNaN(d.getTime())) throw new Error("Couldn't read that as a timestamp or date.");
    const fmt = (tz: string) => d.toLocaleString("en-IN", { timeZone: tz, dateStyle: "full", timeStyle: "long" });
    const diff = Math.round((d.getTime() - Date.now()) / 1000);
    const rel = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
    const abs = Math.abs(diff);
    const relS = abs < 60 ? rel.format(diff, "second") : abs < 3600 ? rel.format(Math.round(diff / 60), "minute") : abs < 86400 ? rel.format(Math.round(diff / 3600), "hour") : rel.format(Math.round(diff / 86400), "day");
    const stats = [
      { label: "Unix (s)", value: String(Math.floor(d.getTime() / 1000)) },
      { label: "Unix (ms)", value: String(d.getTime()) },
      { label: "ISO 8601", value: d.toISOString() },
      { label: "India (IST)", value: fmt("Asia/Kolkata") },
      { label: "UTC", value: fmt("UTC") },
      { label: "Relative", value: relS },
    ];
    return [text(stats.map((x) => `${x.label}: ${x.value}`).join("\n"), { view: { type: "stats", stats } })];
  },
};

const baseConv: Tool = {
  id: "number-base-converter",
  name: "Number Base Converter",
  category: "developer",
  blurb: "Binary, octal, decimal and hex, with 0b / 0o / 0x prefixes understood.",
  keywords: ["binary", "hex", "octal", "decimal", "base convert", "radix"],
  input: { kind: "text", placeholder: "255 or 0xff or 0b1010", sample: "0xff" },
  output: "text",
  async run(items) {
    const s = needText(items).trim().toLowerCase().replace(/[_\s]/g, "");
    let n: bigint;
    try {
      n = /^0[box]/.test(s) || /^-?\d+$/.test(s) ? BigInt(s) : BigInt("0x" + s);
    } catch {
      throw new Error("Not a valid number.");
    }
    const stats = [
      { label: "Decimal", value: n.toString(10) },
      { label: "Hex", value: "0x" + n.toString(16).toUpperCase() },
      { label: "Octal", value: "0o" + n.toString(8) },
      { label: "Binary", value: "0b" + n.toString(2) },
      { label: "Bits", value: String(n.toString(2).replace("-", "").length) },
    ];
    return [text(stats.map((x) => `${x.label}: ${x.value}`).join("\n"), { view: { type: "stats", stats } })];
  },
};

const htmlEntities: Tool = {
  id: "html-entities",
  name: "HTML Entity Encode / Decode",
  category: "developer",
  blurb: "Escape <, >, & and quotes for HTML, or turn entities back into text.",
  keywords: ["html escape", "html entities", "unescape", "encode html", "&amp;"],
  input: { kind: "text", placeholder: "<p>Tom & Jerry</p>" },
  output: "text",
  options: [{ key: "mode", label: "Mode", type: "select", default: "encode", choices: [{ value: "encode", label: "Encode" }, { value: "decode", label: "Decode" }] }],
  async run(items, o) {
    const t = needText(items);
    if (o.mode === "encode") return [text(esc(t).replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/[\u00a0-\uffff]/g, (c) => `&#${c.charCodeAt(0)};`))];
    const ta = document.createElement("textarea");
    ta.innerHTML = t;
    return [text(ta.value)];
  },
};

function mdToHtml(md: string) {
  const inline = (s: string) =>
    esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img alt="$1" src="$2">')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  const out: string[] = [];
  let list: "ul" | "ol" | null = null, code = false;
  const close = () => list && (out.push(`</${list}>`), (list = null));
  for (const line of md.split("\n")) {
    if (line.startsWith("```")) {
      close();
      out.push(code ? "</code></pre>" : "<pre><code>");
      code = !code;
      continue;
    }
    if (code) {
      out.push(esc(line));
      continue;
    }
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)/))) close(), out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
    else if ((m = line.match(/^\s*[-*]\s+(.*)/))) list !== "ul" && (close(), out.push("<ul>"), (list = "ul")), out.push(`<li>${inline(m[1])}</li>`);
    else if ((m = line.match(/^\s*\d+\.\s+(.*)/))) list !== "ol" && (close(), out.push("<ol>"), (list = "ol")), out.push(`<li>${inline(m[1])}</li>`);
    else if (/^>\s?/.test(line)) close(), out.push(`<blockquote>${inline(line.replace(/^>\s?/, ""))}</blockquote>`);
    else if (/^(-{3,}|\*{3,})$/.test(line.trim())) close(), out.push("<hr>");
    else if (line.trim()) close(), out.push(`<p>${inline(line)}</p>`);
    else close();
  }
  close();
  return out.join("\n");
}

const markdownHtml: Tool = {
  id: "markdown-to-html",
  name: "Markdown to HTML",
  category: "developer",
  blurb: "Headings, lists, links, code blocks and quotes to clean HTML, or a full page.",
  keywords: ["markdown", "md to html", "readme", "convert markdown"],
  input: { kind: "text", placeholder: "# Title\n\nSome **bold** text", sample: "# Project notes\n\nThis is **Kitnuvo**, made by *Khaleel*.\n\n- Offline\n- Private\n\n```\nnpm run dev\n```" },
  output: "text",
  options: [{ key: "page", label: "Download as a full .html page", type: "toggle", default: false }],
  async run(items, o) {
    const html = mdToHtml(needText(items));
    if (!o.page) return [text(html, { format: "code" })];
    const doc = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Document</title><style>body{font:16px/1.6 system-ui;max-width:720px;margin:40px auto;padding:0 16px}pre{background:#f4f4f8;padding:12px;border-radius:10px;overflow:auto}code{font-family:ui-monospace,monospace}blockquote{border-left:4px solid #ccc;margin:0;padding-left:12px;color:#555}</style></head><body>\n${html}\n</body></html>`;
    return [file(new Blob([doc], { type: "text/html" }), "document.html")];
  },
};

const cssMinify: Tool = {
  id: "css-minifier",
  name: "CSS Minifier",
  category: "developer",
  blurb: "Strip comments and whitespace from CSS and see the bytes saved.",
  keywords: ["minify css", "compress css", "css minifier", "optimize css"],
  input: { kind: "text", placeholder: "Paste CSS…", sample: "/* card */\n.card {\n  color: #ffffff;\n  margin: 0px 0px 10px 0px;\n}\n" },
  output: "text",
  async run(items) {
    const t = needText(items);
    const m = t
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\s+/g, " ")
      .replace(/\s*([{}:;,>~+])\s*/g, "$1")
      .replace(/;}/g, "}")
      .replace(/(^|[^0-9.])0(px|em|rem|%)/g, "$10")
      .replace(/#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3\b/gi, "#$1$2$3")
      .trim();
    return [text(m, { format: "code", name: `Saved ${Math.round((1 - m.length / Math.max(1, t.length)) * 100)}%` })];
  },
};

/* ================= Design ================= */

function parseColor(s: string): [number, number, number] | null {
  const ctx = mkc(1, 1).getContext("2d")!;
  ctx.fillStyle = "#010203";
  ctx.fillStyle = s.trim();
  const v = String(ctx.fillStyle);
  if (v === "#010203" && !/^#?010203$/i.test(s.trim())) return null;
  if (v.startsWith("#")) return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) as [number, number, number];
  const m = v.match(/[\d.]+/g)!;
  return [Number(m[0]), Number(m[1]), Number(m[2])];
}
const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
function rgbToHsl(r: number, g: number, b: number) {
  (r /= 255), (g /= 255), (b /= 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}
const lum = (rgb: number[]) => {
  const [r, g, b] = rgb.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const colorConv: Tool = {
  id: "color-converter",
  name: "Colour Converter",
  category: "design",
  blurb: "HEX, RGB, HSL and CMYK from any colour name or code, with tints and shades.",
  keywords: ["hex to rgb", "rgb to hex", "hsl", "cmyk", "color code", "colour converter"],
  input: { kind: "text", placeholder: "#4f8a5b, rgb(10 20 30), teal…", sample: "#4f8a5b" },
  output: "text",
  async run(items) {
    const c = parseColor(needText(items));
    if (!c) throw new Error("That isn't a colour I recognise.");
    const [r, g, b] = c;
    const [h, s, l] = rgbToHsl(r, g, b);
    const k = 1 - Math.max(r, g, b) / 255;
    const cmyk = k === 1 ? [0, 0, 0, 100] : [r, g, b].map((v) => Math.round(((1 - v / 255 - k) / (1 - k)) * 100)).concat(Math.round(k * 100));
    const mix = (t: number, to: number) => hex(r + (to - r) * t, g + (to - g) * t, b + (to - b) * t);
    const colors = [0.8, 0.6, 0.4, 0.2].map((t) => mix(t, 255)).concat(hex(r, g, b), [0.2, 0.4, 0.6].map((t) => mix(t, 0)));
    const out = `HEX  ${hex(r, g, b).toUpperCase()}\nRGB  rgb(${r}, ${g}, ${b})\nHSL  hsl(${h}, ${s}%, ${l}%)\nCMYK ${cmyk.join("%, ")}%\nOn white: ${(1.05 / (lum(c) + 0.05)).toFixed(2)}:1 · On black: ${((lum(c) + 0.05) / 0.05).toFixed(2)}:1`;
    return [text(out, { view: { type: "palette", colors } })];
  },
};

const contrast: Tool = {
  id: "contrast-checker",
  name: "Contrast Checker (WCAG)",
  category: "design",
  blurb: "Is your text readable? Contrast ratio with AA / AAA pass or fail.",
  keywords: ["contrast", "wcag", "accessibility", "a11y", "readable colors", "contrast ratio"],
  input: { kind: "none" },
  output: "text",
  options: [
    { key: "fg", label: "Text colour", type: "text", default: "#6b7280" },
    { key: "bg", label: "Background colour", type: "text", default: "#ffffff" },
  ],
  async run(_, o) {
    const a = parseColor(String(o.fg)), b = parseColor(String(o.bg));
    if (!a || !b) throw new Error("Enter two valid colours.");
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    const r = (hi + 0.05) / (lo + 0.05);
    const p = (x: number) => (r >= x ? "Pass ✓" : "Fail ✗");
    const stats = [
      { label: "Ratio", value: `${r.toFixed(2)} : 1` },
      { label: "AA normal text", value: p(4.5) },
      { label: "AA large text", value: p(3) },
      { label: "AAA normal text", value: p(7) },
      { label: "AAA large text", value: p(4.5) },
    ];
    return [text(stats.map((x) => `${x.label}: ${x.value}`).join("\n"), { view: { type: "stats", stats } })];
  },
};

const gradient: Tool = {
  id: "gradient-generator",
  name: "Gradient Generator",
  category: "design",
  blurb: "Smooth CSS gradients from two or three colours, plus a wallpaper PNG.",
  keywords: ["gradient", "css gradient", "background", "wallpaper", "mesh"],
  input: { kind: "none" },
  output: "image",
  options: [
    { key: "a", label: "Colour 1", type: "text", default: "#4f8a5b" },
    { key: "b", label: "Colour 2", type: "text", default: "#8fb996" },
    { key: "c", label: "Colour 3 (optional)", type: "text", default: "#c9d77a" },
    { key: "angle", label: "Angle", type: "range", min: 0, max: 360, default: 135, suffix: "°" },
    { key: "size", label: "Image size", type: "select", default: "1920x1080", choices: ["1920x1080", "1080x1920", "1080x1080", "2560x1440"].map((v) => ({ value: v, label: v })) },
  ],
  async run(_, o) {
    const cols = [o.a, o.b, o.c].map(String).filter((c) => c.trim() && parseColor(c));
    if (cols.length < 2) throw new Error("Enter at least two colours.");
    const [w, h] = String(o.size).split("x").map(Number);
    const cv = mkc(w, h);
    const ctx = cv.getContext("2d")!;
    const ang = ((Number(o.angle) - 90) * Math.PI) / 180;
    const len = Math.abs(w * Math.cos(ang)) + Math.abs(h * Math.sin(ang));
    const g = ctx.createLinearGradient(w / 2 - (Math.cos(ang) * len) / 2, h / 2 - (Math.sin(ang) * len) / 2, w / 2 + (Math.cos(ang) * len) / 2, h / 2 + (Math.sin(ang) * len) / 2);
    cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const css = `background: linear-gradient(${o.angle}deg, ${cols.join(", ")});`;
    return [text(css, { format: "code" }), file(await canvasBlob(cv), `gradient-${w}x${h}.png`)];
  },
};

/* ================= Images ================= */

const crop: Tool = {
  id: "crop-image",
  name: "Crop Image",
  category: "images",
  blurb: "Centre-crop to 1:1, 4:5, 16:9, 3:4 or any custom ratio.",
  keywords: ["crop", "cut image", "square", "aspect ratio", "trim photo"],
  input: { kind: "files", accept: IMG, multiple: true, label: "Images" },
  output: "image",
  options: [
    { key: "ratio", label: "Ratio", type: "select", default: "1:1", choices: ["1:1", "4:5", "3:4", "4:3", "16:9", "9:16", "3:2", "2:3"].map((v) => ({ value: v, label: v })) },
    { key: "pos", label: "Keep", type: "select", default: "center", choices: [{ value: "center", label: "Centre" }, { value: "start", label: "Top / left" }, { value: "end", label: "Bottom / right" }] },
  ],
  async run(items, o) {
    const out = [];
    for (const f of needFiles(items, "an image")) {
      const bmp = await loadBitmap(f.blob);
      const [rw, rh] = String(o.ratio).split(":").map(Number);
      let w = bmp.width, h = Math.round((w * rh) / rw);
      if (h > bmp.height) (h = bmp.height), (w = Math.round((h * rw) / rh));
      const k = o.pos === "start" ? 0 : o.pos === "end" ? 1 : 0.5;
      const cv = mkc(w, h);
      cv.getContext("2d")!.drawImage(bmp, Math.round((bmp.width - w) * k), Math.round((bmp.height - h) * k), w, h, 0, 0, w, h);
      const type = f.blob.type === "image/jpeg" ? "image/jpeg" : "image/png";
      out.push(file(await canvasBlob(cv, type, 0.92), `${baseName(f.name)}-${String(o.ratio).replace(":", "x")}.${type === "image/jpeg" ? "jpg" : "png"}`));
    }
    return out;
  },
};

const filters: Tool = {
  id: "image-filters",
  name: "Photo Filters",
  category: "images",
  blurb: "Black & white, sepia, vintage, vivid, invert, blur and brightness.",
  keywords: ["filter", "black and white", "grayscale", "sepia", "invert", "brightness", "vintage", "blur"],
  input: { kind: "files", accept: IMG, multiple: true, label: "Images" },
  output: "image",
  options: [
    { key: "f", label: "Filter", type: "select", default: "grayscale(1)", choices: [
      { value: "grayscale(1)", label: "Black & white" },
      { value: "sepia(0.9)", label: "Sepia" },
      { value: "sepia(0.35) contrast(1.1) saturate(0.8) brightness(1.05)", label: "Vintage" },
      { value: "saturate(1.6) contrast(1.1)", label: "Vivid" },
      { value: "invert(1)", label: "Invert" },
      { value: "blur(6px)", label: "Blur" },
      { value: "grayscale(1) contrast(1.6) brightness(1.1)", label: "High-contrast B&W (scans)" },
    ] },
    { key: "bright", label: "Brightness", type: "range", min: 50, max: 150, default: 100, suffix: "%" },
  ],
  async run(items, o) {
    const out = [];
    for (const f of needFiles(items, "an image")) {
      const bmp = await loadBitmap(f.blob);
      const cv = mkc(bmp.width, bmp.height);
      const ctx = cv.getContext("2d")!;
      ctx.filter = `${o.f} brightness(${Number(o.bright) / 100})`;
      ctx.drawImage(bmp, 0, 0);
      out.push(file(await canvasBlob(cv, "image/jpeg", 0.92), `${baseName(f.name)}-filtered.jpg`));
    }
    return out;
  },
};

const watermarkImg: Tool = {
  id: "watermark-image",
  name: "Watermark Image",
  category: "images",
  blurb: "Stamp your name or © text on photos, in a corner or tiled.",
  keywords: ["watermark", "copyright", "stamp photo", "protect image", "logo text"],
  input: { kind: "files", accept: IMG, multiple: true, label: "Images" },
  output: "image",
  options: [
    { key: "text", label: "Text", type: "text", default: "© Khaleel" },
    { key: "pos", label: "Position", type: "select", default: "br", choices: [{ value: "br", label: "Bottom right" }, { value: "bl", label: "Bottom left" }, { value: "c", label: "Centre" }, { value: "tile", label: "Tiled" }] },
    { key: "opacity", label: "Opacity", type: "range", min: 10, max: 100, default: 55, suffix: "%" },
    { key: "size", label: "Size", type: "range", min: 2, max: 12, default: 4, suffix: "%" },
  ],
  async run(items, o) {
    const out = [];
    for (const f of needFiles(items, "an image")) {
      const bmp = await loadBitmap(f.blob);
      const cv = mkc(bmp.width, bmp.height);
      const ctx = cv.getContext("2d")!;
      ctx.drawImage(bmp, 0, 0);
      const fs = Math.max(12, Math.round((Math.min(bmp.width, bmp.height) * Number(o.size)) / 100));
      ctx.font = `600 ${fs}px system-ui, sans-serif`;
      ctx.globalAlpha = Number(o.opacity) / 100;
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = Math.max(1, fs / 14);
      const t = String(o.text);
      const tw = ctx.measureText(t).width, pad = fs;
      const draw = (x: number, y: number) => (ctx.strokeText(t, x, y), ctx.fillText(t, x, y));
      if (o.pos === "tile") {
        ctx.save();
        ctx.translate(bmp.width / 2, bmp.height / 2);
        ctx.rotate(-Math.PI / 6);
        const D = Math.hypot(bmp.width, bmp.height);
        for (let y = -D / 2; y < D / 2; y += fs * 4) for (let x = -D / 2; x < D / 2; x += tw + fs * 3) draw(x, y);
        ctx.restore();
      } else if (o.pos === "c") draw((bmp.width - tw) / 2, bmp.height / 2 + fs / 3);
      else draw(o.pos === "bl" ? pad : bmp.width - tw - pad, bmp.height - pad);
      out.push(file(await canvasBlob(cv, "image/jpeg", 0.92), `${baseName(f.name)}-wm.jpg`));
    }
    return out;
  },
};

const favicon: Tool = {
  id: "favicon-generator",
  name: "Favicon & App Icon Generator",
  category: "images",
  blurb: "One image to 16–512 px PNG icons, apple-touch-icon and the HTML tags, zipped.",
  keywords: ["favicon", "app icon", "icon sizes", "pwa icons", "apple touch icon", "website icon"],
  input: { kind: "files", accept: IMG, label: "Square image or logo" },
  output: "files",
  async run(items) {
    const [f] = needFiles(items, "an image");
    const bmp = await loadBitmap(f.blob);
    const s = Math.min(bmp.width, bmp.height);
    const sizes: [string, number][] = [["favicon-16x16.png", 16], ["favicon-32x32.png", 32], ["favicon-48x48.png", 48], ["apple-touch-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]];
    const z: Record<string, Uint8Array> = {};
    for (const [name, n] of sizes) {
      const cv = mkc(n, n);
      const ctx = cv.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, n, n);
      z[name] = new Uint8Array(await (await canvasBlob(cv)).arrayBuffer());
    }
    z["snippet.html"] = strToU8(`<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="manifest" href="/manifest.webmanifest">`);
    return [file(new Blob([zipSync(z) as BlobPart], { type: "application/zip" }), "favicons.zip")];
  },
};

/* ================= PDF ================= */

const pdfDelete: Tool = {
  id: "pdf-delete-pages",
  name: "Delete PDF Pages",
  category: "pdf",
  blurb: "Remove blank, extra or private pages from a PDF.",
  keywords: ["delete pages", "remove pages", "pdf pages", "drop page"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "pdf",
  options: [{ key: "pages", label: "Pages to delete", type: "text", default: "1", placeholder: "e.g. 2, 5-7" }],
  async run(items, o) {
    const [f] = needFiles(items, "a PDF");
    const { PDFDocument } = await pdfLib();
    const doc = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true });
    const del = parseRanges(String(o.pages), doc.getPageCount()).sort((a, b) => b - a);
    if (del.length >= doc.getPageCount()) throw new Error("That would delete every page.");
    del.forEach((i) => doc.removePage(i));
    return [file(pdfBlob(await doc.save()), `${baseName(f.name)}-trimmed.pdf`)];
  },
};

const pdfReorder: Tool = {
  id: "pdf-reorder",
  name: "Reorder / Reverse PDF Pages",
  category: "pdf",
  blurb: "Type a new page order, or flip the whole document back to front.",
  keywords: ["reorder pages", "rearrange pdf", "reverse pdf", "page order", "move pages"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "pdf",
  options: [{ key: "order", label: "New order", type: "text", default: "reverse", placeholder: "reverse, or 3,1,2,4-6" }],
  async run(items, o) {
    const [f] = needFiles(items, "a PDF");
    const { PDFDocument } = await pdfLib();
    const src = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true });
    const n = src.getPageCount();
    const spec = String(o.order).trim().toLowerCase();
    const order = spec === "reverse" ? [...Array(n).keys()].reverse() : parseRanges(spec, n);
    const out = await PDFDocument.create();
    (await out.copyPages(src, order)).forEach((p) => out.addPage(p));
    return [file(pdfBlob(await out.save()), `${baseName(f.name)}-reordered.pdf`)];
  },
};

const pdfMeta: Tool = {
  id: "pdf-metadata",
  name: "Edit PDF Title & Author",
  category: "pdf",
  blurb: "Set or wipe the title, author, subject and keywords stored in a PDF.",
  keywords: ["pdf metadata", "pdf properties", "author", "title", "remove metadata pdf"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "pdf",
  options: [
    { key: "title", label: "Title", type: "text", default: "" },
    { key: "author", label: "Author", type: "text", default: "" },
    { key: "subject", label: "Subject", type: "text", default: "" },
    { key: "keywords", label: "Keywords (comma separated)", type: "text", default: "" },
  ],
  async run(items, o) {
    const [f] = needFiles(items, "a PDF");
    const { PDFDocument } = await pdfLib();
    const doc = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
    doc.setTitle(String(o.title));
    doc.setAuthor(String(o.author));
    doc.setSubject(String(o.subject));
    doc.setKeywords(String(o.keywords).split(",").map((s) => s.trim()).filter(Boolean));
    doc.setProducer("Kitnuvo");
    doc.setCreator("Kitnuvo");
    return [file(pdfBlob(await doc.save()), f.name)];
  },
};

/* ================= Utilities ================= */

const UNITS: Record<string, Record<string, number>> = {
  length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, inch: 0.0254, ft: 0.3048, yard: 0.9144, mile: 1609.344 },
  weight: { mg: 1e-6, g: 0.001, kg: 1, tonne: 1000, oz: 0.0283495, lb: 0.453592, quintal: 100 },
  area: { "sq m": 1, "sq ft": 0.092903, "sq km": 1e6, acre: 4046.86, hectare: 10000, cent: 40.4686, "sq yard (gaj)": 0.836127 },
  volume: { ml: 0.001, l: 1, "cubic m": 1000, "US gallon": 3.78541, cup: 0.24, tsp: 0.004929, tbsp: 0.014787 },
  data: { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 },
  speed: { "m/s": 1, "km/h": 1 / 3.6, mph: 0.44704, knot: 0.514444 },
};
const unitConv: Tool = {
  id: "unit-converter",
  name: "Unit Converter",
  category: "utilities",
  blurb: "Length, weight, area (incl. cents, gaj, acres), volume, data, speed and temperature.",
  keywords: ["unit converter", "convert units", "cm to inch", "kg to lb", "acre", "cent", "celsius", "fahrenheit", "km to miles"],
  input: { kind: "none" },
  output: "text",
  options: [
    { key: "kind", label: "Measure", type: "select", default: "length", choices: [...Object.keys(UNITS), "temperature"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })) },
    { key: "value", label: "Value", type: "number", default: 1, step: 0.01 },
    { key: "from", label: "From unit", type: "text", default: "m", placeholder: "e.g. km, lb, acre, C" },
  ],
  async run(_, o) {
    const v = Number(o.value), from = String(o.from).trim();
    let stats: { label: string; value: string }[];
    const nf = (x: number) => (Math.abs(x) >= 1e6 || (Math.abs(x) < 1e-3 && x) ? x.toExponential(4) : Number(x.toFixed(4)).toLocaleString("en-IN", { maximumFractionDigits: 4 }));
    if (o.kind === "temperature") {
      const u = from.toUpperCase()[0];
      const c = u === "F" ? ((v - 32) * 5) / 9 : u === "K" ? v - 273.15 : v;
      stats = [{ label: "Celsius", value: `${nf(c)} °C` }, { label: "Fahrenheit", value: `${nf((c * 9) / 5 + 32)} °F` }, { label: "Kelvin", value: `${nf(c + 273.15)} K` }];
    } else {
      const table = UNITS[String(o.kind)];
      const key = Object.keys(table).find((k) => k.toLowerCase() === from.toLowerCase()) ?? Object.keys(table).find((k) => k.toLowerCase().startsWith(from.toLowerCase()));
      if (!key) throw new Error(`Use one of: ${Object.keys(table).join(", ")}`);
      const base = v * table[key];
      stats = Object.entries(table).map(([k, f]) => ({ label: k, value: nf(base / f) }));
    }
    return [text(stats.map((s) => `${s.label}: ${s.value}`).join("\n"), { view: { type: "stats", stats } })];
  },
};

const ageCalc: Tool = {
  id: "age-calculator",
  name: "Age & Date Difference",
  category: "utilities",
  blurb: "Exact age in years, months and days, or the gap between any two dates.",
  keywords: ["age calculator", "date difference", "days between", "how old", "birthday", "eligibility age"],
  input: { kind: "none" },
  output: "text",
  options: [
    { key: "from", label: "Date of birth / start", type: "text", default: "2007-06-15", placeholder: "YYYY-MM-DD" },
    { key: "to", label: "As on / end date", type: "text", default: "today", placeholder: "today or YYYY-MM-DD" },
  ],
  async run(_, o) {
    const a = new Date(String(o.from));
    const b = String(o.to).trim().toLowerCase() === "today" || !String(o.to).trim() ? new Date() : new Date(String(o.to));
    if (isNaN(a.getTime()) || isNaN(b.getTime())) throw new Error("Use dates like 2007-06-15.");
    const [s, e] = a <= b ? [a, b] : [b, a];
    let y = e.getFullYear() - s.getFullYear(), m = e.getMonth() - s.getMonth(), d = e.getDate() - s.getDate();
    if (d < 0) (m--, (d += new Date(e.getFullYear(), e.getMonth(), 0).getDate()));
    if (m < 0) (y--, (m += 12));
    const days = Math.floor((e.getTime() - s.getTime()) / 86400000);
    const next = new Date(e.getFullYear(), s.getMonth(), s.getDate());
    if (next < e) next.setFullYear(e.getFullYear() + 1);
    const stats = [
      { label: "Exact", value: `${y} years, ${m} months, ${d} days` },
      { label: "Total months", value: (y * 12 + m).toLocaleString("en-IN") },
      { label: "Total weeks", value: Math.floor(days / 7).toLocaleString("en-IN") },
      { label: "Total days", value: days.toLocaleString("en-IN") },
      { label: "Next anniversary in", value: `${Math.ceil((next.getTime() - e.getTime()) / 86400000)} days (${next.toLocaleDateString("en-IN", { weekday: "long" })})` },
      { label: "Born on a", value: s.toLocaleDateString("en-IN", { weekday: "long" }) },
    ];
    return [text(stats.map((x) => `${x.label}: ${x.value}`).join("\n"), { view: { type: "stats", stats } })];
  },
};

/* ================= Security ================= */

const strength: Tool = {
  id: "password-strength",
  name: "Password Strength Checker",
  category: "security",
  blurb: "Entropy, crack-time estimate and what to fix. Nothing leaves your device.",
  keywords: ["password strength", "check password", "secure password", "entropy", "crack time"],
  input: { kind: "text", placeholder: "Type a password…", sample: "Khaleel@2007" },
  output: "text",
  async run(items) {
    const p = needText(items).replace(/\n$/, "");
    let pool = 0;
    if (/[a-z]/.test(p)) pool += 26;
    if (/[A-Z]/.test(p)) pool += 26;
    if (/\d/.test(p)) pool += 10;
    if (/[^A-Za-z0-9]/.test(p)) pool += 33;
    let bits = p.length * Math.log2(Math.max(pool, 1));
    const tips: string[] = [];
    if (/(.)\1{2,}/.test(p)) (bits *= 0.8), tips.push("Avoid repeated characters.");
    if (/(19|20)\d{2}/.test(p)) (bits -= 10), tips.push("Years (like a birth year) are easy to guess.");
    if (/password|qwerty|12345|admin|welcome|india|iloveyou/i.test(p)) (bits *= 0.5), tips.push("Contains a very common word or pattern.");
    if (p.length < 12) tips.push("Use 12 or more characters. A passphrase of 4 random words is great.");
    if (pool < 60) tips.push("Mix upper and lower case, numbers and symbols.");
    bits = Math.max(0, bits);
    const secs = 2 ** bits / 1e10; // 10 billion guesses/sec offline attack
    const human = secs < 1 ? "instantly" : secs < 3600 ? `${Math.round(secs / 60)} minutes` : secs < 86400 * 365 ? `${Math.round(secs / 86400)} days` : secs < 3.15e7 * 1e6 ? `${Math.round(secs / 3.15e7).toLocaleString()} years` : "millions of years+";
    const level = bits < 35 ? "Very weak" : bits < 50 ? "Weak" : bits < 65 ? "Okay" : bits < 85 ? "Strong" : "Very strong";
    const stats = [
      { label: "Strength", value: level },
      { label: "Entropy", value: `${Math.round(bits)} bits` },
      { label: "Time to crack", value: human },
      { label: "Length", value: String(p.length) },
    ];
    return [text(`${stats.map((x) => `${x.label}: ${x.value}`).join("\n")}\n\n${tips.length ? tips.map((t) => "• " + t).join("\n") : "Looks good!"}`, { view: { type: "stats", stats: [...stats, { label: "Tips", value: tips.join(" ") || "Looks good!" }] } })];
  },
};

/* ================= Social ================= */

const thread: Tool = {
  id: "thread-splitter",
  name: "Thread Splitter",
  category: "social",
  blurb: "Split long text into numbered posts for X, Threads or LinkedIn limits.",
  keywords: ["twitter thread", "x thread", "split tweet", "280 characters", "threads", "tweet splitter"],
  input: { kind: "text", placeholder: "Paste your long post…" },
  output: "text",
  options: [
    { key: "limit", label: "Limit per post", type: "select", default: "280", choices: [{ value: "280", label: "X (280)" }, { value: "500", label: "Threads / Mastodon (500)" }, { value: "3000", label: "LinkedIn (3000)" }] },
    { key: "number", label: "Add 1/n numbering", type: "toggle", default: true },
  ],
  async run(items, o) {
    const t = needText(items).replace(/\s+/g, " ").trim();
    const limit = Number(o.limit) - (o.number ? 7 : 0);
    const posts: string[] = [];
    let cur = "";
    for (const w of t.split(" ")) {
      if ((cur + " " + w).trim().length > limit) {
        if (cur) posts.push(cur.trim());
        cur = w.length > limit ? (posts.push(w.slice(0, limit)), w.slice(limit)) : w;
      } else cur += " " + w;
    }
    if (cur.trim()) posts.push(cur.trim());
    const out = posts.map((p, i) => (o.number && posts.length > 1 ? `${p} ${i + 1}/${posts.length}` : p));
    return [text(out.join("\n\n———\n\n"), { name: `${out.length} posts` })];
  },
};

/* ================= Audio ================= */

const audioVolume: Tool = {
  id: "audio-volume",
  name: "Audio Volume & Normalise",
  category: "audio",
  blurb: "Make quiet recordings louder, or normalise peaks to a safe level.",
  keywords: ["louder", "volume booster", "normalize", "amplify", "gain", "quiet audio"],
  input: { kind: "files", accept: "audio/*,video/*", label: "Audio" },
  output: "audio",
  options: [
    { key: "mode", label: "Mode", type: "select", default: "norm", choices: [{ value: "norm", label: "Normalise to −1 dB" }, { value: "gain", label: "Fixed gain" }] },
    { key: "gain", label: "Gain (fixed mode)", type: "range", min: -20, max: 20, default: 6, suffix: " dB" },
  ],
  async run(items, o) {
    const [f] = needFiles(items, "an audio file");
    const buf = await decodeAudio(f.blob);
    let peak = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) for (const s of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(s));
    const k = o.mode === "norm" ? (peak ? 0.891 / peak : 1) : 10 ** (Number(o.gain) / 20);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = Math.max(-1, Math.min(1, d[i] * k));
    }
    return [file(encodeWav(buf), `${baseName(f.name)}-${o.mode === "norm" ? "normalised" : "gain"}.wav`)];
  },
};

const audioSpeed: Tool = {
  id: "audio-speed",
  name: "Audio Speed & Reverse",
  category: "audio",
  blurb: "Speed up lectures 1.25–2×, slow down songs, or play audio backwards.",
  keywords: ["speed up audio", "slow down", "playback speed", "reverse audio", "backwards", "lecture faster"],
  input: { kind: "files", accept: "audio/*,video/*", label: "Audio" },
  output: "audio",
  options: [
    { key: "speed", label: "Speed", type: "select", default: "1.5", choices: ["0.5", "0.75", "1", "1.25", "1.5", "1.75", "2"].map((v) => ({ value: v, label: `${v}×` })) },
    { key: "reverse", label: "Reverse", type: "toggle", default: false },
  ],
  async run(items, o, ctx) {
    const [f] = needFiles(items, "an audio file");
    const buf = await decodeAudio(f.blob);
    const sp = Number(o.speed);
    ctx.progress(0.3, "Rendering…");
    const off = new OfflineAudioContext(buf.numberOfChannels, Math.ceil(buf.length / sp), buf.sampleRate);
    const src = off.createBufferSource();
    if (o.reverse) for (let c = 0; c < buf.numberOfChannels; c++) buf.getChannelData(c).reverse();
    src.buffer = buf;
    src.playbackRate.value = sp;
    src.connect(off.destination);
    src.start();
    const out = await off.startRendering();
    return [file(encodeWav(out), `${baseName(f.name)}-${sp}x${o.reverse ? "-rev" : ""}.wav`)];
  },
};

/* ================= Files ================= */

const renamer: Tool = {
  id: "bulk-rename",
  name: "Bulk File Renamer",
  category: "files",
  blurb: "Rename many files with a pattern like Notes-{n}, then download as a zip.",
  keywords: ["rename files", "bulk rename", "batch rename", "number files", "sequence"],
  input: { kind: "files", accept: "*/*", multiple: true, label: "Files" },
  output: "files",
  options: [
    { key: "pattern", label: "Pattern", type: "text", default: "File-{n}", placeholder: "{n} number, {name} old name, {date}" },
    { key: "start", label: "Start at", type: "number", min: 0, default: 1 },
    { key: "pad", label: "Digits", type: "number", min: 1, max: 5, default: 2 },
  ],
  async run(items, o) {
    const fs = needFiles(items, "some files");
    const z: Record<string, Uint8Array> = {};
    const date = new Date().toISOString().slice(0, 10);
    for (const [i, f] of fs.entries()) {
      const ext = f.name.includes(".") ? f.name.split(".").pop() : "";
      let n = String(o.pattern).replace(/\{n\}/g, String(Number(o.start) + i).padStart(Number(o.pad), "0")).replace(/\{name\}/g, baseName(f.name)).replace(/\{date\}/g, date).replace(/[\\/:*?"<>|]/g, "_");
      if (ext) n = withExt(n + ".x", ext);
      while (z[n]) n = `${baseName(n)}_.${ext}`;
      z[n] = new Uint8Array(await f.blob.arrayBuffer());
    }
    return [file(new Blob([zipSync(z, { level: 0 }) as BlobPart], { type: "application/zip" }), "renamed.zip")];
  },
};

/* ================= Business ================= */

const percent: Tool = {
  id: "percentage-calculator",
  name: "Percentage & Discount Calculator",
  category: "business",
  blurb: "X% of Y, % change, marks percentage, discounts and profit margin in one place.",
  keywords: ["percentage", "percent", "discount", "profit margin", "marks percentage", "percent change", "markup"],
  input: { kind: "none" },
  output: "text",
  options: [
    { key: "a", label: "Value A", type: "number", default: 40, step: 0.01 },
    { key: "b", label: "Value B", type: "number", default: 50, step: 0.01 },
  ],
  async run(_, o) {
    const a = Number(o.a), b = Number(o.b);
    const f = (x: number) => (isFinite(x) ? Number(x.toFixed(2)).toLocaleString("en-IN") : "–");
    const stats = [
      { label: "A is what % of B", value: `${f((a / b) * 100)}%` },
      { label: "A% of B", value: f((a / 100) * b) },
      { label: "Change A → B", value: `${b >= a ? "+" : ""}${f(((b - a) / a) * 100)}%` },
      { label: "B after A% off", value: f(b * (1 - a / 100)) },
      { label: "Margin (cost A, price B)", value: `${f(((b - a) / b) * 100)}%` },
      { label: "Markup (cost A, price B)", value: `${f(((b - a) / a) * 100)}%` },
    ];
    return [text(stats.map((x) => `${x.label}: ${x.value}`).join("\n"), { view: { type: "stats", stats } })];
  },
};

const invoice: Tool = {
  id: "invoice-generator",
  name: "Invoice Generator (GST)",
  category: "business",
  blurb: "Type items as lines, get a clean GST invoice PDF with totals in words.",
  keywords: ["invoice", "bill", "gst invoice", "receipt", "quotation", "billing"],
  input: { kind: "text", placeholder: "Item, qty, rate\nWebsite design, 1, 15000", sample: "Website design, 1, 15000\nLogo pack, 2, 2500\nHosting (1 year), 1, 3999" },
  output: "pdf",
  options: [
    { key: "from", label: "From (your business)", type: "text", default: "Khaleel Studio, Chennai" },
    { key: "to", label: "Bill to", type: "text", default: "Client name" },
    { key: "no", label: "Invoice no.", type: "text", default: "INV-001" },
    { key: "gst", label: "GST rate", type: "select", default: "18", choices: ["0", "5", "12", "18", "28"].map((v) => ({ value: v, label: `${v}%` })) },
  ],
  async run(items, o) {
    const rows = needText(items)
      .split("\n")
      .map((l) => l.split(",").map((s) => s.trim()))
      .filter((r) => r[0])
      .map(([d, q, r]) => ({ d, q: Number(q) || 1, r: Number(String(r ?? "0").replace(/[₹,\s]/g, "")) || 0 }));
    if (!rows.length) throw new Error("Add at least one line: item, qty, rate");
    const { PDFDocument, StandardFonts, rgb } = await pdfLib();
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const ink = rgb(0.07, 0.06, 0.12), mute = rgb(0.4, 0.4, 0.47), brand = rgb(0.49, 0.36, 1);
    const tx = (s: string, x: number, y: number, size = 10, f = font, color = ink) => page.drawText(s, { x, y, size, font: f, color });
    const money = (n: number) => "Rs. " + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const right = (s: string, x: number, y: number, size = 10, f = font) => tx(s, x - f.widthOfTextAtSize(s, size), y, size, f);
    page.drawRectangle({ x: 0, y: 792, width: 595, height: 50, color: brand });
    tx("INVOICE", 40, 810, 20, bold, rgb(1, 1, 1));
    page.drawText(String(o.no), { x: 555 - bold.widthOfTextAtSize(String(o.no), 12), y: 812, size: 12, font: bold, color: rgb(1, 1, 1) });
    tx("From", 40, 760, 9, font, mute);
    tx(String(o.from), 40, 746, 11, bold);
    tx("Bill to", 320, 760, 9, font, mute);
    tx(String(o.to), 320, 746, 11, bold);
    tx(`Date: ${new Date().toLocaleDateString("en-IN")}`, 40, 726, 9, font, mute);
    let y = 690;
    page.drawRectangle({ x: 40, y: y - 6, width: 515, height: 22, color: rgb(0.95, 0.94, 1) });
    tx("Item", 48, y, 9, bold);
    right("Qty", 380, y, 9, bold);
    right("Rate", 465, y, 9, bold);
    right("Amount", 547, y, 9, bold);
    let sub = 0;
    for (const r of rows) {
      y -= 24;
      const amt = r.q * r.r;
      sub += amt;
      tx(r.d.slice(0, 55), 48, y);
      right(String(r.q), 380, y);
      right(money(r.r), 465, y);
      right(money(amt), 547, y);
      page.drawLine({ start: { x: 40, y: y - 8 }, end: { x: 555, y: y - 8 }, thickness: 0.5, color: rgb(0.9, 0.9, 0.93) });
    }
    const g = (sub * Number(o.gst)) / 100, total = sub + g;
    y -= 34;
    const line = (l: string, v: string, b = false) => (right(l, 465, y, b ? 11 : 10, b ? bold : font), right(v, 547, y, b ? 11 : 10, b ? bold : font), (y -= 18));
    line("Subtotal", money(sub));
    if (Number(o.gst)) (line(`CGST ${Number(o.gst) / 2}%`, money(g / 2)), line(`SGST ${Number(o.gst) / 2}%`, money(g / 2)));
    line("Total", money(total), true);
    tx(`Amount in words: ${inWords(Math.round(total))} rupees only`, 40, y - 14, 9, font, mute);
    tx("Generated offline with Kitnuvo", 40, 40, 8, font, mute);
    return [file(pdfBlob(await doc.save()), `${String(o.no) || "invoice"}.pdf`)];
  },
};

function inWords(n: number): string {
  const a = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const b = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const two = (x: number) => (x < 20 ? a[x] : `${b[Math.floor(x / 10)]}${x % 10 ? "-" + a[x % 10] : ""}`);
  const three = (x: number) => (x >= 100 ? `${a[Math.floor(x / 100)]} hundred${x % 100 ? " " + two(x % 100) : ""}` : two(x));
  if (!n) return "Zero";
  const parts: string[] = [];
  const cr = Math.floor(n / 1e7), lk = Math.floor((n % 1e7) / 1e5), th = Math.floor((n % 1e5) / 1000), rest = n % 1000;
  if (cr) parts.push(`${three(cr)} crore`);
  if (lk) parts.push(`${two(lk)} lakh`);
  if (th) parts.push(`${two(th)} thousand`);
  if (rest) parts.push(three(rest));
  const s = parts.join(" ");
  return s[0].toUpperCase() + s.slice(1);
}

export const BATCH2_TOOLS: Tool[] = [
  textDiff, findReplace, lorem, slugify,
  csvToSql,
  timestamp, baseConv, htmlEntities, markdownHtml, cssMinify,
  colorConv, contrast, gradient,
  crop, filters, watermarkImg, favicon,
  pdfDelete, pdfReorder, pdfMeta,
  unitConv, ageCalc,
  strength,
  thread,
  audioVolume, audioSpeed,
  renamer,
  percent, invoice,
].map((t) => ({ ...t, badge: t.badge ?? "new" }));
