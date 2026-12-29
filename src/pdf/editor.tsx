"use client";

import { ArrowRight, Bold, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardPen, Copy, Download, EyeOff, FilePlus2, FileUp, FolderOpen, Highlighter, History, ImagePlus, Italic, LayoutGrid, Minus, Pencil, Plus, RotateCcw, RotateCw, Save, ScanText, Scissors, Search, Signature, TextCursorInput, Trash2, Type, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips, EditorShell, FileButton, ObjPanel, saveBlob, Swatches, tweak, useJob, type Tab } from "@/components/editor";
import { Stage, typing as isTyping, useHistory, type StageTool } from "@/components/stage";
import { Button, Input, Label, Range, Select, Toggle, cx } from "@/components/ui";
import { drawTo, formatBytes, loadBitmap } from "@/lib/helpers";
import { fitText, FONTS, type Obj } from "@/lib/paint";
import type { RunContext } from "@/lib/types";
import type { Cut, Line } from "./content";
import { drafts, dropDraft, openDraft, saveDraft, type Draft } from "./draft";
import { PDF_FONTS, showFonts, similar } from "./fonts";
import { Boxes, EditLayer, FieldLayer, FormLayer, NoteLayer, WordLayer } from "./layers";
import { decorate, extrasOf, forget, invert, linesOf, ocrPage, openAny, pageKey, raster, seen, seenToUser, stripBox, uid, widgetsOf, type Doc, type Edit, type EditSty, type Extras, type Field, type Mark, type PageText, type Pg, type Val } from "./model";
import { DropPdf, PageGrid, PagePic, SignPad, SignThumb, useAsk } from "./parts";
import { findIn, paragraphs, restyle, retext, toEdit, type Found } from "./words";

const TABS: Tab[] = [
  { id: "pages", name: "Pages", icon: LayoutGrid },
  { id: "edit", name: "Edit text", icon: TextCursorInput },
  { id: "add", name: "Add", icon: Type },
  { id: "draw", name: "Draw", icon: Pencil },
  { id: "mark", name: "Mark up", icon: Highlighter },
  { id: "sign", name: "Sign", icon: Signature },
  { id: "form", name: "Forms", icon: ClipboardPen },
  { id: "hide", name: "Hide", icon: EyeOff },
  { id: "find", name: "Find", icon: Search },
  { id: "save", name: "Save", icon: Save },
];
const TEXT_FONTS = [...PDF_FONTS, ...FONTS.filter((f) => ["Caveat, cursive", "Georgia, serif", "Impact, 'Arial Narrow Bold', sans-serif"].includes(f.value) || f.label.startsWith("Hindi"))];
const FIRST: Record<string, StageTool> = { draw: "draw" };
const EMPTY: Doc = { pages: [], vals: {} };
type MarkTool = "Highlight" | "Underline" | "StrikeOut" | "note" | "mark" | "select";
type Hit = Found & { page: string };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${plural(m, "minute")} ago` : m < 1440 ? `${plural(Math.round(m / 60), "hour")} ago` : plural(Math.round(m / 1440), "day") + " ago";
};
/** "1-3, 5" as page numbers. */
function ranges(s: string, n: number): number[][] {
  return s.split(",").map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = /^(\d+)\s*(?:[-–]\s*(\d*))?$/.exec(x), a = m ? +m[1] : 0, b = m ? (m[2] === undefined ? a : m[2] === "" ? n : +m[2]) : 0;
    if (!m || a < 1 || b < 1 || a > n || b > n) throw new Error(`“${x}” isn't a page or range in this file. Try something like 1-3, 5.`);
    return Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + (b >= a ? i : -i));
  });
}

function Editor({ start }: { start: string }) {
  const hist = useHistory<Doc>(EMPTY);
  const [name, setName] = useState("");
  const [tab, setTab] = useState(start);
  const [at, setAt] = useState(0);
  const [tool, setTool] = useState<StageTool>("select");
  const [sel, setSel] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [style, setStyle] = useState<Record<string, Partial<Obj>>>({});
  const [pad, setPad] = useState(false);
  const [sign, setSign] = useState<HTMLCanvasElement | null>(null);
  const [img, setImg] = useState<{ id: string; key: string; c: HTMLCanvasElement; x: Extras } | null>(null);
  const [text, setText] = useState<{ key: string; t: PageText } | null>(null);
  const [cur, setCur] = useState<Edit | null>(null);
  const [type, setType] = useState(false);
  const [whole, setWhole] = useState(false);
  const [warn, setWarn] = useState<Record<string, string>>({});
  const [mark, setMark] = useState<MarkTool>("Highlight");
  const [ink, setInk] = useState("#ffd83d");
  const [note, setNote] = useState<string | null>(null);
  const [hide, setHide] = useState<"words" | StageTool>("words");
  const [field, setField] = useState<Field["type"] | null>(null);
  const [fsel, setFsel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [exact, setExact] = useState(false);
  const [wordOnly, setWordOnly] = useState(false);
  const [swap, setSwap] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [hi, setHi] = useState(0);
  const [scans, setScans] = useState<string[]>([]);
  const [blind, setBlind] = useState(0);
  const [zoom, setZoom] = useState(0);
  const [wide, setWide] = useState(800);
  const [opt, setOpt] = useState({ limit: false, kb: 500, unit: "KB" as "KB" | "MB", lock: false, pw: "", flat: false });
  const [split, setSplit] = useState({ how: "each" as "each" | "ranges", n: 1, r: "" });
  const [done, setDone] = useState<{ size: string; notes: string[] } | null>(null);
  const [kept, setKept] = useState<"" | "saved" | "off">("");
  const [old, setOld] = useState<Draft[]>([]);
  const [forms, setForms] = useState(0);
  const id = useRef(uid() + uid());
  const box = useRef<HTMLDivElement>(null);
  const job = useJob(), [ask, askBox] = useAsk();
  const { pages, vals } = hist.now;
  const p = pages[Math.min(at, pages.length - 1)] as Pg | undefined;
  const key = p ? pageKey(p) : "";
  const [w, h] = p ? seen(p) : [595, 842], base = Math.min(w, h);
  const fit = Math.min(wide, w > h ? 1000 : 820) / w, S = Math.max(0.2, Math.min(4, zoom || fit));
  const vs = p && p.src !== null ? vals[p.src] : undefined;

  useEffect(() => showFonts(), []);
  useEffect(() => void drafts().then(setOld).catch(() => {}), []);
  const setPages = useCallback((f: (ps: Pg[]) => Pg[], tag?: string) => hist.set((d) => ({ ...d, pages: f(d.pages) }), tag), [hist]);
  const patch = useCallback((pid: string, f: (p: Pg) => Pg, tag?: string) => setPages((ps) => ps.map((x) => (x.id === pid ? f(x) : x)), tag), [setPages]);

  /* ---------- the page on screen ---------- */

  const ready = pages.length > 0;
  useEffect(() => {
    if (!ready || tab === "pages") return;
    const ro = new ResizeObserver(([e]) => setWide(Math.max(200, e.contentRect.width)));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, [ready, tab]);
  const res = Math.min(4, Math.max(1.5, Math.ceil(S * Math.min(2, typeof devicePixelRatio === "number" ? devicePixelRatio : 1) * 2) / 2));
  useEffect(() => {
    if (!p) return;
    let live = true;
    void Promise.all([raster(p, res), extrasOf(p)]).then(([c, x]) => live && setImg({ id: p.id, key, c, x })).catch((e) => live && toast.error(`This page couldn't be drawn. ${(e as Error).message}`));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, p?.id, res]);
  const tkey = p ? `${p.src}|${p.n}|${p.ocr?.length ?? ""}` : "";
  useEffect(() => {
    if (!p) return;
    let live = true;
    void linesOf(p).then((t) => live && setText({ key: tkey, t })).catch(() => live && setText({ key: tkey, t: { lines: [], scan: false, odd: true } }));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tkey]);
  const here = img && p && img.id === p.id ? img : null, frame = here?.x.frame, words = text?.key === tkey ? text.t : null;
  useEffect(() => {
    // How many boxes there are to fill in, in the whole file.
    if (!ready) return;
    let live = true;
    void Promise.all(pages.slice(0, 300).map((x) => widgetsOf(x).catch(() => []))).then((a) => live && setForms(a.flat().filter((f) => f.type !== "button").length));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pages.length]);

  /* ---------- autosave ---------- */

  useEffect(() => {
    if (!ready || !hist.canUndo) return;
    const t = setTimeout(() => void saveDraft(id.current, name, hist.now).then((ok) => setKept(ok ? "saved" : "off")).catch(() => setKept("off")), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hist.now, name]);

  const go = useCallback((t: string) => (setTab(t), setSel(null), setCur(null), setType(false), setNote(null), setFsel(null), setTool(FIRST[t] ?? "select")), []);
  const turnTo = (i: number) => (setAt(Math.max(0, Math.min(pages.length - 1, i))), setSel(null), setCur(null), setType(false), setNote(null), setFsel(null), box.current?.scrollTo({ top: 0 }));
  const open = (d: Doc, n: string, draft?: string) => {
    hist.reset(d);
    setName(n);
    setAt(0);
    setKept(draft ? "saved" : "");
    id.current = draft ?? uid() + uid();
    setDone(null);
    go(start);
    if (start === "sign") setPad(true);
  };
  const close = () => {
    const ids = new Set(pages.map((x) => x.src).filter((x): x is number => x !== null));
    hist.reset(EMPTY);
    setImg(null);
    setText(null);
    setHits([]);
    setQ("");
    setPicked(new Set());
    forget(ids);
    void drafts().then(setOld).catch(() => {});
  };

  /* ---------- things on top ---------- */

  const obj = p?.objs.find((o) => o.id === sel), kind = tool === "select" ? undefined : tool;
  const setObjs = useCallback((pid: string, f: (o: Obj[]) => Obj[], tag?: string) => patch(pid, (x) => ({ ...x, objs: f(x.objs) }), tag), [patch]);
  const defaults = useMemo<Partial<Obj>>(() => {
    const k = kind ?? "text";
    return { color: "#14285f", sw: Math.max(1.5, Math.round(base * 0.004)), ...({ text: { size: 14, font: PDF_FONTS[0].value, color: "#111827" }, mark: { color: "#ffe94d", sw: 14 }, cover: { color: "#000000" }, check: { color: "#1f7a4a", sw: 3 }, cross: { color: "#d13438", sw: 3 }, rect: { fill: "none", color: "#d13438" }, ellipse: { fill: "none", color: "#d13438" }, arrow: { color: "#d13438", sw: 3 }, blur: { sw: 6 } } as Record<string, Partial<Obj>>)[k], ...style[k] };
  }, [kind, base, style]);
  /** The middle of what can be seen, so new things don't land off screen. */
  const middle = () => {
    const b = box.current;
    return b ? Math.max(20, Math.min(h - 40, (b.scrollTop + b.clientHeight * 0.4) / S)) : h * 0.42;
  };
  const place = (o: Partial<Obj> & { k: Obj["k"]; w: number; h: number }) => {
    if (!p) return;
    const n = fitText({ id: uid(), x: (w - o.w) / 2, y: Math.min(h - o.h - 10, Math.max(10, middle() - o.h / 2)), ...o } as Obj);
    setObjs(p.id, (os) => [...os, n]);
    setTool("select");
    setSel(n.id);
  };
  const putSign = (c: HTMLCanvasElement) => {
    setSign(c);
    setPad(false);
    const k = Math.min((base * 0.34) / c.width, (base * 0.14) / c.height);
    place({ k: "image", img: c, w: c.width * k, h: c.height * k });
  };
  const addPicture = async (f: File[]) => {
    const b = await loadBitmap(f[0]), k = Math.min((w * 0.5) / b.width, (h * 0.4) / b.height), m = Math.min(1, 2400 / Math.max(b.width, b.height));
    place({ k: "image", img: drawTo(b, b.width * m, b.height * m).canvas, w: b.width * k, h: b.height * k });
  };

  /* ---------- pages ---------- */

  const add = (files: File[]) =>
    job.run(async (c) => {
      c.progress(0, "Opening");
      const r = await openAny(files, ask);
      setPages((ps) => [...ps.slice(0, at + 1), ...r.pages, ...ps.slice(at + 1)]);
      toast.success(`Added ${plural(r.pages.length, "page")}`);
    });
  const targets = () => (picked.size ? pages.filter((x) => picked.has(x.id)) : p ? [p] : []);
  const turn = (d: number) => {
    const ids = new Set(targets().map((x) => x.id));
    setPages((ps) =>
      ps.map((x) => {
        if (!ids.has(x.id)) return x;
        const [W, H] = seen(x), T = (a: number, b: number): [number, number] => (d > 0 ? [H - b, a] : [b, W - a]);
        const boxed = <B extends { x: number; y: number; w: number; h: number }>(o: B) => T(o.x + o.w / 2, o.y + o.h / 2);
        return {
          ...x,
          r: (x.r + d + 360) % 360,
          objs: x.objs.map((o) => { const [nx, ny] = boxed(o); return { ...o, x: nx - o.w / 2, y: ny - o.h / 2, r: ((o.r ?? 0) + d + 360) % 360 }; }),
          notes: x.notes?.map((n) => { const [nx, ny] = T(n.x, n.y); return { ...n, x: nx, y: ny }; }),
          fields: x.fields?.map((f) => { const [nx, ny] = boxed(f); return { ...f, x: nx - f.h / 2, y: ny - f.w / 2, w: f.h, h: f.w }; }),
        };
      }),
    );
  };
  const remove = () => {
    const ids = new Set(targets().map((x) => x.id));
    if (ids.size >= pages.length) return void toast.error("A PDF needs at least one page.");
    setPages((ps) => ps.filter((x) => !ids.has(x.id)));
    setPicked(new Set());
    setAt((a) => Math.max(0, Math.min(a, pages.length - ids.size - 1)));
    toast(`Removed ${plural(ids.size, "page")}`, { action: { label: "Undo", onClick: hist.undo } });
  };
  const dup = () => {
    const ids = new Set(targets().map((x) => x.id));
    setPages((ps) => ps.flatMap((x) => (ids.has(x.id) ? [x, { ...x, id: uid() }] : [x])));
  };
  const blank = () => setPages((ps) => [...ps.slice(0, at + 1), { id: uid(), src: null, n: 0, r: 0, w, h, objs: [] }, ...ps.slice(at + 1)]);

  /* ---------- changing text ---------- */

  const paperAt = (l: Line): string => {
    // The commonest light colour around the words is the paper.
    if (!here || !frame || !p) return "#ffffff";
    const b = stripBox({ ...l, asc: 1, desc: 0.35 }, invert(seenToUser(frame, p.r))), k = here.c.width / w, x = Math.max(0, Math.floor(Math.min(...b.quad.map((c) => c[0])) * k)), y = Math.max(0, Math.floor(Math.min(...b.quad.map((c) => c[1])) * k)), W = Math.max(1, Math.min(here.c.width - x, Math.ceil(b.w * k))), H = Math.max(1, Math.min(here.c.height - y, Math.ceil(b.h * k)));
    const d = here.c.getContext("2d", { willReadFrequently: true })!.getImageData(x, y, W, H).data, n = new Map<number, [number, number, number, number]>();
    for (let i = 0; i < d.length; i += 16) {
      const c = (d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4), e = n.get(c) ?? [0, 0, 0, 0];
      n.set(c, [e[0] + 1, e[1] + d[i], e[2] + d[i + 1], e[3] + d[i + 2]]);
    }
    const m = [...n.values()].sort((a, b2) => b2[0] - a[0])[0];
    return `#${m.slice(1).map((v) => Math.round(v / m[0]).toString(16).padStart(2, "0")).join("")}`;
  };
  const taken = (l: Line) => !!p?.edits?.some((e) => e.cut.some((c) => Math.abs(c.x - l.x) < 0.01 && Math.abs(c.y - l.y) < 0.01 && Math.abs(c.len - l.len) < 0.01));
  const groups = useMemo(() => {
    if (tab !== "edit" || !words) return [];
    const ls = words.lines.filter((l) => !l.hidden && !taken(l));
    return whole ? paragraphs(ls) : ls.map((l) => [l]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, words, whole, p?.edits]);
  const live = cur ? (p?.edits?.find((e) => e.id === cur.id) ?? cur) : null;
  const make = (g: Line[]) => toEdit(g, g[0].ocr ? paperAt(g[0]) : undefined);
  const upsert = (e: Edit, tag?: string) => {
    if (!p) return;
    patch(p.id, (x) => ({ ...x, edits: x.edits?.some((y) => y.id === e.id) ? x.edits.map((y) => (y.id === e.id ? e : y)) : [...(x.edits ?? []), e] }), tag);
  };
  // After a change: say so when the look can't be kept exactly.
  const eKey = live && p?.edits?.includes(live) ? JSON.stringify([live.text, live.runs]) : "";
  useEffect(() => {
    if (!eKey || !live || !p) return;
    let on = true;
    const e = live, t = setTimeout(async () => {
      const { checkEdit } = await import("./build"), r = await checkEdit(p, e).catch(() => null);
      if (!on || !r) return;
      const m = [
        r.swapped.length ? `The font ${r.swapped.map((f) => f.replace(/^[A-Z]{6}\+/, "")).join(" and ")} inside this PDF doesn't hold every letter you typed, so this text uses ${PDF_FONTS.find((f) => f.value === similar(e.runs[0][1].name, e.runs[0][1].serif, e.runs[0][1].mono))!.label.replace(/ \(.*/, "")} instead. It may look slightly different.` : "",
        r.missing.length ? `These can't be typed here and were left out: ${r.missing.join(" ")}. Use Add text for them.` : "",
      ].filter(Boolean).join(" ");
      setWarn((x) => ({ ...x, [e.id]: m }));
    }, 300);
    return () => ((on = false), clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eKey]);
  const readScan = (list: Pg[]) =>
    job.run(async (c) => {
      let n = 0;
      for (const [i, x] of list.entries()) {
        const tag = list.length > 1 ? `Page ${i + 1} of ${list.length}: ` : "";
        const ls = await ocrPage(x, (k, s) => c.progress(k, tag + s));
        if (c.signal.aborted) return;
        n += ls.length;
        patch(x.id, (y) => ({ ...y, ocr: ls }));
      }
      if (n) toast.success(`Read ${plural(n, "line")}. Check them: reading a picture can go wrong.`);
      else toast.error("No English words were found on this page.");
    });

  /* ---------- marks, hiding, finding ---------- */

  const covers = (x: Pg, f: NonNullable<typeof frame>, cuts: Cut[], color = style.cover?.color ?? "#000000"): Obj[] => {
    const m = invert(seenToUser(f, x.r));
    return cuts.map((c) => {
      const b = stripBox({ ...c, asc: 0.95, desc: 0.28 }, m), k = (b.deg * Math.PI) / 180, W = b.w + 1, mx = b.x + (b.w / 2) * Math.cos(k) - (b.h / 2) * Math.sin(k), my = b.y + (b.w / 2) * Math.sin(k) + (b.h / 2) * Math.cos(k);
      return { id: uid(), k: "cover" as const, x: mx - W / 2, y: my - b.h / 2, w: W, h: b.h, r: Math.abs(b.deg) < 0.2 ? 0 : (b.deg + 360) % 360, color };
    });
  };
  const addMark = (k: Mark["kind"], cuts: Cut[], t: string) => p && patch(p.id, (x) => ({ ...x, marks: [...(x.marks ?? []), { id: uid(), kind: k, color: k === "Highlight" ? ink : k === "StrikeOut" ? "#d13438" : "#2f6fdb", cuts, text: t }] }));
  useEffect(() => {
    if (tab !== "find" || !q.trim()) return (setHits([]), setScans([]));
    let on = true;
    const t = setTimeout(async () => {
      const out: Hit[] = [], sc: string[] = [];
      let bl = 0;
      for (const x of pages) {
        const r = await linesOf(x).catch(() => null);
        if (!on) return;
        if (r?.scan && !x.ocr) sc.push(x.id);
        if (r?.blind || r?.odd) bl++;
        // Words you already replaced are no longer there.
        const ls = (r?.lines ?? []).filter((l) => !x.edits?.some((e) => e.cut.some((c) => c.x === l.x && c.y === l.y)));
        out.push(...findIn(ls, q, { exact, whole: wordOnly }).map((f) => ({ ...f, page: x.id })));
      }
      if (on) (setHits(out), setScans(sc), setBlind(bl), setHi(0));
    }, 250);
    return () => ((on = false), clearTimeout(t));
  }, [tab, q, exact, wordOnly, pages]);
  const jump = (i: number) => {
    if (!hits.length) return;
    const n = (i + hits.length) % hits.length, pg = pages.findIndex((x) => x.id === hits[n].page);
    setHi(n);
    if (pg !== at) setAt(pg);
  };
  useEffect(() => {
    const t = hits[hi], f = frame;
    if (tab !== "find" || !t || !p || t.page !== p.id || !f) return;
    const b = stripBox(t.cuts[0], invert(seenToUser(f, p.r)));
    box.current?.scrollTo({ top: b.y * S - box.current.clientHeight / 2, behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hi, hits, here?.id, tab]);
  const forHits = async (list: Hit[], f: (x: Pg, hs: Hit[]) => Promise<Pg>, said: string) => {
    const by = new Map<string, Hit[]>();
    for (const x of list) by.set(x.page, [...(by.get(x.page) ?? []), x]);
    const next = new Map<string, Pg>();
    for (const x of pages) if (by.has(x.id)) next.set(x.id, await f(x, by.get(x.id)!));
    setPages((ps) => ps.map((x) => next.get(x.id) ?? x));
    toast.success(said);
  };
  const hideHits = (l: Hit[]) => forHits(l, async (x, hs) => ({ ...x, objs: [...x.objs, ...covers(x, (await extrasOf(x)).frame, hs.flatMap((y) => y.cuts))] }), `Hid ${plural(l.length, "place")}. The words are removed when you save.`);
  const markHits = (l: Hit[]) => forHits(l, async (x, hs) => ({ ...x, marks: [...(x.marks ?? []), ...hs.map((y) => ({ id: uid(), kind: "Highlight" as const, color: ink, cuts: y.cuts, text: y.text }))] }), `Highlighted ${plural(l.length, "place")}`);
  const swapHits = (l: Hit[]) =>
    forHits(l, async (x, hs) => {
      const all = (await linesOf(x)).lines, ls = all.filter((r) => !x.edits?.some((e) => e.cut.some((c) => c.x === r.x && c.y === r.y)));
      const plan = new Map<Line, [number, number, string][]>();
      for (const t of hs) t.at.forEach((a, i) => plan.set(ls[a.l], [...(plan.get(ls[a.l]) ?? []), [a.a, a.b, i ? "" : swap]]));
      const edits = [...plan].map(([line, cs]) => {
        let e = toEdit([line], line.ocr ? "#ffffff" : undefined);
        for (const [a, b, s] of cs.sort((m, n) => n[0] - m[0])) e = retext(e, e.text.slice(0, a) + s + e.text.slice(b));
        return e;
      });
      return { ...x, edits: [...(x.edits ?? []), ...edits] };
    }, `Replaced ${plural(l.length, "place")}`);

  /* ---------- saving ---------- */

  const finish = async (d: Doc, c: RunContext, notes: string[]) => {
    const { buildPdf } = await import("./build"), report = { swapped: [] as string[], missing: [] as string[], pictures: 0 };
    let b = new Blob([(await buildPdf(d, c, { flat: opt.flat, report })) as BlobPart], { type: "application/pdf" });
    if (report.pictures) notes.push(`${plural(report.pictures, "page")} became a picture, so that nothing hidden is left in ${report.pictures === 1 ? "it" : "them"}.`);
    if (report.swapped.length) notes.push(`Changed text uses a similar font for: ${[...new Set(report.swapped)].join(", ")}.`);
    if (report.missing.length) notes.push(`Letters that couldn't be written: ${[...new Set(report.missing)].join(" ")}.`);
    if (opt.limit) {
      const max = opt.kb * (opt.unit === "MB" ? 1e6 : 1000), room = opt.lock ? 3000 : 0;
      if (b.size + room > max) {
        const { compressPdf } = await import("@/lib/compress"), r = await compressPdf(b, { mode: "kb", kb: (max - room) / 1000, flatten: true }, c);
        b = new Blob([r.bytes as BlobPart], { type: "application/pdf" });
        if (r.flattened) notes.push("To get this small, pages were turned into pictures: their text can't be selected and forms can't be filled in.");
      }
    }
    if (opt.lock) {
      if (!opt.pw) throw new Error("Type a password first, or turn the password off.");
      c.progress(0.99, "Locking");
      const { qpdf } = await import("@/lib/qpdf");
      b = new Blob([(await qpdf(new Uint8Array(await b.arrayBuffer()), ["--encrypt", opt.pw, opt.pw, "256", "--", "IN", "OUT"])) as BlobPart], { type: "application/pdf" });
    }
    return b;
  };
  const save = (list: Pg[], suffix: string) =>
    job.run(async (c) => {
      const notes: string[] = [], b = await finish({ pages: list, vals }, c, notes);
      if (c.signal.aborted) return;
      saveBlob(b, `${name || "document"}-${suffix}.pdf`);
      setDone({ size: formatBytes(b.size), notes });
      toast.success(`Saved, ${formatBytes(b.size)}`);
    });
  const saveParts = () =>
    job.run(async (c) => {
      const n = pages.length, sets = split.how === "each" ? Array.from({ length: Math.ceil(n / split.n) }, (_, i) => Array.from({ length: Math.min(split.n, n - i * split.n) }, (_x, k) => i * split.n + k + 1)) : ranges(split.r, n);
      if (sets.length < 1) throw new Error("Type which pages to take, for example 1-3, 5.");
      const notes: string[] = [], out: Record<string, Uint8Array> = {};
      for (const [i, s] of sets.entries()) {
        const f = `${name || "document"}-${s.length > 1 ? `pages-${s[0]}-${s.at(-1)}` : `page-${s[0]}`}.pdf`;
        const b = await finish({ pages: s.map((x) => pages[x - 1]), vals }, { signal: c.signal, progress: (k, t) => c.progress((i + k) / sets.length, t) }, notes);
        if (c.signal.aborted) return;
        if (sets.length === 1) return saveBlob(b, f);
        out[out[f] ? f.replace(".pdf", `-${i + 1}.pdf`) : f] = new Uint8Array(await b.arrayBuffer());
      }
      const { zipSync } = await import("fflate"), z = new Blob([zipSync(out, { level: 0 }) as BlobPart], { type: "application/zip" });
      saveBlob(z, `${name || "document"}-parts.zip`);
      toast.success(`Saved ${sets.length} PDFs in one zip`);
    });

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (!ready) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (c && k === "f") (e.preventDefault(), go("find"));
    else if (c && k === "s") (e.preventDefault(), job.busy || save(pages, "edited"));
    else if (isTyping(e)) return;
    else if (e.key === "PageDown" && tab !== "pages") (e.preventDefault(), turnTo(at + 1));
    else if (e.key === "PageUp" && tab !== "pages") (e.preventDefault(), turnTo(at - 1));
    else if ((e.key === "Delete" || e.key === "Backspace") && tab === "edit" && live) (e.preventDefault(), upsert(retext(live, "")), setCur(null));
    else if ((e.key === "Delete" || e.key === "Backspace") && fsel && p) (e.preventDefault(), patch(p.id, (x) => ({ ...x, fields: x.fields?.filter((f) => f.id !== fsel) })), setFsel(null));
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e);
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);

  if (!ready || !p)
    return (
      <DropPdf title={start === "sign" ? "Open the PDF to sign" : start === "mark" ? "Open a PDF to mark up" : start === "pages" ? "Open a PDF to arrange" : "Open a PDF to edit"} onOpen={(r) => open({ pages: r.pages, vals: {} }, r.name)} sample={async () => (await import("./sample")).sampleDoc()}>
        {old.length > 0 && (
          <div className="mt-3 w-full basis-full space-y-1.5 text-left">
            <p className="flex items-center gap-1.5 text-sm font-medium"><History className="size-4 text-muted" /> Carry on where you left off</p>
            {old.map((d) => (
              <div key={d.id} className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
                <button className="min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--line)]" onClick={() => job.run(async (c) => (c.progress(0, "Opening"), open(await openDraft(d), d.name, d.id)))}>
                  <span className="block truncate text-sm font-medium">{d.name || "Untitled"}</span>
                  <span className="block text-xs text-muted">{plural(d.pages, "page")}, changed {ago(d.at)}</span>
                </button>
                <Button size="sm" aria-label={`Forget ${d.name}`} title="Forget this" onClick={() => void dropDraft(d.id).then(drafts).then(setOld)}><Trash2 className="size-4" /></Button>
              </div>
            ))}
            <p className="text-xs text-muted">Kept only in this browser, on this device.</p>
          </div>
        )}
      </DropPdf>
    );

  /* ---------- panels ---------- */

  const scanNote = words?.scan && !p.ocr && (
    <div className="space-y-2.5 rounded-2xl border border-line bg-surface p-3">
      <p className="text-sm"><b>This page is a scan</b>, a picture of paper, so it has no words to work with yet. Kitnuvo can read it (English, on this device).</p>
      <Button variant="primary" className="w-full" disabled={!!job.busy} onClick={() => readScan([p])}><ScanText className="size-4" /> Read this page</Button>
      {pages.length > 1 && <Button variant="soft" className="w-full" disabled={!!job.busy} onClick={async () => { const l: Pg[] = []; for (const x of pages) if (!x.ocr && (await linesOf(x)).scan) l.push(x); void readScan(l); }}>Read every scanned page</Button>}
    </div>
  );
  const head = (t: string) => <h3 className="font-display font-semibold">{t}</h3>;
  const styleOf = live?.runs[0]?.[1];
  const look = (f: Partial<EditSty>, tag?: string) => live && upsert(restyle(live, f), tag && tag + live.id);
  const panel = () => {
    if (obj && !["pages", "save", "find", "edit", "form"].includes(tab))
      return (
        <>
          {head(obj.k === "text" ? "Text" : obj.k === "image" ? "Picture" : obj.k === "cover" ? "Hidden area" : "Selected item")}
          <ObjPanel o={obj} base={base} fonts={TEXT_FONTS} set={(x, tag) => setObjs(p.id, (os) => os.map((o) => (o.id === obj.id ? tweak(o, x) : o)), tag && tag + obj.id)} />
        </>
      );
    switch (tab) {
      case "pages":
        return (
          <>
            <p className="text-sm text-muted">{picked.size ? `${picked.size} selected.` : "Drag pages to change their order. Click to select, double-click to open."}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="soft" onClick={() => turn(-90)}><RotateCcw className="size-4" /> Turn left</Button>
              <Button size="sm" variant="soft" onClick={() => turn(90)}><RotateCw className="size-4" /> Turn right</Button>
              <Button size="sm" variant="soft" onClick={dup}><Copy className="size-4" /> Duplicate</Button>
              <Button size="sm" variant="soft" onClick={remove}><Trash2 className="size-4" /> Delete</Button>
            </div>
            <FileButton variant="soft" className="w-full" accept="application/pdf,.pdf,image/*" multiple onFiles={add}><FileUp className="size-4" /> Add another file</FileButton>
            <Button variant="soft" className="w-full" onClick={blank}><FilePlus2 className="size-4" /> Add a blank page</Button>
            {picked.size > 0 && (
              <>
                <Button variant="primary" className="w-full" onClick={() => save(targets(), "pages")}><Download className="size-4" /> Save only these</Button>
                <Button className="w-full" onClick={() => setPicked(new Set())}>Clear selection</Button>
              </>
            )}
            {pages.length > 1 && (
              <div className="space-y-2.5 border-t border-line pt-4">
                {head("Split into files")}
                <Chips value={split.how} onChange={(how) => setSplit({ ...split, how })} options={[["each", "Every few pages"], ["ranges", "Chosen pages"]]} />
                {split.how === "each" ? <Range label="Pages in each file" value={split.n} min={1} max={Math.max(1, pages.length - 1)} onChange={(n) => setSplit({ ...split, n })} /> : <Input aria-label="Pages to take" placeholder="1-3, 5, 8-" value={split.r} onChange={(e) => setSplit({ ...split, r: e.target.value })} />}
                <Button variant="soft" className="w-full" disabled={!!job.busy} onClick={saveParts}><Scissors className="size-4" /> Split and save</Button>
              </div>
            )}
          </>
        );
      case "edit":
        return (
          <>
            {scanNote}
            {live && styleOf ? (
              <>
                <div className="flex items-center justify-between">{head("This text")}<Button size="sm" onClick={() => (setCur(null), setType(false))}>Done</Button></div>
                {warn[live.id] && <p className="rounded-xl border border-[var(--warn)]/50 bg-[var(--warn)]/10 p-2.5 text-sm" role="note">{warn[live.id]}</p>}
                <label className="block">
                  <Label>Font</Label>
                  <Select value={styleOf.family ?? ""} onChange={(f) => look({ family: f || undefined })}>
                    <option value="">{live.runs[0][1].sig ? `${styleOf.name.replace(/^[A-Z]{6}\+/, "") || "As it was"} (original)` : "Closest match"}</option>
                    {PDF_FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </Select>
                </label>
                <Range label="Size" value={Math.round(styleOf.size * 10) / 10} min={4} max={Math.max(72, Math.ceil(styleOf.size))} step={0.5} onChange={(n) => { const k = n / styleOf.size; upsert({ ...restyle(live, (s) => ({ size: s.size * k })), lead: live.lead * k }, `esize${live.id}`); }} />
                <div className="flex gap-1.5">
                  <Button size="sm" variant={styleOf.bold ? "primary" : "soft"} aria-pressed={styleOf.bold} aria-label="Bold" onClick={() => look({ bold: !styleOf.bold })}><Bold className="size-4" /></Button>
                  <Button size="sm" variant={styleOf.italic ? "primary" : "soft"} aria-pressed={styleOf.italic} aria-label="Italic" onClick={() => look({ italic: !styleOf.italic })}><Italic className="size-4" /></Button>
                  <span className="flex-1" />
                  <Button size="sm" variant="soft" onClick={() => setType(true)}><TextCursorInput className="size-4" /> Type</Button>
                </div>
                <Swatches label="Colour" value={styleOf.color} onChange={(color) => look({ color }, "ecol")} />
                <div className="grid grid-cols-2 gap-2">
                  <Button size="sm" variant="soft" onClick={() => (upsert(retext(live, "")), setCur(null))}><Trash2 className="size-4" /> Remove</Button>
                  <Button size="sm" variant="soft" disabled={!p.edits?.some((e) => e.id === live.id)} onClick={() => (patch(p.id, (x) => ({ ...x, edits: x.edits?.filter((e) => e.id !== live.id) })), setCur(null))}><Undo2 className="size-4" /> Put back</Button>
                </div>
              </>
            ) : (
              !scanNote && (
                <>
                  <p className="text-sm text-muted">Click any words on the page and type. Enter finishes, Esc cancels. Drag words to move them.</p>
                  <Toggle label="Whole paragraphs" hint="Words move to the next line as you type" checked={whole} onChange={(v) => (setWhole(v), setCur(null))} />
                  {words && !words.lines.length && <p className="text-sm text-muted">There are no words on this page that can be changed. {words.odd ? "Its text is stored in an unusual way." : "Use Add to write something new."}</p>}
                  {p.ocr && <p className="text-sm text-muted">These words were read from a picture. When you change a line, it is painted over in the paper&apos;s colour and typed again in a similar font.</p>}
                  {!!p.edits?.length && <Button variant="soft" className="w-full" onClick={() => patch(p.id, (x) => ({ ...x, edits: undefined }))}><Undo2 className="size-4" /> Put back all text on this page</Button>}
                </>
              )
            )}
          </>
        );
      case "add":
        return (
          <>
            <Button variant="primary" className="w-full" onClick={() => setTool("text")}><Type className="size-4" /> {tool === "text" ? "Now click on the page" : "Add text"}</Button>
            <FileButton variant="soft" className="w-full" accept="image/*" onFiles={addPicture}><ImagePlus className="size-4" /> Add a picture</FileButton>
            <Chips value={tool} onChange={(t) => (setTool(t), setSel(null))} options={[["rect", "Box"], ["ellipse", "Circle"], ["line", "Line"], ["arrow", "Arrow"], ["select", "Move"]]} />
            <p className="text-sm text-muted">New text can be selected and searched in the saved file. Double-click it to change it.</p>
            {kind && <ObjPanel o={{ k: kind, ...defaults }} base={base} fonts={TEXT_FONTS} set={(x) => setStyle((s) => ({ ...s, [kind]: { ...s[kind], ...x } }))} />}
          </>
        );
      case "draw":
        return (
          <>
            <Chips value={tool} onChange={(t) => (setTool(t), setSel(null))} options={[["draw", "Pen"], ["mark", "Marker"], ["arrow", "Arrow"], ["check", "Tick"], ["cross", "Cross"], ["select", "Move"]]} />
            {kind && <ObjPanel o={{ k: kind, ...defaults }} base={base} set={(x) => setStyle((s) => ({ ...s, [kind]: { ...s[kind], ...x } }))} />}
          </>
        );
      case "mark": {
        const list = [...(p.marks ?? []).map((x) => ({ id: x.id, t: x.text, k: x.kind, c: x.color })), ...(p.notes ?? []).map((x) => ({ id: x.id, t: x.text, k: "Comment", c: "#ffd23f" }))];
        return (
          <>
            {scanNote}
            <Chips value={mark} onChange={(m) => (setMark(m), setNote(null), setTool(m === "mark" ? "mark" : "select"))} options={[["Highlight", "Highlight"], ["Underline", "Underline"], ["StrikeOut", "Strike out"], ["note", "Comment"], ["mark", "Marker pen"], ["select", "Move"]]} />
            <p className="text-sm text-muted">{mark === "note" ? "Click on the page to leave a comment. Other PDF apps show it too." : mark === "mark" ? "Draw freely over anything. Hold Shift for a straight line." : mark === "select" ? "Drag things you added to move them." : "Drag across the words. Whole words are picked for you."}</p>
            {mark === "Highlight" && <Swatches label="Colour" colors={["#ffd83d", "#8ee07a", "#7fc8ff", "#ff9fc4", "#ffb35c"]} value={ink} onChange={setInk} />}
            {mark === "mark" && <ObjPanel o={{ k: "mark", ...defaults }} base={base} set={(x) => setStyle((s) => ({ ...s, mark: { ...s.mark, ...x } }))} />}
            {list.length > 0 && (
              <ul className="space-y-1.5 border-t border-line pt-4" aria-label="Marks on this page">
                {list.map((x) => (
                  <li key={x.id} className="flex items-start gap-2 text-sm">
                    <span className="mt-1 size-3 shrink-0 rounded-sm border border-line" style={{ background: x.c }} />
                    <button className="line-clamp-2 min-w-0 flex-1 text-left" onClick={() => x.k === "Comment" && (setMark("note"), setNote(x.id))}>{x.t || "Empty comment"}</button>
                    <button aria-label={`Delete ${x.k}`} className="text-muted hover:text-fg" onClick={() => patch(p.id, (y) => ({ ...y, marks: y.marks?.filter((z) => z.id !== x.id), notes: y.notes?.filter((z) => z.id !== x.id) }))}><X className="size-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </>
        );
      }
      case "sign":
        return (
          <>
            {sign && <button className="grid h-24 w-full place-items-center rounded-xl border border-line bg-white p-3 hover:border-brand-400" onClick={() => putSign(sign)} aria-label="Place your signature again"><SignThumb c={sign} /></button>}
            <Button variant={sign ? "soft" : "primary"} className="w-full" onClick={() => setPad(true)}><Signature className="size-4" /> {sign ? "Make a new one" : "Add your signature"}</Button>
            <Button variant="soft" className="w-full" onClick={() => place({ k: "text", text: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }), size: 14, w: 130, h: 10, font: PDF_FONTS[0].value, color: "#14285f" })}><CalendarDays className="size-4" /> Today&apos;s date</Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="soft" onClick={() => setTool("check")}><Check className="size-4" /> Tick</Button>
              <Button variant="soft" onClick={() => setTool("cross")}><X className="size-4" /> Cross</Button>
            </div>
            <p className="text-sm text-muted">Drag the signature into place and pull a corner to resize it. This is a picture of your signature, not a certificate-based digital signature.</p>
          </>
        );
      case "form": {
        const f = p.fields?.find((x) => x.id === fsel), setF = (x: Partial<Field>, tag?: string) => f && patch(p.id, (y) => ({ ...y, fields: y.fields?.map((z) => (z.id === f.id ? { ...z, ...x } : z)) }), tag);
        const next = async (d: number) => {
          for (let i = at + d; i >= 0 && i < pages.length; i += d) if ((await widgetsOf(pages[i])).some((x) => x.type !== "button")) return turnTo(i);
          toast("No more form pages that way.");
        };
        return (
          <>
            {head("Fill in")}
            <p className="text-sm text-muted">{forms ? `This file has ${plural(forms, "box")} to fill in. Type straight into the blue boxes.`.replace("boxs", "boxes") : "This file has no form boxes yet. Make some below, or use Add to type on top of the page."}</p>
            {forms > 0 && pages.length > 1 && <div className="grid grid-cols-2 gap-2"><Button size="sm" variant="soft" onClick={() => next(-1)}><ChevronLeft className="size-4" /> Form page</Button><Button size="sm" variant="soft" onClick={() => next(1)}>Form page <ChevronRight className="size-4" /></Button></div>}
            {forms > 0 && <Toggle label="Lock the answers" hint="Saved answers become plain text nobody can change" checked={opt.flat} onChange={(flat) => setOpt({ ...opt, flat })} />}
            <div className="space-y-2.5 border-t border-line pt-4">
              {head("Make a form")}
              <Chips value={field ?? "off"} onChange={(t) => (setField(t === "off" || t === field ? null : (t as Field["type"])), setFsel(null))} options={[["text", "Text"], ["lines", "Long text"], ["date", "Date"], ["check", "Tick box"], ["list", "Choices"], ["off", "Move"]]} />
              <p className="text-sm text-muted">{field ? "Click or drag on the page to place it." : "Pick a kind of box, then place it on the page. Others can fill it in with any PDF app."}</p>
              {f && (
                <>
                  <label className="block"><Label>Name of this box</Label><Input value={f.name} onChange={(e) => setF({ name: e.target.value }, `fn${f.id}`)} /></label>
                  {f.type === "list" && <label className="block"><Label>Choices, one on each line</Label><textarea rows={4} value={(f.options ?? []).join("\n")} onChange={(e) => setF({ options: e.target.value.split("\n") }, `fo${f.id}`)} className="w-full rounded-xl border border-line bg-[var(--glass-strong)] p-2.5 text-sm" /></label>}
                  <Button size="sm" variant="soft" className="w-full" onClick={() => (patch(p.id, (y) => ({ ...y, fields: y.fields?.filter((z) => z.id !== f.id) })), setFsel(null))}><Trash2 className="size-4" /> Delete this box</Button>
                </>
              )}
            </div>
          </>
        );
      }
      case "hide":
        return (
          <>
            {scanNote}
            <Chips value={hide} onChange={(t) => (setHide(t), setSel(null), setTool(t === "words" ? "select" : t))} options={[["words", "Words"], ["cover", "Block"], ["blur", "Blur"], ["select", "Move"]]} />
            <p className="text-sm text-muted">{hide === "words" ? "Drag across the words to hide." : "Drag over anything private."} What is underneath is deleted from the saved file, not just covered, and the file is checked afterwards.</p>
            {hide !== "blur" && <Swatches label="Colour of the block" colors={["#000000", "#ffffff", "#6b7280"]} value={style.cover?.color ?? "#000000"} onChange={(color) => setStyle((s) => ({ ...s, cover: { ...s.cover, color } }))} />}
            <Button variant="soft" className="w-full" onClick={() => go("find")}><Search className="size-4" /> Find a name and hide it everywhere</Button>
          </>
        );
      case "find":
        return (
          <>
            <form onSubmit={(e) => (e.preventDefault(), jump(hi + 1))}><Input autoFocus aria-label="Find" placeholder="Find words in this PDF" value={q} onChange={(e) => setQ(e.target.value)} /></form>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Button size="sm" variant="soft" disabled={!hits.length} aria-label="Previous match" onClick={() => jump(hi - 1)}><ChevronLeft className="size-4" /></Button>
              <span className="tabular min-w-20 text-center text-muted" role="status">{hits.length ? `${hi + 1} of ${hits.length}` : q.trim() ? "Not found" : "Type above"}</span>
              <Button size="sm" variant="soft" disabled={!hits.length} aria-label="Next match" onClick={() => jump(hi + 1)}><ChevronRight className="size-4" /></Button>
            </div>
            <Toggle label="Match capitals" checked={exact} onChange={setExact} />
            <Toggle label="Whole words only" checked={wordOnly} onChange={setWordOnly} />
            {scans.length > 0 && <div className="space-y-2 rounded-2xl border border-line bg-surface p-3 text-sm"><p>{plural(scans.length, "page")} {scans.length === 1 ? "is a scan and was" : "are scans and were"} not searched.</p><Button size="sm" variant="soft" className="w-full" disabled={!!job.busy} onClick={() => readScan(pages.filter((x) => scans.includes(x.id)))}><ScanText className="size-4" /> Read {scans.length === 1 ? "it" : "them"} first</Button></div>}
            {blind > 0 && q.trim() && <p className="text-xs text-muted">On {plural(blind, "page")}, some letters or signs don&apos;t say what they are, so a few words may be missed. Look over the pages yourself.</p>}
            {hits.length > 0 && (
              <>
                <div className="space-y-2 border-t border-line pt-4">
                  <Label>Replace with</Label>
                  <Input aria-label="Replace with" value={swap} onChange={(e) => setSwap(e.target.value)} />
                  <div className="grid grid-cols-2 gap-2"><Button size="sm" variant="soft" onClick={() => swapHits([hits[hi]])}>Replace this</Button><Button size="sm" variant="soft" onClick={() => swapHits(hits)}>Replace all</Button></div>
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-line pt-4">
                  <Button size="sm" variant="soft" onClick={() => hideHits(hits)}><EyeOff className="size-4" /> Hide all</Button>
                  <Button size="sm" variant="soft" onClick={() => markHits(hits)}><Highlighter className="size-4" /> Highlight all</Button>
                </div>
                <p className="text-xs text-muted">Hiding looks at text only. Check pictures, and other spellings, yourself.</p>
              </>
            )}
          </>
        );
      default:
        return (
          <>
            <label className="block"><Label>File name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></label>
            <Toggle label="Keep under a file size" checked={opt.limit} onChange={(limit) => setOpt({ ...opt, limit })} />
            {opt.limit && <div className="flex gap-2"><Input aria-label="Largest size" type="number" min={1} value={opt.kb} onChange={(e) => setOpt({ ...opt, kb: Math.max(1, +e.target.value) })} /><Chips value={opt.unit} onChange={(unit) => setOpt({ ...opt, unit })} options={[["KB", "KB"], ["MB", "MB"]]} className="shrink-0 !flex-nowrap" /></div>}
            <Toggle label="Lock with a password" checked={opt.lock} onChange={(lock) => setOpt({ ...opt, lock })} />
            {opt.lock && <Input aria-label="Password for the saved file" type="password" autoComplete="new-password" placeholder="Password" value={opt.pw} onChange={(e) => setOpt({ ...opt, pw: e.target.value })} />}
            {opt.lock && <p className="text-xs text-muted">There is no way back in without it, so write it down.</p>}
            {forms + pages.reduce((n, x) => n + (x.fields?.length ?? 0), 0) > 0 && <Toggle label="Lock the form answers" checked={opt.flat} onChange={(flat) => setOpt({ ...opt, flat })} />}
            <Button variant="primary" size="lg" className="w-full" disabled={!!job.busy} onClick={() => save(pages, "edited")}><Download className="size-4" /> Save PDF</Button>
            {done && (
              <div className="space-y-1.5 text-sm text-muted" role="status">
                <p className="flex items-center gap-1.5"><Check className="size-4 text-[var(--ok)]" /> Last save: {done.size}</p>
                {done.notes.map((n) => <p key={n}>{n}</p>)}
              </div>
            )}
            <p className="text-sm text-muted">Your original file isn&apos;t touched. {kept === "saved" ? "Unfinished work is kept in this browser until you forget it." : kept === "off" ? "This file isn't kept in the browser, because it was locked or there is no room." : ""}</p>
            <Button className="w-full" onClick={close}><FolderOpen className="size-4" /> Open a different file</Button>
          </>
        );
    }
  };

  const wordy = (tab === "mark" && ["Highlight", "Underline", "StrikeOut"].includes(mark)) || (tab === "hide" && hide === "words");
  const picksOn = tab === "find" ? hits.filter((x) => x.page === p.id) : [];
  const rev = `${key}|${here?.key}|${here?.c.width}|${tab === "form"}|${JSON.stringify(p.marks ?? "")}|${tab !== "form" && JSON.stringify([vs, p.fields])}`;
  return (
    <>
      <EditorShell
        tabs={TABS}
        tab={tab}
        onTab={go}
        hist={hist}
        busy={job.busy}
        onCancel={job.cancel}
        panel={panel()}
        bar={
          <>
            {kept === "saved" && <span className="flex items-center gap-1 text-xs text-muted max-sm:hidden"><Check className="size-3.5 text-[var(--ok)]" /> Kept on this device</span>}
            {tab !== "pages" && (
              <>
                <span className="flex items-center">
                  <Button size="sm" onClick={() => setZoom(Math.max(0.25, S / 1.2))} aria-label="Zoom out"><Minus className="size-4" /></Button>
                  <button className="tabular min-w-11 rounded-md text-center text-xs hover:bg-surface" onClick={() => setZoom(0)} title="Fit the page">{Math.round(S * 100)}%</button>
                  <Button size="sm" onClick={() => setZoom(Math.min(4, S * 1.2))} aria-label="Zoom in"><Plus className="size-4" /></Button>
                </span>
                <span className="flex items-center gap-1">
                  <Button size="sm" onClick={() => turnTo(at - 1)} disabled={at < 1} aria-label="Previous page"><ChevronLeft className="size-4" /></Button>
                  <span className="tabular min-w-14 text-center text-sm">{Math.min(at, pages.length - 1) + 1} of {pages.length}</span>
                  <Button size="sm" onClick={() => turnTo(at + 1)} disabled={at >= pages.length - 1} aria-label="Next page"><ChevronRight className="size-4" /></Button>
                </span>
              </>
            )}
            <Button size="sm" variant="primary" onClick={() => (tab === "save" ? save(pages, "edited") : go("save"))} disabled={!!job.busy}>{tab === "save" ? <Save className="size-4" /> : null} Save{tab === "save" ? " PDF" : <ArrowRight className="size-4" />}</Button>
          </>
        }
      >
        {tab === "pages" ? (
          <PageGrid vals={vals} pages={pages} picked={picked} onPick={(pid, i) => { setAt(i); setPicked((s) => { const n = new Set(s); if (!n.delete(pid)) n.add(pid); return n; }); }} onOpen={(i) => (setAt(i), go("edit"))} onMove={(from, to) => setPages((ps) => { const n = [...ps]; n.splice(to, 0, ...n.splice(from, 1)); return n; })} />
        ) : (
          <div className="w-full min-w-0">
            <div ref={box} data-page-box className="max-h-[78vh] overflow-auto overscroll-contain rounded-lg [scrollbar-gutter:stable]">
              <div className="mx-auto pb-3" style={{ width: w * S }}>
                <Stage
                  className="[&>div]:shadow-md"
                  w={w}
                  h={h}
                  rev={rev}
                  paint={(c) => {
                    c.fillStyle = "#fff";
                    c.fillRect(0, 0, w, h);
                    if (!here) return;
                    c.drawImage(here.c, 0, 0, w, h);
                    decorate(c, p, here.x, vs, { answers: tab !== "form", fields: tab !== "form" });
                  }}
                  maxH="99999px"
                  objs={p.objs}
                  onObjs={(f, tag) => setObjs(p.id, f, tag)}
                  onSeal={hist.seal}
                  sel={sel}
                  onSel={setSel}
                  tool={tool}
                  onTool={setTool}
                  style={defaults}
                >
                  {tab === "edit" && frame && here && (
                    <EditLayer
                      groups={groups}
                      edits={p.edits ?? []}
                      cur={cur}
                      typing={type}
                      frame={frame}
                      p={p}
                      S={S}
                      paper={cur?.paper ?? (cur ? paperAt({ ...cur.cut[0], text: "" } as Line) : "#ffffff")}
                      pending={here.key !== key}
                      onPick={(g, t) => (setCur(Array.isArray(g) ? make(g) : g), setType(t))}
                      onType={() => setType(true)}
                      onDone={(t) => {
                        setType(false);
                        if (!live) return;
                        if (t === null || t === live.text) return void (p.edits?.includes(live) || setCur(null));
                        upsert(retext(live, t));
                      }}
                      onMove={(g, dx, dy) => { const e = Array.isArray(g) ? make(g) : g; upsert({ ...e, x: e.x + dx, y: e.y + dy }); setCur(e); }}
                      onAway={() => (setCur(null), setType(false))}
                    />
                  )}
                  {wordy && frame && words && words.lines.length > 0 && (
                    <WordLayer lines={words.lines} frame={frame} p={p} S={S} color={tab === "hide" ? "#000000" : mark === "Highlight" ? ink : mark === "StrikeOut" ? "#d13438" : "#2f6fdb"} onPick={(r) => (tab === "hide" ? setObjs(p.id, (os) => [...os, ...covers(p, frame, r.cuts)]) : addMark(mark as Mark["kind"], r.cuts, r.text))} />
                  )}
                  {tab === "find" && frame && <Boxes cuts={picksOn.map((x) => x.cuts)} on={picksOn.indexOf(hits[hi])} frame={frame} p={p} S={S} />}
                  {tab === "form" && here && <FormLayer ws={here.x.ws} vals={vs} p={p} S={S} onVal={(n, v: Val) => hist.set((d) => ({ ...d, vals: { ...d.vals, [p.src!]: { ...d.vals[p.src!], [n]: v } } }), `val${n}`)} />}
                  {tab === "form" && <FieldLayer fields={p.fields ?? []} kind={field} sel={fsel} S={S} size={[w, h]} onSel={setFsel} onAdd={(f) => (patch(p.id, (x) => ({ ...x, fields: [...(x.fields ?? []), f] })), setFsel(f.id), f.type !== "check" && setField(null))} onSet={(fid, x, end) => (end ? hist.seal() : patch(p.id, (y) => ({ ...y, fields: y.fields?.map((z) => (z.id === fid ? { ...z, ...x } : z)) }), `field${fid}`))} />}
                  {tab === "mark" && mark === "note" && <div data-notes className="absolute inset-0 z-10 cursor-copy" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { if (note) return setNote(null); const b = e.currentTarget.getBoundingClientRect(), n = { id: uid(), x: (e.clientX - b.left) / S, y: (e.clientY - b.top) / S, text: "" }; patch(p.id, (x) => ({ ...x, notes: [...(x.notes ?? []), n] })); setNote(n.id); }} />}
                  <NoteLayer notes={p.notes ?? []} sel={note} S={S} size={[w, h]} active={tab === "mark" && (mark === "note" || mark === "select")} onSel={setNote} onText={(nid, t) => patch(p.id, (x) => ({ ...x, notes: x.notes?.map((n) => (n.id === nid ? { ...n, text: t } : n)) }), `note${nid}`)} onMove={(nid, x, y) => patch(p.id, (z) => ({ ...z, notes: z.notes?.map((n) => (n.id === nid ? { ...n, x, y } : n)) }), `notem${nid}`)} onDel={(nid) => (patch(p.id, (x) => ({ ...x, notes: x.notes?.filter((n) => n.id !== nid) })), setNote(null))} />
                </Stage>
              </div>
            </div>
            {pages.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto p-1">
                {pages.slice(Math.max(0, at - 12), at + 25).map((x, k) => [x, k + Math.max(0, at - 12)] as const).map(([x, i]) => (
                  <button key={x.id} onClick={() => turnTo(i)} aria-label={`Page ${i + 1}`} className={cx("shrink-0 overflow-hidden rounded-md border-2", i === at ? "border-brand-500" : "border-line")}>
                    <PagePic p={x} width={54} vals={x.src === null ? undefined : vals[x.src]} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </EditorShell>
      {pad && <SignPad onDone={putSign} onClose={() => setPad(false)} />}
      {askBox}
    </>
  );
}

export const PdfStudio = () => <Editor start="edit" />;
export const PdfAnnotator = () => <Editor start="mark" />;
export const SignPdf = () => <Editor start="sign" />;
export const PdfOrganizer = () => <Editor start="pages" />;
