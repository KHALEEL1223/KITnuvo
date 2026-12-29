"use client";

// Reading notes out of files, and decks in and out (CSV, Anki, backup).
import { baseName, drawTo, loadBitmap, openPdf, readText } from "@/lib/helpers";
import { loadSqlJs } from "@/lib/sql-engine";
import type { RunContext } from "@/lib/types";
import { parseCsv } from "@/tools/basic";
import { fresh, dayStart, DAY, type Memory } from "./srs";
import { uid, type Card, type Subject } from "./store";

export const NOTE_FILES = ".pdf,.docx,.txt,.md,.markdown,.html,image/*,application/pdf,text/plain";
export const DECK_FILES = ".apkg,.csv,.tsv,.txt,.json";

/** Reads the words out of a file. `scan`: they were read from a picture, so they need checking. */
export async function readNotes(f: File, ctx: RunContext): Promise<{ title: string; text: string; scan: boolean }> {
  const title = baseName(f.name), n = f.name.toLowerCase();
  if (f.type.startsWith("image/") || /\.(heic|heif)$/.test(n)) {
    const b = await loadBitmap(f), k = Math.min(1, 2600 / Math.max(b.width, b.height));
    return { title, text: some(await ocr(drawTo(b, b.width * k, b.height * k, true).canvas, ctx, "")), scan: true };
  }
  if (f.type === "application/pdf" || n.endsWith(".pdf")) {
    let d;
    try {
      d = await openPdf(f);
    } catch (e) {
      throw new Error(/password/i.test((e as Error).message) ? `${f.name} is locked. Open it with its password in the PDF Editor and save an unlocked copy.` : `${f.name} couldn't be read.`);
    }
    const out: string[] = [];
    let scan = false;
    for (let i = 1; i <= d.numPages; i++) {
      if (ctx.signal.aborted) throw new DOMException("", "AbortError");
      ctx.progress((i - 1) / d.numPages, `Reading page ${i} of ${d.numPages}`);
      const p = await d.getPage(i), { items } = (await p.getTextContent()) as { items: { str: string; hasEOL: boolean; transform: number[]; height: number }[] };
      let t = "", y = NaN, size = 0;
      for (const it of items) {
        const ny = it.transform[5], h = it.height || size;
        // A bigger gap than between lines is a new paragraph.
        if (it.str.trim() && Number.isFinite(y) && Math.abs(y - ny) > 1.75 * Math.max(h, size) && !t.endsWith("\n\n")) t += "\n";
        t += it.str;
        if (it.hasEOL) t += "\n";
        if (it.str.trim()) ((y = ny), (size = h));
      }
      if (t.replace(/\s/g, "").length < 15) {
        const v = p.getViewport({ scale: 1 }), s = Math.min(3, 2400 / Math.max(v.width, v.height)), c = document.createElement("canvas"), vp = p.getViewport({ scale: s });
        [c.width, c.height] = [vp.width, vp.height];
        await p.render({ canvas: c, canvasContext: c.getContext("2d")!, viewport: vp } as never).promise;
        t = await ocr(c, ctx, d.numPages > 1 ? `Page ${i}: ` : "");
        if (t.trim()) scan = true;
      }
      // Page numbers on their own line say nothing.
      out.push(t.replace(/^\s*(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d+)?\s*$/gim, ""));
    }
    void d.loadingTask.destroy();
    return { title, text: some(out.join("\n\n")), scan };
  }
  if (n.endsWith(".docx")) {
    const { unzipSync, strFromU8 } = await import("fflate"), z = unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: (x) => x.name === "word/document.xml" });
    if (!z["word/document.xml"]) throw new Error(`${f.name} isn't a Word document that can be read here.`);
    const x = new DOMParser().parseFromString(strFromU8(z["word/document.xml"]), "text/xml");
    const text = [...x.getElementsByTagName("w:p")].map((p) => {
      const s = [...p.getElementsByTagName("*")].map((e) => (e.nodeName === "w:t" ? e.textContent : e.nodeName === "w:tab" ? " " : e.nodeName === "w:br" ? "\n" : "")).join(""), st = p.getElementsByTagName("w:pStyle")[0]?.getAttribute("w:val") ?? "";
      return s.trim() ? `${/^(heading|title)/i.test(st) ? "# " : p.getElementsByTagName("w:numPr").length ? "- " : ""}${s}` : "";
    }).join("\n");
    return { title, text, scan: false };
  }
  let text = await readText(f);
  if (/\.html?$/.test(n)) text = new DOMParser().parseFromString(text.replace(/<\/(p|div|li|h\d|tr)>|<br\s*\/?>/gi, "\n$&"), "text/html").body.textContent ?? "";
  return { title, text, scan: false };
}
const some = (t: string) => {
  if (!t.trim()) throw new Error("No words could be read here. Kitnuvo reads printed English in pictures, not Hindi or Tamil yet.");
  return t;
};
async function ocr(c: HTMLCanvasElement, ctx: RunContext, tag: string) {
  const { tesseractRead } = await import("@/tools/ai"), r = await tesseractRead(c, { ...ctx, progress: (k, s) => ctx.progress(k, tag + (s ?? "")) });
  if (ctx.signal.aborted) throw new DOMException("", "AbortError");
  // Guesses make bad cards: leave out what couldn't really be read.
  return r.confidence < 45 ? "" : r.text;
}

/* ---------- decks out ---------- */

const cell = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export const toCsv = (s: Subject) => new Blob([`\ufeff${[["Question", "Answer", "About", "From the notes"], ...s.cards.map((c) => [c.q, c.a, c.about ?? "", c.src?.line ?? ""])].map((r) => r.map(cell).join(",")).join("\r\n")}`], { type: "text/csv" });
export const toBackup = (s: Subject) => new Blob([JSON.stringify({ kitnuvo: "study", v: 1, subject: s })], { type: "application/json" });

const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
async function sum(s: string) {
  // Anki wants the first 8 hex digits of a SHA-1 as a number.
  const h = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s)));
  return ((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0;
}
export async function toAnki(s: Subject): Promise<Blob> {
  const SQL = await loadSqlJs(), db = new SQL.Database(), now = Date.now(), sec = Math.floor(now / 1000), did = now, mid = now + 1, crt = Math.floor(dayStart() / 1000);
  for (const q of [
    "CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null)",
    "CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null)",
    "CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null)",
    "CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null)",
    "CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null)",
    "CREATE INDEX ix_notes_usn on notes (usn)", "CREATE INDEX ix_cards_usn on cards (usn)", "CREATE INDEX ix_revlog_usn on revlog (usn)", "CREATE INDEX ix_cards_nid on cards (nid)", "CREATE INDEX ix_cards_sched on cards (did, queue, due)", "CREATE INDEX ix_revlog_cid on revlog (cid)", "CREATE INDEX ix_notes_csum on notes (csum)",
  ]) db.run(q);
  const fld = (name: string, ord: number) => ({ name, ord, sticky: false, rtl: false, font: "Arial", size: 20, media: [] });
  const deck = (id: number, name: string) => ({ id, name, mod: sec, usn: -1, lrnToday: [0, 0], revToday: [0, 0], newToday: [0, 0], timeToday: [0, 0], collapsed: false, desc: "", dyn: 0, conf: 1, extendNew: 10, extendRev: 50 });
  const model = { id: mid, name: "Kitnuvo card", type: 0, mod: sec, usn: -1, sortf: 0, did, tags: [], vers: [], latexPre: "\\documentclass[12pt]{article}\n\\begin{document}\n", latexPost: "\\end{document}", req: [[0, "all", [0]]], flds: [fld("Front", 0), fld("Back", 1), fld("Source", 2)], css: ".card{font-family:arial;font-size:20px;text-align:center;color:black;background:white}.src{margin-top:18px;font-size:13px;color:#777}", tmpls: [{ name: "Card 1", ord: 0, qfmt: "{{Front}}", afmt: "{{FrontSide}}<hr id=answer>{{Back}}{{#Source}}<div class=src>{{Source}}</div>{{/Source}}", did: null, bqfmt: "", bafmt: "" }] };
  const dconf = { 1: { id: 1, mod: 0, name: "Default", usn: 0, maxTaken: 60, autoplay: true, timer: 0, replayq: true, new: { bury: true, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 7], order: 1, perDay: 20, separate: true }, rev: { bury: true, ease4: 1.3, fuzz: 0.05, ivlFct: 1, maxIvl: 36500, minSpace: 1, perDay: 200 }, lapse: { delays: [10], leechAction: 0, leechFails: 8, minInt: 1, mult: 0 }, dyn: false } };
  const conf = { nextPos: s.cards.length + 1, estTimes: true, activeDecks: [1], sortType: "noteFld", timeLim: 0, sortBackwards: false, addToCur: true, curDeck: 1, newBury: true, newSpread: 0, dueCounts: true, curModel: String(mid), collapseTime: 1200 };
  db.run("INSERT INTO col VALUES (1,?,?,?,11,0,0,0,?,?,?,?,?)", [crt, now, now, JSON.stringify(conf), JSON.stringify({ [mid]: model }), JSON.stringify({ 1: deck(1, "Default"), [did]: deck(did, s.name.replace(/::/g, " ")) }), JSON.stringify(dconf), "{}"]);
  const N = db.prepare("INSERT INTO notes VALUES (?,?,?,?,-1,?,?,?,?,0,'')"), C = db.prepare("INSERT INTO cards VALUES (?,?,?,0,?,-1,?,?,?,?,?,?,?,0,0,0,0,'')");
  for (const [i, c] of s.cards.entries()) {
    const id = now + 10 + i, front = html(c.about ? `${c.q}\n(${c.about})` : c.q), rev = c.m.state === "review";
    N.run([id, c.id, mid, sec, "", [front, html(c.a), html(c.src?.line ?? "")].join("\x1f"), front, await sum(front)]);
    C.run([id, id, did, sec, rev ? 2 : 0, c.off ? -1 : rev ? 2 : 0, rev ? Math.max(0, Math.round((c.m.due / 1000 - crt) / 86400)) : i + 1, rev ? c.m.gap : 0, rev ? Math.round(c.m.ease * 1000) : 0, c.m.reps, c.m.slips]);
  }
  N.free();
  C.free();
  const bytes = (db as unknown as { export(): Uint8Array }).export();
  db.close();
  const { zipSync, strToU8 } = await import("fflate");
  return new Blob([zipSync({ "collection.anki2": bytes, media: strToU8("{}") }) as BlobPart], { type: "application/apkg" });
}

/* ---------- decks in ---------- */

const plain = (s: string) => (new DOMParser().parseFromString(s.replace(/<br\s*\/?>|<\/(div|p|li)>/gi, "\n$&").replace(/\[sound:[^\]]*\]/g, ""), "text/html").body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
const mk = (q: string, a: string, about?: string, m: Memory = fresh()): Card => ({ id: uid(), q, a, about: about || undefined, kind: "own", at: Date.now(), m });

export async function readDeck(f: File): Promise<{ name: string; cards: Card[]; notes?: Subject["notes"]; exam?: string; skipped: number }> {
  const name = baseName(f.name), n = f.name.toLowerCase();
  if (n.endsWith(".json")) {
    const j = JSON.parse(await readText(f)) as { kitnuvo?: string; subject?: Subject };
    if (j.kitnuvo !== "study" || !Array.isArray(j.subject?.cards)) throw new Error("That isn't a Study Room backup.");
    const s = j.subject;
    return { name: s.name, cards: s.cards.filter((c) => c.q && c.a && c.m), notes: s.notes ?? [], exam: s.exam, skipped: 0 };
  }
  if (n.endsWith(".apkg") || n.endsWith(".colpkg")) {
    const { unzipSync } = await import("fflate"), z = unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: (x) => x.name.startsWith("collection.") });
    // Anki 2.1.50+ packs new decks in a format that isn't readable here, with an empty old one beside it.
    if (z["collection.anki21b"]) throw new Error("This deck uses Anki's newest packing. In Anki, export it again with “Support older Anki versions” ticked.");
    const raw = z["collection.anki21"] ?? z["collection.anki2"];
    if (!raw) throw new Error("No cards were found in this Anki file.");
    const SQL = await loadSqlJs(), db = new SQL.Database(raw);
    try {
      const col = db.exec("SELECT crt, models, decks FROM col")[0].values[0], crt = +(col[0] as number), models = JSON.parse(String(col[1])) as Record<string, { type: number; flds: { name: string }[]; tmpls: { qfmt: string; afmt: string }[] }>, decks = JSON.parse(String(col[2])) as Record<string, { name: string }>;
      const rows = db.exec("SELECT n.flds, n.mid, c.ord, c.type, c.queue, c.due, c.ivl, c.factor, c.reps, c.lapses, c.did FROM cards c JOIN notes n ON n.id = c.nid ORDER BY c.id")[0]?.values ?? [], cards: Card[] = [];
      let skipped = 0;
      const deckNames = new Map<string, number>();
      for (const r of rows) {
        const F = String(r[0]).split("\x1f"), m = models[String(r[1])], ord = +(r[2] as number), type = +(r[3] as number), ivl = +(r[6] as number);
        let q = "", a = "";
        if (m?.type === 1) {
          const cl = new RegExp(`\\{\\{c${ord + 1}::(.*?)(?:::(.*?))?\\}\\}`, "gs"), src = F.find((x) => cl.test(x)) ?? F[0];
          cl.lastIndex = 0;
          a = [...src.matchAll(cl)].map((x) => x[1]).join(", ");
          q = src.replace(cl, (_x, _y, h) => (h ? `_____ (${h})` : "_____")).replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/gs, "$1");
        } else {
          // Fill the card's own template, so reversed cards come out the right way round.
          const fill = (t: string) => t.replace(/\{\{([#^/])(.*?)\}\}/g, "").replace(/\{\{FrontSide\}\}/g, "").replace(/\{\{(?:[^{}:]*:)*([^{}]*?)\}\}/g, (_, k) => F[m?.flds.findIndex((x) => x.name === k.trim()) ?? -1] ?? "");
          const t = m?.tmpls[ord];
          q = t ? fill(t.qfmt) : F[0];
          a = t ? fill(t.afmt.split(/<hr id=["']?answer["']?\s*\/?>/i).at(-1)!) : (F[1] ?? "");
        }
        [q, a] = [plain(q), plain(a)];
        if (!q || !a) {
          skipped++;
          continue;
        }
        const d = decks[String(r[10])]?.name ?? "";
        deckNames.set(d, (deckNames.get(d) ?? 0) + 1);
        cards.push({ ...mk(q, a, undefined, type === 2 && ivl > 0 ? { state: "review", due: Math.max(dayStart() - 400 * DAY, (crt + +(r[5] as number) * 86400) * 1000), gap: ivl, ease: Math.max(1.3, +(r[7] as number) / 1000 || 2.5), step: 0, reps: +(r[8] as number), slips: +(r[9] as number) } : fresh()), off: r[4] === -1 || undefined });
      }
      if (!cards.length) throw new Error("This deck has no cards with words on both sides. Picture-only cards can't be used here.");
      return { name: [...deckNames].sort((x, y) => y[1] - x[1])[0]?.[0].split("::").at(-1) || name, cards, skipped };
    } finally {
      db.close();
    }
  }
  const t = (await readText(f)).replace(/^\ufeff/, "").replace(/^#.*\n/gm, ""), rows = parseCsv(t, t.split("\n")[0].includes("\t") ? "\t" : undefined).filter((r) => r.some((c) => c.trim()));
  if (rows[0] && /^(question|front|term|q)$/i.test(rows[0][0].trim())) rows.shift();
  const cards = rows.filter((r) => r[0]?.trim() && r[1]?.trim()).map((r) => mk(plain(r[0]), plain(r[1]), r[2]?.trim()));
  if (!cards.length) throw new Error("No cards were found. Use two columns: question, then answer.");
  return { name, cards, skipped: rows.length - cards.length };
}
