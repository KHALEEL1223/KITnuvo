// Opens and saves Excel files. What can't be kept is listed, so people are told before they save over anything.
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { newSheet, type Book, type Chart, type Col, type Rule, type Sheet, type Side, type State, type Style } from "./book";
import { FN } from "./calc";
import { INDIAN, isDateFormat, isErr, readDate } from "./format";
import { cellName, colIndex, colName, FormulaError, MAXC, MAXR, parse, print, quoteSheet, type Box, type Names, type Node, type Val } from "./parse";

/* ---------- a small XML reader ---------- */
export type X = { n: string; a: Record<string, string>; c: X[]; t: string };
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export const un = (s: string) => (s.includes("&") ? s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m)) : s).replace(/_x([\dA-F]{4})_/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
const attrs = (s: string) => { const a: Record<string, string> = {}; for (const m of s.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[m[1].replace(/^(?!r:|xml:)\w+:/, "")] = un(m[2] ?? m[3]); return a; };
export function xml(s: string): X {
  const root: X = { n: "", a: {}, c: [], t: "" }, st = [root], re = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<![^>]*>|([^<]+)/g;
  for (let m; (m = re.exec(s)); ) {
    const top = st[st.length - 1];
    if (m[6] !== undefined) top.t += un(m[6]);
    else if (m[5] !== undefined) top.t += m[5];
    else if (m[2]) {
      if (m[1]) { if (st.length > 1) st.pop(); continue; }
      const x: X = { n: m[2].replace(/^\w+:/, ""), a: attrs(m[3]), c: [], t: "" };
      top.c.push(x);
      if (!m[4]) st.push(x);
    }
  }
  return root.c[0] ?? root;
}
const kid = (x: X | undefined, ...p: string[]): X | undefined => p.reduce<X | undefined>((q, n) => q?.c.find((y) => y.n === n), x);
const kids = (x: X | undefined, n: string) => x?.c.filter((y) => y.n === n) ?? [];
const deep = (x: X | undefined, n: string, o: X[] = []): X[] => { x?.c.forEach((y) => { if (y.n === n) o.push(y); deep(y, n, o); }); return o; };
const on = (x: X | undefined) => !!x && x.a.val !== "0" && x.a.val !== "false";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/\r/g, "&#13;");
export const boxOf = (s: string): Box | null => {
  const m = /^\$?([A-Z]{1,3})?\$?(\d+)?(?::\$?([A-Z]{1,3})?\$?(\d+)?)?$/i.exec(s.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const c1 = m[1] ? colIndex(m[1]) : 0, r1 = m[2] ? +m[2] - 1 : 0, two = s.includes(":"), c2 = m[3] ? colIndex(m[3]) : two || !m[1] ? MAXC - 1 : c1, r2 = m[4] ? +m[4] - 1 : two || !m[2] ? MAXR - 1 : r1;
  return { r1: Math.min(r1, r2), r2: Math.max(r1, r2), c1: Math.min(c1, c2), c2: Math.max(c1, c2) };
};
export const boxName = (b: Box) => (b.r1 === b.r2 && b.c1 === b.c2 ? cellName(b.r1, b.c1) : b.r1 === 0 && b.r2 === MAXR - 1 ? `${colName(b.c1)}:${colName(b.c2)}` : b.c1 === 0 && b.c2 === MAXC - 1 ? `${b.r1 + 1}:${b.r2 + 1}` : `${cellName(b.r1, b.c1)}:${cellName(b.r2, b.c2)}`);
const absName = (b: Box) => boxName(b).replace(/([A-Z]+)(\d+)/g, "$$$1$$$2");

/* ---------- number formats ---------- */
const BUILT: Record<number, string> = { 1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%", 11: "0.00E+00", 12: "# ?/?", 13: "# ??/??", 14: "dd/mm/yyyy", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM", 19: "h:mm:ss AM/PM", 20: "h:mm", 21: "h:mm:ss", 22: "dd/mm/yyyy h:mm", 37: "#,##0;(#,##0)", 38: "#,##0;[Red](#,##0)", 39: "#,##0.00;(#,##0.00)", 40: "#,##0.00;[Red](#,##0.00)", 41: '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)', 42: '_("₹"* #,##0_);_("₹"* (#,##0);_("₹"* "-"_);_(@_)', 43: '_(* #,##0.00_);_(* (#,##0.00);_(* "-"??_);_(@_)', 44: '_("₹"* #,##0.00_);_("₹"* (#,##0.00);_("₹"* "-"??_);_(@_)', 45: "mm:ss", 46: "[h]:mm:ss", 47: "mm:ss.0", 48: "##0.0E+0", 49: "@" };
/** Lakh commas need a long format in Excel; Kitnuvo shows it as one simple one. */
const outNf = (n: string) => { const m = /^([₹$€£¥]?)#,##,##0(\.0+)?$/.exec(n); if (m) { const c = m[1] ? `[$${m[1]}-4009]` : "", d = m[2] ?? ""; return `[>=10000000]${c}##\\,##\\,##\\,##0${d};[>=100000]${c}##\\,##\\,##0${d};${c}##,##0${d}`; } return n.replace(/^([₹€£¥])/, "[$$$1]"); };
// Indian copies of Excel store the "-" in 27-Dec-2025 as "/", which would show as slashes elsewhere.
const dash = (n: string) => (/^[^"]*\bmmm|^yyyy\/m/i.test(n) && !/[#0]/.test(n) ? n.replace(/(?<=[dmy])\/(?=[dmy])/gi, "-") : n);
const inNf = (n0: string) => { const n = dash(n0), m = /^\[>=10000000\](?:\[\$([^\]-]*)[^\]]*\]|"?([₹$€£¥])"?)?\s?#*0?#\\?,##\\?,##\\?,##0(\.0+)?;\[>=100000\]/.exec(n); return m ? `${m[1] ?? m[2] ?? ""}${INDIAN}${m[3] ?? ""}` : n; };

/* ---------- opening ---------- */
export type Opened = { st: State; styles: Style[]; lost: string[]; dirtyAll: boolean; dirty: [number, number, number][] };
const hsl = (h: string, tint: number) => {
  if (!tint) return h;
  let [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let l = (mx + mn) / 2, H = 0;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (d) H = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  l = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((H % 2) - 1)), m = l - c / 2;
  [r, g, b] = H < 1 ? [c, x, 0] : H < 2 ? [x, c, 0] : H < 3 ? [0, c, x] : H < 4 ? [0, x, c] : H < 5 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, v + m)) * 255).toString(16).padStart(2, "0")).join("");
};
const INDEXED = "000000 ffffff ff0000 00ff00 0000ff ffff00 ff00ff 00ffff 000000 ffffff ff0000 00ff00 0000ff ffff00 ff00ff 00ffff 800000 008000 000080 808000 800080 008080 c0c0c0 808080 9999ff 993366 ffffcc ccffff 660066 ff8080 0066cc ccccff 000080 ff00ff ffff00 00ffff 800080 800000 008080 0000ff 00ccff ccffff ccffcc ffff99 99ccff ff99cc cc99ff ffcc99 3366ff 33cccc 99cc00 ffcc00 ff9900 ff6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333".split(" ");

export function readBook(bytes: Uint8Array, tick?: (p: number) => void): Opened {
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error("This file is either password protected or an old .xls file. Open it in Excel, save it as .xlsx without a password, then try again.");
  let z: Record<string, Uint8Array>, total = 0;
  const seen: string[] = [];
  try {
    z = unzipSync(bytes, { filter: (f) => { seen.push(f.name); total += f.originalSize; return total < 1.5e9 && /\.(xml|rels)$/i.test(f.name) && !/^(docProps|customXml)\//.test(f.name); } });
  } catch { throw new Error("This isn't an Excel (.xlsx) file, or it is damaged."); }
  if (total >= 1.5e9) throw new Error("This file is too big to open in a browser.");
  const T = (p: string) => (z[p] ? strFromU8(z[p]) : ""), names = new Map(Object.keys(z).map((k) => [k.toLowerCase(), k])), file = (p: string) => names.get(p.toLowerCase()) ?? p;
  const rels = (p: string) => { const [, d, f] = /^(.*\/)?([^/]+)$/.exec(p)!; return Object.fromEntries(kids(xml(T(file(`${d ?? ""}_rels/${f}.rels`))), "Relationship").map((r) => { const t = r.a.Target ?? "", dir = (d ?? "").split("/").slice(0, -1); if (t.startsWith("/")) return [r.a.Id, { t: t.slice(1), type: r.a.Type ?? "", ext: r.a.TargetMode === "External" }]; if (r.a.TargetMode !== "External") for (const s of t.split("/")) { if (s === "..") dir.pop(); else if (s !== ".") dir.push(s); } return [r.a.Id, { t: r.a.TargetMode === "External" ? t : dir.join("/"), type: r.a.Type ?? "", ext: r.a.TargetMode === "External" }]; })) as Record<string, { t: string; type: string; ext: boolean }>; };
  const main = file(Object.values(rels("x").t ? {} : Object.fromEntries(kids(xml(T(file("_rels/.rels"))), "Relationship").map((r) => [r.a.Id, r.a]))).find((a) => /officeDocument$/.test(a.Type ?? ""))?.Target?.replace(/^\//, "") ?? "xl/workbook.xml");
  if (!z[main]) throw new Error(seen.some((n) => /\.bin$/i.test(n) && /workbook/i.test(n)) ? "This is an .xlsb file. Save it as .xlsx in Excel first." : "This isn't an Excel (.xlsx) file.");
  const wb = xml(T(main)), R = rels(main), find = (t: string) => file(Object.values(R).find((r) => r.type.endsWith("/" + t))?.t ?? "");
  const lost = new Set<string>(), has = (re: RegExp) => seen.some((n) => re.test(n));
  if (has(/vbaProject\.bin$/i)) lost.add("Macros");
  if (has(/pivotTables?\//i)) lost.add("Pivot tables (their numbers stay as plain values)");
  if (has(/\/media\//i)) lost.add("Pictures");
  if (has(/comments?\d*\.xml$|threadedComments/i)) lost.add("Comments and notes");
  if (has(/slicers?\//i)) lost.add("Slicers");
  if (has(/externalLinks\//i)) lost.add("Links to other workbooks (the last results are kept)");
  if (has(/activeX|ctrlProps/i)) lost.add("Buttons and form controls");
  const shift = /^(1|true)$/.test(kid(wb, "workbookPr")?.a.date1904 ?? "") ? 1462 : 0;

  /* styles */
  const sx = xml(T(find("styles"))), th = kid(xml(T(find("theme"))), "themeElements", "clrScheme"), raw = th?.c.map((c) => c.c[0]?.a.lastClr ?? c.c[0]?.a.val ?? "000000") ?? [], theme = [1, 0, 3, 2, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => raw[i] ?? "000000");
  const pal = kids(kid(sx, "colors", "indexedColors"), "rgbColor").map((c) => (c.a.rgb ?? "").slice(-6).toLowerCase());
  const color = (x?: X): string | undefined => { if (!x || x.a.auto === "1") return; const h = x.a.rgb ? x.a.rgb.slice(-6) : x.a.theme !== undefined ? theme[+x.a.theme] : x.a.indexed !== undefined && +x.a.indexed < 64 ? pal[+x.a.indexed] ?? INDEXED[+x.a.indexed] : undefined; return h && /^[\da-f]{6}$/i.test(h) ? "#" + hsl(h.toLowerCase(), +(x.a.tint ?? 0)) : undefined; };
  const font = (f?: X): Style => { const s: Style = {}; if (!f) return s; if (on(kid(f, "b"))) s.b = 1; if (on(kid(f, "i"))) s.i = 1; if (kid(f, "u") && kid(f, "u")!.a.val !== "none") s.u = 1; if (on(kid(f, "strike"))) s.k = 1; const c = color(kid(f, "color")); if (c && c !== "#000000") s.c = c; const z0 = +(kid(f, "sz")?.a.val ?? 0); if (z0 && z0 !== 11) s.z = z0; const n = kid(f, "name")?.a.val; if (n && !/^(calibri|aptos( narrow)?|arial)$/i.test(n)) s.ff = n; return s; };
  const fill = (f?: X): Style => { const p = kid(f, "patternFill"), g = kid(f, "gradientFill"); if (g) { const c = color(kid(g, "stop", "color")); return c ? { g: c } : {}; } if (!p || p.a.patternType === "none") return {}; const c = color(kid(p, "fgColor")) ?? (p.a.patternType && p.a.patternType !== "solid" ? undefined : color(kid(p, "bgColor"))); return c ? { g: c } : {}; };
  const border = (b?: X): Style => { const s: Style = {}; for (const [k, n] of [["bt", "top"], ["br", "right"], ["bb", "bottom"], ["bl", "left"]] as const) { const e = kid(b, n); if (e?.a.style && e.a.style !== "none") s[k] = [e.a.style, color(kid(e, "color")) ?? "#000000"]; } return s; };
  const fonts = kids(kid(sx, "fonts"), "font").map(font), fills = kids(kid(sx, "fills"), "fill").map(fill), borders = kids(kid(sx, "borders"), "border").map(border), codes: Record<number, string> = { ...BUILT };
  for (const n of kids(kid(sx, "numFmts"), "numFmt")) codes[+n.a.numFmtId] = inNf(n.a.formatCode ?? "");
  const nf = (id: number) => { const c = codes[id]; return !c || /^general$/i.test(c) ? undefined : c; };
  const styles: Style[] = [{}], ids = new Map([["{}", 0]]);
  const intern = (s: Style) => { const o = Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))), k = JSON.stringify(o); let i = ids.get(k); if (i === undefined) (i = styles.push(o as Style) - 1, ids.set(k, i)); return i; };
  const align = (a?: X): Style => ({ ...(a?.a.horizontal === "center" || a?.a.horizontal === "centerContinuous" ? { h: "c" as const } : a?.a.horizontal === "right" ? { h: "r" as const } : a?.a.horizontal === "left" ? { h: "l" as const } : {}), ...(a?.a.vertical === "top" ? { v: "t" as const } : a?.a.vertical === "center" ? { v: "m" as const } : {}), ...(a?.a.wrapText === "1" || a?.a.wrapText === "true" ? { w: 1 as const } : {}) });
  const xf = kids(kid(sx, "cellXfs"), "xf").map((x) => intern({ ...fonts[+(x.a.fontId ?? 0)], ...fills[+(x.a.fillId ?? 0)], ...borders[+(x.a.borderId ?? 0)], ...align(kid(x, "alignment")), n: nf(+(x.a.numFmtId ?? 0)) }));
  const isDate = xf.map((i) => isDateFormat(styles[i].n));
  const dxf = kids(kid(sx, "dxfs"), "dxf").map((d): Style => { const p = kid(d, "fill", "patternFill"), g = color(kid(p, "bgColor")) ?? color(kid(p, "fgColor")), n = kid(d, "numFmt")?.a.formatCode; return { ...font(kid(d, "font")), ...(g && { g }), ...border(kid(d, "border")), ...(n && { n }) }; });

  /* words */
  const strings: string[] = [], ss = T(find("sharedStrings"));
  if (ss) { const clean = ss.replace(/<(\/?)\w+:/g, "<$1"), re = /<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g; for (let m; (m = re.exec(clean)); ) { const b = m[1] ?? ""; if (/<r>[\s\S]*<rPr>/.test(b) && /<r>[\s\S]*<r>/.test(b)) lost.add("Mixed fonts or colours inside one cell"); let s = ""; for (const t of b.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*?(?:\/>|>([^<]*)<\/t>)/g)) s += un(t[1] ?? ""); strings.push(s); } }

  /* sheets */
  const defs = kids(kid(wb, "sheets"), "sheet").filter((s) => { const r = R[s.a["r:id"] ?? ""]; if (r && !/\/worksheet$/.test(r.type)) lost.add("Chart sheets"); return r && /\/worksheet$/.test(r.type) && z[file(r.t)]; });
  if (!defs.length) throw new Error("This workbook has no sheets to show.");
  const sheets = defs.map((d, i) => newSheet(i + 1, d.a.name ?? `Sheet${i + 1}`));
  defs.forEach((d, i) => { if (d.a.state && d.a.state !== "visible") sheets[i].hid = true; });
  const byName = new Map(sheets.map((s) => [s.name.toLowerCase(), s.id])), nm: Names = { id: (n) => byName.get(n.toLowerCase()), name: (i) => sheets[i - 1]?.name };
  const st: State = { sheets, names: {}, at: Math.min(sheets.length - 1, Math.max(0, +(kid(wb, "bookViews", "workbookView")?.a.activeTab ?? 0))) };
  if (sheets[st.at].hid) st.at = Math.max(0, sheets.findIndex((s) => !s.hid));
  const tables = new Map<string, { s: number; b: Box; cols: string[]; head: number; foot: number }>();
  defs.forEach((d, i) => { for (const r of Object.values(rels(file(R[d.a["r:id"]].t)))) if (/\/table$/.test(r.type)) { const t = xml(T(file(r.t))), b = boxOf(t.a.ref ?? ""); if (b) tables.set((t.a.displayName ?? t.a.name ?? "").toLowerCase(), { s: i + 1, b, cols: kids(kid(t, "tableColumns"), "tableColumn").map((c) => c.a.name ?? ""), head: +(t.a.headerRowCount ?? 1), foot: +(t.a.totalsRowCount ?? 0) }); } });
  /** Table1[Amount] becomes the cells it stands for. */
  const plainRefs = (f: string, s: number, row: number) => (tables.size && f.includes("[") ? f.replace(/([\p{L}_][\p{L}\p{N}_.]*)\[((?:[^[\]]|\[[^[\]]*\])*)\]/gu, (m, name: string, inner: string) => {
    const t = tables.get(name.toLowerCase());
    if (!t) return m;
    const bits = inner.includes("[") ? [...inner.matchAll(/\[([^[\]]*)\]/g)].map((q) => q[1]) : inner ? [inner] : [], tag = bits.filter((q) => q[0] === "#").map((q) => q.toLowerCase()), cs = bits.filter((q) => q[0] !== "#").map((q) => t.cols.findIndex((c) => c.toLowerCase() === q.replace(/^@/, "").replace(/'(.)/g, "$1").toLowerCase()));
    if (cs.includes(-1)) return m;
    const here = tag.includes("#this row") || /^@/.test(inner), c1 = cs.length ? Math.min(...cs) : 0, c2 = cs.length ? Math.max(...cs) : t.cols.length - 1, top = t.b.r1 + t.head, end = t.b.r2 - t.foot;
    const [a, b] = here ? [row, row] : tag.includes("#all") ? [t.b.r1, t.b.r2] : tag.includes("#headers") ? [t.b.r1, tag.includes("#data") ? end : t.b.r1] : tag.includes("#totals") ? [tag.includes("#data") ? top : t.b.r2, t.b.r2] : [top, end];
    return `${t.s === s ? "" : quoteSheet(sheets[t.s - 1].name) + "!"}${absName({ r1: a, r2: b, c1: t.b.c1 + c1, c2: t.b.c1 + c2 })}`;
  }) : f);
  const dirty: [number, number, number][] = [];
  let unread = 0;
  const known = (n: Node): boolean => (n.t === "f" ? n.n in FN && n.a.every(known) : n.t === "o" ? known(n.l) && known(n.r) : n.t === "u" || n.t === "p" || n.t === "g" ? known(n.x) : true);
  const small = (s: string, r: number, c: number) => { try { return parse(s, r, c, nm); } catch { return undefined; } };
  for (const d of kids(kid(wb, "definedNames"), "definedName")) { const n = d.a.name ?? ""; if (/^_xlnm\./i.test(n)) continue; const p = small(plainRefs(d.t, 0, 0), 0, 0); if (p) st.names[n.toUpperCase()] = p; }

  defs.forEach((d, si) => {
    const sh = sheets[si], path = file(R[d.a["r:id"]].t), rl = rels(path);
    let src = T(path);
    if (/<\w+:worksheet[\s>]/.test(src.slice(0, 2000))) src = src.replace(/<(\/?)(?!mc:|x14)\w+:/g, "<$1");
    const a0 = src.indexOf("<sheetData"), a1 = src.indexOf("</sheetData>", a0), body = a0 < 0 || a1 < 0 ? "" : src.slice(src.indexOf(">", a0) + 1, a1);
    const top = xml(a0 < 0 ? src : src.slice(0, a0) + (a1 < 0 ? src.slice(src.indexOf(">", a0) + 1) : src.slice(a1 + 12)));
    delete z[path];
    for (const c of kids(kid(top, "cols"), "col")) {
      const lo = +(c.a.min ?? 1) - 1, hi = Math.min(MAXC, +(c.a.max ?? 1)) - 1, w = +(c.a.width ?? 0), s = xf[+(c.a.style ?? 0)] ?? 0;
      if (c.a.outlineLevel) lost.add("Grouped rows and columns");
      for (let i = lo; i <= Math.min(hi, lo + 1000); i++) { if (w) sh.w[i] = Math.round(w * 7 + 5); if (s) sh.cs[i] = s; if (c.a.hidden === "1") sh.hideC[i] = 1; }
    }
    /* cells */
    const cols: Col[] = [], shared: Record<string, { n: Node }> = {}, blocks: Box[] = [];
    let i = 0, r = -1, c = -1;
    const n = body.length, step = Math.max(1, Math.floor(n / 20));
    let mark = step;
    const attr = (s: string, k: string) => { const p = s.indexOf(` ${k}="`); if (p < 0) return undefined; const q = p + k.length + 3; return s.slice(q, s.indexOf('"', q)); };
    while (i < n) {
      const lt = body.indexOf("<", i);
      if (lt < 0) break;
      const gt = body.indexOf(">", lt), ch = body.charCodeAt(lt + 1);
      if (gt < 0) break;
      if (lt > mark) (mark += step, tick?.((si + lt / n) / defs.length));
      if (ch === 114 && body.startsWith("<row", lt)) {
        const h = body.slice(lt, gt), rr = attr(h, "r");
        r = rr ? +rr - 1 : r + 1; c = -1;
        if (/ (hidden|customHeight|outlineLevel)="/.test(h)) { if (attr(h, "hidden") === "1") sh.hideR[r] = 1; if (attr(h, "customHeight") === "1" && attr(h, "ht")) sh.hts[r] = Math.round(+attr(h, "ht")! * 4 / 3); if (attr(h, "outlineLevel")) lost.add("Grouped rows and columns"); }
        i = gt + 1; continue;
      }
      if (ch !== 99) { i = gt + 1; continue; }
      const h = body.slice(lt, gt), rf = attr(h, "r"), self = body.charCodeAt(gt - 1) === 47;
      if (rf) { const m = /^([A-Z]+)(\d+)$/.exec(rf); if (m) { c = colIndex(m[1]); r = +m[2] - 1; } else c++; } else c++;
      const end = self ? gt : body.indexOf("</c>", gt), inner = self ? "" : body.slice(gt + 1, end);
      i = self ? gt + 1 : end + 4;
      if (r < 0 || r >= MAXR || c < 0 || c >= MAXC) continue;
      const col = (cols[c] ??= { v: [] }), xs = +(attr(h, "s") ?? 0), sid = xf[xs] ?? 0, t = attr(h, "t") ?? "n";
      if (sid || sh.cs[c]) { col.s ??= []; while (col.s.length < r) col.s.push(sh.cs[c] ?? 0); col.s[r] = sid; }
      if (!inner) continue;
      const va = inner.indexOf("<v"), vb = va < 0 ? -1 : inner.indexOf(">", va), vt = va < 0 || inner.charCodeAt(vb - 1) === 47 ? undefined : inner.slice(vb + 1, inner.indexOf("</v>", vb));
      let v: Val = null;
      if (t === "s") v = vt === undefined ? null : strings[+vt] ?? "";
      else if (t === "inlineStr") v = [...inner.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*?(?:\/>|>([^<]*)<\/t>)/g)].map((m) => un(m[1] ?? "")).join("");
      else if (vt === undefined) v = null;
      else if (t === "b") v = vt === "1" || vt === "true";
      else if (t === "e") v = { e: un(vt) };
      else if (t === "str") v = un(vt);
      else if (t === "d") v = (readDate(vt.replace(/Z$/, ""))?.v as number) ?? un(vt);
      else { v = vt.trim() === "" ? null : +vt; if (typeof v === "number" && Number.isNaN(v)) v = un(vt); else if (shift && typeof v === "number" && isDate[xs]) v += shift; }
      const fa = inner.indexOf("<f");
      if (fa >= 0) {
        const fg = inner.indexOf(">", fa), fh = inner.slice(fa, fg), empty = inner.charCodeAt(fg - 1) === 47, text = empty ? "" : un(inner.slice(fg + 1, inner.indexOf("</f>", fg))), ft = attr(fh, "t"), si0 = attr(fh, "si");
        let node: Node | undefined;
        if (ft === "dataTable") lost.add("What-if data tables (the last results are kept)");
        else if (ft === "shared" && !text) node = shared[si0 ?? ""]?.n;
        else if (text) {
          try { node = parse(plainRefs(text, sh.id, r), r, c, nm); } catch (e) { if (!(e instanceof FormulaError)) throw e; unread++; }
          if (node && ft === "shared") shared[si0 ?? ""] = { n: node };
        }
        if (node) {
          const ok = known(node);
          const arr = ft === "array";
          if (arr) { const b = boxOf(attr(fh, "ref") ?? ""); if (b && (b.r1 !== b.r2 || b.c1 !== b.c2)) blocks.push(b); }
          col.f ??= [];
          while (col.f.length < r) col.f.push(undefined);
          col.f[r] = { n: node, ...(!arr && { one: true }), ...(!ok && v !== null && { keep: v }) };
          if (v === null) dirty.push([sh.id, r, c]);
        }
      }
      if (v !== null) { while (col.v.length < r) col.v.push(null); col.v[r] = v; }
    }
    for (const b of blocks) for (let q = b.c1; q <= b.c2; q++) for (let p = b.r1; p <= b.r2; p++) if ((p !== b.r1 || q !== b.c1) && cols[q] && !cols[q].f?.[p] && p < cols[q].v.length) cols[q].v[p] = null;
    if (blocks.length) for (const b of blocks) dirty.push([sh.id, b.r1, b.c1]);
    sh.cols = Array.from({ length: cols.length }, (_, k) => cols[k]);

    /* everything around the cells */
    const view = kid(top, "sheetViews", "sheetView"), pane = kid(view, "pane");
    if (pane && /frozen/i.test(pane.a.state ?? "")) { sh.fr = +(pane.a.ySplit ?? 0); sh.fc = +(pane.a.xSplit ?? 0); }
    if (view?.a.showGridLines === "0") sh.grid = false;
    const tab = color(kid(top, "sheetPr", "tabColor"));
    if (tab) sh.tab = tab;
    sh.merges = kids(kid(top, "mergeCells"), "mergeCell").flatMap((m) => boxOf(m.a.ref ?? "") ?? []);
    if (kid(top, "sheetProtection")) lost.add("Sheet protection");
    const af = kid(top, "autoFilter"), ab = af && boxOf(af.a.ref ?? "");
    if (ab) {
      sh.filter = { ...ab, on: {} };
      sh.out = { ...sh.hideR };
      for (const f of kids(af, "filterColumn")) {
        const k = ab.c1 + +(f.a.colId ?? 0), fs = kid(f, "filters"), cf = kids(kid(f, "customFilters"), "customFilter");
        if (cf.length === 1) sh.filter.on[k] = { op: ({ greaterThan: ">", greaterThanOrEqual: ">=", lessThan: "<", lessThanOrEqual: "<=", notEqual: "<>", equal: "=" } as Record<string, string>)[cf[0].a.operator ?? "equal"], a: cf[0].a.val ?? "" };
        else if (fs && !kids(fs, "dateGroupItem").length) sh.filter.on[k] = { op: "in", keep: kids(fs, "filter").map((q) => q.a.val ?? "").concat(fs.a.blank === "1" ? [""] : []) };
        else { lost.add("Some filter settings (hidden rows stay hidden)"); }
      }
      if (Object.keys(sh.filter.on).length === kids(af, "filterColumn").length) { for (let q = ab.r1; q <= ab.r2; q++) delete sh.hideR[q]; } else sh.out = {};
    }
    const cfs: { p: number; r: Rule }[] = [];
    for (const g of kids(top, "conditionalFormatting")) {
      const at = (g.a.sqref ?? "").split(/\s+/).flatMap((q) => boxOf(q) ?? []);
      if (!at.length) continue;
      for (const q of kids(g, "cfRule")) {
        const F0 = kids(q, "formula").map((f) => f.t), P = (s?: string) => (s === undefined ? undefined : small(plainRefs(s, sh.id, at[0].r1), at[0].r1, at[0].c1)), base = { id: cfs.length + 1, at, style: dxf[+(q.a.dxfId ?? -1)] ?? {}, ...(q.a.stopIfTrue === "1" && { stop: true }) };
        let rule: Rule | undefined;
        if (q.a.type === "cellIs") { const fa = P(F0[0]); if (fa) rule = { ...base, k: "cell", op: ({ greaterThan: ">", greaterThanOrEqual: ">=", lessThan: "<", lessThanOrEqual: "<=", notEqual: "<>", equal: "=", between: "between", notBetween: "outside" } as Record<string, string>)[q.a.operator ?? "equal"], fa, fb: P(F0[1]) }; }
        else if (/^(containsText|notContainsText|beginsWith|endsWith)$/.test(q.a.type ?? "") && q.a.text) rule = { ...base, k: "text", op: ({ containsText: "has", notContainsText: "hasnt", beginsWith: "starts", endsWith: "ends" } as Record<string, string>)[q.a.type!], a: q.a.text };
        else if (q.a.type === "top10") rule = { ...base, k: "top", op: q.a.bottom === "1" ? "bottom" : "top", a: q.a.rank ?? "10", b: q.a.percent === "1" ? "%" : "" };
        else if (q.a.type === "aboveAverage") rule = { ...base, k: "avg", op: q.a.aboveAverage === "0" ? "below" : "above" };
        else if (q.a.type === "duplicateValues" || q.a.type === "uniqueValues") rule = { ...base, k: "dup", op: q.a.type === "uniqueValues" ? "unique" : "dup" };
        else if (q.a.type === "containsBlanks" || q.a.type === "notContainsBlanks") rule = { ...base, k: "blank", op: q.a.type === "containsBlanks" ? "is" : "isnt" };
        else if (q.a.type === "colorScale") { const cs = kids(kid(q, "colorScale"), "color").map((k) => color(k) ?? "#ffffff"); if (cs.length > 1) rule = { ...base, k: "scale", colors: cs }; }
        else if (q.a.type === "dataBar") rule = { ...base, k: "bar", colors: [color(kid(q, "dataBar", "color")) ?? "#638ec6"] };
        else if (F0[0]) { const fa = P(F0[0]); if (fa) rule = { ...base, k: "formula", fa }; }
        if (rule) cfs.push({ p: +(q.a.priority ?? 999), r: rule }); else lost.add("Some colour rules, such as icon sets");
      }
    }
    sh.rules = cfs.sort((p, q) => p.p - q.p).map((q) => q.r);
    for (const h of kids(kid(top, "hyperlinks"), "hyperlink")) { const b = boxOf(h.a.ref ?? ""), u = rl[h.a["r:id"] ?? ""]?.t; if (b && (u || h.a.location)) sh.extra.push({ k: "link", at: b, d: (u ?? "") + (h.a.location ? "#" + h.a.location : "") }); }
    for (const v of kids(kid(top, "dataValidations"), "dataValidation")) {
      const at = (v.a.sqref ?? "").split(/\s+/).flatMap((q) => boxOf(q) ?? []), { sqref: _, ...rest } = v.a;
      void _;
      for (const b of at) { const f = [kid(v, "formula1"), kid(v, "formula2")].flatMap((q) => (q?.t ? small(plainRefs(q.t, sh.id, at[0].r1), at[0].r1, at[0].c1) ?? [] : [])); sh.extra.push({ k: "rule", at: b, d: JSON.stringify(rest), n: f }); }
    }
    const ext = src.slice(a1 < 0 ? 0 : a1);
    if (/sparklineGroup/.test(ext)) lost.add("Small charts inside cells (sparklines)");
    if (/<x14:dataValidation\b/.test(ext)) lost.add("Some drop-down lists");
    const dr = kid(top, "drawing")?.a["r:id"], dp = dr && rl[dr] ? file(rl[dr].t) : "";
    if (dp) {
      const D = xml(T(dp)), dl = rels(dp);
      for (const an of D.c) {
        if (kid(an, "sp") || kid(an, "cxnSp") || kid(an, "grpSp")) lost.add("Shapes and text boxes");
        const gf = kid(an, "graphicFrame"), cr = deep(gf, "chart")[0]?.a["r:id"];
        if (!gf) continue;
        const ch0 = cr && dl[cr] ? readChart(xml(T(file(dl[cr].t))), nm, sh.id) : null;
        if (!ch0) { lost.add("Some charts"); continue; }
        const f = kid(an, "from"), t = kid(an, "to"), ex = kid(an, "ext"), N = (x: X | undefined, k: string) => +(kid(x, k)?.t ?? 0), w = (k: number) => sh.w[k] ?? 64, h = (k: number) => sh.hts[k] ?? 24;
        let W = ex ? +(ex.a.cx ?? 0) / 9525 : 0, H = ex ? +(ex.a.cy ?? 0) / 9525 : 0;
        if (t) { for (let k = N(f, "col"); k < N(t, "col"); k++) W += w(k); for (let k = N(f, "row"); k < N(t, "row"); k++) H += h(k); W += (N(t, "colOff") - N(f, "colOff")) / 9525; H += (N(t, "rowOff") - N(f, "rowOff")) / 9525; }
        sh.charts.push({ ...ch0, id: sh.charts.length + 1, r: N(f, "row"), c: N(f, "col"), w: Math.max(240, Math.round(W || 480)), h: Math.max(160, Math.round(H || 300)) });
      }
    }
    tick?.((si + 1) / defs.length);
  });
  if (unread) lost.add("Some formulas Kitnuvo can't read (their last results are kept as plain values)");
  return { st, styles, lost: [...lost], dirtyAll: kid(wb, "calcPr")?.a.fullCalcOnLoad === "1", dirty };
}
function readChart(x: X, nm: Names, self: number): Omit<Chart, "id" | "r" | "c" | "w" | "h"> | null {
  const plot = kid(x, "chart", "plotArea"), all = plot?.c.filter((q) => /Chart$/.test(q.n)) ?? [];
  if (all.length !== 1) return null;
  const g = all[0], kind = ({ barChart: kid(g, "barDir")?.a.val === "bar" ? "hbar" : "bar", lineChart: "line", areaChart: "area", pieChart: "donut", doughnutChart: "donut", scatterChart: "scatter" } as Record<string, Chart["kind"]>)[g.n];
  if (!kind) return null;
  const ref = (f?: string) => { if (!f) return null; try { const n = parse(f, 0, 0, nm); return n.t === "a" ? { s: n.s ?? self, r1: n.r1, r2: n.r2, c1: n.c1, c2: n.c2 } : n.t === "r" ? { s: n.s ?? self, r1: n.r, r2: n.r, c1: n.c, c2: n.c } : null; } catch { return null; } };
  const F = (s: X, k: string) => ref((kid(s, k, "numRef", "f") ?? kid(s, k, "strRef", "f"))?.t), sr = kids(g, "ser").map((s) => ({ v: F(s, kind === "scatter" ? "yVal" : "val"), c: F(s, kind === "scatter" ? "xVal" : "cat"), t: F(s, "tx") }));
  const a = sr[0];
  if (!a?.v) return null;
  const byRow = a.v.r1 === a.v.r2 && a.v.c2 > a.v.c1, sheet = a.v.s;
  const lo = byRow ? "r1" : "c1", s1 = byRow ? "c1" : "r1", s2 = byRow ? "c2" : "r2";
  for (let i = 0; i < sr.length; i++) if (!sr[i].v || sr[i].v!.s !== sheet || sr[i].v![lo] !== a.v[lo] + i || sr[i].v![s1] !== a.v[s1] || sr[i].v![s2] !== a.v[s2]) return null;
  const labels = !!a.c && a.c.s === sheet && a.c[lo] === a.v[lo] - 1, head = sr.every((s) => s.t && s.t.s === sheet && s.t[s1] === a.v![s1] - 1);
  if (a.c && !labels) return null;
  const n = sr.length, L = a.v[lo] - (labels ? 1 : 0), top = a.v[s1] - (head ? 1 : 0);
  const data = byRow ? { r1: L, r2: a.v.r1 + n - 1, c1: top, c2: a.v.c2 } : { c1: L, c2: a.v.c1 + n - 1, r1: top, r2: a.v.r2 };
  return { kind, data, src: sheet, ...(byRow && { byRow }), head, labels, title: deep(kid(x, "chart", "title"), "t").map((t) => t.t).join("") };
}

/* ---------- saving ---------- */
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", PK = "http://schemas.openxmlformats.org/package/2006";
const SPREAD = new Set("UNIQUE SORT SORTBY FILTER SEQUENCE RANDARRAY TAKE DROP VSTACK HSTACK TOCOL TOROW TEXTSPLIT CHOOSECOLS CHOOSEROWS TRANSPOSE FREQUENCY".split(" "));
/** Would older rules pick one cell out of a range here? Then the formula has to be saved as an array formula. */
export function wantsArray(n: Node, inside = false): boolean {
  const many = (x: Node): boolean => (x.t === "a" ? true : x.t === "m" ? true : x.t === "g" || x.t === "u" || x.t === "p" ? many(x.x) : x.t === "o" ? many(x.l) || many(x.r) : x.t === "f" ? SPREAD.has(x.n) || (!!FN[x.n]?.lift && x.a.some(many)) : false);
  switch (n.t) {
    case "u": case "p": return (!inside && many(n.x)) || wantsArray(n.x, inside);
    case "g": return wantsArray(n.x, inside);
    case "o": return (!inside && (many(n.l) || many(n.r))) || wantsArray(n.l, inside) || wantsArray(n.r, inside);
    case "f": { const q = inside || n.n === "SUMPRODUCT"; if (SPREAD.has(n.n)) return true; if (!q && (FN[n.n]?.lift || n.n === "IF" || n.n === "IFERROR" || n.n === "IFNA") && n.a.some(many)) return true; return n.a.some((x, i) => (!q && /^(COUNTIFS?|SUMIFS?|AVERAGEIFS?|MATCH|VLOOKUP|HLOOKUP|XLOOKUP)$/.test(n.n) && i === (/^(MATCH|VLOOKUP|HLOOKUP|XLOOKUP)$/.test(n.n) ? 0 : 1) && many(x)) || wantsArray(x, q)); }
    default: return false;
  }
}
const argb = (c: string) => "FF" + c.slice(1).toUpperCase();

export function writeBook(b: Book, tick?: (p: number) => void): Uint8Array {
  const f: Record<string, Uint8Array> = {}, types: string[] = [], add = (p: string, s: string, type?: string) => { f[p] = strToU8(HEAD + s); if (type) types.push(`<Override PartName="/${p}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`); };
  const relX = (l: [string, string, boolean?][]) => `<Relationships xmlns="${PK}/relationships">${l.map(([t, p, e], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${t}" Target="${esc(p)}"${e ? ' TargetMode="External"' : ""}/>`).join("")}</Relationships>`;
  /* styles */
  const uniq = (first: string[]) => { const l = [...first], m = new Map(l.map((s, i) => [s, i])); return { l, id: (s: string) => { let i = m.get(s); if (i === undefined) (i = l.push(s) - 1, m.set(s, i)); return i; } }; };
  const fontX = (s: Style, dx = false) => `<font>${s.b ? "<b/>" : ""}${s.i ? "<i/>" : ""}${s.k ? "<strike/>" : ""}${s.u ? "<u/>" : ""}${dx ? "" : `<sz val="${s.z ?? 11}"/>`}${s.c ? `<color rgb="${argb(s.c)}"/>` : ""}${dx ? "" : `<name val="${esc(s.ff ?? "Calibri")}"/>`}</font>`;
  const side = (n: string, s?: Side) => (s ? `<${n} style="${s[0]}"><color rgb="${argb(s[1])}"/></${n}>` : `<${n}/>`), borderX = (s: Style, dx = false) => `<border>${side("left", s.bl)}${side("right", s.br)}${side("top", s.bt)}${side("bottom", s.bb)}${dx ? "" : "<diagonal/>"}</border>`;
  const fonts = uniq([fontX({})]), fills = uniq(['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']), borders = uniq([borderX({})]), nfs = uniq([]), dx: string[] = [];
  const nfId = (n?: string) => { if (!n) return 0; const o = outNf(n), k = Object.entries(BUILT).find(([i, v]) => v === o && +i !== 14 && +i !== 22 && !(+i >= 41 && +i <= 44)); return k ? +k[0] : 164 + nfs.id(o); };
  const xfs = b.styles.map((s) => { const fo = fonts.id(fontX(s)), fi = s.g ? fills.id(`<fill><patternFill patternType="solid"><fgColor rgb="${argb(s.g)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0, bo = borders.id(borderX(s)), nf = nfId(s.n), al = s.h || s.v || s.w; return `<xf numFmtId="${nf}" fontId="${fo}" fillId="${fi}" borderId="${bo}" xfId="0"${nf ? ' applyNumberFormat="1"' : ""}${fo ? ' applyFont="1"' : ""}${fi ? ' applyFill="1"' : ""}${bo ? ' applyBorder="1"' : ""}${al ? ` applyAlignment="1"><alignment${s.h ? ` horizontal="${{ l: "left", c: "center", r: "right" }[s.h]}"` : ""}${s.v ? ` vertical="${s.v === "t" ? "top" : "center"}"` : ""}${s.w ? ' wrapText="1"' : ""}/></xf>` : "/>"}`; });
  const dxId = (s: Style) => dx.push(`<dxf>${s.b || s.i || s.u || s.k || s.c ? fontX(s, true) : ""}${s.n ? `<numFmt numFmtId="${164 + nfs.id(outNf(s.n))}" formatCode="${esc(outNf(s.n))}"/>` : ""}${s.g ? `<fill><patternFill><bgColor rgb="${argb(s.g)}"/></patternFill></fill>` : ""}${s.bt || s.bb || s.bl || s.br ? borderX(s, true) : ""}</dxf>`) - 1;
  /* words */
  const words = uniq([]);
  let uses = 0, dynamic = false, charts = 0;
  const { sheets } = b.st, nm = b.names, spills = new Map(b.ghosts().map((g) => [`${g.s},${g.r},${g.c}`, g]));
  const filterNames: string[] = [];
  sheets.forEach((sh, si) => {
    const o: string[] = [], size = b.size(sh, true), rl: [string, string, boolean?][] = [], u = { r: Math.max(1, size.rows), c: Math.max(1, size.cols) };
    o.push(`<worksheet xmlns="${MAIN}" xmlns:r="${REL}">${sh.tab ? `<sheetPr><tabColor rgb="${argb(sh.tab)}"/></sheetPr>` : ""}<dimension ref="A1:${cellName(u.r - 1, u.c - 1)}"/><sheetViews><sheetView${sh.grid === false ? ' showGridLines="0"' : ""}${si === b.st.at ? ' tabSelected="1"' : ""} workbookViewId="0">`);
    if (sh.fr || sh.fc) { const p = sh.fr && sh.fc ? "bottomRight" : sh.fr ? "bottomLeft" : "topRight"; o.push(`<pane${sh.fc ? ` xSplit="${sh.fc}"` : ""}${sh.fr ? ` ySplit="${sh.fr}"` : ""} topLeftCell="${cellName(sh.fr, sh.fc)}" activePane="${p}" state="frozen"/><selection pane="${p}"/>`); }
    o.push(`</sheetView></sheetViews><sheetFormatPr defaultColWidth="13.57" defaultRowHeight="18" customHeight="1"/>`);
    const cw = [...new Set([...Object.keys(sh.w), ...Object.keys(sh.hideC), ...Object.keys(sh.cs)].map(Number))].sort((p, q) => p - q);
    if (cw.length) o.push(`<cols>${cw.map((c) => `<col min="${c + 1}" max="${c + 1}" width="${(((sh.w[c] ?? 100) - 5) / 7).toFixed(2)}" customWidth="1"${sh.cs[c] ? ` style="${sh.cs[c]}"` : ""}${sh.hideC[c] ? ' hidden="1"' : ""}/>`).join("")}</cols>`);
    o.push("<sheetData>");
    const extraRows = Math.max(size.rows, ...Object.keys(sh.hts).map((r) => +r + 1), ...Object.keys(sh.hideR).map((r) => +r + 1), 0), cn = sh.cols.map((_, c) => colName(c));
    for (let r = 0; r < extraRows; r++) {
      let row = "";
      for (let c = 0; c < Math.max(sh.cols.length, size.cols); c++) {
        const col = sh.cols[c], fm = col?.f?.[r], v = col?.v[r] ?? (r < size.rows ? b.get(sh, r, c) : null), s = col?.s?.[r] ?? sh.cs[c] ?? 0;
        if (v === null && !fm && !(col?.s && col.s[r] !== undefined && s)) continue;
        const at = `<c r="${cn[c] ?? colName(c)}${r + 1}"${s ? ` s="${s}"` : ""}`;
        let fx = "", cm = "";
        if (fm) {
          const sp = spills.get(`${sh.id},${r},${c}`), txt = esc(print(fm.n, r, c, nm, true));
          if (!fm.one && (sp || wantsArray(fm.n))) { fx = `<f t="array" ref="${boxName({ r1: r, c1: c, r2: r + (sp?.h ?? 1) - 1, c2: c + (sp?.w ?? 1) - 1 })}">${txt}</f>`; cm = ' cm="1"'; dynamic = true; } else fx = `<f>${txt}</f>`;
        }
        if (v === null) row += fx ? `${at}>${fx}</c>` : `${at}/>`;
        else if (typeof v === "number") row += `${at}${cm}>${fx}<v>${v}</v></c>`;
        else if (typeof v === "boolean") row += `${at}${cm} t="b">${fx}<v>${v ? 1 : 0}</v></c>`;
        else if (isErr(v)) row += `${at}${cm} t="e">${fx}<v>${/^#(CIRC|SPILL|CALC)!$/.test(v.e) ? "#VALUE!" : v.e}</v></c>`;
        else if (fx) row += `${at}${cm} t="str">${fx}<v>${esc(v)}</v></c>`;
        else { uses++; row += `${at} t="s"><v>${words.id(v)}</v></c>`; }
      }
      const hide = sh.hideR[r] || sh.out[r], ht = sh.hts[r];
      if (row || hide || ht) o.push(`<row r="${r + 1}"${ht ? ` ht="${(ht * 0.75).toFixed(2)}" customHeight="1"` : ""}${hide ? ' hidden="1"' : ""}>${row}</row>`);
      if (r % 5000 === 0) tick?.((si + r / extraRows) / sheets.length);
    }
    o.push("</sheetData>");
    if (sh.filter) {
      const { on: cond, ...bx } = sh.filter;
      filterNames.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${si}" hidden="1">${esc(quoteSheet(sh.name))}!${absName(bx)}</definedName>`);
      o.push(`<autoFilter ref="${boxName(bx)}">${Object.entries(cond).map(([c, q]) => { const id = +c - bx.c1, OP: Record<string, string> = { ">": "greaterThan", ">=": "greaterThanOrEqual", "<": "lessThan", "<=": "lessThanOrEqual", "<>": "notEqual", "=": "equal" }; let inner = ""; if (q.op === "in") { const vals = q.keep ?? []; inner = `<filters${vals.includes("") ? ' blank="1"' : ""}>${vals.filter(Boolean).map((v) => `<filter val="${esc(v)}"/>`).join("")}</filters>`; } else if (q.op === "between") inner = `<customFilters and="1"><customFilter operator="greaterThanOrEqual" val="${esc(q.a ?? "")}"/><customFilter operator="lessThanOrEqual" val="${esc(q.b ?? "")}"/></customFilters>`; else if (q.op === "has" || q.op === "starts" || q.op === "ends") inner = `<customFilters><customFilter val="${q.op === "starts" ? "" : "*"}${esc(q.a ?? "")}${q.op === "ends" ? "" : "*"}"/></customFilters>`; else if (q.op === "hasnt") inner = `<customFilters><customFilter operator="notEqual" val="*${esc(q.a ?? "")}*"/></customFilters>`; else inner = `<customFilters><customFilter operator="${OP[q.op ?? "="] ?? "equal"}" val="${esc(q.a ?? "")}"/></customFilters>`; return `<filterColumn colId="${id}">${inner}</filterColumn>`; }).join("")}</autoFilter>`);
    }
    if (sh.merges.length) o.push(`<mergeCells count="${sh.merges.length}">${sh.merges.map((m) => `<mergeCell ref="${boxName(m)}"/>`).join("")}</mergeCells>`);
    sh.rules.forEach((q, i) => {
      const at = q.at.map(boxName).join(" "), t0 = q.at[0], first = cellName(t0.r1, t0.c1), F0 = (n?: Node) => (n ? `<formula>${esc(print(n, t0.r1, t0.c1, nm, true))}</formula>` : ""), dxa = () => ` dxfId="${dxId(q.style ?? {})}"`, p = ` priority="${i + 1}"${q.stop ? ' stopIfTrue="1"' : ""}`, txt = esc((q.a ?? "").replace(/"/g, '""'));
      let x = "";
      if (q.k === "cell") x = `<cfRule type="cellIs"${dxa()}${p} operator="${({ ">": "greaterThan", ">=": "greaterThanOrEqual", "<": "lessThan", "<=": "lessThanOrEqual", "<>": "notEqual", "=": "equal", between: "between", outside: "notBetween" } as Record<string, string>)[q.op ?? "="]}">${F0(q.fa)}${F0(q.fb)}</cfRule>`;
      if (q.k === "text") { const T0 = { has: ["containsText", "containsText", `NOT(ISERROR(SEARCH("${txt}",${first})))`], hasnt: ["notContainsText", "notContains", `ISERROR(SEARCH("${txt}",${first}))`], starts: ["beginsWith", "beginsWith", `LEFT(${first},LEN("${txt}"))="${txt}"`], ends: ["endsWith", "endsWith", `RIGHT(${first},LEN("${txt}"))="${txt}"`] }[q.op ?? "has"]!; x = `<cfRule type="${T0[0]}"${dxa()}${p} operator="${T0[1]}" text="${esc(q.a ?? "")}"><formula>${T0[2].replace(/"/g, "&quot;").replace(/&quot;/g, '"')}</formula></cfRule>`; }
      if (q.k === "top") x = `<cfRule type="top10"${dxa()}${p}${q.b === "%" ? ' percent="1"' : ""}${q.op === "bottom" ? ' bottom="1"' : ""} rank="${+(q.a ?? 10) || 10}"/>`;
      if (q.k === "avg") x = `<cfRule type="aboveAverage"${dxa()}${p}${q.op === "below" ? ' aboveAverage="0"' : ""}/>`;
      if (q.k === "dup") x = `<cfRule type="${q.op === "unique" ? "uniqueValues" : "duplicateValues"}"${dxa()}${p}/>`;
      if (q.k === "blank") x = `<cfRule type="${q.op === "isnt" ? "notContainsBlanks" : "containsBlanks"}"${dxa()}${p}><formula>${q.op === "isnt" ? `LEN(TRIM(${first}))&gt;0` : `LEN(TRIM(${first}))=0`}</formula></cfRule>`;
      if (q.k === "formula") x = `<cfRule type="expression"${dxa()}${p}>${F0(q.fa)}</cfRule>`;
      if (q.k === "scale") { const c = q.colors ?? ["#ffffff", "#63be7b"]; x = `<cfRule type="colorScale"${p}><colorScale><cfvo type="min"/>${c.length > 2 ? '<cfvo type="percentile" val="50"/>' : ""}<cfvo type="max"/>${c.slice(0, 3).map((y) => `<color rgb="${argb(y)}"/>`).join("")}</colorScale></cfRule>`; }
      if (q.k === "bar") x = `<cfRule type="dataBar"${p}><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="${argb(q.colors?.[0] ?? "#638ec6")}"/></dataBar></cfRule>`;
      o.push(`<conditionalFormatting sqref="${at}">${x}</conditionalFormatting>`);
    });
    const dv = sh.extra.filter((e) => e.k === "rule");
    if (dv.length) o.push(`<dataValidations count="${dv.length}">${dv.map((e) => `<dataValidation${Object.entries(JSON.parse(e.d) as Record<string, string>).filter(([k]) => /^[a-zA-Z]+$/.test(k)).map(([k, v]) => ` ${k}="${esc(v)}"`).join("")} sqref="${boxName(e.at)}">${(e.n ?? []).map((n, i) => `<formula${i + 1}>${esc(print(n, e.at.r1, e.at.c1, nm, true))}</formula${i + 1}>`).join("")}</dataValidation>`).join("")}</dataValidations>`);
    const links = sh.extra.filter((e) => e.k === "link");
    if (links.length) o.push(`<hyperlinks>${links.map((e) => { const [u0, loc] = /^#/.test(e.d) ? ["", e.d.slice(1)] : [e.d, ""]; if (u0) rl.push(["hyperlink", u0, true]); return `<hyperlink ref="${boxName(e.at)}"${u0 ? ` r:id="rId${rl.length}"` : ` location="${esc(loc)}"`}/>`; }).join("")}</hyperlinks>`);
    o.push('<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>');
    if (sh.charts.length) {
      rl.push(["drawing", `../drawings/drawing${si + 1}.xml`]);
      o.push(`<drawing r:id="rId${rl.length}"/>`);
      const first = charts;
      add(`xl/drawings/drawing${si + 1}.xml`, `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${sh.charts.map((q, i) => `<xdr:oneCellAnchor><xdr:from><xdr:col>${q.c}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${q.r}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round(q.w * 9525)}" cy="${Math.round(q.h * 9525)}"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="${REL}" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`).join("")}</xdr:wsDr>`, "drawing");
      sh.charts.forEach((q) => add(`xl/charts/chart${++charts}.xml`, chartX(b, sh, q), "drawingml.chart"));
      f[`xl/drawings/_rels/drawing${si + 1}.xml.rels`] = strToU8(HEAD + relX(sh.charts.map((_, i) => ["chart", `../charts/chart${first + i + 1}.xml`])));
    }
    o.push("</worksheet>");
    add(`xl/worksheets/sheet${si + 1}.xml`, o.join(""), "spreadsheetml.worksheet");
    if (rl.length) f[`xl/worksheets/_rels/sheet${si + 1}.xml.rels`] = strToU8(HEAD + relX(rl));
  });
  const wr: [string, string][] = sheets.map((_, i) => ["worksheet", `worksheets/sheet${i + 1}.xml`]);
  wr.push(["styles", "styles.xml"], ["sharedStrings", "sharedStrings.xml"]);
  if (dynamic) { wr.push(["sheetMetadata", "metadata.xml"]); add("xl/metadata.xml", `<metadata xmlns="${MAIN}" xmlns:xda="http://schemas.microsoft.com/office/spreadsheetml/2017/dynamicarray"><metadataTypes count="1"><metadataType name="XLDAPR" minSupportedVersion="120000" copy="1" pasteAll="1" pasteValues="1" merge="1" splitFirst="1" rowColShift="1" clearFormats="1" clearComments="1" assign="1" coerce="1" cellMeta="1"/></metadataTypes><futureMetadata name="XLDAPR" count="1"><bk><extLst><ext uri="{bdbb8cdc-fa1e-496e-a857-3c3f30c029c3}"><xda:dynamicArrayProperties fDynamic="1" fCollapsed="0"/></ext></extLst></bk></futureMetadata><cellMetadata count="1"><bk><rc t="1" v="0"/></bk></cellMetadata></metadata>`, "spreadsheetml.sheetMetadata"); }
  add("xl/sharedStrings.xml", `<sst xmlns="${MAIN}" count="${uses}" uniqueCount="${words.l.length}">${words.l.map((s) => `<si><t xml:space="preserve">${esc(s.slice(0, 32767)).replace(/_x([\dA-F]{4})_/gi, "_x005F_x$1_")}</t></si>`).join("")}</sst>`, "spreadsheetml.sharedStrings");
  add("xl/styles.xml", `<styleSheet xmlns="${MAIN}">${nfs.l.length ? `<numFmts count="${nfs.l.length}">${nfs.l.map((n, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(n)}"/>`).join("")}</numFmts>` : ""}<fonts count="${fonts.l.length}">${fonts.l.join("")}</fonts><fills count="${fills.l.length}">${fills.l.join("")}</fills><borders count="${borders.l.length}">${borders.l.join("")}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="${dx.length}">${dx.join("")}</dxfs></styleSheet>`, "spreadsheetml.styles");
  const dn = Object.entries(b.st.names).map(([k, n]) => `<definedName name="${esc(k)}">${esc(print(n, 0, 0, nm, true))}</definedName>`).concat(filterNames);
  add("xl/workbook.xml", `<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView activeTab="${b.st.at}"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.hid ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets>${dn.length ? `<definedNames>${dn.join("")}</definedNames>` : ""}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`, "spreadsheetml.sheet.main");
  f["xl/_rels/workbook.xml.rels"] = strToU8(HEAD + relX(wr));
  f["_rels/.rels"] = strToU8(HEAD + relX([["officeDocument", "xl/workbook.xml"]]));
  const ct = strToU8(`${HEAD}<Types xmlns="${PK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${types.join("")}</Types>`);
  return zipSync({ "[Content_Types].xml": ct, ...f }, { level: 5 });
}
const HUES = ["2F6FDB", "E07A1F", "2F9E5B", "8A4FD3", "E5484D", "1597A5"];
export function chartParts(q: Chart): { cat?: Box; ser: { v: Box; t?: Box }[] } {
  const d = q.data, a = q.head ? 1 : 0, l = q.labels ? 1 : 0;
  if (q.byRow) return { cat: q.head ? { r1: d.r1, r2: d.r1, c1: d.c1 + l, c2: d.c2 } : undefined, ser: Array.from({ length: Math.max(0, d.r2 - d.r1 + 1 - a) }, (_, i) => ({ v: { r1: d.r1 + a + i, r2: d.r1 + a + i, c1: d.c1 + l, c2: d.c2 }, ...(l && { t: { r1: d.r1 + a + i, r2: d.r1 + a + i, c1: d.c1, c2: d.c1 } }) })) };
  return { cat: l ? { r1: d.r1 + a, r2: d.r2, c1: d.c1, c2: d.c1 } : undefined, ser: Array.from({ length: Math.max(0, d.c2 - d.c1 + 1 - l) }, (_, i) => ({ v: { r1: d.r1 + a, r2: d.r2, c1: d.c1 + l + i, c2: d.c1 + l + i }, ...(a && { t: { r1: d.r1, r2: d.r1, c1: d.c1 + l + i, c2: d.c1 + l + i } }) })) };
}
function chartX(b: Book, sh: Sheet, q: Chart): string {
  const src = b.byId(q.src ?? sh.id) ?? sh, ref = (x: Box) => esc(`${quoteSheet(src.name)}!${absName(x)}`), vals = (x: Box) => { const o: Val[] = []; for (let r = x.r1; r <= x.r2; r++) for (let c = x.c1; c <= x.c2; c++) o.push(b.get(src, r, c)); return o; };
  const num = (x: Box) => { const v = vals(x); return `<c:numRef><c:f>${ref(x)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${v.length}"/>${v.map((y, i) => (typeof y === "number" ? `<c:pt idx="${i}"><c:v>${y}</c:v></c:pt>` : "")).join("")}</c:numCache></c:numRef>`; };
  const str = (x: Box) => { const v = vals(x); return `<c:strRef><c:f>${ref(x)}</c:f><c:strCache><c:ptCount val="${v.length}"/>${v.map((y, i) => (y === null ? "" : `<c:pt idx="${i}"><c:v>${esc(isErr(y) ? y.e : String(y))}</c:v></c:pt>`)).join("")}</c:strCache></c:strRef>`; };
  const p = chartParts(q), sc = q.kind === "scatter", pie = q.kind === "donut", fill = (i: number) => `<a:solidFill><a:srgbClr val="${HUES[i % 6]}"/></a:solidFill>`;
  const ser = (pie ? p.ser.slice(0, 1) : p.ser).map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${s.t ? `<c:tx>${str(s.t)}</c:tx>` : ""}${pie ? "" : `<c:spPr>${q.kind === "line" || sc ? `<a:ln w="28575">${sc ? "<a:noFill/>" : fill(i)}</a:ln>` : fill(i)}</c:spPr>`}${sc ? `<c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${fill(i)}</c:spPr></c:marker>` : q.kind === "line" ? '<c:marker><c:symbol val="none"/></c:marker>' : ""}${pie ? Array.from({ length: Math.min(12, vals(s.v).length) }, (_, k) => `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${fill(k)}</c:spPr></c:dPt>`).join("") : ""}${p.cat ? (sc ? `<c:xVal>${num(p.cat)}</c:xVal>` : `<c:cat>${str(p.cat)}</c:cat>`) : ""}${sc ? `<c:yVal>${num(s.v)}</c:yVal><c:smooth val="0"/>` : `<c:val>${num(s.v)}</c:val>`}${q.kind === "line" ? '<c:smooth val="0"/>' : ""}</c:ser>`).join("");
  const ax = pie ? "" : '<c:axId val="111"/><c:axId val="112"/>', body = { bar: `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="60"/>${ax}</c:barChart>`, hbar: `<c:barChart><c:barDir val="bar"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="60"/>${ax}</c:barChart>`, line: `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:marker val="1"/>${ax}</c:lineChart>`, area: `<c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}${ax}</c:areaChart>`, scatter: `<c:scatterChart><c:scatterStyle val="lineMarker"/><c:varyColors val="0"/>${ser}${ax}</c:scatterChart>`, donut: `<c:doughnutChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/><c:holeSize val="60"/></c:doughnutChart>` }[q.kind];
  const flip = q.kind === "hbar", axis = (id: number, cross: number, pos: string, val: boolean) => `<c:${val ? "valAx" : "catAx"}><c:axId val="${id}"/><c:scaling><c:orientation val="${flip && !val ? "maxMin" : "minMax"}"/></c:scaling><c:delete val="0"/><c:axPos val="${pos}"/>${val && id === 112 ? '<c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>' : ""}<c:numFmt formatCode="General" sourceLinked="${val ? 1 : 0}"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="${cross}"/><c:crosses val="${flip && val ? "max" : "autoZero"}"/></c:${val ? "valAx" : "catAx"}>`;
  const title = q.title ? `<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:r><a:rPr lang="en-IN" sz="1400" b="1"/><a:t>${esc(q.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` : "";
  return `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}"><c:roundedCorners val="0"/><c:chart>${title}<c:autoTitleDeleted val="${q.title ? 0 : 1}"/><c:plotArea><c:layout/>${body}${pie ? "" : axis(111, 112, flip ? "l" : "b", sc) + axis(112, 111, flip ? "b" : "l", true)}</c:plotArea>${pie || p.ser.length > 1 ? '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>' : ""}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
}
