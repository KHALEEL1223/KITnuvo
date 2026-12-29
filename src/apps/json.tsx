"use client";

import { ChevronRight, ChevronsDownUp, ChevronsUpDown, Copy, Download, FileUp, Search, Wand } from "lucide-react";
import { memo, useDeferredValue, useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import { CodeBox } from "@/components/code";
import { Chips, FileButton, saveBlob } from "@/components/editor";
import { Button, CopyButton, Input, cx } from "@/components/ui";
import { formatBytes, readText } from "@/lib/helpers";
import { repairJson, schemaOf } from "@/lib/json";
import { csvOf, readTable, toSql } from "@/lib/table";
import { jsonToTs, toYaml } from "@/tools/gen/dev";
import { usePersist } from "./kit";

type J = null | boolean | number | string | J[] | { [k: string]: J };
const SAMPLE = JSON.stringify({ store: { name: "Lake Road Books", open: true, city: "Chennai", rating: 4.8 }, books: [{ id: 1, title: "The Hill Station", author: { name: "Asha Menon", country: "IN" }, price: 349, tags: ["fiction", "travel"] }, { id: 2, title: "Small Machines", author: { name: "Ravi Kumar", country: "IN" }, price: 520.5, tags: ["science"], signed: null }], updated: "2026-12-01T09:30:00Z" }, null, 2);
const key = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`);
const kind = (v: J) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
const HUE: Record<string, string> = { string: "hl-str", number: "hl-num", boolean: "hl-kw", null: "hl-com" };

type NodeP = { k: string | null; v: J; path: string; depth: number; open: number; q: string; hits: Set<string> | null; onPick: (path: string, v: J) => void; pick: string };
const Node = memo(function Node({ k, v, path, depth, open, q, hits, onPick, pick }: NodeP) {
  const box = v !== null && typeof v === "object";
  const [on, setOn] = useState(depth < 2);
  const [max, setMax] = useState(100);
  useEffect(() => {
    if (open) setOn(open > 0 || depth === 0);
  }, [open, depth]);
  if (hits && !hits.has(path)) return null;
  const list: [string, J][] = box ? (Array.isArray(v) ? v.map((x, i) => [String(i), x]) : Object.entries(v)) : [];
  const show = on || (hits !== null && box);
  const mark = (s: string) => {
    const i = q ? s.toLowerCase().indexOf(q) : -1;
    return i < 0 ? s : (<>{s.slice(0, i)}<mark className="rounded bg-[var(--warn)]/40 text-inherit">{s.slice(i, i + q.length)}</mark>{s.slice(i + q.length)}</>);
  };
  return (
    <div>
      <div className={cx("group flex cursor-pointer items-start gap-1 rounded-md py-0.5 pr-2 hover:bg-surface", pick === path && "bg-brand-500/15")} style={{ paddingLeft: depth * 18 + 4 }} onClick={() => (onPick(path, v), box && setOn(!on))}>
        <ChevronRight className={cx("mt-1 size-3.5 shrink-0 text-muted transition-transform", show && "rotate-90", !box && "invisible")} />
        <span className="min-w-0 break-words">
          {k !== null && <span className="hl-fn">{mark(k)}</span>}
          {k !== null && <span className="text-muted">: </span>}
          {box ? (
            <span className="text-muted">{Array.isArray(v) ? `[ ${list.length} item${list.length === 1 ? "" : "s"} ]` : `{ ${list.length} field${list.length === 1 ? "" : "s"} }`}</span>
          ) : (
            <span className={HUE[kind(v)]}>{typeof v === "string" ? <>&quot;{mark(v.length > 400 ? v.slice(0, 400) + "…" : v)}&quot;</> : mark(String(v))}</span>
          )}
          {typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) && <span className="ml-2 inline-block size-3 rounded-sm border border-line align-middle" style={{ background: v }} />}
        </span>
      </div>
      {show && list.slice(0, max).map(([a, b]) => <Node key={a} k={a} v={b} path={path + (Array.isArray(v) ? `[${a}]` : key(a))} depth={depth + 1} open={open} q={q} hits={hits} onPick={onPick} pick={pick} />)}
      {show && list.length > max && <button className="py-1 text-xs font-medium text-brand-600 dark:text-brand-300" style={{ paddingLeft: (depth + 1) * 18 + 22 }} onClick={() => setMax(max + 500)}>Show {Math.min(500, list.length - max)} more of {list.length - max}</button>}
    </div>
  );
});

function search(v: J, q: string): Set<string> {
  const out = new Set<string>();
  const walk = (x: J, p: string, k: string | null): boolean => {
    let ok = (k !== null && k.toLowerCase().includes(q)) || (x === null || typeof x !== "object" ? String(x).toLowerCase().includes(q) : false);
    if (x && typeof x === "object") for (const [a, b] of Array.isArray(x) ? x.map((y, i) => [String(i), y] as const) : Object.entries(x)) if (walk(b as J, p + (Array.isArray(x) ? `[${a}]` : key(a)), Array.isArray(x) ? null : a)) ok = true;
    if (ok) out.add(p);
    return ok;
  };
  walk(v, "$", null);
  return out;
}

const OUT = [["tree", "Tree"], ["yaml", "YAML"], ["ts", "TypeScript"], ["schema", "Schema"], ["csv", "CSV"], ["sql", "SQL"]] as const;
const EXT: Record<string, string> = { yaml: "yaml", ts: "ts", schema: "schema.json", csv: "csv", sql: "sql" };

function Studio({ viewer }: { viewer?: boolean }) {
  const [src, setSrc] = usePersist(viewer ? "json-viewer" : "json-studio", SAMPLE);
  const [out, setOut] = useState<(typeof OUT)[number][0]>("tree");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(0);
  const [pick, setPick] = useState<{ path: string; v: J } | null>(null);
  const late = useDeferredValue(src);
  const { data, err, line } = useMemo(() => {
    if (!late.trim()) return { data: undefined, err: "", line: undefined };
    try {
      return { data: JSON.parse(late) as J, err: "", line: undefined };
    } catch (e) {
      const m = (e as Error).message, at = /line (\d+)/.exec(m), pos = /position (\d+)/.exec(m);
      return { data: undefined, err: m.replace(/^JSON\.parse: /, "").replace(/, "[\s\S]*"\.\.\. is not/, " is not"), line: at ? +at[1] : pos ? late.slice(0, +pos[1]).split("\n").length : late.split("\n").length };
    }
  }, [late]);
  const s = q.trim().toLowerCase();
  const hits = useMemo(() => (s && data !== undefined ? search(data, s) : null), [s, data]);
  const made = useMemo(() => {
    if (data === undefined || out === "tree") return "";
    try {
      if (out === "yaml") return toYaml(data);
      if (out === "ts") { const b: string[] = []; const root = jsonToTs(data, "Root", b); return b.join("\n\n") || `type Root = ${root};`; }
      if (out === "schema") return JSON.stringify(schemaOf(data), null, 2);
      const t = readTable(JSON.stringify(data));
      return out === "csv" ? csvOf(t) : toSql(t, "data");
    } catch (e) {
      return `This JSON can't be turned into ${out.toUpperCase()}: ${(e as Error).message}`;
    }
  }, [data, out]);
  const fmt = (f: (d: J) => string) => data === undefined ? toast.error("Fix the mistake first, or press Repair.") : setSrc(f(data));
  const sortKeys = (v: J): J => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([a, b]) => [a, sortKeys(b)])) : v);
  const load = async (f: File[]) => setSrc(await readText(f[0]));
  const copy = (x: string, what: string) => void navigator.clipboard.writeText(x).then(() => toast.success(`${what} copied`));
  const left = (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="primary" onClick={() => fmt((d) => JSON.stringify(d, null, 2))}>Format</Button>
        <Button size="sm" variant="soft" onClick={() => fmt((d) => JSON.stringify(d))}>Minify</Button>
        <Button size="sm" variant="soft" onClick={() => fmt((d) => JSON.stringify(sortKeys(d), null, 2))}>Sort keys</Button>
        <Button size="sm" variant="soft" onClick={() => { try { setSrc(JSON.stringify(repairJson(src), null, 2)); toast.success("Repaired"); } catch { toast.error("This one is too broken to repair automatically."); } }}><Wand className="size-4" /> Repair</Button>
        <span className="flex-1" />
        <FileButton size="sm" variant="soft" accept=".json,.txt,application/json" onFiles={load}><FileUp className="size-4" /> Open</FileButton>
        <Button size="sm" variant="soft" aria-label="Save JSON" onClick={() => saveBlob(new Blob([src], { type: "application/json" }), "data.json")}><Download className="size-4" /></Button>
        <CopyButton text={src} />
      </div>
      <CodeBox value={src} onChange={setSrc} lang="json" label="JSON" errLine={line} className="h-[58vh]" />
      <p className={cx("min-h-5 text-[13px]", err ? "font-medium text-[var(--bad)]" : "text-muted")}>{err ? `Line ${line}: ${err}` : src.trim() ? `Valid JSON, ${formatBytes(new Blob([src]).size)}` : "Paste some JSON to begin."}</p>
    </div>
  );
  const right = (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {!viewer && <Chips value={out} onChange={setOut} options={OUT} />}
        <span className="flex-1" />
        {out !== "tree" && made && <><CopyButton text={made} /><Button size="sm" variant="soft" onClick={() => saveBlob(new Blob([made], { type: "text/plain" }), `data.${EXT[out]}`)}><Download className="size-4" /> Save</Button></>}
      </div>
      {out === "tree" ? (
        <div className="flex h-[58vh] flex-col overflow-hidden rounded-xl border border-line bg-[var(--glass-strong)]">
          <div className="flex items-center gap-1.5 border-b border-line p-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a name or value" aria-label="Find in JSON" className="!h-8 pl-8" />
            </div>
            <Button size="sm" onClick={() => setOpen(Math.abs(open) + 1)} aria-label="Open all"><ChevronsUpDown className="size-4" /></Button>
            <Button size="sm" onClick={() => setOpen(-Math.abs(open) - 1)} aria-label="Close all"><ChevronsDownUp className="size-4" /></Button>
          </div>
          <div className="flex-1 overflow-auto p-2 font-mono text-[13px]">
            {data === undefined ? <p className="p-6 text-center font-sans text-muted">{err ? "Fix the mistake on the left to see the tree." : "The tree shows up here."}</p> : hits && !hits.size ? <p className="p-6 text-center font-sans text-muted">Nothing matches “{q}”.</p> : <Node k={null} v={data} path="$" depth={0} open={open} q={s} hits={hits} onPick={(path, v) => setPick({ path, v })} pick={pick?.path ?? ""} />}
          </div>
        </div>
      ) : (
        <CodeBox value={made} lang={{ yaml: "py", ts: "js", schema: "json", csv: "txt", sql: "sql" }[out]} label={`${out} result`} className="h-[58vh]" readOnly />
      )}
      <div className="flex min-h-8 flex-wrap items-center gap-2 text-[13px]">
        {out === "tree" && pick ? (
          <>
            <code className="min-w-0 flex-1 truncate rounded-lg bg-surface px-2 py-1">{pick.path}</code>
            <Button size="sm" variant="soft" onClick={() => copy(pick.path, "Path")}><Copy className="size-3.5" /> Path</Button>
            <Button size="sm" variant="soft" onClick={() => copy(typeof pick.v === "string" ? pick.v : JSON.stringify(pick.v, null, 2), "Value")}><Copy className="size-3.5" /> Value</Button>
          </>
        ) : out === "tree" && <span className="text-muted">Click any line to copy its path or value.</span>}
      </div>
    </div>
  );
  return <div className="glass grid gap-4 rounded-3xl p-4 lg:grid-cols-2">{viewer ? <>{right}{left}</> : <>{left}{right}</>}</div>;
}
export const JsonStudio = () => <Studio />;
export const JsonViewer = () => <Studio viewer />;
