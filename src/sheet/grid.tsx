"use client";

// The sheet you see: a canvas for the cells, with the scroll bar, the typing box and charts on top.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cx } from "@/components/ui";
import type { Book } from "./book";
import { rulesFor } from "./extras";
import { boxOfSel, clampC, clampR, one, type Clip, type Sel } from "./ops";
import { bestWidth, geometry, HEADH, HEADW, paint, readTheme, ROW, type Geo, type Mark, type Theme } from "./paint";
import { MAXC, MAXR, type Box } from "./parse";
import { boxName } from "./xlsx";

export type Edit = { s: number; r: number; c: number; text: string; full: boolean; bar: boolean; caret: number; point?: [number, number]; from?: Sel };
export type GridApi = { focus: () => void; show: (r: number, c: number) => void; canvas: () => HTMLCanvasElement | null; page: () => number; theme: () => Theme; at: (r: number, c: number) => DOMRect };
type P = {
  b: Book; v: number; sel: Sel; setSel: (s: Sel) => void; edit: Edit | null; setEdit: (e: Edit | null) => void; onKey: (e: React.KeyboardEvent) => void; type: (t: string) => void; point: (s: Sel, more: boolean) => boolean;
  zoom: number; marks: Mark[]; hits: Set<number> | null; hit: number; clip: Clip | null; api: React.RefObject<GridApi | null>; menu: (x: number, y: number) => void; filter: (c: number, at: DOMRect) => void; fill: (to: Box) => void;
  resize: (k: "row" | "col", i: number, size: number | null) => void; open: () => void; drops: boolean; pick: (at: DOMRect) => void; children?: (g: Geo) => React.ReactNode; label: string; hint?: React.ReactNode;
};
type Drag = { k: "sel" | "col" | "row" | "fill" | "rs" | "cs" | "point"; from: Sel; i?: number; start?: number; size?: number };
const fine = () => matchMedia("(pointer: fine)").matches;

export function Grid(p: P) {
  const { b, sel, zoom: z, edit } = p, sh = b.sheet, wrap = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), sc = useRef<HTMLDivElement>(null), cap = useRef<HTMLTextAreaElement>(null), knob = useRef<HTMLDivElement>(null), dd = useRef<HTMLButtonElement>(null), tip = useRef<HTMLDivElement>(null);
  const [ext, setExt] = useState({ rows: 200, cols: 26 }), [size, setSize] = useState({ w: 0, h: 0 }), theme = useRef<Theme | null>(null), drag = useRef<Drag | null>(null), ghost = useRef<Box | null>(null), raf = useRef(0), sizing = useRef<{ k: "row" | "col"; i: number; v: number } | null>(null), [, tick] = useState(0);
  const used = useMemo(() => b.size(sh, true), [b, sh, p.v]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = Math.min(MAXR, Math.max(ext.rows, used.rows + 60, sel.r2 < MAXR - 1 ? sel.r2 + 30 : 0)), cols = Math.min(MAXC, Math.max(ext.cols, used.cols + 6, sel.c2 < MAXC - 1 ? sel.c2 + 4 : 0));
  const geo = useMemo(() => geometry(sh, rows, cols, z), [sh, rows, cols, z]);
  const looks = useMemo(() => rulesFor(b, sh), [b, sh, p.v]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useMemo(() => boxOfSel(sh, sel), [sh, sel]);
  const live = useRef({ ...p, geo, box, looks, sh, size });
  live.current = { ...p, geo, box, looks, sh, size };

  const draw = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const L = live.current, c = cv.current, s = sc.current;
      if (!c || !s || !L.size.w) return;
      const dpr = Math.min(3, devicePixelRatio || 1), W = L.size.w, H = L.size.h, t = (theme.current ??= readTheme(wrap.current!)), G = L.geo;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      const here = L.edit && L.edit.s === L.sh.id;
      paint(c.getContext("2d")!, { b: L.b, sh: L.sh, geo: G, W, H, sx: s.scrollLeft, sy: s.scrollTop, z: L.zoom, dpr, t, sel: L.edit && !here ? null : L.box, at: [L.sel.r, L.sel.c], looks: L.looks, marks: L.marks, hits: L.hits, hit: L.hit, dash: L.clip && L.clip.id === L.sh.id ? L.clip.q : null, ghost: ghost.current, hideText: here ? [L.edit!.r, L.edit!.c] : null, heads: true, grid: L.sh.grid !== false, pulse: 0 });
      // Charts slide under the rows and columns kept in view.
      (s.firstElementChild as HTMLElement).style.clipPath = L.sh.charts.length && (L.sh.fr || L.sh.fc) && (s.scrollTop || s.scrollLeft) ? `inset(${s.scrollTop ? s.scrollTop + G.top(L.sh.fr) : 0}px 0 0 ${s.scrollLeft ? s.scrollLeft + G.left(L.sh.fc) : 0}px)` : "";
      const X = (k: number) => HEADW + G.left(k) - (k >= L.sh.fc ? s.scrollLeft : 0), Y = (k: number) => HEADH + G.top(k) - (k >= L.sh.fr ? s.scrollTop : 0), fw = HEADW + G.left(L.sh.fc), fh = HEADH + G.top(L.sh.fr);
      const er = here ? L.edit!.r : L.sel.r, ec = here ? L.edit!.c : L.sel.c, m = L.sh.merges.find((q) => er >= q.r1 && er <= q.r2 && ec >= q.c1 && ec <= q.c2) ?? { r1: er, r2: er, c1: ec, c2: ec }, x = X(m.c1), y = Y(m.r1), w = G.left(m.c2 + 1) - G.left(m.c1), h = G.top(m.r2 + 1) - G.top(m.r1);
      const a = cap.current!;
      if (here && !L.edit!.bar) {
        const left = Math.max(HEADW, Math.min(x, W - 60)), top = Math.max(HEADH, Math.min(y, H - 26));
        a.style.cssText = `left:${left - 1}px;top:${top - 1}px;min-width:${w + 1}px;height:${h + 1}px;max-width:${W - left - 4}px;font-size:${Math.max(fine() ? 11 : 16, 13 * L.zoom)}px;opacity:1;outline:none`;
        a.style.width = "0"; a.style.width = `${Math.max(w + 1, Math.min(W - left - 4, a.scrollWidth + 14))}px`;
        a.style.height = `${Math.max(h + 1, Math.min(H - top - 4, a.scrollHeight + 2))}px`;
        if (tip.current) tip.current.style.cssText = `left:${Math.min(left, W - 300)}px;${top + a.offsetHeight + 210 > H && top > 220 ? `bottom:${H - top + 6}px` : `top:${top + a.offsetHeight + 4}px`}`;
      } else a.style.cssText = `left:${Math.max(0, Math.min(x, W - 4))}px;top:${Math.max(0, Math.min(y, H - 20))}px;width:2px;height:18px;opacity:0`;
      const e = L.box, kx = X(Math.min(e.c2, G.cols - 1) + 1 > L.sh.fc ? e.c2 : e.c2) + G.w(Math.min(e.c2, G.cols - 1)), ky = Y(e.r2) + G.h(Math.min(e.r2, G.rows - 1)), see = !L.edit && e.r2 < MAXR - 1 && e.c2 < MAXC - 1 && kx > (e.c2 >= L.sh.fc ? fw : HEADW) && ky > (e.r2 >= L.sh.fr ? fh : HEADH) && kx < W - 2 && ky < H - 2;
      knob.current!.style.cssText = `left:${kx}px;top:${ky}px;display:${see ? "" : "none"}`;
      if (dd.current) dd.current.style.cssText = `left:${x + w}px;top:${y}px;height:${h - 1}px;display:${!L.edit && x + w > fw - 1 && y >= fh - 1 && x + w < W - 10 ? "" : "none"}`;
    });
  }, []);
  useLayoutEffect(draw);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.observe(wrap.current!);
    const mo = new MutationObserver(() => { theme.current = null; setTimeout(() => { theme.current = null; draw(); }, 60); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme", "data-look"] });
    void document.fonts?.ready.then(draw);
    return () => { ro.disconnect(); mo.disconnect(); cancelAnimationFrame(raf.current); };
  }, [draw]);

  const show = useCallback((r: number, c: number) => {
    const { geo: G, sh: S } = live.current, s = sc.current!;
    const X = G.left(c), Y = G.top(r), fw = G.left(S.fc), fh = G.top(S.fr), W = s.clientWidth, H = s.clientHeight;
    if (c >= S.fc) { if (X - s.scrollLeft < fw) s.scrollLeft = X - fw; else if (X + G.w(c) - s.scrollLeft > W) s.scrollLeft = Math.min(X - fw, X + G.w(c) - W + 8); }
    if (r >= S.fr) { if (Y - s.scrollTop < fh) s.scrollTop = Y - fh; else if (Y + G.h(r) - s.scrollTop > H) s.scrollTop = Math.min(Y - fh, Y + G.h(r) - H + 8); }
  }, []);
  const rectOf = useCallback((r: number, c: number) => { const { geo: G, sh: S } = live.current, s = sc.current!, w = wrap.current!.getBoundingClientRect(); return new DOMRect(w.left + HEADW + G.left(c) - (c >= S.fc ? s.scrollLeft : 0), w.top + HEADH + G.top(r) - (r >= S.fr ? s.scrollTop : 0), G.w(c), G.h(r)); }, []);
  p.api.current = { focus: () => { if (fine() || live.current.edit) cap.current?.focus({ preventScroll: true }); else wrap.current?.focus({ preventScroll: true }); }, show, canvas: () => cv.current, page: () => Math.max(1, Math.floor((sc.current!.clientHeight - geo.top(sh.fr)) / (ROW * z)) - 1), theme: () => (theme.current ??= readTheme(wrap.current!)), at: rectOf };
  useEffect(() => { if (edit && !edit.bar) { const a = cap.current!; a.focus({ preventScroll: true }); if (a.selectionStart !== edit.caret || a.selectionEnd !== edit.caret) a.setSelectionRange(edit.caret, edit.caret); } }, [edit]);
  useEffect(() => { sc.current!.scrollTo({ left: 0, top: 0 }); show(live.current.sel.r, live.current.sel.c); }, [sh.id, show]);
  // Making room for the row or column just reached has to happen before the sheet can scroll there.
  useEffect(() => { if (!drag.current) show(clampR(Math.min(sel.r2, MAXR - 2)) === MAXR - 2 ? sel.r : sel.r2, sel.c2 >= MAXC - 1 ? sel.c : sel.c2); }, [sel, show]);

  const spot = (e: { clientX: number; clientY: number }) => {
    const w = wrap.current!.getBoundingClientRect(), s = sc.current!, x = e.clientX - w.left, y = e.clientY - w.top, G = geo, bx = x - HEADW, by = y - HEADH, fw = G.left(sh.fc), fh = G.top(sh.fr);
    const cx0 = bx < fw ? bx : bx + s.scrollLeft, cy0 = by < fh ? by : by + s.scrollTop, c = G.colAt(cx0), r = G.rowAt(cy0);
    const zone = x < HEADW && y < HEADH ? "corner" : y < HEADH ? "col" : x < HEADW ? "row" : "cell";
    let edge = -1;
    if (zone === "col") { if (G.left(c + 1) - cx0 < 6) edge = c; else if (cx0 - G.left(c) < 5 && c) edge = c - 1; }
    if (zone === "row") { if (G.top(r + 1) - cy0 < 5) edge = r; else if (cy0 - G.top(r) < 4 && r) edge = r - 1; }
    return { zone, r, c, edge, x, y, cx0, cy0, over: x > w.width || y > w.height || x < 0 || y < 0 };
  };
  const move = (e: PointerEvent | React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const q = spot(e), s = sc.current!, w = wrap.current!.getBoundingClientRect();
    if (d.k === "cs" || d.k === "rs") { const v = Math.max(8, (d.size! + ((d.k === "cs" ? e.clientX : e.clientY) - d.start!)) / z); sizing.current = { k: d.k === "cs" ? "col" : "row", i: d.i!, v: Math.round(v) }; p.resize(sizing.current.k, d.i!, sizing.current.v); return; }
    const far = 24, sx = e.clientX > w.right - far ? 1 : e.clientX < w.left + HEADW + geo.left(sh.fc) + 4 && s.scrollLeft ? -1 : 0, sy = e.clientY > w.bottom - far ? 1 : e.clientY < w.top + HEADH + geo.top(sh.fr) + 4 && s.scrollTop ? -1 : 0;
    if ((sx || sy) && d.k !== "fill" ? true : sx || sy) s.scrollBy(d.k === "row" ? 0 : sx * 24, d.k === "col" ? 0 : sy * 20);
    const r = clampR(q.r), c = clampC(q.c), f = d.from;
    if (d.k === "sel") p.setSel({ ...f, r2: r, c2: c });
    if (d.k === "point") p.point({ ...f, r2: r, c2: c }, true);
    if (d.k === "col") p.setSel({ r: 0, c: f.c, r2: MAXR - 1, c2: c });
    if (d.k === "row") p.setSel({ r: f.r, c: 0, r2: r, c2: MAXC - 1 });
    if (d.k === "fill") {
      const o = box, down = Math.max(r - o.r2, o.r1 - r, 0), side = Math.max(c - o.c2, o.c1 - c, 0);
      ghost.current = !down && !side ? null : down >= side ? { ...o, r1: Math.min(o.r1, r), r2: Math.max(o.r2, r) } : { ...o, c1: Math.min(o.c1, c), c2: Math.max(o.c2, c) };
      draw();
    }
  };
  const auto = useRef<{ t: ReturnType<typeof setInterval>; e: PointerEvent } | null>(null);
  const begin = (e: React.PointerEvent, d: Drag) => {
    drag.current = d;
    const id = e.pointerId, mv = (q: PointerEvent) => { if (q.pointerId !== id) return; if (auto.current) auto.current.e = q; moveRef.current(q); };
    auto.current = { e: e.nativeEvent, t: setInterval(() => { const q = auto.current!.e, w = wrap.current!.getBoundingClientRect(); if (q.clientX > w.right - 24 || q.clientX < w.left + HEADW || q.clientY > w.bottom - 24 || q.clientY < w.top + HEADH) moveRef.current(q); }, 40) };
    const up = (q: PointerEvent) => {
      if (q.pointerId !== id) return;
      removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      if (auto.current) clearInterval(auto.current.t);
      auto.current = null; drag.current = null;
      if (d.k === "fill" && ghost.current) { const g = ghost.current; ghost.current = null; p.fill(g); }
      if ((d.k === "cs" || d.k === "rs") && sizing.current) { p.resize(sizing.current.k, d.i!, null); sizing.current = null; }
      tick((n) => n + 1);
      p.api.current?.focus();
    };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  };
  const moveRef = useRef(move);
  moveRef.current = move;
  const onFilter = (q: ReturnType<typeof spot>) => { const f = sh.filter; if (q.zone !== "cell" || !f || q.r !== f.r1 || q.c < f.c1 || q.c > f.c2) return false; if (geo.left(q.c + 1) - q.cx0 > 22 * z) return false; p.filter(q.c, rectOf(q.r, q.c)); return true; };
  const down = (e: React.PointerEvent) => {
    if (e.pointerType === "touch" || (e.target as HTMLElement).closest("[data-over]")) return;
    const s = sc.current!, w = s.getBoundingClientRect();
    if (e.clientX > w.left + s.clientWidth || e.clientY > w.top + s.clientHeight) return;
    if (e.target === cap.current) return;
    const q = spot(e);
    if (e.button === 2) { if (q.zone === "cell" && !(q.r >= box.r1 && q.r <= box.r2 && q.c >= box.c1 && q.c <= box.c2)) p.setSel(one(q.r, q.c)); if (q.zone === "col" && !(q.c >= box.c1 && q.c <= box.c2 && box.r2 === MAXR - 1)) p.setSel({ r: 0, c: q.c, r2: MAXR - 1, c2: q.c }); if (q.zone === "row" && !(q.r >= box.r1 && q.r <= box.r2 && box.c2 === MAXC - 1)) p.setSel({ r: q.r, c: 0, r2: q.r, c2: MAXC - 1 }); return; }
    if (e.button) return;
    e.preventDefault();
    if (q.edge >= 0) { const col = q.zone === "col", i = q.edge; begin(e, { k: col ? "cs" : "rs", from: sel, i, start: col ? e.clientX : e.clientY, size: col ? geo.w(i) : geo.h(i) }); return; }
    const to: Sel = q.zone === "corner" ? { r: 0, c: 0, r2: MAXR - 1, c2: MAXC - 1 } : q.zone === "col" ? { r: 0, c: q.c, r2: MAXR - 1, c2: q.c } : q.zone === "row" ? { r: q.r, c: 0, r2: q.r, c2: MAXC - 1 } : one(q.r, q.c);
    if (p.point(to, false)) { if (q.zone === "cell") begin(e, { k: "point", from: to }); return; }
    if (onFilter(q)) { p.setSel(one(q.r, q.c)); return; }
    if (e.shiftKey && q.zone === "cell") { p.setSel({ ...sel, r2: q.r, c2: q.c }); begin(e, { k: "sel", from: sel }); return; }
    p.setSel(e.shiftKey && q.zone === "col" ? { ...to, c: sel.c } : e.shiftKey && q.zone === "row" ? { ...to, r: sel.r } : to);
    if (q.zone !== "corner") begin(e, { k: q.zone === "cell" ? "sel" : (q.zone as "col" | "row"), from: to });
    p.api.current?.focus();
  };
  const tap = useRef(0);
  const click = (e: React.MouseEvent) => {
    if ((e.nativeEvent as PointerEvent).pointerType !== "touch" || (e.target as HTMLElement).closest("[data-over]") || e.target === cap.current) return;
    const q = spot(e);
    if (p.point(q.zone === "cell" ? one(q.r, q.c) : sel, false)) return;
    if (onFilter(q)) return;
    if (q.zone === "cell") { const again = q.r === sel.r && q.c === sel.c && sel.r2 === sel.r && sel.c2 === sel.c && Date.now() - tap.current < 700; tap.current = Date.now(); p.setSel(one(q.r, q.c)); if (again) p.open(); }
    else p.setSel(q.zone === "col" ? { r: 0, c: q.c, r2: MAXR - 1, c2: q.c } : q.zone === "row" ? { r: q.r, c: 0, r2: q.r, c2: MAXC - 1 } : { r: 0, c: 0, r2: MAXR - 1, c2: MAXC - 1 });
  };
  const hover = (e: React.PointerEvent) => { if (drag.current || e.pointerType === "touch") return; const q = spot(e); wrap.current!.style.cursor = q.edge >= 0 ? (q.zone === "col" ? "col-resize" : "row-resize") : q.zone === "cell" ? "cell" : "var(--cur, default)"; };
  const dbl = (e: React.MouseEvent) => { if ((e.target as HTMLElement).closest("[data-over]")) return; const q = spot(e); if (q.edge >= 0) { if (q.zone === "col") p.resize("col", q.edge, -bestWidth(b, sh, q.edge, p.api.current!.theme())); else p.resize("row", q.edge, 0); return; } if (q.zone === "cell" && !edit) p.open(); };
  const scrolled = () => { draw(); const s = sc.current!; if (s.scrollTop + s.clientHeight > s.scrollHeight - 80 && rows < MAXR) setExt((x) => ({ ...x, rows: Math.min(MAXR, rows + 100) })); if (s.scrollLeft + s.clientWidth > s.scrollWidth - 60 && cols < MAXC) setExt((x) => ({ ...x, cols: Math.min(MAXC, cols + 10) })); };
  return (
    <div
      ref={wrap} tabIndex={-1} role="application" aria-label={p.label} data-grid translate="no" className="relative h-full min-h-0 w-full select-none overflow-hidden outline-none"
      onPointerDown={down} onPointerMove={hover} onClick={click} onDoubleClick={dbl} onFocus={(e) => { if (e.target === wrap.current && fine()) cap.current?.focus({ preventScroll: true }); }}
      onKeyDown={(e) => { if (e.target !== wrap.current) return; if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) cap.current?.focus({ preventScroll: true }); p.onKey(e); }}
      onContextMenu={(e) => { if ((e.target as HTMLElement).closest("[data-over]")) return; e.preventDefault(); const q = spot(e); if (!(q.r >= box.r1 && q.r <= box.r2 && q.c >= box.c1 && q.c <= box.c2) && q.zone === "cell") p.setSel(one(q.r, q.c)); p.menu(e.clientX, e.clientY); }}
    >
      <canvas ref={cv} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
      <div ref={sc} onScroll={scrolled} className="absolute overflow-auto overscroll-contain" style={{ left: HEADW, top: HEADH, right: 0, bottom: 0, touchAction: "pan-x pan-y" }}>
        <div className="relative" style={{ width: geo.W, height: geo.H }}>{p.children?.(geo)}</div>
      </div>
      <textarea
        ref={cap} aria-label={`${boxName(box)}`} spellCheck={false} autoCapitalize="off" autoComplete="off" autoCorrect="off" rows={1}
        value={edit && !edit.bar ? edit.text : ""}
        onChange={(e) => (edit ? p.setEdit({ ...edit, text: e.target.value, caret: e.target.selectionStart, point: undefined }) : p.type(e.target.value))}
        onSelect={(e) => { const a = e.currentTarget; if (edit && !edit.bar && a.selectionStart === a.selectionEnd && a.selectionStart !== edit.caret) p.setEdit({ ...edit, caret: a.selectionStart, point: undefined }); }}
        onKeyDown={p.onKey}
        className={cx("absolute z-10 resize-none overflow-hidden whitespace-pre-wrap break-words border-2 border-brand-500 bg-[var(--card)] px-1 py-px leading-[1.35] text-fg shadow-lg outline-none select-text", !(edit && !edit.bar) && "pointer-events-none border-0 p-0 shadow-none")}
      />
      {p.hint && <div ref={tip} data-over className="absolute z-20 w-72">{p.hint}</div>}
      <div ref={knob} data-over title="Drag to fill" className={cx("absolute z-[5] -translate-x-1/2 -translate-y-1/2 cursor-crosshair touch-none", fine() ? "size-2.5 rounded-[3px] border-2 border-[var(--card)] bg-brand-500" : "grid size-9 place-items-center")} onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); if (e.pointerType === "touch") begin(e, { k: "sel", from: { ...sel } }); else begin(e, { k: "fill", from: sel }); }}>{!fine() && <i className="size-4 rounded-full border-2 border-[var(--card)] bg-brand-500 shadow" />}</div>
      {p.drops && <button ref={dd} type="button" data-over aria-label="Choose from the list" onClick={() => p.pick(rectOf(sel.r, sel.c))} className="absolute z-[6] grid w-6 place-items-center rounded-r-md border border-[var(--line-strong)] bg-[var(--card)] text-muted"><ChevronDown className="size-4" /></button>}
    </div>
  );
}
