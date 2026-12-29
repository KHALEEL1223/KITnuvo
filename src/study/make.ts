// Notes to cards by rules: definitions, lists, reasons, dates, formulas and gaps. Every card remembers the line it came from.
export type Kind = "meaning" | "name" | "list" | "why" | "who" | "gap" | "formula" | "own";
export type Draft = { q: string; a: string; kind: Kind; /** The line in the notes. */ line: string; /** What the line is about, when it doesn't say. */ about?: string; score: number };

const STOP = new Set("a an the and or but if then else of to in on at by for with from as is are was were be been being this that these those it its i you he she we they them his her our your their my me us do does did done have has had not no yes so than too very can could should would will shall may might must also just about into over under again once here there when where why how all any both each few more most other some such only own same now which who whom what while during before after above below up down out off through because until against between per via etc called known made used using use many much one two three four five six seven eight nine ten first second third often usually mostly mainly since every along always never cannot without within across around like next last get gets got well main new old good great part parts example examples form forms type types kind kinds way ways thing things people time times place places takes take give gives help helps important different several various large small high low long short own able".split(" "));
const VAGUE = /^(it|its|they|their|them|this|that|these|those|he|she|his|her|we|you|i|there|here|such|both|one|some|many|most|another|each|if|when|while|although|because|since|however|also|then|thus|therefore|so|but|and|or|in this|for example|e\.g)\b/i;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "").trim();
const end = (s: string) => tidy(s).replace(/[.।]+$/, "");
const count = (s: string) => (s.match(/[\p{L}\p{M}\p{N}'’-]+/gu) ?? []).length;
/** Mid-sentence, "The" becomes "the", but names and short forms keep their capital. */
let small = new Set<string>();
const lowerThe = (s: string) => {
  const w = /^\p{Lu}\p{Ll}*/u.exec(s)?.[0], down = () => w!.toLowerCase() + s.slice(w!.length);
  if (/^(The|An?|One|Any)\s/.test(s)) return down();
  return w && small.has(w.toLowerCase()) && !/^\p{Lu}\p{Ll}+[ -]\p{Lu}/u.test(s) ? down() : s;
};
const latin = (s: string) => /\p{Script=Latin}/u.test(s);

/* ---------- reading notes ---------- */

const BULLET = /^\s*(?:[-*•▪◦‣●○]|\(?\d{1,2}[.)]|\(?[a-z][.)])\s+/i;
export const isHead = (l: string) => /^#{1,6}\s/.test(l) || (!/[∑∏∫√≤≥−⊕×]/.test(l) && /\p{L}{3}/u.test(l) && count(l) <= 8 && count(l) > 0 && l.length < 70 && !/[.!?;,।=]$/.test(l) && !/[:=]\s*\S/.test(l) && !BULLET.test(l) && /^[\p{Lu}\p{Lo}\d]/u.test(l) && !/\b(is|are|was|were|has|have|means|can|will)\b/i.test(l));
export const headText = (l: string) => l.replace(/^#{1,6}\s*/, "").replace(/[:*_]+$/g, "").trim();

/** Joins lines that a PDF or a photo broke in the middle of a sentence, then gives each sentence its own line. */
export function toLines(text: string): string[] {
  const raw = text.replace(/\r/g, "").replace(/\u00ad/g, "").split("\n").map((l) => l.replace(/\t/g, " ").replace(/ {2,}/g, " ").trim()), joined: string[] = [];
  const long = Math.max(40, ...raw.filter((l) => l.length < 200).map((l) => l.length));
  // Only text with many lines of nearly the same length was wrapped to a page width.
  const full = raw.filter((l) => l.length > 30 && l.length > long * 0.75).length, wrapped = full >= Math.max(3, raw.filter(Boolean).length * 0.3);
  let open = false;
  for (const l of raw) {
    if (!l) {
      open = false;
      continue;
    }
    const last = joined.at(-1) ?? "", fresh = BULLET.test(l) || /^#{1,6}\s/.test(l) || /^\S.{0,40}?[:=]\s/.test(l);
    if (open && !fresh && !isHead(last) && !/[.!?:।]["')]?$/.test(last) && (/^[\p{Ll}(,]/u.test(l) || (wrapped && last.length > long * 0.72))) joined[joined.length - 1] = /\p{L}-$/u.test(last) && /^\p{Ll}/u.test(l) ? last.slice(0, -1) + l : `${last} ${l}`;
    else joined.push(l);
    open = true;
  }
  return joined.flatMap((l) => (BULLET.test(l) && count(l) < 30 ? [l] : l.split(/(?<=[^.\s](?<!\b(?:e\.g|i\.e|etc|vs|Dr|Mr|Mrs|Ms|St|No|Fig|approx|cf|Prof|[A-Z]))[.!?।]["')]?)\s+(?=["'(]?[\p{Lu}\p{Lo}\d])/u))).map((l) => l.trim()).filter(Boolean);
}

/* ---------- key words ---------- */

const stem = (w: string) => (/^[a-z'-]+$/.test(w) && w.length > 4 ? w.replace(/(ies)$/, "y").replace(/(ing|ed|es|s)$/, "") : w);
export const tokens = (s: string) => (s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu) ?? []).filter((w) => w.length > 2 && !STOP.has(w));
export function keyWords(lines: string[], n = 30): { word: string; score: number; seen: number }[] {
  const tf = new Map<string, number>(), first = new Map<string, string>(), df = new Map<string, number>();
  for (const l of lines) {
    const here = new Set<string>();
    for (const w of l.match(/[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu) ?? []) {
      const k = stem(w.toLowerCase());
      if (w.length < 3 || STOP.has(w.toLowerCase()) || /^\d+$/.test(w)) continue;
      if (!first.has(k)) first.set(k, /^\p{Lu}\p{Ll}+$/u.test(w) && l.startsWith(w) ? w.toLowerCase() : w);
      tf.set(k, (tf.get(k) ?? 0) + (isHead(l) ? 3 : 1));
      if (!here.has(k)) (here.add(k), df.set(k, (df.get(k) ?? 0) + 1));
    }
  }
  const N = lines.length;
  return [...tf].map(([k, f]) => ({ word: first.get(k)!, seen: df.get(k)!, score: f * (1 + Math.log(1 + N / df.get(k)!)) * (first.get(k)!.length > 7 ? 1.25 : 1) })).sort((a, b) => b.score - a.score).slice(0, n);
}

/** The lines that say most about the rest (TextRank), in the order they were written. */
export function mainLines(lines: string[], n: number): string[] {
  const ls = lines.filter((l) => !isHead(l) && count(l) > 4).slice(0, 500), bags = ls.map((l) => new Set(tokens(l).map(stem)));
  if (ls.length <= n) return ls;
  const W = bags.map((a, i) => bags.map((b, j) => {
    if (i === j) return 0;
    let c = 0;
    for (const w of a) if (b.has(w)) c++;
    return c / (Math.log(a.size + 1) + Math.log(b.size + 1) || 1);
  }));
  const sum = W.map((r) => r.reduce((x, y) => x + y, 0));
  let s = ls.map(() => 1);
  for (let k = 0; k < 25; k++) s = s.map((_, i) => 0.15 + 0.85 * W[i].reduce((t, w, j) => t + (sum[j] ? (w / sum[j]) * s[j] : 0), 0));
  ls.forEach((l, i) => (s[i] *= (/\b(is|are) (the|a|an)\b|\bmeans\b|\bcalled\b/i.test(l) ? 1.2 : 1) * (VAGUE.test(l) ? 0.75 : 1) * (count(l) > 45 ? 0.7 : 1)));
  return s.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]).sort((a, b) => a - b).map((i) => ls[i]);
}

/* ---------- cards ---------- */

const NUMS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const parts = (s: string) => end(s).replace(/,?\s+(?:and|&)\s+/g, ", ").split(/\s*[,;]\s*/).map(tidy).filter(Boolean);
const verbIs = (s: string) => (/(?:[^s]s|\band\b.*)$/i.test(s.replace(/\b(process|analysis|photosynthesis|physics|mathematics|osmosis|mitosis|meiosis|virus|gas|mass|class)$/i, "x")) ? "are" : "is");

export function makeCards(lines: string[]): Draft[] {
  const out: Draft[] = [], keys = keyWords(lines, 80), rank = new Map(keys.map((k, i) => [stem(k.word.toLowerCase()), i]));
  small = new Set(lines.join(" ").match(/(?<![\p{L}])\p{Ll}[\p{L}]+/gu) ?? []);
  let head = "", topic = "";
  const add = (kind: Kind, line: string, q: string, a: string, score: number, about?: string) => {
    [q, a] = [tidy(q), kind === "list" || kind === "formula" ? a.trim() : end(a)];
    if (!a || q.length < 6 || q.length > 260 || a.length > 420) return;
    out.push({ q, a, kind, line, score, about: about && !q.toLowerCase().includes(about.toLowerCase()) ? about : undefined });
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isHead(line) && !(lines[i + 1] && /:$/.test(line))) {
      head = headText(line);
      topic = "";
      continue;
    }
    const s = line.replace(BULLET, "").replace(/\*\*|__/g, "").trim(), vague = VAGUE.test(s), about = /^(it|its|they|their|this|that|these|those|he|she|his|her|such|both|one|some)\b/i.test(s) ? topic || head : head, n0 = out.length;
    let m: RegExpExecArray | null;
    // A lead-in with a list under it
    if (/:$/.test(s)) {
      const items: string[] = [];
      let j = i + 1;
      while (j < lines.length && BULLET.test(lines[j]) && !(/:$/.test(lines[j]) && items.length)) items.push(end(lines[j++].replace(BULLET, "")));
      if (items.length >= 2 && items.length <= 10) add("list", line, (m = /^(.{3,80}?)\s+(are|is|include|includes)(?: as follows)?:$/i.exec(s)) ? `What are ${lowerThe(m[1])}?` : `${/^(what|which|name|list|why|how)\b/i.test(s) ? "" : "List: "}${s.slice(0, -1)}`, items.map((x) => `• ${x}`).join("\n"), 9 - Math.max(0, items.length - 6), about);
      if (!vague) topic = s.slice(0, -1);
      continue;
    }
    // Formula
    if ((m = /^(?:(?!\bif\b)([^=:]{2,50}):\s*)?([\p{L}\p{N}_()²³Δθλμ' /]{1,40}?)\s*=\s*(.{1,90})$/u.exec(s)) && /[+\-−*/×÷·^²³√()]|^\p{L}{1,3}\s*\p{L}{0,3}$|\p{L}\p{L}?/u.test(m[3]) && count(m[2]) <= 5 && /^\p{L}/u.test(m[2].trim()) && !/^\d+(\s|$)/.test(m[3])) {
      add("formula", line, m[1] ? `What is the formula for ${lowerThe(m[1])}?` : `Complete the formula: ${m[2].trim()} = ?`, `${m[2].trim()} = ${end(m[3])}`, 8, about);
      continue;
    }
    // Term: meaning
    if ((m = /^([^:.!?]{2,60}?)(?::\s+|\s+[–—-]\s+)(.{8,})$/.exec(s)) && count(m[1]) <= 7 && !/^(note|example|eg|e\.g|tip|remember|important|https?|q|a|ans(wer)?|question|test on|homework|page|figure|fig|table|source)\b/i.test(m[1]) && !/\b(is|are|was|were)\b/i.test(m[1])) {
      const t = tidy(m[1]), list = parts(m[2]);
      if (list.length >= 3 && list.every((x) => count(x) <= 5)) add("list", line, `${t}: what are the ${list.length}?`, list.map((x) => `• ${cap(x)}`).join("\n"), 8, about);
      else if (/^\d/.test(m[2]) && count(m[2]) < 5) add("meaning", line, `${t}: how much or when?`, m[2], 6, about);
      else add("meaning", line, latin(t) ? `What ${verbIs(t)} ${lowerThe(t)}?` : `${t}: ?`, cap(m[2]), 10, about);
      topic = t;
      continue;
    }
    // "There are three types of rock: a, b and c." / "Air is made up of a, b and c."
    if ((m = /^(?:there are|the)\s+(?:(two|three|four|five|six|seven|eight|\d)\s+)?(.{4,70}?)(?:\s+(?:are|namely|which are|include|including))?\s*[:,]?\s+(?:are\s+|namely\s+)?([^:]{6,180})$/i.exec(s)) && /^there are|\bare\b/i.test(s) && !/\bare\s+(the|a|an|not)\s/i.test(s)) {
      const c = s.indexOf(":") > 0 ? s.slice(s.indexOf(":") + 1) : s.split(/\bare\b|\bnamely\b/i).at(-1)!, list = parts(c), lead = tidy(s.slice(0, s.length - c.length).replace(/^there are/i, "").replace(/(:|\b(?:are|namely|which)\b)\s*$/gi, "")), want = NUMS[m[1]?.toLowerCase()] ?? (+m[1] || 0);
      if (list.length >= 2 && list.every((x) => count(x) <= 6) && (!want || want === list.length) && count(lead) > 1 && (want || list.length >= 3)) {
        add("list", line, `Name ${lowerThe(lead)}.`.replace(/^Name (?!the )/, "Name the "), list.map((x) => `• ${cap(x)}`).join("\n"), 10, about);
        continue;
      }
    }
    if ((m = /^(.{2,60}?)\s+(is made up of|are made up of|is made of|are made of|consists? of|includes?|contains?|is divided into|are divided into)\s+(.{6,200})$/i.exec(s)) && !vague) {
      const list = parts(m[3]);
      if (list.length >= 3 && list.length <= 8 && list.every((x) => count(x) <= 6)) {
        const v = m[2].toLowerCase(), pl = verbIs(m[1]) === "are";
        add("list", line, /^(is|are)/.test(v) ? `What ${v.split(" ")[0]} ${lowerThe(m[1])} ${v.slice(v.indexOf(" ") + 1)}?` : `What ${pl ? "do" : "does"} ${lowerThe(m[1])} ${v.replace(/s$/, "").replace(/s of$/, " of")}?`, list.map((x) => `• ${cap(x)}`).join("\n"), 9, about);
        topic = tidy(m[1]);
        continue;
      }
    }
    // "... is called X."
    if ((m = /^(.{12,170}?),?\s+(?:is|are)\s+(?:also\s+)?(?:called|known as|termed|referred to as)\s+(.{2,60})$/i.exec(s)) && count(m[2]) <= 6 && !vague) {
      if (count(m[1]) <= 3) add("name", line, `What is another name for ${lowerThe(m[1])}?`, m[2], 8, about);
      else add("name", line, `What do we call ${lowerThe(m[1])}?`, m[2], 10, about);
      topic = end(m[2]).replace(/^(the|an?)\s/i, "");
    }
    // Who and when
    else if ((m = /^(.{3,80}?)\s+(was|were)\s+(invented|discovered|founded|written|built|proposed|developed|introduced|designed|painted|composed|created|formulated)\s+by\s+(.{3,60}?)(?:\s+(?:in|on|during|around)\s+(.{3,40}))?[.]?$/i.exec(s)) && !vague) {
      add("who", line, `Who ${m[3].toLowerCase()} ${lowerThe(m[1])}?`, m[4], 10, about);
      if (m[5] && /\d{3}/.test(m[5])) add("who", line, `When ${m[2].toLowerCase()} ${lowerThe(m[1])} ${m[3].toLowerCase()}?`, m[5], 8, about);
      topic = tidy(m[1]);
    } else if ((m = /^([\p{Lu}][\p{L}.' -]{2,40}?)\s+(invented|discovered|founded|wrote|published|built|proposed|developed|introduced|designed|painted|composed|created|formulated)\s+(.{3,90}?)(?:\s+in\s+(\d{3,4}))?[.]?$/u.exec(s)) && !vague && count(m[1]) <= 5) {
      add("who", line, `Who ${m[2].toLowerCase()} ${lowerThe(m[3])}?`, m[1], 10, about);
      if (m[4]) add("who", line, `When did ${m[1]} ${{ wrote: "write", built: "build" }[m[2].toLowerCase()] ?? m[2].toLowerCase().replace(/(ent|over|ound|op|ign|aint|ish)ed$/, "$1").replace(/ed$/, "e")} ${lowerThe(m[3])}?`, m[4], 8, about);
    } else if ((m = /^(.{3,80}?)\s+(was|were)\s+(signed|founded|established|built|born|held|formed|launched|opened|published|written|discovered|invented|started|created|passed)\s+in\s+((?:\p{L}+\s+)?\d{3,4})[.]?$/iu.exec(s)) && !vague) add("who", line, `When ${m[2].toLowerCase()} ${lowerThe(m[1])} ${m[3].toLowerCase()}?`, m[4], 10, about);
    else if ((m = /^In\s+(\d{3,4}(?:\s?(?:BCE?|CE|AD))?)\s*,?\s+(.{12,170})$/.exec(s))) add("who", line, `What happened in ${m[1]}?`, cap(m[2]), 9, about);
    else if ((m = /^([\p{L}\p{N}.]{2,12})\s+(?:stands for|is short for)\s+(.{4,100})$/u.exec(s))) add("meaning", line, `What does ${m[1]} stand for?`, cap(m[2]), 10, about);
    // Reasons
    else if ((m = /^(.{10,140}?),?\s+(because(?: of)?|due to|as a result of)\s+(.{5,170})$/i.exec(s)) && count(m[1]) > 2) add("why", line, `Give the reason: ${cap(m[1])}.`, cap(`${m[2].toLowerCase()} ${m[3]}`), 9, about);
    // "X is the Y that ..."
    else if ((m = /^((?:The |A |An )?[\p{Lu}\p{Lo}\p{L}\p{N}][\p{L}\p{M}\p{N}()'’ /-]{1,58}?)\s+(is|are|means|refers to|was|were)\s+((?:the|a|an|any|one of|when|how|to|that)\b.{8,})$/u.exec(s)) && !vague && (/^(means|refers)/i.test(m[2]) || !/^(to|that|how|when)\b/i.test(m[3])) && count(m[1]) <= 7 && !/\b(of which|that|who|there|not)\b/i.test(m[1])) {
      const v = m[2].toLowerCase(), t = tidy(m[1]), person = /^(was|were)$/.test(v) && /^\p{Lu}\p{L}+ \p{Lu}/u.test(t);
      add("meaning", line, /^(means|refers)/.test(v) ? `What does ${lowerThe(t)} mean?` : `${person ? "Who" : "What"} ${v} ${lowerThe(t)}?`, cap(m[3]), 10, about);
      topic = t.replace(/^(the|an?)\s/i, "");
    }
    if (out.length > n0) continue;
    // A gap for the number or the strongest key word
    if (count(s) < 5 || count(s) > 42 || /\?$|=/.test(s)) continue;
    const num = /(?<![\p{L}\d.])(\d[\d,.]*\d|\d)(\s?(?:%|°\s?[CF]|per cent|percent|[kcm]?m|kg|g|km|years?|days?|hours?|minutes?|seconds?|million|billion|bones|chromosomes))?(?![\p{L}\d])/u.exec(s);
    const best = [...s.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu)].filter((w) => w[0].length > 3 && !STOP.has(w[0].toLowerCase()) && !/^\d/.test(w[0])).map((w) => ({ w: w[0], at: w.index, r: (rank.get(stem(w[0].toLowerCase())) ?? 200) - (w.index > s.length * 0.35 ? 12 : 0) - Math.min(8, w[0].length) - (w.index > 0 && /^\p{Lu}/u.test(w[0]) ? 60 : 0) + (/(ed|ing|ly)$/.test(w[0]) ? 60 : 0) })).filter((w) => !(about && new RegExp(`\\b${esc(w.w)}\\b`, "i").test(about) && vague)).sort((a, b) => a.r - b.r)[0];
    const pick = num && num.index > 0 ? { w: num[0].trim(), at: num.index } : best;
    if (!pick) continue;
    // Take the words that belong to a name: "Indian Ocean", "carbon dioxide".
    let w = pick.w, at = pick.at;
    const next = /^\s(\p{Lu}[\p{L}]+)/u.exec(s.slice(at + w.length));
    if (next && /^\p{Lu}/u.test(w)) w += next[0];
    const prev = /(\p{Lu}[\p{L}]+)\s$/u.exec(s.slice(0, at));
    if (prev && /^\p{Lu}/u.test(w) && prev.index > 0) ((at = prev.index), (w = `${prev[1]} ${w}`));
    add("gap", line, `${s.slice(0, at)}_____${s.slice(at + w.length)}`, w, (num ? 6 : 4) - (vague && !about ? 3 : 0) + (rank.get(stem(w.toLowerCase())) ?? 99) / -40, about);
    if (!vague && best) topic = /^((?:The |A |An )?[\p{Lu}][\p{L}\p{M} -]{2,40}?)\s+(?:is|are|was|were|has|have|can|uses?|makes?|happens?|occurs?)\b/u.exec(s)?.[1]?.replace(/^(the|an?)\s/i, "") ?? topic;
  }
  const had = new Set<string>();
  return out.filter((c) => {
    const k = `${c.q}|${c.a}`.toLowerCase();
    return !had.has(k) && (had.add(k), c.score > 0);
  });
}
/** The best `n`, spread over the notes, in the order of the notes. */
export function choose(cards: Draft[], n: number): Draft[] {
  if (cards.length <= n) return cards;
  const same = new Map<string, number>();
  const keep = new Set([...cards].map((c) => { const k = c.kind === "gap" ? c.a.toLowerCase() : c.line, t = same.get(k) ?? 0; same.set(k, t + 1); return { c, s: c.score - t * 3 }; }).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.c));
  return cards.filter((c) => keep.has(c));
}

/* ---------- answers ---------- */

const flat = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{Diacritic}(?<=[\u0300-\u036f])/gu, "").replace(/(\d),(?=\d{3})/g, "$1").replace(/[^\p{L}\p{M}\p{N}.%+\-=/^*]+/gu, " ").replace(/\b(the|a|an)\b/g, " ").replace(/[.\s]+$/g, "").replace(/\s+/g, " ").trim();
function far(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) for (let j = 1, p = d[0], q = (d[0] = i); j <= b.length; j++) (q = d[j]), (d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1))), (p = q);
  return d[b.length];
}
/** Compares a typed answer: right, nearly (a spelling slip), or different. */
export function check(given: string, want: string): "right" | "near" | "no" {
  const a = flat(given), b = flat(want);
  if (!a) return "no";
  if (a === b || stem(a) === stem(b)) return "right";
  if (/\d/.test(b)) return a.replace(/\s/g, "") === b.replace(/\s/g, "") ? "right" : (/^[\d.]+/.exec(a)?.[0] ?? "x") === /^[\d.]+/.exec(b)?.[0] ? "near" : "no";
  return b.length > 3 && far(a, b) <= Math.max(1, Math.floor(b.length / 6)) ? "near" : "no";
}
/** For longer answers: which of the key words are there. */
export function covered(given: string, want: string): { word: string; there: boolean }[] {
  const g = new Set(tokens(given).map(stem)), seen = new Set<string>(), typo = [...g];
  return tokens(want).filter((w) => !seen.has(stem(w)) && seen.add(stem(w))).slice(0, 10).map((w) => ({ word: w, there: g.has(stem(w)) || typo.some((x) => x.length > 4 && far(x, stem(w)) <= 1) }));
}

/* ---------- quizzes ---------- */

export type Q = { card: string; type: "pick" | "type" | "short"; q: string; about?: string; a: string; options?: string[] };
const shuffle = <T,>(l: T[]) => l.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const shape = (a: string) => (/^[\d.,\s]+%?/.test(a) && count(a) < 4 ? "num" : a.includes("\n") ? "list" : count(a) <= 3 ? "word" : "text");
/** Believable wrong answers: other answers of the same shape, key words, or nearby numbers. */
export function wrongs(a: string, pool: string[], keys: string[]): string[] {
  const s = shape(a), out: string[] = [], ok = (x: string) => x && x.includes("=") === a.includes("=") && latin(x) === latin(a) && check(x, a) === "no" && !out.some((o) => check(x, o) !== "no") && !flat(a).includes(flat(x)) && !flat(x).includes(flat(a));
  if (s === "num") {
    const m = /[\d,]*\.?\d+/.exec(a)!, v = parseFloat(m[0].replace(/,/g, "")), dp = (m[0].split(".")[1] ?? "").length, year = /^\d{4}$/.test(m[0]) && v > 1000 && v < 2100;
    for (const p of shuffle(pool.filter((x) => shape(x) === "num" && x.replace(/[\d.,]/g, "") === a.replace(/[\d.,]/g, "")))) if (out.length < 1 && ok(p)) out.push(p);
    const steps = year ? [-10, 3, 8, -4, 14] : v < 10 ? [1, -1, 2, 3, -2] : [v * 0.2, -v * 0.1, v * 0.5, -v * 0.25, v];
    for (const d of shuffle(steps)) {
      const x = v + d, y = dp || year || v < 10 ? x : Math.round(x), t = m[0].includes(",") ? Math.round(y).toLocaleString("en-IN") : y.toFixed(dp);
      if (out.length < 3 && y > 0 && ok(a.replace(m[0], t))) out.push(a.replace(m[0], t));
    }
    return out;
  }
  const near = shuffle(pool.filter((x) => shape(x) === s)).sort((x, y) => Math.abs(x.length - a.length) - Math.abs(y.length - a.length)).slice(0, 7);
  for (const p of shuffle(near)) if (out.length < 3 && ok(p)) out.push(p);
  if (s === "word") for (const k of shuffle(keys.slice(0, 14))) if (out.length < 3 && ok(k)) out.push(/^\p{Lu}/u.test(a) ? cap(k) : k);
  return out;
}
export function makeQuiz(cards: { id: string; q: string; a: string; about?: string }[], n: number, types: Q["type"][], keys: string[]): Q[] {
  const pool = cards.map((c) => c.a), out: Q[] = [];
  for (const c of shuffle(cards)) {
    if (out.length >= n) break;
    const s = shape(c.a), can: Q["type"][] = [];
    const w = types.includes("pick") && s !== "list" ? wrongs(c.a, pool, keys) : [];
    if (w.length >= 2) can.push("pick");
    if (types.includes("type") && (s === "word" || s === "num")) can.push("type");
    if (types.includes("short") && (s === "text" || s === "list")) can.push("short");
    if (!can.length) continue;
    const type = can[Math.floor(Math.random() * can.length)];
    out.push({ card: c.id, type, q: c.q, about: c.about, a: c.a, ...(type === "pick" ? { options: shuffle([c.a, ...w]) } : {}) });
  }
  return out;
}
