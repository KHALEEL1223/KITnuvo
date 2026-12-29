// Working with the words on a page: whole paragraphs, selecting, finding and replacing.
import type { Cut, Line } from "./content";
import { cutOf } from "./content";
import { uid, type Edit, type EditSty } from "./model";

const along = (l: Cut, x: number, y: number) => {
  const c = Math.cos(l.ang), s = Math.sin(l.ang), dx = x - l.x, dy = y - l.y;
  return [dx * c + dy * s, -dx * s + dy * c] as const;
};
/** Part of a line, from letter a up to letter b. */
export const part = (l: Line, a: number, b: number): Cut => ({ x: l.x + Math.cos(l.ang) * l.pos[a], y: l.y + Math.sin(l.ang) * l.pos[a], ang: l.ang, len: l.pos[b] - l.pos[a], size: l.size });

/** Lines that belong together as one paragraph. */
export function paragraphs(ls: Line[]): Line[][] {
  const out: Line[][] = [];
  for (const l of ls) {
    const g = out.findLast((q) => {
      const p = q.at(-1)!;
      if (Math.abs(p.ang - l.ang) > 0.02 || Math.max(p.size, l.size) / Math.min(p.size, l.size) > 1.08 || p.styles[0].bold !== l.styles[0].bold) return false;
      const [u, v] = along(p, l.x, l.y), gap = -v;
      if (gap < 0.8 * l.size || gap > 1.95 * l.size) return false;
      if (q.length > 1) {
        const was = -along(q.at(-2)!, p.x, p.y)[1];
        if (Math.abs(gap - was) > 0.15 * l.size) return false;
      }
      const first = along(q[0], l.x, l.y)[0], mid = Math.abs(u + l.len / 2 - p.len / 2) < 0.6 * l.size;
      if (Math.abs(first) < 0.8 * l.size || (q.length === 1 && u < 0 && u > -4 * l.size) || mid) {
        // A short line ends a paragraph, unless the lines are centred.
        const widest = Math.max(...q.map((x) => x.len), l.len);
        return (mid && Math.abs(u) > 0.8 * l.size) || p.len > widest * 0.72;
      }
      return false;
    });
    if (g) g.push(l);
    else out.push([l]);
  }
  return out;
}

export function toEdit(ls: Line[], paper?: string): Edit {
  const a = ls[0];
  let text = "";
  const st: EditSty[] = [];
  ls.forEach((l, i) => {
    let t = l.text;
    if (i) {
      if (/\p{L}-$/u.test(text) && /^\p{Ll}/u.test(t)) (text = text.slice(0, -1), st.pop());
      else (text += " ", st.push(st.at(-1)!));
    }
    text += t;
    for (let k = 0; k < t.length; k++) st.push(l.styles[l.sty[k] ?? 0]);
    t = "";
  });
  const wide = Math.max(...ls.map((l) => l.len)), left = Math.min(...ls.map((l) => along(a, l.x, l.y)[0])), gaps = ls.slice(1).map((l, i) => -along(ls[i], l.x, l.y)[1]);
  const offs = ls.map((l) => along(a, l.x, l.y)[0]), centre = ls.length > 1 && Math.max(...offs) - Math.min(...offs) > a.size && ls.every((l, i) => Math.abs(offs[i] + l.len / 2 - (offs[0] + a.len / 2)) < a.size * 0.6);
  const off = ls.length > 1 ? left : 0;
  return { id: uid(), cut: ls.map(cutOf), paper, text, was: text, runs: runs(st), x: a.x + Math.cos(a.ang) * off, y: a.y + Math.sin(a.ang) * off, ang: a.ang, lead: gaps.length ? gaps.reduce((x, y) => x + y, 0) / gaps.length : a.size * 1.2, wrap: ls.length > 1 ? wide + (centre ? 0 : -Math.min(0, left)) : 0, align: centre ? "center" : "left" };
}
const runs = (st: EditSty[]) => {
  const out: [number, EditSty][] = [];
  for (const s of st) {
    if (out.at(-1)?.[1] === s) out.at(-1)![0]++;
    else out.push([1, s]);
  }
  return out;
};
/** New words for an edit. Letters that stay keep their look; new ones take the look of the letter before. */
export function retext(e: Edit, text: string): Edit {
  const st = e.runs.flatMap(([n, s]) => Array<EditSty>(n).fill(s)), o = e.text;
  let a = 0, b = 0;
  while (a < o.length && a < text.length && o[a] === text[a]) a++;
  while (b < o.length - a && b < text.length - a && o[o.length - 1 - b] === text[text.length - 1 - b]) b++;
  const like = (a < o.length - b ? st[a] : st[a - 1]) ?? st[a] ?? st[0] ?? e.runs[0]?.[1];
  const n = [...st.slice(0, a), ...Array<EditSty>(text.length - a - b).fill(like), ...st.slice(o.length - b)];
  return { ...e, text, runs: text ? runs(n) : [[0, like]] };
}
export const restyle = (e: Edit, f: Partial<EditSty> | ((s: EditSty) => Partial<EditSty>)): Edit => ({ ...e, runs: e.runs.map(([n, s]) => [n, { ...s, ...(typeof f === "function" ? f(s) : f) }]) });

/* ---------- selecting ---------- */

export type Spot = { l: number; c: number };
/** The letter closest to a place on the page. */
export function spotAt(ls: Line[], x: number, y: number): Spot | null {
  let best = Infinity, out: Spot | null = null;
  ls.forEach((l, i) => {
    const [u, v] = along(l, x, y), off = v < -0.3 * l.size ? -0.3 * l.size - v : v > l.size ? v - l.size : 0, side = u < 0 ? -u : u > l.len ? u - l.len : 0, d = off * 3 + side;
    if (d >= best) return;
    best = d;
    let c = 0;
    while (c < l.text.length && l.pos[c + 1] < u) c++;
    if (c < l.text.length && u - l.pos[c] > l.pos[c + 1] - u) c++;
    out = { l: i, c };
  });
  return out;
}
/** Boxes for everything between two places, whole words at both ends. */
export function between(ls: Line[], a: Spot, b: Spot, whole = true): { cuts: Cut[]; text: string } {
  if (a.l > b.l || (a.l === b.l && a.c > b.c)) [a, b] = [b, a];
  const cuts: Cut[] = [], text: string[] = [];
  for (let i = a.l; i <= b.l; i++) {
    const l = ls[i];
    let s = i === a.l ? a.c : 0, e = i === b.l ? b.c : l.text.length;
    if (whole && (e > s || a.l === b.l)) {
      while (s > 0 && /\S/.test(l.text[s - 1])) s--;
      while (e < l.text.length && /\S/.test(l.text[e]) && (e === s || /\S/.test(l.text[e - 1]))) e++;
    }
    while (s < e && /\s/.test(l.text[s])) s++;
    while (e > s && /\s/.test(l.text[e - 1])) e--;
    if (e > s) (cuts.push(part(l, s, e)), text.push(l.text.slice(s, e)));
  }
  return { cuts, text: text.join(" ") };
}

/* ---------- finding ---------- */

export type Found = { cuts: Cut[]; text: string; /** Lines and letters it covers. */ at: { l: number; a: number; b: number }[] };
/** Every place some words appear, also when they run on to the next line. */
export function findIn(ls: Line[], q: string, o: { exact?: boolean; whole?: boolean } = {}): Found[] {
  const low = (s: string) => (o.exact ? s : s.replace(/\p{Lu}/gu, (c) => (c.toLowerCase().length === 1 ? c.toLowerCase() : c)));
  const need = low(q).trim().replace(/\s+/g, " ");
  if (!need) return [];
  let all = "";
  const map: [number, number][] = [];
  ls.forEach((l, i) => {
    if (all && !all.endsWith(" ")) (all += " ", map.push([-1, 0]));
    [...Array(l.text.length)].forEach((_, c) => {
      const ch = /\s/.test(l.text[c]) ? " " : l.text[c];
      if (ch === " " && all.endsWith(" ")) return;
      all += ch;
      map.push([i, c]);
    });
  });
  const hay = low(all), out: Found[] = [], W = /[\p{L}\p{N}_]/u;
  for (let i = hay.indexOf(need); i >= 0; i = hay.indexOf(need, i + need.length)) {
    if (o.whole && ((i && W.test(hay[i - 1])) || W.test(hay[i + need.length] ?? ""))) continue;
    const at: Found["at"] = [];
    for (let k = i; k < i + need.length; k++) {
      const [l, c] = map[k];
      if (l < 0) continue;
      if (at.at(-1)?.l === l) at.at(-1)!.b = c + 1;
      else at.push({ l, a: c, b: c + 1 });
    }
    out.push({ at, cuts: at.map((x) => part(ls[x.l], x.a, x.b)), text: all.slice(i, i + need.length) });
  }
  return out;
}
