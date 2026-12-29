"use client";

import { runAI } from "@/lib/ai";
import type { RunContext } from "@/lib/types";
import { tokens, type Draft } from "./make";

export const AI_SIZE = "about 490 MB";
/** Keeps only the cards whose answer can be found on a line of the notes, and links them to it. */
export function matchCards(reply: string, lines: string[]): { cards: Draft[]; dropped: number } {
  const bags = lines.map((l) => new Set(tokens(l))), cards: Draft[] = [];
  let dropped = 0;
  for (const m of reply.matchAll(/Q\d*[:.)]\s*(.+?)\s*\n\s*A\d*[:.)]\s*([^\n]+)/g)) {
    const q = m[1].replace(/\*\*/g, "").trim(), a = m[2].replace(/\*\*/g, "").trim(), at = tokens(a), qt = tokens(q);
    let best = -1, top = 0;
    bags.forEach((b, i) => {
      const n = at.filter((w) => b.has(w)).length / Math.max(1, at.length), v = n + 0.3 * (qt.filter((w) => b.has(w)).length / Math.max(1, qt.length));
      if (n >= 0.6 && v > top) ((best = i), (top = v));
    });
    if (best < 0 || !at.length || q.length < 8) dropped++;
    else cards.push({ q, a, kind: "own", line: lines[best], score: 5 });
  }
  return { cards, dropped };
}
export async function aiCards(lines: string[], ctx: RunContext) {
  const chunks: string[] = [];
  for (const l of lines) (chunks.at(-1) ?? "x".repeat(9999)).length + l.length > 1400 ? chunks.push(l) : (chunks[chunks.length - 1] += `\n${l}`);
  const out: Draft[] = [];
  let dropped = 0;
  for (const [i, c] of chunks.slice(0, 8).entries()) {
    if (ctx.signal.aborted) throw new DOMException("", "AbortError");
    const r = await runAI<{ text: string }>("chat", { system: "You make revision flashcards. Use only facts from the notes. Reply with only the cards.", user: `Make 5 flashcards from these notes. Format each exactly as:\nQ: ...\nA: ...\n\n${c}`, max: 420, temp: 0.2, model: "chat" }, { ...ctx, progress: (p, s) => ctx.progress(p, `Part ${i + 1} of ${Math.min(8, chunks.length)}: ${s ?? "thinking"}`) });
    const m = matchCards(r.text ?? "", lines);
    out.push(...m.cards);
    dropped += m.dropped;
  }
  return { cards: out, dropped };
}
