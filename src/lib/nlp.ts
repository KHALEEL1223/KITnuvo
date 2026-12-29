// Small, instant, offline NLP: sentence splitting, keywords (TF-IDF style) and TextRank summaries.

export const STOP = new Set(
  "a an the and or but if then else of to in on at by for with from as is are was were be been being this that these those it its it's i you he she we they them his her our your their my me us do does did done have has had not no yes so than too very can could should would will shall may might must also just about into over under again further once here there when where why how all any both each few more most other some such only own same s t don now which who whom what while during before after above below up down out off through because until against between per via etc eg ie".split(
    " ",
  ),
);

export function sentences(text: string): string[] {
  return text
    .replace(/[ \t]+/g, " ")
    .split(/(?<=[.!?।॥؟])\s+(?=[\p{Lu}\p{Lo}\p{N}"'(“₹])|\n+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
}

export const words = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'-]*/gu) ?? []).filter((w) => !STOP.has(w) && w.length > 2);

const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, "");

export function keywords(text: string, n = 10): { word: string; score: number }[] {
  const sents = sentences(text);
  const df = new Map<string, number>();
  const tf = new Map<string, number>();
  const surface = new Map<string, string>();
  for (const s of sents) {
    const seen = new Set<string>();
    for (const w of words(s)) {
      const k = stem(w);
      if (!surface.has(k) || w.length < surface.get(k)!.length) surface.set(k, w);
      tf.set(k, (tf.get(k) ?? 0) + 1);
      if (!seen.has(k)) df.set(k, (df.get(k) ?? 0) + 1), seen.add(k);
    }
  }
  const N = Math.max(1, sents.length);
  return [...tf.entries()]
    .map(([k, f]) => ({ word: surface.get(k)!, score: f * (1 + Math.log(1 + N / (df.get(k) ?? 1))) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

/** TextRank over sentences; returns the top sentences in original order. */
export function textRank(text: string, count: number): string[] {
  const sents = sentences(text);
  if (sents.length <= count) return sents;
  const bags = sents.map((s) => new Set(words(s).map(stem)));
  const n = sents.length;
  const W: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      let inter = 0;
      for (const w of bags[i]) if (bags[j].has(w)) inter++;
      const d = Math.log(bags[i].size + 1) + Math.log(bags[j].size + 1);
      W[i][j] = W[j][i] = d > 0 ? inter / d : 0;
    }
  const out = W.map((r) => r.reduce((a, b) => a + b, 0));
  let score = Array(n).fill(1);
  for (let it = 0; it < 30; it++) {
    score = score.map((_, i) => 0.15 + 0.85 * W[i].reduce((acc, w, j) => acc + (out[j] ? (w / out[j]) * score[j] : 0), 0));
  }
  // Slight boost for the opening sentence, which usually carries the topic.
  score[0] *= 1.15;
  const top = score
    .map((s, i) => ({ s, i }))
    .sort((a, b) => b.s - a.s)
    .slice(0, count)
    .map((x) => x.i)
    .sort((a, b) => a - b);
  return top.map((i) => sents[i]);
}

export function chunkWords(text: string, maxWords = 600): string[] {
  const ws = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < ws.length; i += maxWords) out.push(ws.slice(i, i + maxWords).join(" "));
  return out;
}
