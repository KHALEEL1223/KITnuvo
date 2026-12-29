"use client";

// Spreadsheet studio: the start screen and the editor.
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlignCenter, AlignLeft, AlignRight, ArrowDownAZ, ArrowLeft, ArrowUpAZ, Baseline, Bold, Brush, ChartColumn, Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardPaste, Columns3, Copy, Download, Eraser, ExternalLink, EyeOff, FileUp, Filter as FilterIcon, FolderOpen, Grid2x2, Italic, Keyboard, List, Maximize2, Merge, Minimize2, Minus, PaintBucket, Palette, Pencil, Plus, Redo2, RefreshCw, Rows3, Scissors, Search, Sigma, Snowflake, Strikethrough, Table2, TableProperties, Trash2, TriangleAlert, Underline, Undo2, WrapText, X, type LucideIcon } from "lucide-react";
import { FileButton, Status, Swatches, useJob, usePasteFiles } from "@/components/editor";
import { Button, SectionTitle, cx } from "@/components/ui";
import { baseName } from "@/lib/helpers";
import { dur, ease, stagger } from "@/lib/motion";
import { tr } from "@/lib/i18n";
import { toast } from "@/lib/toast";
import { Float, Icon, Item, Line, Panel, Pop, Rule, card } from "./bits";
import { Book, inBox, type Sheet, type Style } from "./book";
import { decode, guess, readCsv } from "./csv";
import { applyFilter, fill, hasHead, region, sortBox, textAt, type Hit } from "./extras";
import { isDateFormat, isErr, show } from "./format";
import { Grid, type Edit, type GridApi } from "./grid";
import { around, COUNT, HELP, pin, refsIn, suggest, wants, wordAt } from "./help";
import { borders, boxOfSel, clear, copy, decimals, drop, enter, FORMATS, jump, merge, one, paste, pasteText, readEntry, real, restyle, clampC, clampR, type Clip, type Edges, type How, type Sel } from "./ops";
import { thumb } from "./output";
import { bestHeight, bestWidth } from "./paint";
import { ChartPanel, Charts, dropAt, FilterBox, Find, ListPanel, newChart, PivotPanel, Rules, SavePanel, Sort, target } from "./panels";
import { cellName, FormulaError, MAXC, MAXR, quoteSheet, type Box } from "./parse";
import { dropBook, listBooks, loadBook, saveBook, uid, type Card as Saved1, type Saved } from "./store";
import { TEMPLATES } from "./templates";
import { boxName, boxOf, readBook } from "./xlsx";

const LAST = "tv.sheet.open", ACCEPT = ".xlsx,.xlsm,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
const HUES = ["#2f6fdb", "#c2410c", "#7c3aed", "#0f8a5f", "#be185d", "#0e7490"];
type Open = { id: string; name: string; b: Book; lost: string[] };
const cellsIn = (b: Book) => b.st.sheets.reduce((s, x) => s + x.cols.reduce((t, c) => t + (c?.v.length ?? 0), 0), 0);

async function openFile(f: File, tick: (p: number, s: string) => void): Promise<Open> {
  if (/\.(xls|ods|numbers|xlsb)$/i.test(f.name)) throw new Error(`${f.name.split(".").pop()!.toUpperCase()} files can't be opened here. Save it as .xlsx or .csv first.`);
  if (f.size > 150e6) throw new Error("This file is too big to open in a browser.");
  tick(0.05, "Reading the file");
  const bytes = new Uint8Array(await f.arrayBuffer()), b = new Book();
  await new Promise((r) => setTimeout(r, 40));
  if (bytes[0] === 0x50 && bytes[1] === 0x4b || bytes[0] === 0xd0 && bytes[1] === 0xcf || /\.xls[xm]$/i.test(f.name)) {
    const q = readBook(bytes);
    tick(0.8, "Working out the formulas");
    await new Promise((r) => setTimeout(r, 20));
    b.load(q.st, q.styles, q.dirtyAll, q.dirty.map((k) => Book.key(...k)));
    return { id: uid(), name: baseName(f.name), b, lost: q.lost };
  }
  if (bytes.subarray(0, 4000).some((x, i) => x === 0 && !(bytes[0] === 0xff || bytes[0] === 0xfe) && i > 1)) throw new Error(`${f.name} isn't a spreadsheet.`);
  const text = decode(bytes), q = readCsv(text, baseName(f.name).slice(0, 31).replace(/[\\/?*[\]:]/g, " ") || "Sheet1", /\.tsv$/i.test(f.name) ? "\t" : guess(text));
  b.load(q.st, q.styles, false);
  return { id: uid(), name: baseName(f.name), b, lost: [] };
}

export function SpreadsheetStudio() {
  const [open, setOpen] = useState<Open | null>(null), [list, setList] = useState<Saved1[]>([]), [boot, setBoot] = useState(true), [full, setFull] = useState(false), job = useJob();
  const load = useCallback(() => listBooks().then(setList, () => {}), []);
  const enterBook = useCallback((o: Open) => { try { sessionStorage.setItem(LAST, o.id); } catch {} setOpen(o); }, []);
  const again = useCallback(async (id: string) => { const s = await loadBook(id); if (!s) return; const b = new Book(); b.load(s.st, s.styles, true); enterBook({ id, name: s.name, b, lost: s.lost ?? [] }); }, [enterBook]);
  useEffect(() => { let id: string | null = null; try { id = sessionStorage.getItem(LAST); } catch {} void (async () => { await load(); if (id) await again(id).catch(() => {}); setBoot(false); })(); }, [load, again]);
  useEffect(() => { const d = document.documentElement; d.toggleAttribute("data-studio", !!open); if (open) scrollTo({ top: 0 }); return () => d.removeAttribute("data-studio"); }, [open]);
  useEffect(() => { if (!full) return; const was = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => void (document.body.style.overflow = was); }, [full]);
  const files = (fs: File[]) => void job.run(async (c) => { const o = await openFile(fs[0], (p, s) => c.progress(p, s)); if (c.signal.aborted) return; enterBook(o); if (fs.length > 1) toast("One file opens at a time", { description: `Opened ${fs[0].name}` }); });
  if (boot) return <div className="skeleton h-[60vh] rounded-3xl" />;
  if (open) return <div className={full ? "fixed inset-0 z-50 !m-0" : "h-[calc(100dvh-7.5rem)] min-h-[480px] [[data-pane]_&]:h-[calc(100dvh-1.5rem)]"}><Editor key={open.id} o={open} full={full} setFull={setFull} files={files} opening={job.busy} home={() => { try { sessionStorage.removeItem(LAST); } catch {} setFull(false); setOpen(null); setTimeout(load, 400); }} /></div>;
  return <Home list={list} enter={(name, b) => enterBook({ id: uid(), name, b, lost: [] })} again={(id) => void job.run(async (c) => { c.progress(0, "Opening"); await again(id); })} files={files} busy={job.busy} reload={load} />;
}

function Home({ list, enter, again, files, busy, reload }: { list: Saved1[]; enter: (n: string, b: Book) => void; again: (id: string) => void; files: (f: File[]) => void; busy: string | null; reload: () => void }) {
  usePasteFiles(files);
  const [shots, setShots] = useState<(string | undefined)[]>([]);
  useEffect(() => setShots(TEMPLATES.map((t) => thumb(t.make()))), []);
  const tile = "lift group block w-full overflow-hidden rounded-2xl border border-line bg-[var(--card)] text-left";
  const remove = async (s: Saved1) => { const whole = await loadBook(s.id); await dropBook(s.id); reload(); toast(`${s.name} deleted`, { duration: 10000, action: { label: "Undo", onClick: () => { if (whole) void saveBook(whole).then(reload); } } }); };
  return (
    <div className="space-y-8" data-dropzone onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files.length) (e.preventDefault(), files([...e.dataTransfer.files])); }}>
      <div className="glass flex flex-wrap items-center gap-3 rounded-3xl p-5 sm:p-7">
        <div className="min-w-60 flex-1"><h2 className="font-display text-2xl font-semibold">Open an Excel or CSV file, or start fresh</h2><p className="mt-1 text-muted">Formulas, charts, filters and summary tables. Your files stay on this device.</p></div>
        <Button variant="primary" size="lg" onClick={() => enter("My sheet", new Book())}><Plus className="size-5" /> New sheet</Button>
        <FileButton variant="soft" size="lg" accept={ACCEPT} onFiles={files}><FileUp className="size-4" /> Open a file</FileButton>
        <Status s={busy} className="basis-full" />
      </div>
      {list.length > 0 && <section><SectionTitle>Your sheets</SectionTitle><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{list.map((s, i) => <motion.div key={s.id} {...stagger(i)} className="relative"><button className={tile} onClick={() => again(s.id)}>{s.thumb ? <img src={s.thumb} alt="" className="aspect-[8/5] w-full border-b border-line object-cover object-left-top" /> : <div className="grid aspect-[8/5] place-items-center border-b border-line text-muted"><Table2 className="size-8" /></div>}<span className="block p-3 pr-11"><b translate="no" className="block truncate font-semibold">{s.name}</b><span className="text-[13px] text-muted">{ago(s.at)}</span></span></button><span className="absolute bottom-2.5 right-2"><Icon icon={Trash2} label={`Delete ${s.name}`} onClick={() => void remove(s)} /></span></motion.div>)}</div></section>}
      <section><SectionTitle>Start from a ready-made sheet</SectionTitle><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{TEMPLATES.map((t, i) => <motion.button key={t.id} {...stagger(i)} className={tile} onClick={() => enter(tr(t.name), t.make())}>{shots[i] ? <img src={shots[i]} alt="" className="aspect-[8/5] w-full border-b border-line object-cover object-left-top" /> : <span className="block aspect-[8/5] border-b border-line" />}<span className="block p-3"><b className="block font-semibold">{t.name}</b><span className="text-[13px] text-muted">{t.blurb}</span></span></motion.button>)}</div></section>
    </div>
  );
}

type Side = "find" | "sort" | "chart" | "pivot" | "rules" | "list" | "save" | "keys" | null;
const SUMS: [string, string][] = [["SUM", "Add up"], ["AVERAGE", "Average"], ["COUNT", "Count the numbers"], ["MAX", "Biggest"], ["MIN", "Smallest"]];
const BORDERS: [Edges, string][] = [["all", "All lines"], ["out", "Round the outside"], ["thickOut", "Thick outside"], ["top", "Above"], ["bottom", "Below"], ["left", "Left"], ["right", "Right"], ["none", "No lines"]];

function Editor({ o, full, setFull, home, files, opening }: { o: Open; full: boolean; setFull: (v: boolean) => void; home: () => void; files: (f: File[]) => void; opening: string | null }) {
  const { b } = o, v = useSyncExternalStore(b.subscribe, () => b.version, () => 0), sh = b.sheet;
  const [name, setName] = useState(o.name), [sel, setSel0] = useState<Sel>(one(0, 0)), [edit, setEdit0] = useState<Edit | null>(null), [side, setSide] = useState<Side>(null), [chart, setChart] = useState<number | null>(null), [zoom, setZoom] = useState(1), [clip, setClip] = useState<Clip | null>(null), [hits, setHits] = useState<{ l: Hit[]; at: number }>({ l: [], at: 0 }), [menu, setMenu] = useState<{ x: number; y: number } | null>(null), [flt, setFlt] = useState<{ c: number; at: DOMRect } | null>(null), [pickList, setPickList] = useState<DOMRect | null>(null), [saved, setSaved] = useState<"yes" | "no" | "off">("no"), [lostOpen, setLostOpen] = useState(o.lost.length > 0), [tip, setTip] = useState(0), [brush, setBrush] = useState<Clip | null>(null), [ren, setRen] = useState<number | null>(null);
  const api = useRef<GridApi | null>(null), pick = useRef<HTMLInputElement>(null), bar = useRef<HTMLTextAreaElement>(null), tabs = useRef<{ r: number; c: number; from: number } | null>(null), places = useRef(new Map<number, Sel>()), first = useRef(true);
  const box = useMemo(() => boxOfSel(sh, sel), [sh, sel]), live = useRef({ sel, edit, clip, box, sh, brush });
  live.current = { sel, edit, clip, box, sh, brush };
  const act = useCallback((f: () => void) => { try { f(); } catch (e) { toast.error((e as Error).message); } }, []);

  /* ---------- saving on this device ---------- */
  const timer = useRef(0), nm = useRef(name), gone = useRef(false);
  nm.current = name;
  const save = useCallback(async (shot = true) => {
    clearTimeout(timer.current); timer.current = 0;
    let t: string | undefined; const cells = cellsIn(b);
    if (shot) try { t = thumb(b); } catch {}
    const x: Saved = { id: o.id, name: nm.current.trim() || "My sheet", at: Date.now(), st: b.st, styles: b.styles, thumb: t, lost: o.lost, cells };
    try { await saveBook(x); setSaved("yes"); } catch { setSaved("off"); }
  }, [b, o]);
  useEffect(() => {
    if (first.current) { first.current = false; if (!cellsIn(b)) { setSaved("yes"); return; } }
    setSaved((q) => (q === "off" ? q : "no"));
    clearTimeout(timer.current);
    const n = cellsIn(b);
    timer.current = window.setTimeout(() => void save(), n > 1e6 ? 6000 : n > 200000 ? 3000 : 800);
  }, [v, name, b, save]);
  useEffect(() => { gone.current = false; const hide = () => { if (timer.current && document.visibilityState === "hidden") void save(false); }; document.addEventListener("visibilitychange", hide); addEventListener("pagehide", hide); return () => { document.removeEventListener("visibilitychange", hide); removeEventListener("pagehide", hide); if (timer.current) void save(); }; }, [save]);
  useEffect(() => { if (saved === "off") toast.error("This browser isn't letting Kitnuvo save. Use Save as before you close the page."); }, [saved]);

  /* ---------- typing ---------- */
  const setEdit = (e: Edit | null) => { live.current.edit = e; setEdit0(e); setTip(0); };
  const setSel = useCallback((s: Sel) => { if (live.current.edit && !finish()) return; live.current.sel = s; setSel0(s); places.current.set(live.current.sh.id, s); const q = live.current.brush; if (q && s.r === s.r2 && s.c === s.c2) { const S = b.sheet; act(() => paste(b, S.id, boxOfSel(S, s), q, "looks")); setBrush(null); } }, [b]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = (text: string | null, full2: boolean, barOn = false, caret?: number) => {
    const { sel: s, sh: S } = live.current, m = S.merges.find((q) => inBox(q, s.r, s.c)), r = m?.r1 ?? s.r, c = m?.c1 ?? s.c, t = text ?? source(r, c);
    setEdit({ s: S.id, r, c, text: t, full: full2, bar: barOn, caret: caret ?? t.length });
  };
  /** What a cell holds, the way it would be typed. */
  const source = (r: number, c: number): string => {
    const S = live.current.sh, f = b.formula(S, r, c);
    if (f) return "=" + b.text(f, r, c);
    const x = S.cols[c]?.v[r] ?? null, st = b.style(S, r, c);
    if (x === null) return "";
    if (typeof x === "number") { if (st.n && isDateFormat(st.n)) return show(x, x % 1 ? (x < 1 ? "h:mm:ss" : "dd/mm/yyyy h:mm:ss") : "dd/mm/yyyy").t; if (st.n && /%/.test(st.n)) return `${+(x * 100).toPrecision(15)}%`; return String(+x.toPrecision(15)); }
    if (typeof x === "boolean") return x ? "TRUE" : "FALSE";
    if (isErr(x)) return x.e;
    return st.n !== "@" && (/^[='+@-]/.test(x) || typeof readSafe(x) !== "string") ? `'${x}` : x;
  };
  const readSafe = (t: string) => { try { return readEntry(b, live.current.sh, 0, 0, t).v; } catch { return t; } };
  const fitRow = (id: number, r1: number, r2 = r1) => { const S = b.byId(id)!, t = api.current!.theme(), ch: [number, number][] = []; for (let r = r1; r <= Math.min(r2, r1 + 400); r++) { const h = bestHeight(b, S, r, t); if (h ? h > (S.hts[r] ?? 0) : false) ch.push([r, h]); } if (ch.length) b.edit(() => { const n = b.own(id); ch.forEach(([r, h]) => (n.hts[r] = h)); }, { quiet: true }); };
  /** Puts what was typed in the cell. False when it can't go in yet. */
  function finish(all = false): boolean {
    const e = live.current.edit;
    if (!e) return true;
    const S = b.byId(e.s);
    if (!S) { setEdit(null); return true; }
    const was = b.sheet.id === e.s ? (() => { const f = b.formula(S, e.r, e.c); return f ? "=" + b.text(f, e.r, e.c) : null; })() : null;
    try {
      const d = dropAt(b, S, e.r, e.c);
      if (d?.strict && e.text.trim() && e.text[0] !== "=" && !d.list.some((x) => x.toLowerCase() === e.text.trim().toLowerCase())) throw new FormulaError(`This cell only takes: ${d.list.slice(0, 8).join(", ")}${d.list.length > 8 ? "…" : ""}`);
      if (all || !(was !== null && was === e.text)) enter(b, e.s, e.r, e.c, e.text, all ? live.current.box : undefined);
      setEdit(null);
      if (b.style(b.byId(e.s)!, e.r, e.c).w || e.text.includes("\n")) { if (e.text.includes("\n") && !b.style(b.byId(e.s)!, e.r, e.c).w) b.edit(() => { const n = b.own(e.s); b.put(n, e.r, e.c, { s: b.intern({ ...b.style(n, e.r, e.c), w: 1 }) }); }, { quiet: true }); fitRow(e.s, e.r); }
      if (b.sheet.id !== e.s) { b.go(b.st.sheets.findIndex((x) => x.id === e.s)); }
      const f = b.formula(b.byId(e.s)!, e.r, e.c), val = b.get(b.byId(e.s)!, e.r, e.c);
      if (f && isErr(val) && ERR[val.e]) toast(`${val.e}: ${ERR[val.e]}`);
      return true;
    } catch (x) { toast.error((x as Error).message); return false; }
  }
  const step = (dr: number, dc: number, more = false) => {
    const { sel: s, sh: S } = live.current;
    let r = more ? s.r2 : s.r, c = more ? s.c2 : s.c;
    if (!more) { const m = S.merges.find((q) => inBox(q, r, c)); if (m) { if (dr > 0) r = m.r2; if (dr < 0) r = m.r1; if (dc > 0) c = m.c2; if (dc < 0) c = m.c1; } }
    do { r += dr; } while (dr && r > 0 && r < MAXR - 1 && (r in S.out || r in S.hideR));
    do { c += dc; } while (dc && c > 0 && c < MAXC - 1 && S.hideC[c]);
    if (r < 0 || c < 0 || r >= MAXR || c >= MAXC || r in S.out || r in S.hideR || S.hideC[c]) return;
    if (more) return setSel({ ...s, r2: r, c2: c });
    const m = S.merges.find((q) => inBox(q, r, c));
    setSel(one(m?.r1 ?? r, m?.c1 ?? c));
  };
  /* Tab, Tab, Enter goes back under the cell where the first Tab was pressed. */
  const side1 = (d: number) => { const p = live.current.sel, t = tabs.current, from = t && t.r === p.r && t.c === p.c ? t.from : p.c; step(0, d); const n = live.current.sel; tabs.current = { r: n.r, c: n.c, from: Math.min(from, n.c) }; };
  const down1 = (d: number) => { const p = live.current.sel, t = tabs.current; if (d > 0 && t && t.r === p.r && t.c === p.c) setSel(one(p.r, t.from)); tabs.current = null; step(d, 0); };
  /* Choosing cells while a formula is being typed writes their names into it. */
  const point = (s: Sel, more: boolean): boolean => {
    const e = live.current.edit;
    if (!e) return false;
    if (e.text[0] !== "=" || !(e.point || wants(e.text, e.caret))) return !finish();
    const S = b.sheet, q = boxOfSel(S, more && e.from ? { ...e.from, r2: s.r2, c2: s.c2 } : s), [i, j] = e.point ?? [e.caret, e.caret], n = (S.id === e.s ? "" : quoteSheet(S.name) + "!") + boxName(q);
    setEdit({ ...e, text: e.text.slice(0, i) + n + e.text.slice(j), caret: i + n.length, point: [i, i + n.length], from: more && e.from ? { ...e.from, r2: s.r2, c2: s.c2 } : s });
    return true;
  };
  const word = edit ? wordAt(edit.text, edit.caret) : "", ideas = edit && !edit.point ? suggest(word) : [], call = edit && !ideas.length ? around(edit.text, edit.caret) : null, help = call && HELP.get(call.n);
  const accept = (n: string) => { const e = live.current.edit!; const i = e.caret - word.length, t = e.text.slice(0, i) + n + "(" + e.text.slice(e.caret); setEdit({ ...e, text: t, caret: i + n.length + 1 }); };
  const goSheet = (i: number) => { const e = live.current.edit; if (e && e.text[0] === "=" && wants(e.text, e.point ? e.point[0] : e.caret)) setEdit({ ...e, bar: true }); else if (!finish()) return; b.go(i); const s = places.current.get(b.st.sheets[i].id) ?? one(0, 0); live.current.sh = b.sheet; live.current.sel = s; setSel0(s); setChart(null); if (side === "chart") setSide(null); };
  const nextSheet = (d: number) => { let i = b.st.at + d; while (b.st.sheets[i]?.hid) i += d; if (b.st.sheets[i]) goSheet(i); };

  /* ---------- the clipboard ---------- */
  const doCopy = (cut: boolean) => { const { sh: S, box: q } = live.current, R = real(b, S, q, true); if ((R.r2 - R.r1 + 1) * (R.c2 - R.c1 + 1) > 3e6) { toast.error("That is too much to copy at once."); return null; } const c = copy(b, S, q, cut, (r, k) => textAt(b, S, r, k).t); setClip(c); return c; };
  const put = (how: How, c: Clip) => act(() => { if (!finish()) return; const q = paste(b, live.current.sh.id, live.current.box, c, how); const s = { r: q.r1, c: q.c1, r2: q.r2, c2: q.c2 }; live.current.sel = s; setSel0(s); if (c.cut) setClip(null); });
  const putText = (t: string) => act(() => { const c = live.current.clip; if (c && c.text.trim() === t.replace(/\r\n/g, "\n").trim()) return put("all", c); const q = pasteText(b, live.current.sh.id, live.current.box, t); setSel0({ r: q.r1, c: q.c1, r2: q.r2, c2: q.c2 }); setClip(null); });
  const clipFns = useRef({ doCopy, putText });
  clipFns.current = { doCopy, putText };
  useEffect(() => {
    const mine = (e: Event) => !live.current.edit && !!(e.target as HTMLElement)?.closest?.("[data-grid]");
    const c = (e: ClipboardEvent) => { if (!mine(e)) return; e.preventDefault(); const q = clipFns.current.doCopy(e.type === "cut"); if (q) e.clipboardData!.setData("text/plain", q.text); };
    const p = (e: ClipboardEvent) => { if (!mine(e)) return; const t = e.clipboardData!.getData("text/plain"); e.stopPropagation(); if (!t) return; e.preventDefault(); clipFns.current.putText(t); };
    document.addEventListener("copy", c, true); document.addEventListener("cut", c, true); document.addEventListener("paste", p, true);
    return () => { document.removeEventListener("copy", c, true); document.removeEventListener("cut", c, true); document.removeEventListener("paste", p, true); };
  }, []);
  const menuCopy = (cut: boolean) => { const q = doCopy(cut); if (q) void navigator.clipboard?.writeText(q.text).catch(() => {}); };
  const menuPaste = async (how: How) => { const c = live.current.clip; if (how !== "all" && c) return put(how, c); try { const t = await navigator.clipboard.readText(); putText(t); } catch { if (c) put("all", c); else toast("Press Ctrl+V to paste. This browser doesn't let the button do it."); } };

  /* ---------- looks ---------- */
  const st = b.style(sh, sel.r, sel.c), look = (f: (s: Style) => Style) => { if (!finish()) return; restyle(b, sh.id, box, f); }, flip = (k: "b" | "i" | "u" | "k" | "w") => { const on = !!st[k]; look((s) => (on ? drop(s, k) : { ...s, [k]: 1 })); if (k === "w" && !on) fitRow(sh.id, box.r1, Math.min(box.r2, b.size(sh).rows)); };
  const num = (n: string) => look((s) => (n ? { ...s, n } : drop(s, "n")));
  const total = (fn: string) => act(() => {
    if (!finish()) return;
    const { sel: s } = live.current, q = box, num2 = (r: number, c: number) => typeof b.get(sh, r, c) === "number";
    if (q.r1 !== q.r2 || q.c1 !== q.c2) {
      // A chosen block gets its answers just below, or to the right when it is one row.
      const R = real(b, sh, q), across = R.r1 === R.r2;
      b.edit(() => { const S = b.own(sh.id); if (across) enter(b, S.id, R.r1, R.c2 + 1, `=${fn}(${boxName(R)})`); else for (let c = R.c1; c <= R.c2; c++) { let any = false; for (let r = R.r1; r <= R.r2 && !any; r++) any = num2(r, c); if (any) enter(b, S.id, R.r2 + 1, c, `=${fn}(${cellName(R.r1, c)}:${cellName(R.r2, c)})`); } });
      setSel(across ? one(R.r1, R.c2 + 1) : { r: R.r2 + 1, c: R.c1, r2: R.r2 + 1, c2: R.c2 });
      return;
    }
    let r = s.r - 1; while (r >= 0 && num2(r, s.c)) r--;
    let c = s.c - 1; while (c >= 0 && num2(s.r, c)) c--;
    const up = s.r - 1 - r, left = s.c - 1 - c, t = up ? boxName({ r1: r + 1, r2: s.r - 1, c1: s.c, c2: s.c }) : left ? boxName({ r1: s.r, r2: s.r, c1: c + 1, c2: s.c - 1 }) : "", i = fn.length + 2;
    setEdit({ s: sh.id, r: s.r, c: s.c, text: `=${fn}(${t})`, full: false, bar: false, caret: i + t.length, ...(t && { point: [i, i + t.length] }) });
  });
  const freeze = (r: number, c: number) => b.edit(() => { const S = b.own(sh.id); S.fr = Math.min(r, 200); S.fc = Math.min(c, 50); });
  const filterOn = () => act(() => b.edit(() => { const S = b.own(sh.id); if (S.filter) { S.filter = undefined; applyFilter(b, sh.id); return; } const q = target(b, sh, box); if (q.r2 <= q.r1) throw new Error("Choose a table with headings first."); S.filter = { ...q, on: {} }; }));
  const quick = (desc: boolean) => act(() => { const q = target(b, sh, box); if (sortBox(b, sh.id, q, [{ c: sel.c, desc }], hasHead(b, sh, q)) === "merged") toast.error("Rows with joined cells can't be sorted. Split the joined cells first."); });
  const rowsN = Math.min(box.r2, MAXR) - box.r1 + 1, colsN = box.c2 - box.c1 + 1, wholeRows = box.c1 === 0 && box.c2 === MAXC - 1, wholeCols = box.r1 === 0 && box.r2 === MAXR - 1;
  const lines = (k: "ir" | "ib" | "ic" | "id" | "dr" | "dc") => act(() => { if (!finish()) return; if ((k[1] === "r" || k === "ib") ? rowsN > 100000 : colsN > 1000) throw new Error("Choose fewer rows or columns first."); b.edit(() => { if (k === "ir") b.insertRows(sh.id, box.r1, rowsN); if (k === "ib") b.insertRows(sh.id, box.r2 + 1, rowsN); if (k === "ic") b.insertCols(sh.id, box.c1, colsN); if (k === "id") b.insertCols(sh.id, box.c2 + 1, colsN); if (k === "dr") b.deleteRows(sh.id, box.r1, rowsN); if (k === "dc") b.deleteCols(sh.id, box.c1, colsN); }); setClip(null); });
  const hide = (k: "r" | "c", on: boolean) => b.edit(() => { const S = b.own(sh.id); if (k === "r") for (let r = Math.max(0, box.r1 - (on ? 0 : 1)); r <= Math.min(box.r2 + (on ? 0 : 1), b.size(sh).rows + 200); r++) { if (on) S.hideR[r] = 1; else delete S.hideR[r]; } else for (let c = Math.max(0, box.c1 - (on ? 0 : 1)); c <= Math.min(box.c2 + (on ? 0 : 1), 2000); c++) { if (on) S.hideC[c] = 1; else delete S.hideC[c]; } });
  const resizing = useRef(false);
  const resize = (k: "row" | "col", i: number, size: number | null) => {
    const set = (S: Sheet, j: number, n: number) => { if (k === "col") S.w[j] = n; else if (n) S.hts[j] = n; else delete S.hts[j]; };
    if (size === null) { resizing.current = false; const S = b.sheet, n = k === "col" ? S.w[i] : S.hts[i], many = k === "col" ? wholeCols && i >= box.c1 && i <= box.c2 && colsN > 1 && colsN < 2000 : wholeRows && i >= box.r1 && i <= box.r2 && rowsN > 1 && rowsN < 5000; if (many) b.edit(() => { const T = b.own(S.id); for (let j = k === "col" ? box.c1 : box.r1; j <= (k === "col" ? box.c2 : box.r2); j++) set(T, j, n); }, { quiet: true }); return; }
    const auto = size <= 0;
    b.edit(() => { const S = b.own(sh.id); if (auto && k === "col" && wholeCols && i >= box.c1 && i <= box.c2 && colsN < 300) for (let c = box.c1; c <= box.c2; c++) set(S, c, bestWidth(b, sh, c, api.current!.theme())); else set(S, i, auto ? (k === "col" ? -size : bestHeight(b, sh, i, api.current!.theme())) : size); }, { quiet: resizing.current });
    if (!auto) resizing.current = true;
  };
  const doFill = (dst: Box, same = false) => act(() => { const s = box; if (dst.r1 >= s.r1 && dst.r2 <= s.r2 && dst.c1 >= s.c1 && dst.c2 <= s.c2) return; fill(b, sh.id, s, dst, same); setSel({ r: dst.r1, c: dst.c1, r2: dst.r2, c2: dst.c2 }); });
  const fillKey = (down: boolean) => { const R = real(b, sh, box); if (down ? R.r2 === R.r1 : R.c2 === R.c1) { if (down ? R.r1 : R.c1) act(() => { const c = copy(b, sh, down ? { ...R, r1: R.r1 - 1, r2: R.r1 - 1 } : { ...R, c1: R.c1 - 1, c2: R.c1 - 1 }, false, () => ""); paste(b, sh.id, box, c, "all"); }); return; } act(() => fill(b, sh.id, down ? { ...R, r2: R.r1 } : { ...R, c2: R.c1 }, R, true)); };

  /* ---------- keys ---------- */
  const onKey = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.key === "Process") return;
    const ed = live.current.edit, C = e.ctrlKey || e.metaKey, k = e.key.length === 1 ? e.key.toLowerCase() : e.key, stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (ed) {
      if (ideas.length && (k === "ArrowDown" || k === "ArrowUp")) { stop(); setTip((tip + (k === "ArrowDown" ? 1 : ideas.length - 1)) % ideas.length); return; }
      if (ideas.length && (k === "Tab" || (k === "Enter" && ideas[tip] !== word.toUpperCase()))) { stop(); accept(ideas[tip]); return; }
      if (k === "Escape") { stop(); setEdit(null); if (b.sheet.id !== ed.s) b.go(b.st.sheets.findIndex((x) => x.id === ed.s)); api.current!.focus(); return; }
      if (k === "Enter") { if (e.altKey) { stop(); const a = e.currentTarget as HTMLTextAreaElement, i = a.selectionStart ?? ed.caret; setEdit({ ...ed, text: ed.text.slice(0, i) + "\n" + ed.text.slice(i), caret: i + 1, full: true, point: undefined }); return; } stop(); const other = b.sheet.id !== ed.s; if (finish(C)) { if (other) { live.current.sh = b.sheet; const p = one(ed.r, ed.c); live.current.sel = p; setSel0(p); } if (!C) down1(e.shiftKey ? -1 : 1); api.current!.focus(); } return; }
      if (k === "Tab") { stop(); if (finish()) { side1(e.shiftKey ? -1 : 1); api.current!.focus(); } return; }
      if (k === "F4") { stop(); const n = pin(ed.text, ed.caret); if (n) setEdit({ ...ed, ...n, point: undefined }); return; }
      if (k === "F2") { stop(); setEdit({ ...ed, full: !ed.full, point: undefined }); return; }
      if (k.startsWith("Arrow") && !ed.bar && !ed.full) {
        const dr = k === "ArrowDown" ? 1 : k === "ArrowUp" ? -1 : 0, dc = k === "ArrowRight" ? 1 : k === "ArrowLeft" ? -1 : 0;
        if (ed.text[0] === "=" && (ed.point || wants(ed.text, ed.caret))) { stop(); const f = ed.point && ed.from ? ed.from : { ...one(ed.r, ed.c) }, r = clampR(f.r2 + dr), c = clampC(f.c2 + dc); point(e.shiftKey && ed.from ? { ...f, r2: r, c2: c } : one(r, c), e.shiftKey && !!ed.from); api.current!.show(r, c); return; }
        if (ed.text[0] !== "=" || (ed.caret === ed.text.length && dr)) { stop(); if (finish()) step(dr, dc); return; }
      }
      e.stopPropagation();
      return;
    }
    const { sel: s, sh: S } = live.current, D: Record<string, [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] };
    if (D[k]) { stop(); const [dr, dc] = D[k]; if (C) { const u = b.size(S), end = { rows: Math.max(u.rows, 1), cols: Math.max(u.cols, 1) }, r = e.shiftKey ? s.r2 : s.r, c = e.shiftKey ? s.c2 : s.c, [y, x] = jump(b, S, r, c, dr, dc, { rows: Math.max(end.rows, r + 1), cols: Math.max(end.cols, c + 1) }); setSel(e.shiftKey ? { ...s, r2: y, c2: x } : one(y, x)); } else step(dr, dc, e.shiftKey); return; }
    if (k === "Enter") { stop(); down1(e.shiftKey ? -1 : 1); return; }
    if (k === "Tab") { stop(); side1(e.shiftKey ? -1 : 1); return; }
    if (k === "PageDown" || k === "PageUp") { stop(); const d = k === "PageDown" ? 1 : -1; if (C) return nextSheet(d); const n = clampR((e.shiftKey ? s.r2 : s.r) + d * api.current!.page()); setSel(e.shiftKey ? { ...s, r2: n } : one(n, s.c)); return; }
    if (k === "Home") { stop(); const r = C ? 0 : e.shiftKey ? s.r2 : s.r; setSel(e.shiftKey ? { ...s, r2: r, c2: 0 } : one(r, 0)); return; }
    if (k === "End") { stop(); const u = b.size(S), r = C ? Math.max(0, u.rows - 1) : e.shiftKey ? s.r2 : s.r, c = Math.max(0, u.cols - 1); setSel(e.shiftKey ? { ...s, r2: r, c2: c } : one(r, c)); return; }
    if (k === "Delete") { stop(); clear(b, S.id, live.current.box, "values"); return; }
    if (k === "Backspace") { stop(); start("", false); return; }
    if (k === "F2") { stop(); start(null, true); return; }
    if (k === "Escape") { if (live.current.clip || brush) { stop(); setClip(null); setBrush(null); } else if (side) { stop(); setSide(null); } return; }
    if (e.altKey && k === "=") { stop(); total("SUM"); return; }
    if (e.altKey && k === "ArrowDown") { stop(); return; }
    if (C) {
      const f: Record<string, () => void> = { z: () => (e.shiftKey ? b.redo() : b.undo()), y: () => b.redo(), b: () => flip("b"), i: () => flip("i"), u: () => flip("u"), f: () => setSide("find"), h: () => setSide("find"), s: () => setSide("save"), d: () => fillKey(true), r: () => fillKey(false), ";": () => start(show(today(), "dd/mm/yyyy").t, false), a: () => { const q = region(b, S, s.r, s.c), B = live.current.box; setSel(B.r1 === q.r1 && B.r2 === q.r2 && B.c1 === q.c1 && B.c2 === q.c2 || (q.r1 === q.r2 && q.c1 === q.c2) ? { r: 0, c: 0, r2: MAXR - 1, c2: MAXC - 1 } : { r: q.r1, c: q.c1, r2: q.r2, c2: q.c2 }); }, " ": () => setSel({ r: 0, c: s.c, r2: MAXR - 1, c2: s.c2 }) };
      if (e.shiftKey && k === "v") { stop(); if (live.current.clip) put("values", live.current.clip); else void navigator.clipboard.readText().then(putText).catch(() => {}); return; }
      if (e.shiftKey && k === "l") { stop(); filterOn(); return; }
      if (f[k]) { stop(); f[k](); return; }
      if (k === "c" || k === "x" || k === "v") return;
      return;
    }
    if (e.shiftKey && k === " ") { stop(); setSel({ r: s.r, c: 0, r2: s.r2, c2: MAXC - 1 }); return; }
    // On a phone the sheet itself holds the keys, so the first letter is passed on by hand.
    if (e.key.length === 1 && e.target === (e.currentTarget as HTMLElement) && (e.currentTarget as HTMLElement).tagName !== "TEXTAREA") { stop(); start(e.key, false); }
  };
  useEffect(() => { api.current?.focus(); }, []);
  // A menu that closes, or a new sheet, leaves nothing chosen: typing goes back to the cells.
  useEffect(() => { const t = setTimeout(() => document.activeElement === document.body && api.current?.focus(), 30); return () => clearTimeout(t); });
  // The filter or a deleted row can leave the page scrolled past the end of what is chosen, so a sheet change resets it.
  useEffect(() => { if (edit?.bar) { const a = bar.current!; if (document.activeElement !== a) a.focus({ preventScroll: true }); if (a.selectionStart !== edit.caret && a.selectionStart === a.selectionEnd) a.setSelectionRange(edit.caret, edit.caret); } }, [edit]);

  /* ---------- what is shown round the sheet ---------- */
  const found = edit ? refsIn(edit.text) : [], marks = found.flatMap((m, i) => { const q = boxOf(m.ref); return q && (m.sheet ? b.id(m.sheet) : edit!.s) === sh.id ? [{ box: q, color: HUES[i % HUES.length] }] : []; });
  const late = useDeferredValue(box), stats = useMemo(() => {
    if (late.r1 === late.r2 && late.c1 === late.c2) return null;
    const R = real(b, sh, late), n = (R.r2 - R.r1 + 1) * (R.c2 - R.c1 + 1);
    if (n > 2e6) return null;
    let sum = 0, nums = 0, all = 0, lo = Infinity, hi = -Infinity;
    for (let c = R.c1; c <= R.c2; c++) for (let r = R.r1; r <= R.r2; r++) { if (r in sh.out) continue; const x = b.get(sh, r, c); if (x === null) continue; all++; if (typeof x === "number") { nums++; sum += x; if (x < lo) lo = x; if (x > hi) hi = x; } }
    return all > 1 ? { sum, nums, all, lo, hi } : null;
  }, [b, sh, late, v]); // eslint-disable-line react-hooks/exhaustive-deps
  const nf = (x: number) => show(+x.toPrecision(12), st.n && !isDateFormat(st.n) && st.n !== "@" ? st.n : Number.isInteger(x) ? "#,##0" : "#,##0.00").t;
  const hitSet = useMemo(() => (hits.l.length ? new Set(hits.l.filter((h) => h.s === sh.id).map((h) => h.r * MAXC + h.c)) : null), [hits, sh.id]), hit = hits.l[hits.at], dropd = useMemo(() => dropAt(b, sh, sel.r, sel.c), [b, sh, sel.r, sel.c, v]); // eslint-disable-line react-hooks/exhaustive-deps
  const link = sh.extra.find((x) => x.k === "link" && inBox(x.at, sel.r, sel.c))?.d ?? (() => { const t = b.get(sh, sel.r, sel.c); return typeof t === "string" && /^https?:\/\/\S+$/i.test(t) ? t : undefined; })();
  const shown = edit ? edit.text : source(sel.r, sel.c), spill = !edit && b.isGhost(sh, sel.r, sel.c);
  const ask = { b, sh, box, sel, setSel, close: () => { setSide(null); setTimeout(() => api.current?.focus()); }, act };
  const toggle = (s: Side) => { if (finish()) setSide(side === s ? null : s); };
  const fmt = FORMATS.find(([, c]) => c === (st.n ?? ""))?.[0] ?? (st.n && isDateFormat(st.n) ? "Date" : !st.n ? "General" : st.n.includes("%") ? "Percent" : st.n.includes("₹") ? "Rupees" : st.n.includes("$") ? "Dollars" : /^#,##,##0|\[>=/.test(st.n) ? "Lakh and crore commas" : /^[#,0.]+$/.test(st.n) ? "Number" : "Custom");
  const hint = edit && (ideas.length > 0 || help) ? (
    <div className={cx(card, "overflow-hidden rounded-xl p-1 text-[13px]")} translate={ideas.length ? "no" : undefined}>
      {ideas.map((n, i) => <button key={n} type="button" onPointerDown={(e) => { e.preventDefault(); accept(n); }} className={cx("block w-full rounded-lg px-2 py-1 text-left", i === tip && "bg-brand-500/22")}><b className="font-semibold" translate="no">{n}</b>{HELP.get(n) && <span translate="yes" className="block truncate text-muted">{HELP.get(n)!.d}</span>}</button>)}
      {!ideas.length && help && <div className="px-2 py-1"><div><b className="font-semibold" translate="no">{call!.n}</b>({help.a.split(", ").map((a, i, l) => <span key={i}>{i ? ", " : ""}<span className={cx(Math.min(call!.i, l.length - 1) === i && "rounded bg-brand-500/22 px-0.5 font-semibold")}>{a}</span></span>)})</div><div className="text-muted">{help.d}</div></div>}
    </div>
  ) : null;
  const Sheets = () => { const seen = b.st.sheets.map((s, i) => [s, i] as const).filter(([s]) => !s.hid); return (
    <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Sheets">
      {seen.map(([s, i]) => ren === s.id ? <input key={s.id} autoFocus aria-label="Sheet name" defaultValue={s.name} maxLength={31} onFocus={(e) => e.target.select()} className="h-8 w-32 shrink-0 rounded-lg border border-brand-500 bg-[var(--card)] px-2 text-sm outline-none" onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.currentTarget.value = s.name; e.currentTarget.blur(); } }} onBlur={(e) => { const n = e.target.value.trim(); setRen(null); if (!n || n === s.name) return; act(() => { if (/[\\/?*[\]:]/.test(n) || /^'|'$/.test(n)) throw new Error("A sheet name can't have \\ / ? * [ ] or : in it."); if (b.id(n) !== undefined && b.id(n) !== s.id) throw new Error("Another sheet already has that name."); b.edit(() => { b.own(s.id).name = n; }); }); }} /> : (
        <span key={s.id} className={cx("flex shrink-0 items-center rounded-lg text-sm", i === b.st.at ? "bg-brand-500/22 font-semibold" : "hover:bg-surface")} style={s.tab ? { boxShadow: `inset 0 -3px 0 ${s.tab}` } : undefined}>
          <button type="button" role="tab" aria-selected={i === b.st.at} translate="no" onPointerDown={(e) => e.preventDefault()} onClick={() => i !== b.st.at && goSheet(i)} onDoubleClick={() => setRen(s.id)} className={cx("h-8 max-w-44 truncate pl-3", i === b.st.at ? "pr-1" : "pr-3")}>{s.name}</button>
          {i === b.st.at && <Pop label="Sheet options" face={<ChevronDown className="size-4" />}>{(close) => { const go = (f: () => void) => () => { close(); act(() => { if (finish()) b.edit(f); }); }, vis = seen.findIndex(([x]) => x.id === s.id); return <>
            <Item icon={Pencil} onClick={() => { close(); setRen(s.id); }}>Rename</Item>
            <Item icon={Copy} onClick={go(() => b.copySheet(s.id))}>Make a copy</Item>
            {s.pivot && <Item icon={RefreshCw} onClick={() => { close(); setSide("pivot"); }}>Change this summary</Item>}
            <Item icon={ChevronLeft} disabled={!vis} onClick={go(() => { const l = b.st.sheets, j = seen[vis - 1][1]; l.splice(i, 1); l.splice(j, 0, s); b.st.at = j; })}>Move left</Item>
            <Item icon={ChevronRight} disabled={vis === seen.length - 1} onClick={go(() => { const l = b.st.sheets, j = seen[vis + 1][1]; l.splice(i, 1); l.splice(j, 0, s); b.st.at = j; })}>Move right</Item>
            <div className="px-2.5 py-2"><Swatches label="Tab colour" none value={s.tab} colors={["#e5484d", "#f2820d", "#2f9e5b", "#2f6fdb", "#8a4fd3"]} onChange={(c) => b.edit(() => { b.own(s.id).tab = c === "none" ? undefined : c; })} /></div>
            <Item icon={Grid2x2} on={s.grid !== false} onClick={go(() => { const n = b.own(s.id); n.grid = n.grid === false ? undefined : false; })}>Lines between cells</Item>
            <Item icon={EyeOff} disabled={seen.length < 2} onClick={go(() => { b.own(s.id).hid = true; const j = b.st.sheets.findIndex((x) => !x.hid); b.st.at = j; })}>Hide this sheet</Item>
            <Item icon={Trash2} danger disabled={seen.length < 2} onClick={go(() => { b.dropSheet(s.id); if (b.st.sheets[b.st.at]?.hid) b.st.at = b.st.sheets.findIndex((x) => !x.hid); toast(`${s.name} deleted`, { action: { label: "Undo", onClick: () => b.undo() } }); })}>Delete this sheet</Item>
          </>; }}</Pop>}
        </span>
      ))}
      <Icon icon={Plus} label="Add a sheet" onClick={() => { if (!finish()) return; b.edit(() => void b.addSheet()); setSel0(one(0, 0)); }} />
      {b.st.sheets.some((s) => s.hid) && <Pop label="Hidden sheets" face={<EyeOff className="size-4" />}>{(close) => b.st.sheets.filter((s) => s.hid).map((s) => <Item key={s.id} onClick={() => { close(); b.edit(() => { b.own(s.id).hid = undefined; b.st.at = b.st.sheets.findIndex((x) => x.id === s.id); }); }}>Show <b translate="no">{s.name}</b></Item>)}</Pop>}
    </div>
  ); };
  const shut = (f: () => void) => () => { setMenu(null); f(); };

  return (
    <div data-dropzone data-studio-editor="sheet" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); files([...e.dataTransfer.files]); } }} className={cx("relative flex h-full flex-col overflow-hidden bg-[var(--card)]", !full && "rounded-3xl border border-line")}>
      <header className="flex items-center gap-1 border-b border-line p-1.5">
        <Icon icon={ArrowLeft} label="All sheets" onClick={() => { if (finish()) home(); }} />
        <input aria-label="File name" className="min-w-0 flex-1 truncate rounded-lg bg-transparent px-2 py-1.5 font-semibold outline-none focus:bg-surface sm:max-w-72" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && api.current?.focus()} />
        <span className="hidden text-[13px] text-muted md:block" role="status">{saved === "yes" ? "Saved on this device" : saved === "no" ? "Saving…" : "Can't save here"}</span>
        <span className="flex-1 max-sm:hidden" />
        <Icon icon={Undo2} label="Undo (Ctrl+Z)" disabled={!b.canUndo} onClick={() => { setEdit(null); b.undo(); }} />
        <Icon icon={Redo2} label="Redo (Ctrl+Y)" disabled={!b.canRedo} onClick={() => { setEdit(null); b.redo(); }} />
        <Icon icon={FolderOpen} label="Open another file" className="max-sm:hidden" onClick={() => finish() && pick.current?.click()} />
        <input ref={pick} hidden type="file" accept={ACCEPT} onChange={(e) => { if (e.target.files?.length) files([...e.target.files]); e.target.value = ""; }} />
        <Icon icon={Search} label="Find and replace (Ctrl+F)" on={side === "find"} onClick={() => toggle("find")} />
        <span className="hidden sm:block"><Icon icon={Keyboard} label="Keys" on={side === "keys"} onClick={() => toggle("keys")} /></span>
        <button type="button" onClick={() => toggle("save")} aria-pressed={side === "save"} className={cx("flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium", side === "save" ? "bg-brand-500/22" : "hover:bg-surface")}><Download className="size-[18px]" /><span className="max-sm:sr-only">Save as</span></button>
        <Icon icon={full ? Minimize2 : Maximize2} label={full ? "Leave full screen" : "Full screen"} onClick={() => setFull(!full)} />
      </header>
      <div role="toolbar" aria-label="Sheet tools" className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-line px-1.5 py-1 [scrollbar-width:none]">
        <Pop label="How numbers look" width={250} face={<span className="flex w-24 items-center justify-between gap-1 px-1"><span className="truncate">{fmt}</span><ChevronDown className="size-4 shrink-0" /></span>}>{(close) => FORMATS.map(([n, c]) => <Item key={n} icon={(st.n ?? "") === c ? Check : undefined} onClick={() => { num(c); close(); }}><span className="flex justify-between gap-3"><span>{n}</span><span className="tabular text-muted" translate="no">{c === "@" ? "007" : show(isDateFormat(c) && c !== "[h]:mm" ? 46023.625 : c === "0.0%" ? 0.125 : c === "[h]:mm" ? 1.5 : c === "# ?/?" ? 0.5 : 1234567.5, c || undefined).t}</span></span></Item>)}</Pop>
        <button type="button" title="Fewer decimal places" aria-label="Fewer decimal places" onPointerDown={(e) => e.preventDefault()} onClick={() => num(decimals(st.n, -1, b.get(sh, sel.r, sel.c)))} className="tabular grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[13px] hover:bg-surface">.0</button>
        <button type="button" title="More decimal places" aria-label="More decimal places" onPointerDown={(e) => e.preventDefault()} onClick={() => num(decimals(st.n, 1, b.get(sh, sel.r, sel.c)))} className="tabular grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[13px] hover:bg-surface">.00</button>
        <Rule />
        <Pop label="Text size" face={<span className="tabular flex items-center gap-1 px-1">{st.z ?? 11}<ChevronDown className="size-4" /></span>} width={100}>{(close) => [8, 9, 10, 11, 12, 14, 16, 18, 22, 28, 36].map((z) => <Item key={z} on={(st.z ?? 11) === z} onClick={() => { look((s) => (z === 11 ? drop(s, "z") : { ...s, z })); fitRow(sh.id, box.r1, Math.min(box.r2, box.r1 + 400)); close(); }}>{z}</Item>)}</Pop>
        <Icon icon={Bold} label="Bold (Ctrl+B)" on={!!st.b} onClick={() => flip("b")} />
        <Icon icon={Italic} label="Italic (Ctrl+I)" on={!!st.i} onClick={() => flip("i")} />
        <Icon icon={Underline} label="Underline (Ctrl+U)" on={!!st.u} onClick={() => flip("u")} />
        <Icon icon={Strikethrough} label="Line through" on={!!st.k} onClick={() => flip("k")} />
        <Pop label="Text colour" face={<span className="relative"><Baseline className="size-[18px]" /><i className="absolute inset-x-0 -bottom-1 h-1 rounded-full" style={{ background: st.c ?? "var(--fg)" }} /></span>}>{() => <div className="p-2"><Swatches label="Text colour" none value={st.c} onChange={(c) => look((s) => (c === "none" ? drop(s, "c") : { ...s, c }))} /></div>}</Pop>
        <Pop label="Cell colour" face={<span className="relative"><PaintBucket className="size-[18px]" /><i className="absolute inset-x-0 -bottom-1 h-1 rounded-full border border-[var(--line-strong)]" style={{ background: st.g ?? "transparent" }} /></span>}>{() => <div className="p-2"><Swatches label="Cell colour" none value={st.g} colors={["#cdebd4", "#fdeeb8", "#fbd5d0", "#d3e4fb", "#e6dafa", "#e8e8e4", "#2f8f55", "#2a78c2", "#c93a63", "#1b1b1b"]} onChange={(g) => look((s) => (g === "none" ? drop(s, "g") : { ...s, g }))} /></div>}</Pop>
        <Pop label="Lines round cells" face={<Grid2x2 className="size-[18px]" />}>{(close) => BORDERS.map(([k, n]) => <Item key={k} onClick={() => { borders(b, sh.id, box, k, "#000000"); close(); }}>{n}</Item>)}</Pop>
        <Rule />
        <Pop label="Place in the cell" face={st.h === "c" ? <AlignCenter className="size-[18px]" /> : st.h === "r" ? <AlignRight className="size-[18px]" /> : <AlignLeft className="size-[18px]" />} width={190}>{(close) => <>{([["l", "Left", AlignLeft], ["c", "Middle", AlignCenter], ["r", "Right", AlignRight]] as [Style["h"], string, LucideIcon][]).map(([h, n, I]) => <Item key={h} icon={I} on={st.h === h} onClick={() => { look((s) => (st.h === h ? drop(s, "h") : { ...s, h })); close(); }}>{n}</Item>)}<Line />{([["t", "Top"], ["m", "Halfway down"], [undefined, "Bottom"]] as const).map(([x, n]) => <Item key={n} on={st.v === x} onClick={() => { look((s) => (x ? { ...s, v: x } : drop(s, "v"))); close(); }}>{n}</Item>)}</>}</Pop>
        <Icon icon={WrapText} label="Keep long text inside the cell" on={!!st.w} onClick={() => flip("w")} />
        <Icon icon={Merge} label="Join cells, or split them again" disabled={rowsN * colsN < 2 || rowsN * colsN > 50000} onClick={() => act(() => { const R = box; let n = 0; for (let r = R.r1; r <= R.r2; r++) for (let c = R.c1; c <= R.c2; c++) if (b.get(sh, r, c) !== null) n++; if (merge(b, sh.id, box) === "on" && n > 1) toast("Only the first value was kept", { action: { label: "Undo", onClick: () => b.undo() } }); })} />
        <Icon icon={Brush} label="Copy this look, then press a cell" on={!!brush} onClick={() => setBrush(brush ? null : copy(b, sh, box, false, () => ""))} />
        <Rule />
        <Pop label="Quick totals" face={<Sigma className="size-[18px]" />}>{(close) => <>{SUMS.map(([f, n]) => <Item key={f} keys={f === "SUM" ? "Alt+=" : undefined} onClick={() => { close(); total(f); }}>{n}</Item>)}<Line /><Item onClick={() => { close(); if (finish()) start("=", false); }}>Write a formula</Item><p className="px-2.5 py-1.5 text-[12px] text-muted">{COUNT} functions work here. Type = and a name.</p></>}</Pop>
        <Pop label="Sort" face={<ArrowDownAZ className="size-[18px]" />}>{(close) => <><Item icon={ArrowDownAZ} onClick={() => { close(); quick(false); }}>A to Z, small to big</Item><Item icon={ArrowUpAZ} onClick={() => { close(); quick(true); }}>Z to A, big to small</Item><Line /><Item icon={TableProperties} onClick={() => { close(); setSide("sort"); }}>By several columns</Item></>}</Pop>
        <Icon icon={FilterIcon} label="Filter (Ctrl+Shift+L)" on={!!sh.filter} onClick={filterOn} />
        <Icon icon={ChartColumn} label="Chart from these cells" on={side === "chart"} onClick={() => act(() => { if (!finish()) return; const id = newChart(b, sh, box); setChart(id); setSide("chart"); })} />
        <Icon icon={TableProperties} label="Summary table" on={side === "pivot"} onClick={() => toggle("pivot")} />
        <Icon icon={Palette} label="Colour rules" on={side === "rules"} onClick={() => toggle("rules")} />
        <Icon icon={List} label="Drop-down list" on={side === "list"} onClick={() => toggle("list")} />
        <Pop label="Keep in view" face={<Snowflake className="size-[18px]" />}>{(close) => ([["Nothing", 0, 0], ["Top row", 1, 0], ["First column", 0, 1], ["Top row and first column", 1, 1], [`Everything above and left of ${cellName(sel.r, sel.c)}`, sel.r, sel.c]] as [string, number, number][]).map(([n, r, c], i) => <Item key={i} icon={sh.fr === r && sh.fc === c && i < 4 ? Check : undefined} disabled={i === 4 && (r > 60 || c > 12)} onClick={() => { freeze(r, c); close(); }}>{n}</Item>)}</Pop>
      </div>
      <div className="flex shrink-0 items-start gap-1.5 border-b border-line px-1.5 py-1">
        <input aria-label="Cell address. Type one to go there" key={boxName(edit ? { r1: edit.r, r2: edit.r, c1: edit.c, c2: edit.c } : box)} defaultValue={boxName(edit ? { r1: edit.r, r2: edit.r, c1: edit.c, c2: edit.c } : box)} onFocus={(e) => e.target.select()} onKeyDown={(e) => { if (e.key !== "Enter") return; const t = e.currentTarget.value.trim(), [s0, a] = t.includes("!") ? [t.slice(0, t.lastIndexOf("!")).replace(/^'|'$/g, ""), t.slice(t.lastIndexOf("!") + 1)] : [null, t], q = boxOf(a.toUpperCase()); if (!q) return toast.error("That isn't a cell address. Try B12 or A1:C20."); if (s0 !== null) { const i = b.st.sheets.findIndex((x) => x.id === b.id(s0)); if (i < 0) return toast.error("There is no sheet with that name."); goSheet(i); } setSel({ r: q.r1, c: q.c1, r2: q.r2, c2: q.c2 }); api.current?.focus(); }} className="h-8 w-20 shrink-0 rounded-lg border border-line bg-transparent px-2 text-[13px] outline-none focus:border-brand-400 sm:w-24" />
        {edit && <><Icon icon={X} label="Don't keep" className="!size-8" onClick={() => { setEdit(null); api.current?.focus(); }} /><Icon icon={Check} label="Keep" className="!size-8" onClick={() => { if (finish()) api.current?.focus(); }} /></>}
        <textarea ref={bar} aria-label={tr("What is in the cell")} spellCheck={false} autoCapitalize="off" autoCorrect="off" rows={Math.min(4, shown.split("\n").length)} value={shown} readOnly={spill}
          onFocus={(e) => { if (!live.current.edit && !spill) { const a = e.currentTarget; start(null, true, true, a.selectionStart); setTimeout(() => { const x = live.current.edit; if (x && a.selectionStart !== x.caret) setEdit({ ...x, caret: a.selectionStart }); }, 60); } else if (live.current.edit) setEdit({ ...live.current.edit, bar: true, full: true }); }}
          onChange={(e) => edit && setEdit({ ...edit, bar: true, text: e.target.value, caret: e.target.selectionStart, point: undefined })}
          onSelect={(e) => { const a = e.currentTarget; if (edit?.bar && a.selectionStart === a.selectionEnd && a.selectionStart !== edit.caret && a.value === edit.text) setEdit({ ...edit, caret: a.selectionStart, point: undefined }); }}
          onKeyDown={onKey} className={cx("min-h-8 min-w-0 flex-1 resize-none rounded-lg border border-line bg-transparent px-2.5 py-1 text-[15px] leading-snug outline-none focus:border-brand-400 sm:text-sm", spill && "text-muted")} />
        {link && !edit && <a href={/^(https?:|mailto:)/i.test(link) ? link : undefined} target="_blank" rel="noopener noreferrer" title={link} className="flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[13px] hover:bg-surface"><ExternalLink className="size-4" /><span className="max-sm:hidden">Open link</span></a>}
      </div>
      {lostOpen && <div role="note" className="flex items-start gap-2 border-b border-line bg-[var(--warn)]/12 px-3 py-2 text-[13px]"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-[var(--warn)]" /><p className="min-w-0 flex-1"><b className="font-semibold">Some things in this file can't be kept here:</b> <span>{o.lost.join(", ")}</span>. <span>Your own file is not changed.</span></p><button type="button" onClick={() => setLostOpen(false)} aria-label="Close" className="text-muted hover:text-fg"><X className="size-4" /></button></div>}
      <div className="relative flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <Grid b={b} v={v} sel={sel} setSel={setSel} edit={edit} setEdit={setEdit} onKey={onKey} type={(t) => start(t, false)} point={point} zoom={zoom} marks={marks} hits={hitSet} hit={hit && hit.s === sh.id ? hit.r * MAXC + hit.c : -1} clip={clip} api={api} label="Spreadsheet" hint={edit && !edit.bar ? hint : null}
            menu={(x, y) => { if (finish()) setMenu({ x, y }); }} filter={(c, at) => setFlt({ c, at })} fill={doFill} resize={resize} open={() => start(null, true)} drops={!!dropd && !edit} pick={setPickList}>
            {(g) => <Charts b={b} sh={sh} geo={g} picked={side === "chart" ? chart : null} pick={(id) => { if (!finish()) return; setChart(id); setSide("chart"); }} />}
          </Grid>
          {edit?.bar && hint && <div className="absolute left-2 top-1 z-20 w-72">{hint}</div>}
          <Status s={opening} className="absolute bottom-3 left-1/2 z-30 w-72 max-w-[90%] -translate-x-1/2 !bg-[var(--card)] shadow-lg" />
        </div>
        <AnimatePresence initial={false}>
          {side === "find" && <Find key="f" {...ask} show={(h) => { const i = b.st.sheets.findIndex((s) => s.id === h.s); if (i !== b.st.at) goSheet(i); setSel(one(h.r, h.c)); }} setHits={(l, at) => setHits({ l, at })} />}
          {side === "sort" && <Sort key="s" {...ask} />}
          {side === "chart" && chart !== null && sh.charts.some((q) => q.id === chart) && <ChartPanel key={`c${chart}`} {...ask} id={chart} />}
          {side === "pivot" && <PivotPanel key={`p${sh.id}`} {...ask} />}
          {side === "rules" && <Rules key="r" {...ask} />}
          {side === "list" && <ListPanel key={`l${boxName(box)}`} {...ask} />}
          {side === "save" && <SavePanel key="v" {...ask} name={name} lost={o.lost} />}
          {side === "keys" && <Panel key="k" title="Keys" onClose={ask.close}><dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">{[["Enter", "Keep it and go down"], ["Tab", "Keep it and go right"], ["Esc", "Forget the change"], ["F2", "Change what is in the cell"], ["Alt+Enter", "New line in the cell"], ["F4", "Lock a cell in a formula with $"], ["Ctrl+Enter", "Put it in every chosen cell"], ["Ctrl+arrows", "Jump to the edge"], ["Shift+arrows", "Choose more cells"], ["Ctrl+A", "Choose the table, then everything"], ["Ctrl+D", "Copy from above"], ["Ctrl+R", "Copy from the left"], ["Ctrl+Shift+V", "Paste values only"], ["Ctrl+;", "Today's date"], ["Alt+=", "Add up"], ["Ctrl+PgDn", "Next sheet"]].map(([k, t]) => <div key={k} className="contents"><dt><kbd translate="no" className="whitespace-nowrap rounded-md border border-line bg-surface px-1.5 py-0.5 font-sans text-[12px]">{k}</kbd></dt><dd>{t}</dd></div>)}</dl></Panel>}
        </AnimatePresence>
      </div>
      <footer className="flex shrink-0 items-center gap-2 border-t border-line p-1">
        {Sheets()}
        {stats && <Pop label="About the chosen cells" face={<span className="tabular whitespace-nowrap px-1 text-[13px]"><span>{stats.nums ? "Total" : "Filled"}</span> <b translate="no" className="font-semibold">{stats.nums ? nf(stats.sum) : stats.all}</b></span>}>{() => <dl className="tabular grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 p-2">{([["Filled cells", stats.all.toLocaleString()], ...(stats.nums ? [["Total", nf(stats.sum)], ["Average", nf(stats.sum / stats.nums)], ["Smallest", nf(stats.lo)], ["Biggest", nf(stats.hi)], ["Numbers", stats.nums.toLocaleString()]] : [])] as [string, string][]).map(([k, x]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd translate="no" className="text-right">{x}</dd></div>)}</dl>}</Pop>}
        <div className="flex shrink-0 items-center"><Icon icon={Minus} label="Zoom out" className="!size-8 max-sm:hidden" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1)))} /><button type="button" aria-label="Zoom to 100%" onClick={() => setZoom(zoom === 1 ? 0.8 : 1)} className="tabular h-8 w-12 rounded-lg text-[13px] hover:bg-surface">{Math.round(zoom * 100)}%</button><Icon icon={Plus} label="Zoom in" className="!size-8 max-sm:hidden" onClick={() => setZoom((z) => Math.min(2, +(z + 0.1).toFixed(1)))} /></div>
      </footer>
      {menu && <Float at={menu} width={250} onClose={() => setMenu(null)}>
        <Item icon={Scissors} keys="Ctrl+X" onClick={shut(() => menuCopy(true))}>Cut</Item>
        <Item icon={Copy} keys="Ctrl+C" onClick={shut(() => menuCopy(false))}>Copy</Item>
        <Item icon={ClipboardPaste} keys="Ctrl+V" onClick={shut(() => void menuPaste("all"))}>Paste</Item>
        {clip && <><Item onClick={shut(() => void menuPaste("values"))}>Paste values only</Item><Item onClick={shut(() => void menuPaste("looks"))}>Paste the look only</Item><Item onClick={shut(() => void menuPaste("turn"))}>Paste with rows and columns swapped</Item></>}
        <Line />
        {!wholeCols && <><Item icon={Rows3} onClick={shut(() => lines("ir"))}>{rowsN > 1 && rowsN < 1000 ? `Add ${rowsN} rows above` : "Add a row above"}</Item><Item onClick={shut(() => lines("ib"))}>{rowsN > 1 && rowsN < 1000 ? `Add ${rowsN} rows below` : "Add a row below"}</Item></>}
        {!wholeRows && <><Item icon={Columns3} onClick={shut(() => lines("ic"))}>{colsN > 1 && colsN < 1000 ? `Add ${colsN} columns on the left` : "Add a column on the left"}</Item><Item onClick={shut(() => lines("id"))}>{colsN > 1 && colsN < 1000 ? `Add ${colsN} columns on the right` : "Add a column on the right"}</Item></>}
        {!wholeCols && <Item icon={Trash2} onClick={shut(() => lines("dr"))}>{rowsN > 1 ? "Delete these rows" : "Delete this row"}</Item>}
        {!wholeRows && <Item icon={Trash2} onClick={shut(() => lines("dc"))}>{colsN > 1 ? "Delete these columns" : "Delete this column"}</Item>}
        <Line />
        {!wholeCols && <Item icon={EyeOff} onClick={shut(() => hide("r", true))}>Hide rows</Item>}
        {!wholeRows && <Item icon={EyeOff} onClick={shut(() => hide("c", true))}>Hide columns</Item>}
        {(Object.keys(sh.hideR).length > 0 || Object.keys(sh.hideC).length > 0) && <Item onClick={shut(() => { if (!wholeRows) hide("c", false); if (!wholeCols) hide("r", false); })}>Show hidden ones here</Item>}
        <Line />
        <Item icon={Eraser} keys="Del" onClick={shut(() => clear(b, sh.id, box, "values"))}>Empty the cells</Item>
        <Item onClick={shut(() => clear(b, sh.id, box, "looks"))}>Clear the look</Item>
      </Float>}
      {flt && sh.filter && <Float at={{ x: flt.at.right - 270, y: flt.at.bottom + 4, top: flt.at.top - 4 }} width={280} onClose={() => setFlt(null)}><FilterBox key={flt.c} b={b} sh={sh} c={flt.c} act={act} close={() => { setFlt(null); api.current?.focus(); }} /></Float>}
      {pickList && dropd && <Float at={{ x: pickList.left, y: pickList.bottom + 2, top: pickList.top - 2 }} width={Math.max(180, pickList.width)} onClose={() => setPickList(null)}>{dropd.list.map((x) => <Item key={x} onClick={() => { act(() => enter(b, sh.id, sel.r, sel.c, x)); setPickList(null); api.current?.focus(); }}><span translate="no">{x}</span></Item>)}</Float>}
    </div>
  );
}
const today = () => { const d = new Date(); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5); };
const ERR: Record<string, string> = { "#DIV/0!": "this divides by nothing or by an empty cell", "#NAME?": "a name in this formula isn't known", "#REF!": "this points to a cell that is gone", "#CIRC!": "this formula depends on its own answer", "#SPILL!": "there isn't enough empty room for the answer", "#VALUE!": "this uses words where a number is needed" };
