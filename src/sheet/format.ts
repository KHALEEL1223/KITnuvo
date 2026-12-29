// Number formats, dates, and turning what someone types into a value.
import type { Err, Val } from "./parse";

export const isErr = (v: unknown): v is Err => typeof v === "object" && v !== null && "e" in v;
const p2 = (n: number) => String(n).padStart(2, "0");
const DAY = 86400000;
/** Day number (1 = 1 Jan 1900) for a date. Months and days may run over. */
export function serial(y: number, m: number, d: number): number {
  const t = Date.UTC(2000, m - 1, d) + 0, base = new Date(0);
  base.setUTCFullYear(y, m - 1, d);
  void t;
  const n = Math.round(base.getTime() / DAY) + 25569;
  return n < 61 ? n - 1 : n;
}
export type Parts = { y: number; m: number; d: number; h: number; mi: number; s: number; ms: number; w: number };
export function parts(n: number): Parts {
  let day = Math.floor(n + 1e-9), sec = Math.round((n - day) * 86400000);
  if (sec < 0) sec = 0;
  if (sec >= 86400000) (sec -= 86400000, day++);
  const w = (((day - 1) % 7) + 7) % 7;
  const t = { h: Math.floor(sec / 3600000), mi: Math.floor(sec / 60000) % 60, s: Math.floor(sec / 1000) % 60, ms: sec % 1000, w };
  if (day === 60) return { y: 1900, m: 2, d: 29, ...t };
  if (day === 0) return { y: 1900, m: 1, d: 0, ...t };
  const D = new Date(((day < 60 ? day + 1 : day) - 25569) * DAY);
  return { y: D.getUTCFullYear(), m: D.getUTCMonth() + 1, d: D.getUTCDate(), ...t };
}
export const MONTHS = "January February March April May June July August September October November December".split(" ");
export const DAYS = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");

/** A plain number the way a spreadsheet shows it: at most 11 characters of digits. */
export function general(n: number, wide = 11): string {
  if (!Number.isFinite(n)) return "#NUM!";
  const a = Math.abs(n);
  if (a !== 0 && (a >= 10 ** wide || a < 1e-9)) { const [m, e] = n.toExponential(5).split("e"); return `${m.replace(/\.?0+$/, "")}E${e[0]}${e.slice(1).padStart(2, "0")}`; }
  const int = a < 1 ? 1 : Math.floor(Math.log10(a)) + 1;
  return String(+n.toFixed(Math.max(0, Math.min(10, wide - 1 - int))));
}

type Sec = { cond?: [string, number]; color?: string; toks: { k: "lit" | "d" | "dt" | "at" | "gen" | "fill"; v: string }[]; date: boolean; ind: boolean };
const COLORS: Record<string, string> = { black: "#111111", red: "#d92d20", blue: "#1f5fd6", green: "#16803c", yellow: "#b58900", magenta: "#c026d3", cyan: "#0e8fa8", white: "#ffffff" };
const seen = new Map<string, Sec[]>();
function sections(code: string): Sec[] {
  const old = seen.get(code);
  if (old) return old;
  const out: Sec[] = [];
  let s: Sec = { toks: [], date: false, ind: false }, i = 0;
  const lit = (v: string) => { const l = s.toks.at(-1); if (l?.k === "lit") l.v += v; else s.toks.push({ k: "lit", v }); };
  while (i < code.length) {
    const c = code[i], rest = code.slice(i);
    let m: RegExpExecArray | null;
    if (c === ";") { out.push(s); s = { toks: [], date: false, ind: false }; i++; }
    else if (c === '"') { const e = code.indexOf('"', i + 1); lit(code.slice(i + 1, e < 0 ? undefined : e)); i = e < 0 ? code.length : e + 1; }
    else if (c === "\\") { lit(code[i + 1] ?? ""); i += 2; }
    else if (c === "_") { lit(" "); i += 2; }
    else if (c === "*") { s.toks.push({ k: "fill", v: code[i + 1] ?? " " }); i += 2; }
    else if (c === "[" && (m = /^\[([^\]]*)\]/.exec(rest))) {
      const b = m[1];
      let q: RegExpExecArray | null;
      if ((q = /^(<=|>=|<>|=|<|>)\s*(-?[\d.]+)$/.exec(b))) s.cond = [q[1], +q[2]];
      else if (/^\$/.test(b)) { const cur = b.slice(1).split("-")[0]; if (cur) lit(cur); }
      else if (/^(h+|m+|s+)$/i.test(b)) { s.toks.push({ k: "dt", v: `[${b.toLowerCase()}]` }); s.date = true; }
      else if (COLORS[b.toLowerCase()]) s.color = COLORS[b.toLowerCase()];
      i += m[0].length;
    } else if ((m = /^General/i.exec(rest))) { s.toks.push({ k: "gen", v: "" }); i += 7; }
    else if ((m = /^(AM\/PM|A\/P)/i.exec(rest))) { s.toks.push({ k: "dt", v: "ap" }); s.date = true; i += m[0].length; }
    else if ((m = /^(y+|m+|d+|h+|s+(\.0+)?|b+|e(?![+-]))/i.exec(rest))) { s.toks.push({ k: "dt", v: m[0].toLowerCase().replace(/^b+/, "yyyy") }); s.date = true; i += m[0].length; }
    else if ((m = /^[0#?.,%/]+|^E[+-][0#?]+/i.exec(rest))) { const l = s.toks.at(-1); if (l?.k === "d") l.v += m[0]; else s.toks.push({ k: "d", v: m[0] }); i += m[0].length; }
    else if (c === "@") { s.toks.push({ k: "at", v: "" }); i++; }
    else { lit(c); i++; }
  }
  out.push(s);
  for (const x of out) {
    if (!x.date) {
      // "0 %" or digits with text between them stay one number.
      if (x.toks.filter((t) => t.k === "d").length) x.ind = /(^|[^#])#+,##,##0/.test(x.toks.filter((t) => t.k === "d").map((t) => t.v).join(""));
      continue;
    }
    const d = x.toks;
    // "m" next to hours or seconds means minutes.
    const dt = d.filter((t) => t.k === "dt");
    dt.forEach((t, j) => { if (/^m{1,2}$/.test(t.v) && (/h/.test(dt[j - 1]?.v ?? "") || /^\[?s/.test(dt[j + 1]?.v ?? ""))) t.v = t.v.replace(/m/g, "n"); });
    for (const t of d) if (t.k === "d") t.k = "lit";
  }
  if (seen.size > 2000) seen.clear();
  seen.set(code, out);
  return out;
}
export const isDateFormat = (code?: string) => !!code && sections(code)[0].date;

function group(int: string, indian: boolean) {
  if (!indian || int.length <= 3) return int.replace(/\B(?=(\d{3})+$)/g, ",");
  return int.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ",") + "," + int.slice(-3);
}
function fraction(x: number, max: number): [number, number] {
  let best: [number, number] = [0, 1], err = Infinity;
  for (let d = 1; d <= max; d++) { const n = Math.round(x * d), e = Math.abs(x - n / d); if (e < err - 1e-12) (best = [n, d], err = e); }
  return best;
}
/** Rounds half away from zero, as people expect. */
export const roundTo = (x: number, d: number) => {
  if (!Number.isFinite(x) || Math.abs(x) >= 1e21) return x;
  const s = Math.sign(x), a = Math.abs(x), [m, e] = a.toPrecision(15).split("e");
  const y = Math.round(+`${m}e${+(e ?? 0) + d}`);
  return s * +`${String(y).includes("e") ? y : `${y}e${-d}`}`;
};
const plain = (x: number, d: number) => (Math.abs(x) < 1e21 ? x.toFixed(d) : BigInt(Math.round(x)).toString());

function digits(s: Sec, v: number): string {
  const all = s.toks.filter((t) => t.k === "d").map((t) => t.v).join("");
  let x = Math.abs(v);
  x *= 100 ** (all.match(/%/g)?.length ?? 0);
  if (/\/[?#0]|\/\d/.test(all) && /[?#0]/.test(all)) {
    const m = /([#?0]*)\/([#?0]+|\d+)/.exec(all)!, before = s.toks.some((t, i) => t.k === "d" && !t.v.includes("/") && s.toks.slice(i + 1).some((u) => u.k === "d" && u.v.includes("/")));
    const whole = before ? Math.floor(x) : 0, fixed = /^\d+$/.test(m[2]) && +m[2] > 0 ? +m[2] : 0;
    let [n, d] = fixed ? [Math.round((x - whole) * fixed), fixed] : fraction(x - whole, 10 ** m[2].length - 1), w = whole;
    if (n === d && before) (w++, (n = 0));
    const f = n ? `${n}/${d}` : "";
    return before ? [w || !f ? String(w) : "", f].filter(Boolean).join(" ") : `${n}/${d}`;
  }
  const ex = /E([+-])([0#?]+)/i.exec(all);
  const body = all.replace(/E[+-][0#?]+/i, "").replace(/%/g, "");
  const [ip, ...fr] = body.split("."), fp = fr.join("");
  const scale = /(,+)$/.exec(fp ? ip.replace(/[^,]*$/, "") && ip : ip)?.[1].length ?? 0, scaleF = /(,+)$/.exec(fp)?.[1].length ?? 0;
  const tail = scaleF || (fp ? 0 : scale);
  x /= 1000 ** tail;
  const dec = fp.replace(/[^0#?]/g, ""), D = dec.length, minI = (ip.match(/0/g) ?? []).length, commas = /[0#?],+[0#?]/.test(ip);
  let e = 0;
  if (ex) {
    const wide = Math.max(1, ip.replace(/[^0#?]/g, "").length);
    e = x ? Math.floor(Math.log10(x)) : 0;
    e = wide > 1 ? Math.floor(e / wide) * wide : e;
    x /= 10 ** e;
    if (roundTo(x, D) >= 10 ** wide) (x /= 10 ** wide, (e += wide));
  }
  let [a, b = ""] = plain(roundTo(x, D), D).split(".");
  const minD = dec.replace(/[#?]+$/, "").length;
  while (b.length > minD && b.endsWith("0")) b = b.slice(0, -1);
  if (a === "0" && !minI) a = "";
  a = a.padStart(minI, "0");
  if (commas) a = group(a, s.ind);
  const num = a + (b || (fp && D && minD) ? "." + b : /\.$/.test(body) || (body.includes(".") && !b && !ex) ? "." : "");
  return num + (ex ? `E${e < 0 ? "-" : ex[1] === "+" ? "+" : ""}${String(Math.abs(e)).padStart(ex[2].length, "0")}` : "");
}
export type Shown = { t: string; color?: string };
export function show(v: Val | undefined, code?: string, wide = 11): Shown {
  if (v === null || v === undefined) return { t: "" };
  if (typeof v === "object") return { t: v.e };
  if (typeof v === "boolean") return { t: v ? "TRUE" : "FALSE" };
  if (!code || /^general$/i.test(code)) return { t: typeof v === "string" ? v : general(v, wide) };
  const S = sections(code);
  if (typeof v === "string") {
    const s = S.length > 3 ? S[3] : S.length === 1 && S[0].toks.some((t) => t.k === "at") ? S[0] : null;
    return s ? { t: s.toks.map((t) => (t.k === "at" ? v : t.k === "lit" ? t.v : "")).join(""), color: s.color } : { t: v };
  }
  let s = S[0], neg = v < 0;
  const ok = ([o, n]: [string, number]) => (o === "<" ? v < n : o === ">" ? v > n : o === "<=" ? v <= n : o === ">=" ? v >= n : o === "=" ? v === n : v !== n);
  if (S.some((x) => x.cond)) {
    const i = S.findIndex((x, j) => (x.cond ? ok(x.cond) : j === Math.min(S.length, 3) - 1 || j > 1));
    s = S[i < 0 ? S.length - 1 : i];
    if (s.cond && neg && /^</.test(s.cond[0]) && s.cond[1] <= 0) neg = false;
  } else if (S.length > 1) {
    const num = S.length > 3 ? S.slice(0, 3) : S;
    if (v < 0) (s = num[1], neg = false);
    else if (v === 0 && num.length > 2) s = num[2];
  }
  if (!s.toks.length) return { t: "", color: s.color };
  if (s.toks.length === 1 && s.toks[0].k === "at") return { t: general(v, wide) };
  if (s.date) {
    if (v < 0 || v >= 2958466) return { t: "########" };
    const ap = s.toks.some((t) => t.v === "ap"), el = s.toks.some((t) => /^\[/.test(t.v)), hasS = s.toks.some((t) => /^\[?s/.test(t.v)), frac = s.toks.find((t) => /^s+\./.test(t.v));
    const q = frac ? v : hasS || el ? Math.round(v * 86400) / 86400 : v, p = parts(q + (frac ? 0 : 1e-7 / 86400));
    return {
      color: s.color,
      t: s.toks.map(({ k, v: t }) => {
        if (k !== "dt") return k === "lit" ? t : "";
        const h = ap ? p.h % 12 || 12 : p.h;
        switch (t) {
          case "yy": case "y": return p2(p.y % 100);
          case "yyy": case "yyyy": case "e": return String(p.y);
          case "m": return String(p.m);
          case "mm": return p2(p.m);
          case "mmm": return MONTHS[p.m - 1].slice(0, 3);
          case "mmmm": return MONTHS[p.m - 1];
          case "mmmmm": return MONTHS[p.m - 1][0];
          case "d": return String(p.d);
          case "dd": return p2(p.d);
          case "ddd": return DAYS[p.w].slice(0, 3);
          case "dddd": return DAYS[p.w];
          case "h": return String(h);
          case "hh": return p2(h);
          case "n": return String(p.mi);
          case "nn": return p2(p.mi);
          case "s": return String(p.s);
          case "ss": return p2(p.s);
          case "ap": return p.h < 12 ? "AM" : "PM";
          case "[h]": case "[hh]": return String(Math.floor(q * 24 + 1e-9)).padStart(t.length - 2, "0");
          case "[m]": case "[mm]": return String(Math.floor(q * 1440 + 1e-9)).padStart(t.length - 2, "0");
          case "[s]": case "[ss]": return String(Math.round(q * 86400)).padStart(t.length - 2, "0");
        }
        const fs = /^(s+)\.(0+)$/.exec(t);
        if (fs) return String(p.s).padStart(fs[1].length, "0") + "." + String(p.ms).padStart(3, "0").slice(0, fs[2].length).padEnd(fs[2].length, "0");
        return t;
      }).join(""),
    };
  }
  let done = false;
  const pct = s.toks.some((t) => t.k === "d" && t.v.includes("%")), hasD = s.toks.some((t) => t.k === "d" && /[0#?]/.test(t.v));
  const num = hasD ? digits(s, v) : "";
  const zero = hasD && !/[1-9]/.test(num);
  // Digit places with plain text between them, such as 000-0000 or 00000 00000.
  const places = s.toks.filter((t) => t.k === "d" && /[0#?]/.test(t.v));
  const split = places.length > 1 && !/[/.]/.test(places.map((t) => t.v).join("")) && !/E[+-]/i.test(places.map((t) => t.v).join(""));
  let left = split ? num.replace(/,/g, "").padStart(places.reduce((a, t) => a + t.v.replace(/[^0#?]/g, "").length, 0), " ") : "";
  let k = 0;
  const cuts = split ? places.map((t, i) => { const w = i ? t.v.replace(/[^0#?]/g, "").length : left.length - places.slice(1).reduce((a, u) => a + u.v.replace(/[^0#?]/g, "").length, 0); const x = left.slice(0, w); left = left.slice(w); return x.trimStart(); }) : [];
  let t = s.toks.map((x) => {
    if (x.k === "lit") return x.v;
    if (x.k === "gen") return general(Math.abs(v), wide);
    if (x.k !== "d") return "";
    const sign = x.v.replace(/[^%]/g, "");
    if (split && /[0#?]/.test(x.v)) return cuts[k++] + sign;
    if (done || !/[0#?]/.test(x.v)) return pct ? sign : "";
    done = true;
    return num + (/%$/.test(x.v) ? sign : "");
  }).join("");
  if (/#\s+\?+\/\?/.test(code) || /\/[?#]/.test(code)) t = t.replace(/ {2,}/g, " ").trim();
  return { t: (neg && !zero ? "-" : "") + t, color: s.color };
}

/* ---------- typing ---------- */
const MON = new Map(MONTHS.flatMap((m, i) => [[m.toLowerCase(), i + 1], [m.slice(0, 3).toLowerCase(), i + 1]] as [string, number][]));
MON.set("sept", 9);
const okDate = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(2000 + (y % 400), m, 0)).getUTCDate() && y >= 1900 && y <= 9999;
const year = (s: string) => (s.length <= 2 ? +s + (+s < 30 ? 2000 : 1900) : +s);
export type Typed = { v: Val; nf?: string };
/** Reads a date or time. `us` puts the month first in 3/4/2026. */
export function readDate(s: string, us = false): Typed | null {
  let m: RegExpExecArray | null, day = 0, nf = "", rest = s.trim();
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?=$|[ T])/.exec(rest))) { if (!okDate(+m[1], +m[2], +m[3])) return null; day = serial(+m[1], +m[2], +m[3]); nf = "yyyy-mm-dd"; }
  else if ((m = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})(?=$|\s)/.exec(rest))) {
    let d = +m[1], mo = +m[3];
    if (us ? mo > 12 || d <= 12 : mo > 12 && d <= 12) [d, mo] = [mo, d];
    if (us && +m[1] > 12) [d, mo] = [+m[1], +m[3]];
    const y = year(m[4]);
    if (!okDate(y, mo, d) || (m[2] === "." && m[4].length === 2)) return null;
    day = serial(y, mo, d);
    nf = us ? "mm/dd/yyyy" : "dd/mm/yyyy";
  } else if ((m = /^(\d{1,2})[- ]([A-Za-z]{3,9})\.?(?:[- ,]+(\d{4}|\d{2}))?(?=$|\s)/.exec(rest)) && MON.has(m[2].toLowerCase())) {
    const y = m[3] ? year(m[3]) : new Date().getFullYear(), mo = MON.get(m[2].toLowerCase())!;
    if (!okDate(y, mo, +m[1])) return null;
    day = serial(y, mo, +m[1]);
    nf = m[3] ? "d mmm yyyy" : "d mmm";
  } else if ((m = /^([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})(?=$|\s)/.exec(rest)) && MON.has(m[1].toLowerCase())) {
    if (!okDate(+m[3], MON.get(m[1].toLowerCase())!, +m[2])) return null;
    day = serial(+m[3], MON.get(m[1].toLowerCase())!, +m[2]);
    nf = "d mmm yyyy";
  } else if ((m = /^([A-Za-z]{3,9})[- ](\d{4})$/.exec(rest)) && MON.has(m[1].toLowerCase())) return { v: serial(+m[2], MON.get(m[1].toLowerCase())!, 1), nf: "mmm yyyy" };
  if (m) rest = rest.slice(m[0].length).replace(/^[T\s]+/, "");
  if (!rest) return nf ? { v: day, nf } : null;
  const t = /^(\d{1,3}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?\s*(am|pm)?(?:Z)?$/i.exec(rest);
  if (!t || +t[2] > 59 || +(t[3] ?? 0) > 59) return null;
  let h = +t[1];
  if (t[5]) { if (h < 1 || h > 12) return null; h = (h % 12) + (/pm/i.test(t[5]) ? 12 : 0); }
  if (nf && h > 23) return null;
  const f = (h * 3600 + +t[2] * 60 + +(t[3] ?? 0) + +`0.${t[4] ?? 0}`) / 86400, tf = h > 23 ? "[h]:mm:ss" : (t[3] ? "h:mm:ss" : "h:mm") + (t[5] ? " AM/PM" : "");
  return { v: day + f, nf: nf ? `${nf} ${tf}` : tf };
}
const CUR = "₹$€£¥";
const NUM = /^([-+]?)([₹$€£¥]|Rs\.?|INR)?\s?([-+]?)((?:\d{1,3}(?:,\d{2,3})+|\d+)?(?:\.\d*)?)(e[-+]?\d{1,3})?\s*(%)?$/i;
/** Reads a number as people write it: 1,20,000 · ₹45.50 · 12% · (300). */
export function readNumber(s: string): Typed | null {
  let t = s.trim(), neg = false;
  if (/^\(.*\)$/.test(t)) (neg = true, (t = t.slice(1, -1)));
  const m = NUM.exec(t);
  if (!m || !/\d/.test(m[4]) || (m[1] && m[3])) return null;
  if (m[4].includes(",") && !/^(\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d*)?$/.test(m[4])) return null;
  let v = Number(m[4].replace(/,/g, "") + (m[5] ?? ""));
  if (!Number.isFinite(v)) return null;
  if (m[1] === "-" || m[3] === "-") v = -v;
  if (neg) v = -v;
  const dec = m[4].split(".")[1]?.length ?? 0, ind = /^\d{1,2}(,\d{2})+,\d{3}/.test(m[4]) || (m[4].includes(",") && /^(₹|Rs|INR)/i.test(m[2] ?? ""));
  if (m[6]) return { v: +(v / 100).toPrecision(15), nf: dec ? `0.${"0".repeat(dec)}%` : "0%" };
  const base = (ind || /^(₹|Rs|INR)/i.test(m[2] ?? "") ? INDIAN : "#,##0") + (dec ? "." + "0".repeat(Math.min(dec, 6)) : "");
  if (m[2]) return { v, nf: `${CUR.includes(m[2]) ? m[2] : "₹"}${base}` };
  return { v, nf: m[4].includes(",") ? base : undefined };
}
/** Lakh and crore commas. Kitnuvo draws this directly; files get the long form Excel understands. */
export const INDIAN = "#,##,##0";
/** What a person typed into a cell, not counting formulas. */
export function readTyped(s: string, us = false): Typed {
  const t = s.trim();
  if (!t) return { v: s === "" ? null : s };
  const c = t.charCodeAt(0);
  if (c === 39) return { v: s.replace(/^\s*'/, ""), nf: "@" };
  if (/^(true|false)$/i.test(t)) return { v: /^t/i.test(t) };
  if (/^#(N\/A|NAME\?|VALUE!|REF!|DIV\/0!|NUM!|NULL!)$/i.test(t)) return { v: { e: t.toUpperCase() } };
  if ((c >= 48 && c <= 57) || c > 127 || /^[-+(.$R I]/i.test(t) || /^[A-Za-z]{3,9}[ .-]/.test(t)) return readNumber(t) ?? readDate(t, us) ?? { v: s };
  return { v: s };
}
