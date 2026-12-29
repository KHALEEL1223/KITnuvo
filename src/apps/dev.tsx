"use client";

import { motion } from "motion/react";
import { Lock, Send, Shuffle, Unlock } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import { Badge, Button, CopyButton, Input, Label, Segmented, Select, cx, inputCls } from "@/components/ui";
import { formatBytes } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { Panel, Split, usePersist } from "./kit";

/* ======================= Regex ======================= */

const PRESETS: [string, string][] = [
  ["Email", "[\\w.+-]+@[\\w-]+\\.[\\w.]+"],
  ["Indian mobile", "(?:\\+91[\\s-]?)?[6-9]\\d{9}"],
  ["PIN code", "\\b[1-9]\\d{5}\\b"],
  ["PAN", "\\b[A-Z]{5}\\d{4}[A-Z]\\b"],
  ["URL", "https?:\\/\\/[^\\s]+"],
  ["Date (dd/mm/yyyy)", "\\b\\d{2}\\/\\d{2}\\/\\d{4}\\b"],
  ["Hex colour", "#(?:[0-9a-fA-F]{3}){1,2}\\b"],
];

export function RegexTester() {
  const [s, set] = usePersist("regex", {
    pattern: "(?:\\+91[\\s-]?)?[6-9]\\d{9}",
    flags: "g",
    text: "Call Asha on +91 98765 43210 or 9123456789.\nOffice: 044-2345678 (not a mobile). Email asha@example.com, PIN 600028.",
    replace: "",
  });
  const res = useMemo(() => {
    try {
      const re = new RegExp(s.pattern, s.flags.includes("g") ? s.flags : s.flags + "g");
      const matches = [...s.text.matchAll(re)].slice(0, 500);
      return { re, matches, error: "" };
    } catch (e) {
      return { re: null, matches: [], error: (e as Error).message };
    }
  }, [s]);
  const highlighted = useMemo(() => {
    if (!res.matches.length) return [s.text];
    const out: React.ReactNode[] = [];
    let last = 0;
    res.matches.forEach((m, i) => {
      const at = m.index ?? 0;
      if (m[0] === "") return;
      out.push(s.text.slice(last, at));
      out.push(
        <mark key={i} className="rounded bg-brand-500/25 px-0.5 text-fg ring-1 ring-brand-500/40">
          {m[0]}
        </mark>,
      );
      last = at + m[0].length;
    });
    out.push(s.text.slice(last));
    return out;
  }, [res.matches, s.text]);
  const replaced = res.re && s.replace ? s.text.replace(res.re, s.replace) : "";
  return (
    <Split
      left={
        <>
          <label className="block">
            <Label>Pattern</Label>
            <div className="flex items-center gap-1 rounded-xl border border-line bg-[var(--glass-strong)] px-3 font-mono text-sm focus-within:border-brand-400">
              <span className="text-muted">/</span>
              <input value={s.pattern} onChange={(e) => set({ ...s, pattern: e.target.value })} className="h-10 flex-1 bg-transparent outline-none" spellCheck={false} />
              <span className="text-muted">/</span>
              <input value={s.flags} onChange={(e) => set({ ...s, flags: e.target.value.replace(/[^gimsuy]/g, "") })} className="h-10 w-12 bg-transparent text-brand-500 outline-none" aria-label="Flags" />
            </div>
          </label>
          {res.error && <p className="text-sm text-[var(--bad)]">{res.error}</p>}
          <div>
            <Label>Common patterns</Label>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map(([n, p]) => (
                <button key={n} onClick={() => set({ ...s, pattern: p })} className="rounded-lg border border-line px-2.5 py-1 text-xs hover:bg-surface">
                  {n}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <Label>Replace with (optional)</Label>
            <Input value={s.replace} placeholder="$1, $<name> work" onChange={(e) => set({ ...s, replace: e.target.value })} className="font-mono" />
          </label>
        </>
      }
      right={
        <>
          <Panel title="Test text" action={<Badge tone={res.matches.length ? "ok" : "muted"}>{res.matches.length} match{res.matches.length === 1 ? "" : "es"}</Badge>}>
            <div className="relative">
              <div aria-hidden className="pointer-events-none min-h-40 whitespace-pre-wrap break-words rounded-xl border border-transparent p-3 font-mono text-sm text-transparent">
                {highlighted}
                {"\n"}
              </div>
              <textarea value={s.text} onChange={(e) => set({ ...s, text: e.target.value })} spellCheck={false} className="absolute inset-0 resize-none rounded-xl border border-line bg-transparent p-3 font-mono text-sm text-fg/90 caret-brand-500 outline-none focus:border-brand-400" />
            </div>
          </Panel>
          {res.matches.length > 0 && (
            <Panel title="Matches & groups">
              <div className="max-h-64 space-y-1.5 overflow-auto scroll-thin font-mono text-xs">
                {res.matches.map((m, i) => (
                  <div key={i} className="flex flex-wrap gap-2 rounded-lg bg-surface px-2 py-1.5">
                    <span className="text-muted">#{i + 1} @{m.index}</span>
                    <span className="font-semibold">{m[0]}</span>
                    {m.slice(1).map((g, j) => (
                      <span key={j} className="text-brand-500">
                        ${j + 1}={g ?? "∅"}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </Panel>
          )}
          {replaced && (
            <Panel title="After replace" action={<CopyButton text={replaced} />}>
              <pre className="whitespace-pre-wrap font-mono text-sm">{replaced}</pre>
            </Panel>
          )}
        </>
      }
    />
  );
}

/* ======================= Cron ======================= */

const FIELDS = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12, alias: ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"] },
  { name: "day of week", min: 0, max: 6, alias: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] },
];
const MACROS: Record<string, string> = { "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *" };

export function parseCron(expr: string) {
  const parts = (MACROS[expr.trim().toLowerCase()] ?? expr).trim().split(/\s+/);
  if (parts.length !== 5) throw new Error("A cron expression has 5 fields: minute hour day month weekday.");
  return parts.map((p, i) => {
    const f = FIELDS[i];
    const set = new Set<number>();
    for (const piece of p.toLowerCase().split(",")) {
      const [range, stepS] = piece.split("/");
      const step = stepS ? +stepS : 1;
      if (!step || step < 1) throw new Error(`Bad step in "${piece}"`);
      let lo = f.min,
        hi = f.max;
      if (range !== "*") {
        const conv = (x: string) => {
          const a = f.alias?.indexOf(x) ?? -1;
          const n = a >= 0 ? a + (i === 3 ? 1 : 0) : +x;
          if (!Number.isInteger(n) || n < f.min || n > (i === 4 ? 7 : f.max)) throw new Error(`"${x}" is out of range for ${f.name} (${f.min}-${f.max})`);
          return i === 4 && n === 7 ? 0 : n;
        };
        const [a, b] = range.split("-");
        lo = conv(a);
        hi = b !== undefined ? conv(b) : stepS ? f.max : lo;
      }
      for (let v = lo; v <= hi; v += step) set.add(v);
    }
    return { raw: p, values: [...set].sort((a, b) => a - b), all: p === "*" };
  });
}

const ord = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function describeCron(f: ReturnType<typeof parseCron>) {
  const [mi, h, dom, mo, dow] = f;
  const list = (v: number[], fmt: (n: number) => string) => (v.length > 6 ? `${v.length} values` : v.map(fmt).join(", ").replace(/, ([^,]*)$/, " and $1"));
  let time: string;
  if (mi.all && h.all) time = "Every minute";
  else if (mi.raw.startsWith("*/") && h.all) time = `Every ${mi.raw.slice(2)} minutes`;
  else if (h.all) time = `At minute ${list(mi.values, String)} of every hour`;
  else if (mi.values.length === 1 && h.values.length <= 4) time = `At ${h.values.map((x) => `${String(x).padStart(2, "0")}:${String(mi.values[0]).padStart(2, "0")}`).join(", ")}`;
  else time = `At minute ${list(mi.values, String)} past hour ${list(h.values, String)}`;
  const parts = [time];
  if (!dom.all) parts.push(`on the ${list(dom.values, ord)} of the month`);
  if (!dow.all) parts.push(`${dom.all ? "on" : "or on"} ${list(dow.values, (d) => DOW[d])}`);
  if (!mo.all) parts.push(`in ${list(mo.values, (m) => MON[m - 1])}`);
  return parts.join(" ");
}

export function nextRuns(f: ReturnType<typeof parseCron>, n = 6, from = new Date()) {
  const out: Date[] = [];
  const d = new Date(from);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  const has = (i: number, v: number) => f[i].values.includes(v);
  for (let guard = 0; out.length < n && guard < 600000; guard++) {
    const domOk = has(2, d.getDate());
    const dowOk = has(4, d.getDay());
    const dayOk = f[2].all || f[4].all ? domOk && dowOk : domOk || dowOk;
    if (has(3, d.getMonth() + 1) && dayOk && has(1, d.getHours()) && has(0, d.getMinutes())) out.push(new Date(d));
    if (!has(3, d.getMonth() + 1) || !dayOk) {
      d.setDate(d.getDate() + 1);
      d.setHours(0, 0);
    } else if (!has(1, d.getHours())) {
      d.setHours(d.getHours() + 1, 0);
    } else d.setMinutes(d.getMinutes() + 1);
  }
  return out;
}

export function CronExplainer() {
  const [expr, setExpr] = usePersist("cron", "*/15 9-18 * * mon-fri");
  let parsed: ReturnType<typeof parseCron> | null = null,
    error = "";
  try {
    parsed = parseCron(expr);
  } catch (e) {
    error = (e as Error).message;
  }
  const examples: [string, string][] = [["0 9 * * 1-5", "9 AM on weekdays"], ["*/5 * * * *", "Every 5 minutes"], ["0 0 1 * *", "Monthly"], ["30 18 * * 5", "Friday 6:30 PM"], ["@daily", "Daily at midnight"]];
  return (
    <div className="space-y-4">
      <div className="glass rounded-3xl p-5">
        <input value={expr} onChange={(e) => setExpr(e.target.value)} spellCheck={false} className={cx(inputCls, "h-14 text-center font-mono text-2xl tracking-wider")} aria-label="Cron expression" />
        <div className="mt-2 grid grid-cols-5 text-center text-[11px] uppercase tracking-wider text-muted">
          {FIELDS.map((f) => (
            <span key={f.name}>{f.name}</span>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-1.5">
          {examples.map(([e, l]) => (
            <button key={e} onClick={() => setExpr(e)} className="rounded-lg border border-line px-3 py-1 text-xs hover:bg-surface">
              <span className="font-mono">{e}</span> · {l}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <p className="rounded-2xl bg-[var(--bad)]/10 p-4 text-sm text-[var(--bad)]">{error}</p>
      ) : (
        parsed && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            <Panel title="In plain English">
              <motion.p key={expr} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.base, ease }} className="font-display text-xl font-semibold leading-snug">
                {describeCron(parsed)}.
              </motion.p>
            </Panel>
            <Panel title="Next runs (your time zone)">
              <ul className="space-y-1.5 text-sm">
                {nextRuns(parsed).map((d) => (
                  <li key={+d} className="tabular flex justify-between rounded-lg bg-surface px-3 py-1.5">
                    <span>{d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
                    <span className="font-medium">{d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        )
      )}
    </div>
  );
}

/* ======================= API tester ======================= */

export function ApiTester() {
  const [s, set] = usePersist("api", { method: "GET", url: "https://api.github.com/repos/vercel/next.js", headers: "Accept: application/json", body: "" });
  const [res, setRes] = useState<{ status: number; statusText: string; ms: number; size: number; headers: [string, string][]; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"body" | "headers">("body");
  const send = async () => {
    setBusy(true);
    const t0 = performance.now();
    try {
      const headers = Object.fromEntries(
        s.headers
          .split("\n")
          .map((l) => l.split(/:(.*)/s).map((x) => x?.trim()))
          .filter(([k, v]) => k && v) as [string, string][],
      );
      const r = await fetch(s.url, { method: s.method, headers, body: ["GET", "HEAD"].includes(s.method) ? undefined : s.body || undefined });
      const text = await r.text();
      let body = text;
      try {
        body = JSON.stringify(JSON.parse(text), null, 2);
      } catch {}
      setRes({ status: r.status, statusText: r.statusText, ms: Math.round(performance.now() - t0), size: new Blob([text]).size, headers: [...r.headers.entries()], body });
    } catch (e) {
      toast.error("Request failed. The API may block browser requests (CORS), or you're offline.");
      setRes({ status: 0, statusText: (e as Error).message, ms: Math.round(performance.now() - t0), size: 0, headers: [], body: "" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="glass flex flex-col gap-2 rounded-3xl p-3 sm:flex-row">
        <Select value={s.method} onChange={(method) => set({ ...s, method })} className="sm:w-32">
          {["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Select>
        <Input value={s.url} onChange={(e) => set({ ...s, url: e.target.value })} onKeyDown={(e) => e.key === "Enter" && send()} className="font-mono" placeholder="https://api.example.com/items" />
        <Button variant="primary" onClick={send} disabled={busy || !s.url}>
          <Send className="size-4" /> {busy ? "Sending…" : "Send"}
        </Button>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Panel title="Request">
          <Label>Headers (one per line)</Label>
          <textarea value={s.headers} onChange={(e) => set({ ...s, headers: e.target.value })} rows={4} className={cx(inputCls, "h-auto py-2 font-mono text-xs")} spellCheck={false} />
          {!["GET", "HEAD"].includes(s.method) && (
            <>
              <div className="mt-3" />
              <Label>Body</Label>
              <textarea value={s.body} onChange={(e) => set({ ...s, body: e.target.value })} rows={8} className={cx(inputCls, "h-auto py-2 font-mono text-xs")} placeholder='{"name": "Khaleel"}' spellCheck={false} />
            </>
          )}
          <p className="mt-3 text-xs text-muted">Requests go straight from your browser to the API. Nothing passes through Kitnuvo.</p>
        </Panel>
        <Panel
          title="Response"
          action={
            res && (
              <div className="flex items-center gap-2 text-xs">
                <Badge tone={res.status >= 200 && res.status < 300 ? "ok" : "warn"}>{res.status || "ERR"} {res.statusText}</Badge>
                <span className="tabular text-muted">{res.ms} ms</span>
                <span className="tabular text-muted">{formatBytes(res.size)}</span>
              </div>
            )
          }
        >
          {busy ? (
            <div className="space-y-2">
              {[80, 60, 90, 40].map((w, i) => (
                <div key={i} className="skeleton h-4" style={{ width: `${w}%` }} />
              ))}
            </div>
          ) : res ? (
            <>
              <Segmented value={tab} onChange={setTab} options={[{ value: "body", label: "Body" }, { value: "headers", label: `Headers (${res.headers.length})` }]} className="mb-3" />
              <pre className="max-h-[420px] overflow-auto scroll-thin rounded-xl bg-surface p-3 font-mono text-xs">{tab === "body" ? res.body || "(empty)" : res.headers.map(([k, v]) => `${k}: ${v}`).join("\n")}</pre>
            </>
          ) : (
            <p className="py-8 text-center text-sm text-muted">Press Send (or Enter in the URL box).</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

/* ======================= Palette generator ======================= */

const hsl2hex = (h: number, s: number, l: number) => {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return "#" + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
};
const hex2hsl = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255;
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = d ? (mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0;
  return [(h + 360) % 360, s * 100, l * 100];
};
const contrastText = (hex: string) => (hex2hsl(hex)[2] > 60 ? "#111" : "#fff");

export function PaletteGenerator() {
  const [s, set] = usePersist("palette", { base: "#4f8a5b", mode: "analogous", colors: [] as string[], locked: [] as number[] });
  const generate = (base = s.base, mode = s.mode, random = false) => {
    const [h0, s0, l0] = hex2hsl(base);
    const h = random ? Math.random() * 360 : h0;
    const sat = random ? 55 + Math.random() * 35 : s0;
    const lit = random ? 45 + Math.random() * 15 : l0;
    const map: Record<string, [number, number, number][]> = {
      analogous: [-40, -20, 0, 20, 40].map((d) => [h + d, sat, lit]),
      complementary: [[h, sat, lit - 20], [h, sat, lit], [h, sat * 0.4, 92], [h + 180, sat, lit + 8], [h + 180, sat, lit - 12]],
      triadic: [[h, sat, lit], [h + 120, sat, lit], [h + 240, sat, lit], [h, sat * 0.3, 94], [h, sat * 0.6, 15]],
      shades: [92, 75, 58, 40, 22].map((l) => [h, sat, l]),
      split: [[h, sat, lit], [h + 150, sat, lit], [h + 210, sat, lit], [h, sat * 0.2, 96], [h, sat * 0.4, 12]],
    };
    const next = map[mode].map(([a, b, c]) => hsl2hex((a + 360) % 360, Math.max(0, Math.min(100, b)), Math.max(0, Math.min(100, c))));
    set({ ...s, base: random ? next[2] : base, mode, colors: next.map((c, i) => (s.locked.includes(i) && s.colors[i] ? s.colors[i] : c)) });
  };
  useEffect(() => {
    if (!s.colors.length) generate();
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target as HTMLElement).closest("input,textarea,select,button")) {
        e.preventDefault();
        generate(s.base, s.mode, true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const css = `:root {\n${s.colors.map((c, i) => `  --color-${i + 1}: ${c};`).join("\n")}\n}`;
  return (
    <div className="space-y-4">
      <div className="glass flex flex-wrap items-end gap-3 rounded-3xl p-4">
        <label>
          <Label>Base colour</Label>
          <input type="color" value={s.base} onChange={(e) => generate(e.target.value)} className="h-10 w-16 cursor-pointer rounded-xl border border-line bg-transparent" />
        </label>
        <div className="min-w-52 flex-1">
          <Label>Harmony</Label>
          <Select value={s.mode} onChange={(m) => generate(s.base, m)}>
            <option value="analogous">Analogous</option>
            <option value="complementary">Complementary</option>
            <option value="triadic">Triadic</option>
            <option value="split">Split complementary</option>
            <option value="shades">Shades</option>
          </Select>
        </div>
        <Button variant="primary" onClick={() => generate(s.base, s.mode, true)}>
          <Shuffle className="size-4" /> Random <span className="text-xs opacity-70">(Space)</span>
        </Button>
      </div>
      <div className="grid h-72 grid-cols-5 overflow-hidden rounded-3xl border border-line">
        {s.colors.map((c, i) => (
          <motion.div key={i} animate={{ backgroundColor: c }} transition={{ duration: dur.slow, ease }} className="group relative flex flex-col items-center justify-end gap-2 pb-4" style={{ color: contrastText(c) }}>
            <button
              aria-label={s.locked.includes(i) ? "Unlock colour" : "Lock colour"}
              onClick={() => set({ ...s, locked: s.locked.includes(i) ? s.locked.filter((x) => x !== i) : [...s.locked, i] })}
              className={cx("rounded-lg p-2 transition", s.locked.includes(i) ? "bg-black/20" : "opacity-0 group-hover:opacity-100 hover:bg-black/15")}
            >
              {s.locked.includes(i) ? <Lock className="size-4" /> : <Unlock className="size-4" />}
            </button>
            <button
              onClick={() => {
                navigator.clipboard.writeText(c);
                toast.success(`${c} copied`);
              }}
              className="rounded-lg px-2 py-1 font-mono text-sm font-semibold uppercase hover:bg-black/15"
            >
              {c}
            </button>
          </motion.div>
        ))}
      </div>
      <Panel title="Use it in code" action={<CopyButton text={css} label="Copy CSS" />}>
        <pre className="overflow-auto rounded-xl bg-surface p-3 font-mono text-xs">{css}</pre>
      </Panel>
    </div>
  );
}
