"use client";

// The side panels: find, sort, charts, summary tables, colour rules, drop-down lists and saving.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripHorizontal, Plus, Trash2, X } from "lucide-react";
import { Chips, saveBlob, useJob } from "@/components/editor";
import { chartPng, PlotView } from "@/components/plot";
import { Button, cx, Select } from "@/components/ui";
import { toast } from "@/lib/toast";
import { htmlToPdf, paper } from "@/lib/htmlpdf";
import { formatBytes } from "@/lib/helpers";
import type { Book, Chart, Rule, Sheet, Style } from "./book";
import { Field, field, Icon, Panel, Tick } from "./bits";
import { writeCsv } from "./csv";
import { applyFilter, buildPivot, filterList, findAll, hasHead, literal, PIVOT_FN, region, replaceIn, sortBox, textAt, type Hit, type Seek } from "./extras";
import { isDateFormat } from "./format";
import { real, type Sel } from "./ops";
import { PDF_ROWS, plotOf, sheetHtml } from "./output";
import { COL, type Geo } from "./paint";
import { colName, type Box, type Node } from "./parse";
import { boxName, boxOf, writeBook } from "./xlsx";

export type Ask = { b: Book; sh: Sheet; box: Box; sel: Sel; setSel: (s: Sel) => void; close: () => void; act: (f: () => void) => void };
const selOf = (q: Box): Sel => ({ r: q.r1, c: q.c1, r2: q.r2, c2: q.c2 });
/** The block to work on: what is chosen, or the whole table round one cell. */
export const target = (b: Book, sh: Sheet, q: Box) => (q.r1 === q.r2 && q.c1 === q.c2 ? region(b, sh, q.r1, q.c1) : real(b, sh, q));
function RangeField({ label, value, set, box }: { label: string; value: Box; set: (b: Box) => void; box: Box }) {
  const [t, setT] = useState(boxName(value)), bad = !boxOf(t.trim());
  useEffect(() => setT(boxName(value)), [value]);
  return <div className="text-[13px]"><span className="mb-1 block">{label}</span><div className="flex gap-1.5"><input aria-label={label} className={cx(field, bad && "!border-[var(--bad)]")} value={t} onChange={(e) => { setT(e.target.value); const q = boxOf(e.target.value.trim()); if (q) set(q); }} /><Button size="sm" variant="soft" className="!h-9 shrink-0" onClick={() => set(box)}>Use chosen cells</Button></div></div>;
}

/* ---------- find ---------- */
export function Find({ b, close, show, setHits, act }: Ask & { show: (h: Hit) => void; setHits: (h: Hit[], at: number) => void }) {
  const [o, setO] = useState<Seek>({ q: "", caseOn: false, whole: false, formulas: false, all: false }), [to, setTo] = useState(""), [at, setAt] = useState(0), q = useDeferredValue(o), first = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => findAll(b, q), [b, q, b.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const i = hits.length ? ((at % hits.length) + hits.length) % hits.length : 0;
  useEffect(() => { first.current?.focus(); return () => setHits([], 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setHits(hits, i), [hits, i]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (n: number) => { if (!hits.length) return; const k = (n + hits.length) % hits.length; setAt(k); show(hits[k]); };
  const swap = (l: Hit[]) => act(() => { const r = replaceIn(b, l, o, to); if (l.length > 1 || !r.done) toast(r.done ? `${r.done} replaced` : "Nothing was replaced", r.skipped ? { description: `${r.skipped} left alone, because they are answers of formulas` } : undefined); });
  return (
    <Panel title="Find and replace" onClose={close} foot={<><Button size="sm" variant="soft" disabled={!hits.length} onClick={() => { swap([hits[i]]); setTimeout(() => { const l = findAll(b, o); if (l.length) show(l[Math.min(i, l.length - 1)]); }); }}>Replace</Button><Button size="sm" variant="primary" disabled={!hits.length} onClick={() => swap(hits)}>Replace all</Button></>}>
      <Field label="Find"><input ref={first} className={field} value={o.q} onChange={(e) => { setO({ ...o, q: e.target.value }); setAt(0); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); go(e.shiftKey ? i - 1 : at === 0 && i === 0 ? 0 : i + 1); if (at === 0) setAt(hits.length > 1 && !e.shiftKey ? 0 : i); } }} /></Field>
      <div className="flex items-center gap-1 text-sm" role="status"><span className="flex-1 text-muted">{o.q ? (hits.length ? `${(i + 1).toLocaleString()} of ${hits.length.toLocaleString()}` : "Nothing found") : ""}</span><Icon icon={ArrowUp} label="Previous" disabled={!hits.length} onClick={() => go(i - 1)} /><Icon icon={ArrowDown} label="Next" disabled={!hits.length} onClick={() => go(i + 1)} /></div>
      <Field label="Replace with"><input className={field} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      <div className="space-y-2.5"><Tick on={o.caseOn} set={(caseOn) => setO({ ...o, caseOn })}>Match capital letters</Tick><Tick on={o.whole} set={(whole) => setO({ ...o, whole })}>Whole cell only</Tick><Tick on={o.formulas} set={(formulas) => setO({ ...o, formulas })}>Look inside formulas</Tick>{b.st.sheets.length > 1 && <Tick on={o.all} set={(all) => setO({ ...o, all })}>All sheets</Tick>}</div>
    </Panel>
  );
}

/* ---------- sort ---------- */
export function Sort({ b, sh, box, close, act, setSel }: Ask) {
  const [q] = useState(() => target(b, sh, box)), [head, setHead] = useState(() => hasHead(b, sh, q)), [keys, setKeys] = useState([{ c: box.c1 >= q.c1 && box.c1 <= q.c2 ? box.c1 : q.c1, desc: false }]);
  const name = (c: number) => (head ? textAt(b, sh, q.r1, c).t : "") || `Column ${colName(c)}`, cols = Array.from({ length: Math.min(200, q.c2 - q.c1 + 1) }, (_, i) => q.c1 + i);
  useEffect(() => setSel(selOf(q)), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Panel title="Sort" onClose={close} foot={<Button size="sm" variant="primary" onClick={() => act(() => { if (sortBox(b, sh.id, q, keys, head) === "merged") toast.error("Rows with joined cells can't be sorted. Split the joined cells first."); else close(); })}>Sort</Button>}>
      <p className="text-sm text-muted">Rows move together, so nothing gets mixed up.</p>
      {keys.map((k, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-line p-3">
          <div className="flex items-end gap-1"><div className="flex-1"><Field label={i ? "Then by" : "Sort by"}><Select face={field} value={String(k.c)} onChange={(v0) => setKeys(keys.map((x, j) => (j === i ? { ...x, c: +v0 } : x)))}>{cols.map((c) => <option key={c} value={c} translate="no">{name(c)}</option>)}</Select></Field></div>{i > 0 && <Icon icon={X} label="Remove" onClick={() => setKeys(keys.filter((_, j) => j !== i))} />}</div>
          <Chips value={k.desc ? "d" : "a"} onChange={(v) => setKeys(keys.map((x, j) => (j === i ? { ...x, desc: v === "d" } : x)))} options={[["a", "A to Z, small to big"], ["d", "Z to A, big to small"]]} />
        </div>
      ))}
      {keys.length < 4 && <Button size="sm" onClick={() => setKeys([...keys, { c: cols.find((c) => !keys.some((k) => k.c === c)) ?? cols[0], desc: false }])}><Plus className="size-4" /> Another column</Button>}
      <Tick on={head} set={setHead}>The first row is headings</Tick>
    </Panel>
  );
}

/* ---------- filter ---------- */
export function FilterBox({ b, sh, c, close, act }: { b: Book; sh: Sheet; c: number; close: () => void; act: (f: () => void) => void }) {
  const f = sh.filter!, cur = f.on[c], list = useMemo(() => filterList(b, sh, c), [b, sh, c]), [q, setQ] = useState(""), [keep, setKeep] = useState(() => new Set(cur?.op === "in" ? cur.keep : list.map((x) => x.t))), [op, setOp] = useState(cur && cur.op !== "in" ? cur.op! : ""), [a, setA] = useState(cur?.a ?? ""), [z, setZ] = useState(cur?.b ?? "");
  const seen = list.filter((x) => x.t.toLowerCase().includes(q.toLowerCase())), all = seen.length > 0 && seen.every((x) => keep.has(x.t));
  const save = (v: typeof cur | null) => { act(() => b.edit(() => { const s = b.own(sh.id), on = { ...s.filter!.on }; if (v) on[c] = v; else delete on[c]; s.filter = { ...s.filter!, on }; applyFilter(b, sh.id); })); close(); };
  const order = (desc: boolean) => { act(() => { const u = b.size(sh); if (sortBox(b, sh.id, { r1: f.r1, c1: f.c1, c2: f.c2, r2: Math.min(f.r2, u.rows - 1) }, [{ c, desc }], true) === "merged") toast.error("Rows with joined cells can't be sorted. Split the joined cells first."); }); close(); };
  return (
    <div className="space-y-3 p-2">
      <div className="grid grid-cols-2 gap-1.5"><Button size="sm" variant="soft" onClick={() => order(false)}><ArrowUp className="size-3.5" /> A to Z</Button><Button size="sm" variant="soft" onClick={() => order(true)}><ArrowDown className="size-3.5" /> Z to A</Button></div>
      <Field label="Show rows where"><Select face={field} value={String(op)} onChange={(v0) => setOp(v0)}><option value="">I tick them below</option>{[["=", "It is"], ["<>", "It is not"], [">", "It is more than"], [">=", "It is this or more"], ["<", "It is less than"], ["<=", "It is this or less"], ["between", "It is between"], ["has", "It has the words"], ["hasnt", "It doesn't have the words"], ["starts", "It starts with"], ["ends", "It ends with"]].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</Select></Field>
      {op ? <div className="flex gap-1.5"><input autoFocus aria-label="Value" className={field} value={a} onChange={(e) => setA(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save({ op, a, b: z })} />{op === "between" && <input aria-label="Second value" className={field} value={z} onChange={(e) => setZ(e.target.value)} />}</div> : (
        <>
          <input aria-label="Search the list" placeholder="Search the list" className={field} value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-lg border border-line p-2.5">
            <Tick on={all} set={(v) => setKeep((k) => { const n = new Set(k); seen.forEach((x) => (v ? n.add(x.t) : n.delete(x.t))); return n; })}><b className="font-semibold">All of them</b></Tick>
            {seen.slice(0, 500).map((x) => <Tick key={x.t} on={keep.has(x.t)} set={(v) => setKeep((k) => { const n = new Set(k); if (v) n.add(x.t); else n.delete(x.t); return n; })}><span className="flex min-w-0 flex-1 justify-between gap-2"><span className="truncate" translate="no">{x.t || "(empty)"}</span><span className="tabular text-muted">{x.n}</span></span></Tick>)}
            {seen.length > 500 && <p className="pt-1 text-[13px] text-muted">Showing the first 500. Search to see the rest.</p>}
          </div>
        </>
      )}
      <div className="flex gap-1.5"><Button size="sm" variant="primary" className="flex-1" onClick={() => save(op ? { op, a, b: z } : keep.size >= list.length && list.every((x) => keep.has(x.t)) ? null : { op: "in", keep: q ? seen.filter((x) => keep.has(x.t)).map((x) => x.t) : [...keep] })}>Show</Button><Button size="sm" variant="soft" disabled={!cur} onClick={() => save(null)}>Clear</Button></div>
    </div>
  );
}

/* ---------- charts ---------- */
const KINDS: [Chart["kind"], string][] = [["bar", "Columns"], ["hbar", "Bars"], ["line", "Line"], ["area", "Area"], ["scatter", "Dots"], ["donut", "Ring"]];
export function newChart(b: Book, sh: Sheet, box: Box): number {
  let q = target(b, sh, box);
  const kind = (c: number) => { for (let r = q.r1 + 1; r <= Math.min(q.r2, q.r1 + 30); r++) { const v = b.get(sh, r, c); if (v !== null) return typeof v === "number" ? (isDateFormat(b.style(sh, r, c).n) ? "date" : "num") : "text"; } return "none"; };
  if (box.r1 === box.r2 && box.c1 === box.c2) {
    // From one cell: the numbers nearest to it, with the column on their left as names.
    const nums = Array.from({ length: q.c2 - q.c1 + 1 }, (_, i) => q.c1 + i).filter((c) => kind(c) === "num"), near = nums.includes(box.c1) ? box.c1 : nums[0];
    if (near !== undefined) { let a = near, z = near; while (nums.includes(a - 1)) a--; while (nums.includes(z + 1) && z - a < 5) z++; q = { ...q, c1: a > q.c1 ? a - 1 : a, c2: z }; const last = b.formula(sh, q.r2, z); if (last && q.r2 - q.r1 > 2 && b.text(last, q.r2, z).startsWith("SUM(")) q = { ...q, r2: q.r2 - 1 }; }
  }
  const head = hasHead(b, sh, q) || (q.r2 > q.r1 && Array.from({ length: q.c2 - q.c1 }, (_, i) => b.get(sh, q.r1, q.c1 + 1 + i)).every((v) => typeof v === "string")), labels = q.c2 > q.c1 && kind(q.c1) !== "num", id = b.nextId();
  b.edit(() => { const s = b.own(sh.id); s.charts = [...s.charts, { id, kind: q.r2 - q.r1 > 40 ? "line" : "bar", data: q, head, labels, title: "", r: Math.max(0, q.r1 > 1000 ? q.r1 : q.r1), c: (box.r1 === box.r2 && box.c1 === box.c2 ? target(b, sh, box).c2 : q.c2) + 2, w: 460, h: 290 }]; });
  return id;
}
export function ChartPanel({ b, sh, box, id, close }: Ask & { id: number }) {
  const q = sh.charts.find((x) => x.id === id), set = (p: Partial<Chart>) => b.edit(() => { const s = b.own(sh.id); s.charts = s.charts.map((x) => (x.id === id ? { ...x, ...p } : x)); });
  if (!q) return null;
  return (
    <Panel title="Chart" onClose={close} foot={<Button size="sm" variant="danger" onClick={() => { b.edit(() => { const s = b.own(sh.id); s.charts = s.charts.filter((x) => x.id !== id); }); close(); }}><Trash2 className="size-4" /> Delete chart</Button>}>
      <div><div className="mb-1.5 text-[13px]">Kind</div><Chips value={q.kind} onChange={(kind) => set({ kind })} options={KINDS} /></div>
      <Field label="Title"><input className={field} value={q.title} onChange={(e) => set({ title: e.target.value })} /></Field>
      <RangeField label="Cells" value={q.data} set={(data) => set({ data })} box={box} />
      <Tick on={q.head} set={(head) => set({ head })}>The first row is headings</Tick>
      <Tick on={q.labels} set={(labels) => set({ labels })}>{q.kind === "scatter" ? "The first column goes along the bottom" : "The first column is names"}</Tick>
      <Tick on={!!q.byRow} set={(v) => set({ byRow: v || undefined })}>Each row is a line, not each column</Tick>
    </Panel>
  );
}
export function Charts({ b, sh, geo, picked, pick }: { b: Book; sh: Sheet; geo: Geo; picked: number | null; pick: (id: number) => void }) {
  return <>{sh.charts.map((q) => <ChartCard key={q.id} b={b} sh={sh} q={q} geo={geo} on={picked === q.id} pick={() => pick(q.id)} />)}</>;
}
function ChartCard({ b, sh, q, geo, on, pick }: { b: Book; sh: Sheet; q: Chart; geo: Geo; on: boolean; pick: () => void }) {
  const [d, setD] = useState<{ x: number; y: number; w: number; h: number } | null>(null), { p, cut } = useMemo(() => plotOf(b, sh, q), [b, sh, q, b.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = { x: geo.left(q.c), y: geo.top(q.r), w: q.w, h: q.h }, r = d ?? at;
  const drag = (size: boolean) => (e: React.PointerEvent) => {
    if (e.button) return;
    e.preventDefault(); e.stopPropagation(); pick();
    const x0 = e.clientX, y0 = e.clientY, id = e.pointerId; let last = at;
    const mv = (m: PointerEvent) => { if (m.pointerId !== id) return; const dx = m.clientX - x0, dy = m.clientY - y0; last = size ? { ...at, w: Math.max(260, at.w + dx), h: Math.max(180, at.h + dy) } : { ...at, x: Math.max(0, at.x + dx), y: Math.max(0, at.y + dy) }; setD(last); };
    const up = (m: PointerEvent) => { if (m.pointerId !== id) return; removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); if (last !== at) b.edit(() => { const s = b.own(sh.id); s.charts = s.charts.map((c) => (c.id === q.id ? { ...c, w: Math.round(last.w), h: Math.round(last.h), ...(!size && { c: geo.colAt(last.x + 8), r: geo.rowAt(last.y + 8) }) } : c)); }); setD(null); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  };
  return (
    <div data-over data-chart={q.id} onClick={pick} className={cx("absolute z-[4] flex flex-col overflow-hidden rounded-xl border bg-[var(--card)] shadow-md", on ? "border-brand-500" : "border-[var(--line-strong)]")} style={{ left: r.x, top: r.y, width: r.w, height: r.h }}>
      <div onPointerDown={drag(false)} className="flex cursor-move touch-none items-center gap-2 px-3 pb-1 pt-2"><b translate="no" className="min-w-0 flex-1 truncate text-sm font-semibold">{q.title}</b><GripHorizontal className="size-4 shrink-0 text-muted" /></div>
      <div className="min-h-0 flex-1 overflow-auto px-3 pb-2" translate="no">{p ? <PlotView p={p} height={Math.max(120, r.h - (p.series.length > 1 || p.kind === "donut" ? 84 : 50))} /> : <p className="grid h-full place-items-center text-center text-sm text-muted">These cells have no numbers to draw yet.</p>}</div>
      {cut > 0 && <p className="px-3 pb-1.5 text-[12px] text-muted">Showing {cut.toLocaleString()} of the rows</p>}
      <i onPointerDown={drag(true)} className="absolute bottom-0 right-0 size-6 cursor-nwse-resize touch-none"><svg viewBox="0 0 24 24" className="size-6 text-muted"><path d="M20 12v8h-8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></i>
    </div>
  );
}

/* ---------- summary tables ---------- */
export function PivotPanel({ b, sh, box, close, act }: Ask) {
  const old = sh.pivot, src = old ? b.byId(old.src) : sh, [at, setAt] = useState<Box>(() => old?.at ?? target(b, sh, box)), [rows, setRows] = useState<number[]>(old?.rows ?? []), [cols, setCols] = useState<number[]>(old?.cols ?? []), [vals, setVals] = useState(old?.vals ?? []);
  if (!src) return <Panel title="Summary table" onClose={close}><p>The sheet this summary came from is gone.</p></Panel>;
  const n = Math.min(100, at.c2 - at.c1 + 1), all = Array.from({ length: n }, (_, i) => i), name = (i: number) => textAt(b, src, at.r1, at.c1 + i).t || `Column ${colName(at.c1 + i)}`, numeric = (i: number) => { for (let r = at.r1 + 1; r <= Math.min(at.r2, at.r1 + 20); r++) { const v = b.get(src, r, at.c1 + i); if (v !== null) return typeof v === "number" && !isDateFormat(b.style(src, r, at.c1 + i).n); } return false; };
  const make = () => act(() => { b.edit(() => { const s = old ? b.own(sh.id) : b.addSheet(`Summary of ${src.name}`.slice(0, 31)); buildPivot(b, s, { src: src.id, at, rows, cols, vals: vals.length ? vals : [{ c: rows[0] ?? cols[0] ?? 0, f: "count" }] }); }); if (!old) close(); });
  const Pick = ({ label, l, set, max }: { label: string; l: number[]; set: (l: number[]) => void; max: number }) => <div><div className="mb-1.5 text-[13px]">{label}</div><div className="flex flex-wrap gap-1.5">{l.map((i) => <button key={i} type="button" aria-label={`Remove ${name(i)}`} onClick={() => set(l.filter((x) => x !== i))} className="flex items-center gap-1 rounded-lg bg-brand-500/22 px-2 py-1 text-sm"><span translate="no">{name(i)}</span><X className="size-3.5" /></button>)}{l.length < max && <Select face={field} label={label} className="w-44 max-w-full" value="" onChange={(v0) => set([...l, +v0])}><option value="">Add a column</option>{all.filter((i) => !l.includes(i)).map((i) => <option key={i} value={i} translate="no">{name(i)}</option>)}</Select>}</div></div>;
  return (
    <Panel title="Summary table" onClose={close} foot={<Button size="sm" variant="primary" disabled={!rows.length && !cols.length && !vals.length} onClick={make}>{old ? "Update" : "Make the table"}</Button>}>
      <p className="text-sm text-muted">Groups your rows and works out totals for each group.</p>
      {!old && <RangeField label="Table, with its headings" value={at} set={(q) => { setAt(real(b, sh, q)); setRows([]); setCols([]); setVals([]); }} box={box} />}
      <Pick label="A row for each" l={rows} set={setRows} max={4} />
      <Pick label="A column for each" l={cols} set={setCols} max={2} />
      <div><div className="mb-1.5 text-[13px]">Work out</div><div className="space-y-2">{vals.map((v, i) => <div key={i} className="flex items-center gap-1.5"><Select face={field} label="What to work out" className="min-w-0 flex-1" value={String(v.f)} onChange={(v0) => setVals(vals.map((x, j) => (j === i ? { ...x, f: v0 } : x)))}>{PIVOT_FN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select><Select face={field} label="Of which column" className="min-w-0 flex-1" value={String(v.c)} onChange={(v0) => setVals(vals.map((x, j) => (j === i ? { ...x, c: +v0 } : x)))}>{all.map((c) => <option key={c} value={c} translate="no">{name(c)}</option>)}</Select><Icon icon={X} label="Remove" onClick={() => setVals(vals.filter((_, j) => j !== i))} /></div>)}<Button size="sm" onClick={() => { const c = all.find((i) => numeric(i) && !rows.includes(i) && !cols.includes(i) && !vals.some((v) => v.c === i)) ?? all.find(numeric) ?? 0; setVals([...vals, { c, f: numeric(c) ? "sum" : "count" }]); }}><Plus className="size-4" /> Add a number</Button></div></div>
      {old && <p className="text-sm text-muted">If the table changes, press Update to work it out again.</p>}
    </Panel>
  );
}

/* ---------- colour rules ---------- */
const LOOKS: [string, Style][] = [["Green", { g: "#cdebd4", c: "#14532d" }], ["Yellow", { g: "#fdeeb8", c: "#6b4e00" }], ["Red", { g: "#fbd5d0", c: "#8f1d14" }], ["Blue", { g: "#d3e4fb", c: "#163f7a" }], ["Purple", { g: "#e6dafa", c: "#4c2a86" }], ["Bold", { b: 1 }]];
const TYPES: [string, string, 0 | 1 | 2][] = [["cell >", "More than", 1], ["cell >=", "This or more", 1], ["cell <", "Less than", 1], ["cell <=", "This or less", 1], ["cell between", "Between", 2], ["cell =", "Equal to", 1], ["cell <>", "Not equal to", 1], ["text has", "Has the words", 1], ["text hasnt", "Doesn't have the words", 1], ["top top", "Highest few", 1], ["top bottom", "Lowest few", 1], ["avg above", "Above average", 0], ["avg below", "Below average", 0], ["dup ", "Appears more than once", 0], ["blank ", "Empty", 0], ["formula ", "A formula is true", 1], ["scale ", "Colours from low to high", 0], ["bar ", "Bars inside the cells", 0]];
export function Rules({ b, sh, box, close, act }: Ask) {
  const [t, setT] = useState("cell >"), [a, setA] = useState(""), [z, setZ] = useState(""), [look, setLook] = useState(0), kind = TYPES.find((x) => x[0] === t)!, plain = !/^(scale|bar)/.test(t), at = real(b, sh, box);
  const word = (n?: Node): string => { if (!n) return ""; try { const s = b.text({ n }, at.r1, at.c1); return s; } catch { return ""; } };
  const say = (r: Rule) => { const n = TYPES.find((x) => x[0] === `${r.k} ${r.op ?? ""}`)?.[1] ?? TYPES.find((x) => x[0].startsWith(r.k))?.[1] ?? r.k; return [n, r.k === "text" || r.k === "top" ? r.a : [word(r.fa), word(r.fb)].filter(Boolean).join(" – ")] as const; };
  const add = () => act(() => {
    const [k, op] = t.split(" ") as [Rule["k"], string], r: Rule = { id: b.nextId(), at: [at], k, ...(op && { op }), ...(plain && { style: LOOKS[look][1] }) };
    if (kind[2] && !a.trim()) throw new Error("Write a value for the rule first.");
    if (k === "cell") { r.fa = literal(a, at.r1, at.c1, b); if (kind[2] === 2) { if (!z.trim()) throw new Error("Write both values."); r.fb = literal(z, at.r1, at.c1, b); } }
    if (k === "text") r.a = a;
    if (k === "top") { if (!(+a > 0)) throw new Error("Write how many, such as 3."); r.a = String(Math.round(+a)); }
    if (k === "formula") r.fa = b.read(a.trim().replace(/^=/, ""), at.r1, at.c1).n;
    if (k === "scale") r.colors = ["#f8b4ab", "#fdf0b0", "#a7dcb5"];
    if (k === "bar") r.colors = ["#4a8fd6"];
    b.edit(() => { const s = b.own(sh.id); s.rules = [r, ...s.rules]; });
    setA(""); setZ("");
  });
  return (
    <Panel title="Colour rules" onClose={close}>
      <p className="text-sm text-muted">Cells <b translate="no" className="text-fg">{boxName(box)}</b> change colour by themselves when a rule fits.</p>
      <Field label="When it is"><Select face={field} value={String(t)} onChange={(v0) => setT(v0)}>{TYPES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Select></Field>
      {kind[2] > 0 && <div className="flex gap-1.5"><input aria-label="Value" placeholder={t === "formula " ? "=B2>C2" : t.startsWith("top") ? "3" : ""} className={field} value={a} onChange={(e) => setA(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />{kind[2] === 2 && <input aria-label="Second value" className={field} value={z} onChange={(e) => setZ(e.target.value)} />}</div>}
      {plain && <div className="flex flex-wrap gap-1.5">{LOOKS.map(([n, s], i) => <button key={n} type="button" aria-pressed={look === i} onClick={() => setLook(i)} className={cx("rounded-lg border border-line px-2.5 py-1.5 text-[13px]", look === i && "ring-2 ring-brand-500", s.b && "font-semibold")} style={{ background: s.g, color: s.c }}>{n}</button>)}</div>}
      <Button size="sm" variant="primary" onClick={add}><Plus className="size-4" /> Add rule</Button>
      {sh.rules.length > 0 && <div><div className="mb-1.5 text-[13px]">Rules on this sheet</div><ul className="space-y-1.5">{sh.rules.map((r) => { const [n, v] = say(r); return <li key={r.id} className="flex items-center gap-2 rounded-xl border border-line py-1 pl-2.5 pr-1 text-sm"><i className="size-5 shrink-0 rounded-md border border-line" style={{ background: r.colors ? (r.colors.length > 1 ? `linear-gradient(90deg,${r.colors.join(",")})` : r.colors[0]) : r.style?.g ?? r.style?.c }} /><span className="min-w-0 flex-1"><span className="block">{n} {v && <b translate="no">{v}</b>}</span><span translate="no" className="block truncate text-[12px] text-muted">{r.at.map(boxName).join(", ")}</span></span><Icon icon={Trash2} label="Delete rule" onClick={() => b.edit(() => { const s = b.own(sh.id); s.rules = s.rules.filter((x) => x !== r && x.id !== r.id); })} /></li>; })}</ul></div>}
    </Panel>
  );
}

/* ---------- drop-down lists ---------- */
export type Drop = { list: string[]; strict: boolean };
export function dropAt(b: Book, sh: Sheet, r: number, c: number): Drop | null {
  for (const e of sh.extra) if (e.k === "rule" && r >= e.at.r1 && r <= e.at.r2 && c >= e.at.c1 && c <= e.at.c2) {
    try {
      const d = JSON.parse(e.d) as Record<string, string>;
      if (d.type !== "list" || !e.n?.[0]) continue;
      const n = e.n[0], l = n.t === "s" ? n.v.split(",").map((x) => x.trim()) : b.list(n, sh.id, r, c).filter((v) => v !== null && typeof v !== "object").map(String);
      return { list: [...new Set(l)].filter(Boolean).slice(0, 1000), strict: d.showErrorMessage === "1" && (d.errorStyle ?? "stop") === "stop" };
    } catch {}
  }
  return null;
}
export function ListPanel({ b, sh, box, close, act }: Ask) {
  const cur = dropAt(b, sh, box.r1, box.c1), [t, setT] = useState(cur?.list.join("\n") ?? ""), [strict, setStrict] = useState(cur?.strict ?? true);
  const save = (on: boolean) => act(() => {
    const l = t.split(/\n|,/).map((x) => x.trim()).filter(Boolean), m = /^=/.test(t.trim()) ? b.read(t.trim().slice(1), box.r1, box.c1).n : null;
    if (on && !l.length) throw new Error("Write at least one choice.");
    b.edit(() => { const s = b.own(sh.id), same = (q: Box) => q.r1 >= box.r1 && q.r2 <= box.r2 && q.c1 >= box.c1 && q.c2 <= box.c2; s.extra = s.extra.filter((e) => e.k !== "rule" || !(same(e.at) || (box.r1 >= e.at.r1 && box.r1 <= e.at.r2 && box.c1 >= e.at.c1 && box.c1 <= e.at.c2))); if (on) s.extra = [{ k: "rule", at: box, d: JSON.stringify({ type: "list", allowBlank: "1", ...(strict && { showErrorMessage: "1" }) }), n: [m ?? { t: "s", v: l.join(",") }] }, ...s.extra]; });
    close();
  });
  return (
    <Panel title="Drop-down list" onClose={close} foot={<><Button size="sm" variant="primary" onClick={() => save(true)}>Add the list</Button>{cur && <Button size="sm" variant="soft" onClick={() => save(false)}>Remove</Button>}</>}>
      <p className="text-sm text-muted">Cells <b translate="no" className="text-fg">{boxName(box)}</b> will offer these choices.</p>
      <Field label="One choice on each line, or cells such as =F2:F9"><textarea rows={7} className={cx(field, "!h-auto py-2")} value={t} onChange={(e) => setT(e.target.value)} /></Field>
      <Tick on={strict} set={setStrict}>Don't allow anything else</Tick>
    </Panel>
  );
}

/* ---------- saving ---------- */
export function SavePanel({ b, sh, box, name, lost, close, act }: Ask & { name: string; lost: string[] }) {
  const job = useJob(), file = name.replace(/[\\/:*?"<>|]/g, " ").trim() || "sheet", [d, setD] = useState(","), [safe, setSafe] = useState(true), [what, setWhat] = useState("sheet"), [dir, setDir] = useState("auto"), [grid, setGrid] = useState(sh.grid !== false), many = b.st.sheets.filter((s) => !s.hid);
  const go = (f: (c: Parameters<Parameters<typeof job.run>[0]>[0]) => Promise<void>) => act(() => void job.run(async (c) => { c.progress(0, "Saving"); await new Promise((r) => setTimeout(r, 30)); await f(c); }));
  const xlsx = () => go(async () => { const blob = new Blob([writeBook(b) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }); saveBlob(blob, `${file}.xlsx`); toast.success(`Excel file saved, ${formatBytes(blob.size)}`); });
  const csv = () => go(async () => { const r = writeCsv(b, sh, { delim: d, safe }); saveBlob(new Blob([r.text], { type: "text/csv" }), `${many.length > 1 ? `${file} - ${sh.name.replace(/[\\/:*?"<>|]/g, " ")}` : file}.csv`); toast.success("CSV saved", r.guarded ? { description: `${r.guarded} cells that look like formulas got an apostrophe in front, so another program won't run them` } : undefined); });
  const pdf = () => go(async (ctx) => {
    let body = "", css = "", cut = false, land = dir === "land"; const list = what === "all" ? many : [sh], M = 40;
    const jobs = list.map((s) => { const u = b.size(s, true), v = b.size(s); return { s, q: what === "sel" ? real(b, s, box) : { r1: 0, c1: 0, r2: Math.max(0, v.rows - 1), c2: Math.max(0, Math.min(v.cols, u.cols) - 1) } }; }).filter((x) => b.size(x.s).rows);
    if (!jobs.length) throw new Error("This sheet is empty.");
    if (dir === "auto") land = jobs.some(({ s, q }) => { let w = 0; for (let c = q.c1; c <= q.c2; c++) if (!s.hideC[c]) w += s.w[c] ?? COL; return w > paper("a4").w - M * 2 + 60; });
    const W = paper("a4", land).w - M * 2;
    let left = PDF_ROWS;
    jobs.forEach(({ s, q }, i) => { if (left <= 0) { cut = true; return; } if (q.r2 - q.r1 + 1 > left) { cut = true; q = { ...q, r2: q.r1 + left - 1 }; } left -= q.r2 - q.r1 + 1; const h = sheetHtml(b, s, q, { grid, head: true }, W); css += h.css.replace(/table\.s/g, `table.s${i}`); body += `${i ? '<div style="break-before:page;page-break-before:always"></div>' : ""}${jobs.length > 1 ? `<h2 style="border:0;font-size:16px;margin:0 0 8px">${s.name.replace(/[&<]/g, " ")}</h2>` : ""}${h.html.replace('class="s"', `class="s${i}"`)}`; });
    if (what !== "sel") for (const q of sh.charts) {
      const svg = document.querySelector<SVGSVGElement>(`[data-chart="${q.id}"] svg[role="img"]`);
      if (!svg || !list.includes(sh)) continue;
      const png = await chartPng(svg, q.title), url = await new Promise<string>((ok) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.readAsDataURL(png); });
      body += `<p style="margin:16px 0 0"><img src="${url}" width="${Math.round(Math.min(W, q.w))}" alt=""></p>`;
    }
    ctx.progress(0.3, "Making the PDF");
    await new Promise((r) => setTimeout(r, 30));
    const blob = await htmlToPdf(body, { land, margin: M, css, title: name, numbers: true });
    if (ctx.signal.aborted) return;
    saveBlob(blob, `${file}.pdf`);
    toast.success(`PDF saved, ${formatBytes(blob.size)}`, cut ? { description: `Only the first ${PDF_ROWS.toLocaleString()} rows are in it. Choose fewer rows for the rest.` } : undefined);
  });
  return (
    <Panel title="Save as" onClose={close}>
      <section className="space-y-2">
        <Button variant="primary" className="w-full" disabled={!!job.busy} onClick={xlsx}>Excel file (.xlsx)</Button>
        <p className="text-[13px] text-muted">All sheets, formulas, colours and charts. Summary tables are saved as plain numbers.</p>
        {lost.length > 0 && <div role="note" className="rounded-xl bg-[var(--warn)]/12 p-3 text-[13px]"><b className="font-semibold">These were in the file you opened and won't be in the new one:</b><ul className="mt-1 list-disc pl-5">{lost.map((x) => <li key={x}>{x}</li>)}</ul><p className="mt-1">Your own file is not changed.</p></div>}
      </section>
      <hr className="border-line" />
      <section className="space-y-3">
        <Button variant="soft" className="w-full" disabled={!!job.busy} onClick={csv}>Plain table (.csv)</Button>
        <p className="text-[13px] text-muted">{many.length > 1 ? "Only the sheet you are on, with values and no colours or formulas." : "Values only, with no colours or formulas."}</p>
        <Chips value={d} onChange={setD} options={[[",", "Commas"], [";", "Semicolons"], ["\t", "Tabs"]]} />
        <Tick on={safe} set={setSafe}>Stop text from running as a formula in other programs</Tick>
      </section>
      <hr className="border-line" />
      <section className="space-y-3">
        <Button variant="soft" className="w-full" disabled={!!job.busy} onClick={pdf}>PDF</Button>
        <Chips value={what} onChange={setWhat} options={[["sheet", "This sheet"], ["sel", "Chosen cells"], ...(many.length > 1 ? [["all", "All sheets"] as const] : [])]} />
        <Chips value={dir} onChange={setDir} options={[["auto", "Best fit"], ["port", "Upright"], ["land", "Sideways"]]} />
        <Tick on={grid} set={setGrid}>Lines between cells</Tick>
        {sh.charts.length > 0 && <p className="text-[13px] text-muted">Charts on this sheet go under the table.</p>}
      </section>
      {job.busy && <p role="status" className="text-sm">{job.busy}</p>}
    </Panel>
  );
}
