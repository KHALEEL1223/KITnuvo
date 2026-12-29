"use client";

import { ArrowDownAZ, ArrowUpAZ, Download, FileUp, Filter, Plus, Redo2, Replace, Rows3, Search, Table2, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips, FileButton, OpenDrop, saveBlob } from "@/components/editor";
import { chartPng, PlotView, type Plot, type PlotKind } from "@/components/plot";
import { typing, useHistory } from "@/components/stage";
import { Button, Input, Label, Select, cx } from "@/components/ui";
import { baseName, readText } from "@/lib/helpers";
import { CLEAN, count, csvOf, fromRows, num, profile, readTable, short, toJson, toMarkdown, toSql, type Col, type Table } from "@/lib/table";
import { readXlsx, writeXlsx } from "@/tools/gen/data";

const SAMPLE = `Month,City,Orders,Revenue,Rating,Paid
Jan,Chennai,124,"₹1,86,000",4.6,Yes
Jan,Madurai,58,74200,4.3,Yes
Feb,Chennai,139,203400,4.7,Yes
Feb,Madurai,61,79800,,Yes
Mar,Chennai,171,251900,4.8,Yes
Mar,Madurai,74,98100,4.4,No
Apr,Chennai,166,240700,4.5,Yes
Apr,Madurai,70,91000,4.2,Yes
Apr,Madurai,70,91000,4.2,Yes
May,Chennai,198,301500,4.8,Yes
May, Madurai ,92,121600,4.5,Yes
Jun,Chennai,214,329000,4.9,Yes
Jun,Madurai,97,130400,4.6,No`;

export async function openTable(f: File): Promise<Table> {
  if (/\.xlsx$/i.test(f.name)) {
    const s = (await readXlsx(f)).find((x) => x.rows.length);
    if (!s) throw new Error("This workbook is empty.");
    return fromRows(s.rows);
  }
  if (/\.xls$/i.test(f.name)) throw new Error("Old .xls files can't be read. Save it as .xlsx or CSV first.");
  return readTable(await readText(f));
}
export const TABLE_ACCEPT = ".csv,.tsv,.txt,.json,.xlsx,text/csv,application/json";

const AGG = [["sum", "Total"], ["mean", "Average"], ["count", "Count"], ["min", "Lowest"], ["max", "Highest"], ["none", "Every row"]] as const;
type Agg = (typeof AGG)[number][0];
const agg = (v: number[], a: Agg) => (!v.length ? NaN : a === "sum" ? v.reduce((x, y) => x + y, 0) : a === "mean" ? v.reduce((x, y) => x + y, 0) / v.length : a === "min" ? Math.min(...v) : Math.max(...v));

/** Rows and columns into a chart. Picks sensible defaults, all changeable. */
export function ChartMaker({ t, name }: { t: Table; name: string }) {
  const cols = useMemo(() => t.head.map((_, i) => profile(t, i)), [t]);
  const nums = cols.flatMap((c, i) => (c.type === "number" ? [i] : []));
  const [kind, setKind] = useState<PlotKind>("bar");
  const [x, setX] = useState(() => Math.max(0, cols.findIndex((c) => c.type !== "number" && c.unique > 1)));
  const [ys, setYs] = useState<number[]>(() => nums.slice(0, 1));
  const [split, setSplit] = useState(-1);
  const [a, setA] = useState<Agg>(nums.length ? "sum" : "count");
  const [title, setTitle] = useState("");
  const svg = useRef<SVGSVGElement>(null);
  const X = Math.min(x, t.head.length - 1), Y = ys.filter((y) => y < t.head.length);
  const plot = useMemo<Plot | string>(() => {
    if (kind === "scatter") {
      const sx = cols[X]?.type === "number" ? X : nums[0], sy = Y.find((y) => y !== sx) ?? nums.find((n) => n !== sx);
      if (sx === undefined || sy === undefined) return "A dot chart needs two number columns.";
      const pts = t.rows.map((r) => [num(r[sx]), num(r[sy])]).filter((p) => p.every(Number.isFinite)).slice(0, 3000);
      return { kind, labels: pts.map(String), x: pts.map((p) => p[0]), xName: t.head[sx], series: [{ name: t.head[sy], values: pts.map((p) => p[1]) }] };
    }
    if (a !== "count" && !Y.length) return "Pick at least one number column.";
    if (a === "none") {
      const rows = t.rows.slice(0, 2000);
      if (kind === "donut" || kind === "hbar") {
        const top = rows.map((r) => [r[X], num(r[Y[0]])] as const).filter((r) => Number.isFinite(r[1])).slice(0, kind === "donut" ? 6 : 30);
        return { kind, labels: top.map((r) => r[0]), series: [{ name: t.head[Y[0]], values: top.map((r) => r[1]) }] };
      }
      return { kind, labels: rows.map((r) => r[X]), series: Y.slice(0, 6).map((y) => ({ name: t.head[y], values: rows.map((r) => num(r[y])) })) };
    }
    const keys = [...new Set(t.rows.map((r) => r[X].trim() || "(empty)"))];
    const val = (rows: string[][], y: number) => (a === "count" ? rows.length : agg(rows.map((r) => num(r[y])).filter(Number.isFinite), a));
    const by = (k: string, extra?: (r: string[]) => boolean) => t.rows.filter((r) => (r[X].trim() || "(empty)") === k && (!extra || extra(r)));
    let series: Plot["series"];
    if (split >= 0 && split < t.head.length && split !== X && kind !== "donut" && kind !== "hbar") {
      const top = profile(t, split).top.map((z) => z[0]);
      const groups = top.slice(0, top.length > 6 ? 5 : 6);
      series = groups.map((g) => ({ name: g, values: keys.map((k) => val(by(k, (r) => r[split].trim() === g), Y[0])) }));
      if (top.length > 6) series.push({ name: "Other", values: keys.map((k) => val(by(k, (r) => !groups.includes(r[split].trim())), Y[0])) });
    } else series = a === "count" ? [{ name: "Rows", values: keys.map((k) => by(k).length) }] : Y.slice(0, 6).map((y) => ({ name: t.head[y], values: keys.map((k) => val(by(k), y)) }));
    let labels = keys;
    if (kind === "donut" || kind === "hbar") {
      const s = labels.map((l, i) => [l, series[0].values[i]] as const).filter((v) => Number.isFinite(v[1])).sort((p, q) => q[1] - p[1]);
      const max = kind === "donut" ? 6 : 20;
      const top = s.length > max && a !== "mean" ? [...s.slice(0, max - 1), ["Other", s.slice(max - 1).reduce((z, v) => z + v[1], 0)] as const] : s.slice(0, max);
      labels = top.map((v) => v[0]);
      series = [{ name: series[0].name, values: top.map((v) => v[1]) }];
    }
    return { kind, labels, series };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, kind, X, ys, a, split, cols]);
  const shown = kind === "scatter" && typeof plot !== "string" ? t.head.indexOf(plot.series[0].name) : -1;
  const auto = kind === "scatter" ? (typeof plot === "string" ? "" : `${plot.series[0].name} against ${plot.xName!.toLowerCase()}`) : `${a === "none" ? "" : AGG.find((g) => g[0] === a)![1] + " "}${a === "count" ? "of rows" : Y.map((y) => t.head[y]).join(", ").toLowerCase()} by ${t.head[X]?.toLowerCase()}`;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div className="space-y-4">
        <div>
          <Label>Chart</Label>
          <Chips value={kind} onChange={setKind} options={[["bar", "Columns"], ["hbar", "Bars"], ["line", "Line"], ["area", "Area"], ["scatter", "Dots"], ["donut", "Ring"]]} />
        </div>
        <label className="block">
          <Label>{kind === "scatter" ? "Along the bottom" : "Group by"}</Label>
          <Select value={String(X)} onChange={(v) => setX(+v)}>
            {t.head.map((h, i) => (kind !== "scatter" || cols[i].type === "number") && <option key={i} value={i}>{h}</option>)}
          </Select>
        </label>
        {a !== "count" || kind === "scatter" ? (
          <div>
            <Label>Values</Label>
            <div className="flex flex-wrap gap-1.5">
              {nums.map((i) => (
                <button key={i} aria-pressed={shown >= 0 ? shown === i : Y.includes(i)} onClick={() => setYs(kind === "scatter" || kind === "donut" || kind === "hbar" || split >= 0 ? [i] : Y.includes(i) ? Y.filter((y) => y !== i) : [...Y, i].slice(-6))} className={cx("rounded-lg border px-2.5 py-1.5 text-[13px] font-medium", (shown >= 0 ? shown === i : Y.includes(i)) ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-surface")}>
                  {t.head[i]}
                </button>
              ))}
              {!nums.length && <span className="text-sm text-muted">No number columns found.</span>}
            </div>
          </div>
        ) : null}
        {kind !== "scatter" && (
          <label className="block">
            <Label>Show</Label>
            <Select value={a} onChange={(v) => setA(v as Agg)}>
              {AGG.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </Select>
          </label>
        )}
        {(kind === "bar" || kind === "line" || kind === "area") && a !== "none" && (
          <label className="block">
            <Label>Split into colours by</Label>
            <Select value={String(split)} onChange={(v) => (setSplit(+v), +v >= 0 && setYs(Y.slice(0, 1)))}>
              <option value={-1}>Nothing</option>
              {t.head.map((h, i) => i !== X && cols[i].type !== "number" && <option key={i} value={i}>{h}</option>)}
            </Select>
          </label>
        )}
        <label className="block">
          <Label>Title</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={auto} />
        </label>
        <Button variant="soft" className="w-full" disabled={typeof plot === "string"} onClick={async () => { saveBlob(await chartPng(svg.current!, title || auto), `${name}-chart.png`); toast.success("Chart saved"); }}>
          <Download className="size-4" /> Save as picture
        </Button>
      </div>
      <div className="glass min-w-0 rounded-3xl p-5">
        {typeof plot === "string" ? <p className="grid min-h-60 place-items-center text-muted">{plot}</p> : <><h3 className="mb-3 font-display text-lg font-semibold first-letter:uppercase">{title || auto}</h3><PlotView p={plot} svgRef={svg} /></>}
      </div>
    </div>
  );
}

const TYPE_HUE: Record<Col["type"], string> = { number: "var(--s4)", text: "var(--s1)", date: "var(--s2)", "yes/no": "var(--s3)", empty: "var(--muted)" };

export function ColumnCards({ t }: { t: Table }) {
  const cols = useMemo(() => t.head.map((_, i) => profile(t, i)), [t]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {cols.map((c, i) => {
        const bins = c.type === "number" && c.nums.length > 1 && c.max! > c.min! ? c.nums.reduce((b, x) => (b[Math.min(13, Math.floor(((x - c.min!) / (c.max! - c.min!)) * 14))]++, b), Array(14).fill(0) as number[]) : null;
        const top = Math.max(1, ...(bins ?? []));
        return (
          <div key={i} className="glass rounded-2xl p-4">
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm" style={{ background: TYPE_HUE[c.type] }} />
              <span className="truncate font-semibold" translate="no">{c.name}</span>
              <span className="ml-auto text-xs text-muted">{c.type}</span>
            </div>
            {bins ? (
              <>
                <div className="mt-3 flex h-14 items-end gap-0.5" aria-hidden>
                  {bins.map((b, k) => <span key={k} className="flex-1 rounded-t-[3px]" style={{ height: `${Math.max(b ? 6 : 0, (b / top) * 100)}%`, background: "var(--s4)" }} />)}
                </div>
                <div className="tabular mt-1 flex justify-between text-xs text-muted"><span>{short(c.min)}</span><span>{short(c.max)}</span></div>
                <dl className="tabular mt-2 grid grid-cols-3 gap-2 text-sm">
                  {([["Average", c.mean], ["Middle", c.median], ["Total", c.sum]] as const).map(([l, v]) => <div key={l}><dt className="text-xs text-muted">{l}</dt><dd className="font-semibold">{short(v)}</dd></div>)}
                </dl>
              </>
            ) : (
              <div className="mt-3 space-y-1.5">
                {c.top.slice(0, 4).map(([v, n]) => (
                  <div key={v} className="relative overflow-hidden rounded-md bg-surface px-2 py-1 text-[13px]">
                    <span className="absolute inset-y-0 left-0 opacity-20" style={{ width: `${(n / c.filled) * 100}%`, background: TYPE_HUE[c.type] }} />
                    <span className="relative flex justify-between gap-2"><span className="truncate">{v}</span><span className="tabular text-muted">{n}</span></span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-x-3 text-xs text-muted">
              <span>{count(c.unique, "different value")}</span>
              {c.missing > 0 && <span className="font-medium text-[var(--warn)]">{c.missing} missing</span>}
              {c.bad > 0 && <span className="font-medium text-[var(--bad)]">{c.bad} don&apos;t fit</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const ROW = 36;
export function CsvStudio() {
  const hist = useHistory<Table | null>(null);
  const [name, setName] = useState("table");
  const [tab, setTab] = useState<"table" | "columns" | "chart">("table");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ c: number; d: 1 | -1 } | null>(null);
  const [filt, setFilt] = useState<Record<number, string>>({});
  const [showF, setShowF] = useState(false);
  const [cell, setCell] = useState<[number, number] | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [find, setFind] = useState<{ a: string; b: string } | null>(null);
  const [top, setTop] = useState(0);
  const [paste, setPaste] = useState("");
  const grid = useRef<HTMLDivElement>(null);
  const t = hist.now;

  const start = (x: Table, n = "table") => {
    hist.reset(x);
    setName(n);
    setSort(null);
    setFilt({});
    setCell(null);
  };
  const open = async (fs: File[]) => {
    try {
      start(await openTable(fs[0]), baseName(fs[0].name));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  // The view is a list of row numbers, so sorting and filtering never change the data itself.
  const view = useMemo(() => {
    if (!t) return [];
    const k = q.trim().toLowerCase();
    let v = t.rows.map((_, i) => i);
    if (k) v = v.filter((i) => t.rows[i].some((c) => c.toLowerCase().includes(k)));
    for (const [c, f] of Object.entries(filt)) {
      const s = f.trim(), m = /^(>=|<=|>|<|=|!)\s*(.*)$/.exec(s), C = +c;
      if (!s) continue;
      v = v.filter((i) => {
        const x = t.rows[i][C] ?? "";
        if (!m) return x.toLowerCase().includes(s.toLowerCase());
        const [, op, y] = m, a = num(x), b = num(y);
        if (op === "!") return !x.toLowerCase().includes(y.toLowerCase());
        if (op === "=") return x.trim().toLowerCase() === y.trim().toLowerCase();
        return op === ">" ? a > b : op === "<" ? a < b : op === ">=" ? a >= b : a <= b;
      });
    }
    if (sort) {
      const n = profile(t, sort.c).type === "number";
      v = [...v].sort((a, b) => {
        const x = t.rows[a][sort.c] ?? "", y = t.rows[b][sort.c] ?? "";
        if (!x.trim() || !y.trim()) return x.trim() ? -1 : y.trim() ? 1 : 0;
        return (n ? num(x) - num(y) : x.localeCompare(y, undefined, { numeric: true })) * sort.d;
      });
    }
    return v;
  }, [t, q, filt, sort]);
  const types = useMemo(() => t?.head.map((_, i) => profile(t, i)) ?? [], [t]);

  const commit = useCallback(() => {
    if (edit === null || !cell) return;
    const [r, c] = cell;
    hist.set((x) => x && { ...x, rows: x.rows.map((row, i) => (i === r ? row.map((v, k) => (k === c ? edit : v)) : row)) });
    setEdit(null);
  }, [edit, cell, hist]);

  const step = (dr: number, dc: number) => {
    if (!cell || !t) return;
    const at = view.indexOf(cell[0]), r = view[Math.max(0, Math.min(view.length - 1, at + dr))], c = Math.max(0, Math.min(t.head.length - 1, cell[1] + dc));
    setCell([r, c]);
    const y = view.indexOf(r) * ROW, g = grid.current;
    if (g && (y < g.scrollTop || y > g.scrollTop + g.clientHeight - ROW * 3)) g.scrollTop = y - g.clientHeight / 2;
  };
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (typing(e) || !t || tab !== "table") return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") return e.preventDefault(), e.shiftKey ? hist.redo() : hist.undo();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") return e.preventDefault(), hist.redo();
    if (!cell) return;
    const go: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Tab: [0, e.shiftKey ? -1 : 1] };
    if (go[e.key]) (e.preventDefault(), step(...go[e.key]));
    else if (e.key === "Enter" || e.key === "F2") (e.preventDefault(), setEdit(t.rows[cell[0]][cell[1]] ?? ""));
    else if (e.key === "Delete" || e.key === "Backspace") (e.preventDefault(), hist.set((x) => x && { ...x, rows: x.rows.map((row, i) => (i === cell[0] ? row.map((v, k) => (k === cell[1] ? "" : v)) : row)) }));
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) (e.preventDefault(), e.stopImmediatePropagation(), setEdit(e.key));
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e);
    addEventListener("keydown", k, true);
    return () => removeEventListener("keydown", k, true);
  }, []);

  if (!t)
    return (
      <div className="space-y-4">
        <OpenDrop accept={TABLE_ACCEPT} title="Open a table" hint="CSV, Excel, TSV or JSON. Edit it like a spreadsheet, clean it, chart it and save it in any format." icon={Table2} onFiles={open}>
          <Button variant="soft" size="lg" onClick={() => start(readTable(SAMPLE), "sales")}>Try a sample</Button>
          <Button size="lg" onClick={() => start({ head: ["Column 1", "Column 2", "Column 3"], rows: Array.from({ length: 5 }, () => ["", "", ""]) })}>Start empty</Button>
        </OpenDrop>
        <div className="glass rounded-3xl p-4">
          <textarea aria-label="Paste a table" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Or paste rows here, straight from Excel or Google Sheets" className="h-28 w-full resize-y rounded-xl border border-line bg-[var(--glass-strong)] p-3 font-mono text-[13px]" />
          <Button variant="primary" className="mt-2" disabled={!paste.trim()} onClick={() => { try { start(readTable(paste)); } catch (e) { toast.error((e as Error).message); } }}>Open these rows</Button>
        </div>
      </div>
    );

  const out = (): Table => ({ head: t.head, rows: view.map((i) => t.rows[i]) });
  const save = (k: string) => {
    const o = out(), T = (s: string, type: string) => new Blob([s], { type });
    const b: Record<string, () => Blob> = { csv: () => T("\uFEFF" + csvOf(o), "text/csv"), tsv: () => T(csvOf(o, "\t"), "text/tab-separated-values"), xlsx: () => writeXlsx([{ name, rows: [o.head, ...o.rows] }]), json: () => T(toJson(o), "application/json"), md: () => T(toMarkdown(o), "text/markdown"), sql: () => T(toSql(o, name), "text/plain") };
    saveBlob(b[k](), `${name}.${k}`);
    toast.success(`Saved ${count(o.rows.length, "row")}`);
  };
  const W = t.head.map((h, i) => Math.max(110, Math.min(300, 30 + 8.2 * Math.max(h.length + 3, ...t.rows.slice(0, 60).map((r) => Math.min(34, (r[i] ?? "").length))))));
  const from = Math.max(0, Math.floor(top / ROW) - 8), to = Math.min(view.length, from + 50);
  const dupes = t.rows.length - new Set(t.rows.map((r) => r.join("\u0001"))).size;
  const gaps = types.reduce((a, c) => a + c.missing, 0);
  const cols = `52px ${W.map((w) => `${w}px`).join(" ")} 48px`;
  const sum = cell && types[cell[1]]?.type === "number" ? view.map((i) => num(t.rows[i][cell[1]])).filter(Number.isFinite) : [];
  return (
    <div className="space-y-3">
      <div className="glass flex flex-wrap items-center gap-2 rounded-2xl p-2.5">
        <Chips value={tab} onChange={setTab} options={[["table", "Table"], ["columns", "Columns"], ["chart", "Chart"]]} />
        <Button size="sm" onClick={hist.undo} disabled={!hist.canUndo} aria-label="Undo"><Undo2 className="size-4" /></Button>
        <Button size="sm" onClick={hist.redo} disabled={!hist.canRedo} aria-label="Redo"><Redo2 className="size-4" /></Button>
        <span className="flex-1" />
        <FileButton size="sm" variant="soft" accept={TABLE_ACCEPT} onFiles={open}><FileUp className="size-4" /> Open</FileButton>
        <Select value="" onChange={save} className="w-36">
          <option value="" disabled>Save as…</option>
          <option value="csv">CSV</option>
          <option value="xlsx">Excel (.xlsx)</option>
          <option value="json">JSON</option>
          <option value="tsv">TSV</option>
          <option value="sql">SQL</option>
          <option value="md">Markdown</option>
        </Select>
      </div>
      {tab === "columns" && <ColumnCards t={out()} />}
      {tab === "chart" && <ChartMaker t={out()} name={name} />}
      {tab === "table" && (
        <>
          <div className="glass flex flex-wrap items-center gap-2 rounded-2xl p-2.5">
            <div className="relative w-52">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search rows" aria-label="Search rows" className="!h-8 pl-8" />
            </div>
            <Button size="sm" variant={showF ? "primary" : "soft"} onClick={() => (setShowF(!showF), showF && setFilt({}))}><Filter className="size-4" /> Filter</Button>
            <Button size="sm" variant={find ? "primary" : "soft"} onClick={() => setFind(find ? null : { a: "", b: "" })}><Replace className="size-4" /> Replace</Button>
            <Select value="" onChange={(k) => { const n = CLEAN.find((c) => c[0] === k)!, r = n[2](t); hist.set(r); setCell(null); setFilt({}); toast.success(r.rows.length < t.rows.length ? `Removed ${count(t.rows.length - r.rows.length, "row")}` : "Done"); }} className="w-40 [&_:is(select,button)]:!h-8">
              <option value="" disabled>Clean up…</option>
              {CLEAN.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </Select>
            <span className="flex-1" />
            <Button size="sm" variant="soft" onClick={() => (hist.set({ ...t, rows: [...t.rows, t.head.map(() => "")] }), setTimeout(() => (grid.current!.scrollTop = 1e9), 30))}><Rows3 className="size-4" /> Add row</Button>
            {cell && (
              <>
                <Button size="sm" onClick={() => { const r = cell[0]; hist.set({ ...t, rows: t.rows.filter((_, i) => i !== r) }); setCell(null); }}><Trash2 className="size-4" /> Row</Button>
                {t.head.length > 1 && <Button size="sm" onClick={() => { const c = cell[1], f = <T,>(a: T[]) => a.filter((_, i) => i !== c); hist.set({ head: f(t.head), rows: t.rows.map(f) }); setCell(null); setSort(null); setFilt({}); }}><Trash2 className="size-4" /> Column</Button>}
              </>
            )}
          </div>
          {find && (
            <form className="glass flex flex-wrap items-center gap-2 rounded-2xl p-2.5" onSubmit={(e) => { e.preventDefault(); if (!find.a) return; let n = 0; const rows = t.rows.map((r) => r.map((c) => (c.includes(find.a) ? (n++, c.split(find.a).join(find.b)) : c))); if (n) hist.set({ ...t, rows }); toast(n ? `Changed ${count(n, "cell")}` : "Nothing matched"); }}>
              <Input value={find.a} onChange={(e) => setFind({ ...find, a: e.target.value })} placeholder="Find" aria-label="Find" className="w-48" autoFocus />
              <Input value={find.b} onChange={(e) => setFind({ ...find, b: e.target.value })} placeholder="Replace with" aria-label="Replace with" className="w-48" />
              <Button variant="primary">Replace all</Button>
            </form>
          )}
          <div ref={grid} onScroll={(e) => setTop(e.currentTarget.scrollTop)} className="glass max-h-[62vh] overflow-auto rounded-2xl text-sm" role="grid" aria-rowcount={view.length}>
            <div className="sticky top-0 z-20 grid w-max min-w-full border-b border-line bg-[var(--raise)]" style={{ gridTemplateColumns: cols }}>
              <span className="sticky left-0 z-10 bg-[var(--raise)]" />
              {t.head.map((h, c) => (
                <div key={c} className="flex items-center gap-1 border-l border-line px-2 py-1.5">
                  <span className="size-2 shrink-0 rounded-sm" style={{ background: TYPE_HUE[types[c]?.type ?? "text"] }} title={types[c]?.type} />
                  <input value={h} aria-label={`Name of column ${c + 1}`} onChange={(e) => hist.set({ ...t, head: t.head.map((x, i) => (i === c ? e.target.value : x)) }, `head${c}`)} className="min-w-0 flex-1 bg-transparent font-semibold outline-none" />
                  <button aria-label={`Sort by ${h}`} onClick={() => setSort(sort?.c !== c ? { c, d: 1 } : sort.d === 1 ? { c, d: -1 } : null)} className={cx("rounded p-1 hover:bg-surface", sort?.c === c ? "text-brand-500" : "text-muted")}>
                    {sort?.c === c && sort.d < 0 ? <ArrowUpAZ className="size-4" /> : <ArrowDownAZ className="size-4" />}
                  </button>
                </div>
              ))}
              <button aria-label="Add column" className="grid place-items-center border-l border-line text-muted hover:text-fg" onClick={() => hist.set({ head: [...t.head, `Column ${t.head.length + 1}`], rows: t.rows.map((r) => [...r, ""]) })}><Plus className="size-4" /></button>
              {showF && (
                <>
                  <span className="sticky left-0 border-t border-line bg-[var(--raise)]" />
                  {t.head.map((h, c) => (
                    <input key={c} value={filt[c] ?? ""} onChange={(e) => setFilt({ ...filt, [c]: e.target.value })} aria-label={`Filter ${h}`} placeholder={types[c]?.type === "number" ? "> 100" : "contains…"} className="min-w-0 border-l border-t border-line bg-[var(--glass-strong)] px-2 py-1.5 text-[13px] outline-none focus:bg-surface" />
                  ))}
                  <span className="border-l border-t border-line" />
                </>
              )}
            </div>
            <div className="relative w-max min-w-full" style={{ height: view.length * ROW }}>
              {view.slice(from, to).map((r, k) => (
                <div key={r} role="row" className="absolute left-0 grid min-w-full border-b border-line" style={{ top: (from + k) * ROW, height: ROW, gridTemplateColumns: cols }}>
                  <span className="tabular sticky left-0 z-10 grid place-items-center bg-[var(--raise)] text-xs text-muted">{r + 1}</span>
                  {t.head.map((_, c) => {
                    const on = cell?.[0] === r && cell[1] === c, v = t.rows[r][c] ?? "";
                    const isN = types[c]?.type === "number", bad = isN && v.trim() && Number.isNaN(num(v));
                    return on && edit !== null ? (
                      <input key={c} autoFocus value={edit} aria-label="Edit cell" onChange={(e) => setEdit(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Tab") (e.preventDefault(), commit(), step(e.key === "Enter" ? 1 : 0, e.key === "Tab" ? (e.shiftKey ? -1 : 1) : 0)); if (e.key === "Escape") setEdit(null); }} className="z-10 min-w-0 bg-[var(--glass-strong)] px-2 outline outline-2 outline-brand-500" />
                    ) : (
                      <div key={c} role="gridcell" onClick={() => setCell([r, c])} onDoubleClick={() => setEdit(v)} className={cx("cursor-cell truncate border-l border-line px-2 leading-[35px]", isN && "tabular text-right", on && "bg-brand-500/12 outline outline-2 -outline-offset-2 outline-brand-500", !v.trim() && !on && "bg-[color-mix(in_oklab,var(--warn)_9%,transparent)]", bad && "text-[var(--bad)]")}>
                        {v}
                      </div>
                    );
                  })}
                  <span className="border-l border-line" />
                </div>
              ))}
            </div>
            {!view.length && <p className="p-8 text-center text-muted">No rows match. Clear the search or filters.</p>}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[13px] text-muted">
            <span>{view.length < t.rows.length ? `${view.length.toLocaleString("en-IN")} of ${count(t.rows.length, "row")}` : count(t.rows.length, "row")}, {count(t.head.length, "column")}</span>
            {gaps > 0 && <span className="text-[var(--warn)]">{count(gaps, "empty cell")}</span>}
            {dupes > 0 && <span className="text-[var(--warn)]">{count(dupes, "duplicate row")}</span>}
            {sum.length > 0 && <span className="tabular ml-auto">{t.head[cell![1]]}: total {short(sum.reduce((a, b) => a + b, 0))}, average {short(sum.reduce((a, b) => a + b, 0) / sum.length)}</span>}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- smaller table apps ---------- */

function TableDrop({ title, hint, children }: { title: string; hint: string; children: (t: Table, name: string) => React.ReactNode }) {
  const [s, setS] = useState<{ t: Table; n: string } | null>(null);
  const [paste, setPaste] = useState("");
  const load = async (f: File[]) => {
    try {
      setS({ t: await openTable(f[0]), n: baseName(f[0].name) });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  if (s)
    return (
      <div className="space-y-3">
        <div className="glass flex flex-wrap items-center gap-2 rounded-2xl p-2.5 pl-4">
          <span className="font-semibold">{s.n}</span>
          <span className="text-sm text-muted">{count(s.t.rows.length, "row")}, {count(s.t.head.length, "column")}</span>
          <span className="flex-1" />
          <Button size="sm" variant="soft" onClick={() => setS(null)}>Use another table</Button>
        </div>
        {children(s.t, s.n)}
      </div>
    );
  return (
    <div className="space-y-4">
      <OpenDrop accept={TABLE_ACCEPT} title={title} hint={hint} icon={Table2} onFiles={load}>
        <Button variant="soft" size="lg" onClick={() => setS({ t: readTable(SAMPLE), n: "sales" })}>Try a sample</Button>
      </OpenDrop>
      <div className="glass rounded-3xl p-4">
        <textarea aria-label="Paste a table" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Or paste rows here" className="h-24 w-full resize-y rounded-xl border border-line bg-[var(--glass-strong)] p-3 font-mono text-[13px]" />
        <Button variant="primary" className="mt-2" disabled={!paste.trim()} onClick={() => { try { setS({ t: readTable(paste), n: "table" }); } catch (e) { toast.error((e as Error).message); } }}>Use these rows</Button>
      </div>
    </div>
  );
}
export const CsvCharts = () => <TableDrop title="Open a table to chart" hint="CSV, Excel or JSON. Pick columns and the chart appears.">{(t, n) => <ChartMaker t={t} name={n} />}</TableDrop>;
export const CsvAnalyzer = () => (
  <TableDrop title="Open a table to study" hint="See every column's type, spread, gaps and most common values in one look.">
    {(t) => {
      const c = t.head.map((_, i) => profile(t, i)), cells = t.rows.length * t.head.length || 1, gaps = c.reduce((a, x) => a + x.missing, 0), dup = t.rows.length - new Set(t.rows.map((r) => r.join("\u0001"))).size;
      return (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {([["Rows", t.rows.length.toLocaleString("en-IN")], ["Columns", String(t.head.length)], ["Empty cells", `${gaps} (${((gaps / cells) * 100).toFixed(1)}%)`], ["Duplicate rows", String(dup)]] as const).map(([l, v]) => (
              <div key={l} className="glass rounded-2xl p-4">
                <div className="text-xs text-muted">{l}</div>
                <div className="tabular mt-1 font-display text-2xl font-bold">{v}</div>
              </div>
            ))}
          </div>
          <ColumnCards t={t} />
        </>
      );
    }}
  </TableDrop>
);
