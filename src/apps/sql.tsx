"use client";

import { AnimatePresence, motion } from "motion/react";
import { BarChart3, Database, Download, FileUp, Loader2, Play, Sparkles, Table2, Wand2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Button, CopyButton, Segmented, Toggle, cx, inputCls } from "@/components/ui";
import { runAI } from "@/lib/ai";
import { downloadBlob, readText } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { csvToTable, rowsToTable, englishToSql, loadSqlJs, mysqlToSqlite, readSchema, sampleSql, suggestQuestions, type Db, type Table } from "@/lib/sql-engine";
import { takePending } from "@/lib/store";

type Result = { columns: string[]; rows: (string | number | null)[][]; ms: number };
const COLORS = ["#4f8a5b", "#8fb996", "#c9d77a", "#f472b6", "#fbbf24", "#34d399", "#60a5fa", "#fb7185"];

function Chart({ r }: { r: Result }) {
  const numIdx = r.columns.findIndex((_, i) => i > 0 && r.rows.every((row) => row[i] === null || typeof row[i] === "number"));
  if (numIdx < 0 || r.rows.length < 2 || r.rows.length > 60) return <p className="py-8 text-center text-sm text-muted">No chart for this result. Charts appear when a query returns labels with numbers (e.g. “average marks by department”).</p>;
  const data = r.rows.map((row) => ({ label: String(row[0] ?? "–"), v: Number(row[numIdx] ?? 0) }));
  const max = Math.max(...data.map((d) => d.v), 1);
  const line = data.length > 14 && data.every((d) => /^\d{4}|^\d+$/.test(d.label));
  if (line) {
    const W = 600,
      H = 220;
    const pts = data.map((d, i) => [(i / (data.length - 1)) * W, H - (d.v / max) * (H - 20)]);
    const path = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full">
        <motion.path d={`${path} L${W},${H} L0,${H} Z`} fill="url(#sqlg)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
        <motion.path d={path} fill="none" stroke="#4f8a5b" strokeWidth="2.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease }} />
        <defs>
          <linearGradient id="sqlg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4f8a5b" stopOpacity="0.35" />
            <stop offset="1" stopColor="#4f8a5b" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  return (
    <div className="space-y-2">
      {data.slice(0, 25).map((d, i) => (
        <div key={d.label + i} className="grid grid-cols-[minmax(80px,160px)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-muted" title={d.label}>
            {d.label}
          </span>
          <div className="h-5 overflow-hidden rounded-md bg-surface">
            <motion.div className="h-full rounded-md" style={{ background: COLORS[i % COLORS.length] }} initial={{ width: 0 }} animate={{ width: `${(d.v / max) * 100}%` }} transition={{ duration: 0.5, ease, delay: i * 0.03 }} />
          </div>
          <span className="tabular w-16 text-right font-medium">{Number.isInteger(d.v) ? d.v : d.v.toFixed(2)}</span>
        </div>
      ))}
      <div className="pt-1 text-xs text-muted">{r.columns[numIdx]} by {r.columns[0]}</div>
    </div>
  );
}

export default function TextToSql() {
  const db = useRef<Db | null>(null);
  const [schema, setSchema] = useState<Table[]>([]);
  const [source, setSource] = useState("");
  const [loading, setLoading] = useState(false);
  const [question, setQuestion] = useState("");
  const [sql, setSql] = useState("");
  const [explain, setExplain] = useState<string[]>([]);
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<"table" | "chart">("chart");
  const [useAI, setUseAI] = useState(false);
  const [aiBusy, setAiBusy] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = (label: string) => {
    setSchema(readSchema(db.current!));
    setSource(label);
    setRes(null);
    setSql("");
  };

  const loadFiles = async (files: File[] | Blob[], names?: string[]) => {
    setLoading(true);
    setError("");
    let next: Db | null = null;
    try {
      const SQL = await loadSqlJs();
      const list = files.map((f, i) => ({ f, name: names?.[i] ?? (f as File).name ?? "data.csv" }));
      const dbFile = list.find((x) => /\.(db|sqlite3?)$/i.test(x.name));
      next = dbFile ? new SQL.Database(new Uint8Array(await dbFile.f.arrayBuffer())) : new SQL.Database();
      for (const { f, name } of list) {
        if (f === dbFile?.f) continue;
        if (/\.xls[xm]?$/i.test(name)) {
          const { readXlsx } = await import("@/tools/gen/data"), sheets = (await readXlsx(f)).filter((s) => s.rows.length > 1);
          if (!sheets.length) throw new Error(`${name}: needs a header row and data.`);
          for (const s of sheets) rowsToTable(next, sheets.length > 1 ? s.name : name, s.rows);
          continue;
        }
        const text = await readText(f);
        if (/\.csv$/i.test(name) || (!/\.sql$/i.test(name) && text.split("\n")[0].includes(","))) csvToTable(next, name, text);
        else {
          try {
            next.exec(mysqlToSqlite(text));
          } catch (e) {
            throw new Error(`Couldn't import ${name}: ${(e as Error).message}. Tip: export with "mysqldump --compatible=ansi --skip-extended-insert".`);
          }
        }
      }
      // The old data goes only when the new file could be read.
      db.current?.close();
      db.current = next;
      next = null;
      refresh(list.map((x) => x.name).join(", "));
      toast.success("Database loaded in your browser");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      next?.close();
      setLoading(false);
    }
  };

  const loadSample = async () => {
    setLoading(true);
    const SQL = await loadSqlJs();
    db.current?.close();
    db.current = new SQL.Database();
    db.current.exec(sampleSql());
    refresh("Sample college database");
    setLoading(false);
  };

  useEffect(() => {
    const p = takePending();
    const fs = p?.filter((i) => i.kind === "file") ?? [];
    if (fs.length) loadFiles(fs.map((i) => (i.kind === "file" ? i.blob : new Blob())), fs.map((i) => (i.kind === "file" ? i.name : "")));
    else loadSample();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const execute = (q = sql) => {
    if (!db.current) return;
    setError("");
    const t0 = performance.now();
    try {
      const r = db.current.exec(q);
      const last = r[r.length - 1];
      setRes({ columns: last?.columns ?? [], rows: (last?.values ?? []) as Result["rows"], ms: Math.round(performance.now() - t0) });
    } catch (e) {
      setRes(null);
      setError((e as Error).message);
    }
  };

  const ask = async (qText = question) => {
    if (!qText.trim()) return;
    setQuestion(qText);
    try {
      if (useAI) {
        setAiBusy("Starting AI…");
        const schemaText = schema.map((t) => `${t.name}(${t.cols.map((c) => `${c.name} ${c.type}`).join(", ")})`).join("\n");
        const ac = new AbortController();
        const r = await runAI<{ sql: string }>("sql", { schema: schemaText, question: qText }, { signal: ac.signal, progress: (p, s) => setAiBusy(`${s ?? ""} ${p < 1 ? Math.round(p * 100) + "%" : ""}`) });
        setSql(r.sql);
        setExplain(["Written by the on-device AI model"]);
        execute(r.sql);
      } else {
        const plan = englishToSql(qText, schema);
        setSql(plan.sql);
        setExplain(plan.explain);
        execute(plan.sql);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAiBusy("");
    }
  };

  const suggestions = useMemo(() => (source.startsWith("Sample") ? ["Average marks by department", "Top 5 students by highest cgpa", "How many students are from Chennai?", "Average package_lpa by company", "Students with cgpa above 9", "Total credits by department"] : suggestQuestions(schema)), [schema, source]);

  const exportCsv = () => {
    if (!res) return;
    const e = (v: unknown) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    downloadBlob(new Blob([[res.columns.join(","), ...res.rows.map((r) => r.map(e).join(","))].join("\n")], { type: "text/csv" }), "query-result.csv");
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="glass space-y-4 self-start rounded-3xl p-4">
        <input ref={fileRef} type="file" multiple accept=".sql,.csv,.xlsx,.db,.sqlite,.sqlite3,text/csv" hidden onChange={(e) => e.target.files && loadFiles([...e.target.files])} />
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" variant="primary" onClick={() => fileRef.current?.click()} disabled={loading}>
            <FileUp className="size-3.5" /> Load file
          </Button>
          <Button size="sm" variant="soft" onClick={loadSample} disabled={loading}>
            <Database className="size-3.5" /> Sample
          </Button>
        </div>
        <p className="text-[11px] leading-relaxed text-muted">MySQL dump (.sql), CSV or Excel files, or SQLite (.db). Data is loaded into a database inside your browser and never uploaded.</p>
        <div>
          <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted">
            <span>Schema</span>
            {loading && <Loader2 className="size-3.5 animate-spin" />}
          </div>
          {source && <div className="mb-2 truncate text-xs text-brand-500">{source}</div>}
          <div className="max-h-[50vh] space-y-2 overflow-auto scroll-thin">
            {schema.map((t) => (
              <details key={t.name} open={schema.length <= 4} className="rounded-xl border border-line bg-surface px-3 py-2">
                <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                  <Table2 className="size-3.5 text-brand-500" /> {t.name} <span className="tabular ml-auto text-[11px] font-normal text-muted">{t.rows} rows</span>
                </summary>
                <ul className="mt-1.5 space-y-0.5 text-xs">
                  {t.cols.map((c) => (
                    <li key={c.name} className="flex justify-between gap-2">
                      <button className="truncate font-mono hover:text-brand-500" onClick={() => setQuestion((q) => `${q}${q && !q.endsWith(" ") ? " " : ""}${c.name}`)}>
                        {c.name}
                      </button>
                      <span className="text-muted">{c.type}</span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </div>
      </aside>

      <div className="min-w-0 space-y-4">
        <div className="glass rounded-3xl p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask();
            }}
            className="flex items-center gap-2 rounded-2xl border border-line bg-[var(--glass-strong)] p-1.5 pl-4 focus-within:border-brand-400"
          >
            <Sparkles className="size-4 shrink-0 text-brand-500" />
            <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask in English, e.g. average marks by department" className="h-10 min-w-0 flex-1 bg-transparent text-[15px] outline-none" aria-label="Question" />
            <Button variant="primary" disabled={!schema.length || !!aiBusy}>
              {aiBusy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />} Ask
            </Button>
          </form>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {suggestions.map((s) => (
              <button key={s} onClick={() => ask(s)} className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs text-muted transition hover:border-brand-400/50 hover:text-fg">
                {s}
              </button>
            ))}
          </div>
          <div className="mt-3 max-w-sm">
            <Toggle label="Use AI model for hard questions" hint="Qwen2.5 Coder, ≈ 500 MB once. Off = instant rule engine." checked={useAI} onChange={setUseAI} />
          </div>
          {aiBusy && <div className="mt-2 text-xs text-muted">{aiBusy}</div>}
        </div>

        <AnimatePresence>
          {sql && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.base, ease }} className="glass rounded-3xl p-4">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">SQL</span>
                {explain.map((x) => (
                  <span key={x} className="rounded-lg bg-brand-500/10 px-2 py-0.5 text-[11px] text-brand-600 dark:text-brand-300">
                    {x}
                  </span>
                ))}
                <div className="ml-auto flex gap-2">
                  <CopyButton text={sql} />
                  <Button size="sm" variant="primary" onClick={() => execute()}>
                    <Play className="size-3.5 fill-current" /> Run
                  </Button>
                </div>
              </div>
              <textarea
                value={sql}
                onChange={(e) => setSql(e.target.value)}
                onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === "Enter" && (e.preventDefault(), execute())}
                spellCheck={false}
                rows={Math.min(10, sql.split("\n").length + 1)}
                className={cx(inputCls, "h-auto py-3 font-mono text-[13px] leading-relaxed")}
                aria-label="SQL query"
              />
              <p className="mt-1 text-[11px] text-muted">Edit the SQL and press Ctrl ↵ to re-run.</p>
            </motion.div>
          )}
        </AnimatePresence>

        {error && <div className="rounded-2xl border border-[var(--bad)]/30 bg-[var(--bad)]/10 p-4 font-mono text-sm text-[var(--bad)]">{error}</div>}

        {res && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.slow, ease }} className="glass rounded-3xl p-4">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <Segmented value={view} onChange={setView} options={[{ value: "chart", label: <span className="flex items-center gap-1.5"><BarChart3 className="size-3.5" />Chart</span> }, { value: "table", label: <span className="flex items-center gap-1.5"><Table2 className="size-3.5" />Table</span> }]} />
              <span className="tabular text-xs text-muted">
                {res.rows.length} row{res.rows.length === 1 ? "" : "s"} · {res.ms} ms
              </span>
              <Button size="sm" variant="soft" className="ml-auto" onClick={exportCsv}>
                <Download className="size-3.5" /> CSV
              </Button>
            </div>
            {res.rows.length === 1 && res.columns.length === 1 ? (
              <div className="py-6 text-center">
                <div className="text-xs uppercase tracking-wider text-muted">{res.columns[0]}</div>
                <div className="tabular font-display text-5xl font-bold text-gradient">{String(res.rows[0][0])}</div>
              </div>
            ) : view === "chart" ? (
              <Chart r={res} />
            ) : (
              <div className="max-h-[460px] overflow-auto scroll-thin rounded-2xl border border-line">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-[var(--glass-strong)] ">
                    <tr>
                      {res.columns.map((c) => (
                        <th key={c} className="whitespace-nowrap px-3 py-2 text-left font-semibold">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {res.rows.slice(0, 500).map((r, i) => (
                      <tr key={i} className="border-t border-line">
                        {r.map((v, j) => (
                          <td key={j} className="tabular whitespace-nowrap px-3 py-1.5">
                            {v === null ? <span className="text-muted">NULL</span> : String(v)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
