"use client";
// Design labs: change something, see it straight away, copy the CSS or save the picture.

import { motion } from "motion/react";
import { Dices, Plus, Trash2, Type } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { CodeBox } from "@/components/code";
import { Chips, ExportPanel, FileButton, SWATCH } from "@/components/editor";
import { Button, CopyButton, Input, Label, Range, Segmented, Select, Toggle, cx } from "@/components/ui";
import { makeCanvas } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { Panel, uid } from "./kit";

function Lab({ stage, code, lang = "css", children, stageClass, style, extra }: { stage: React.ReactNode; code?: string; lang?: string; children: React.ReactNode; stageClass?: string; style?: React.CSSProperties; extra?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_350px]">
      <div className="min-w-0 space-y-4 self-start lg:sticky lg:top-20">
        <div className={cx("relative grid min-h-[46vh] place-items-center overflow-hidden rounded-3xl border border-[var(--line-strong)] p-5", stageClass)} style={style}>{stage}</div>
        {code !== undefined && <Panel title={lang === "css" ? "CSS" : "Code"} action={<CopyButton text={code} />}><CodeBox readOnly value={code} lang={lang} label="Code to copy" wrap numbers={false} className="max-h-72 min-h-24" /></Panel>}
      </div>
      <div className="space-y-4">{children}{extra}</div>
    </div>
  );
}
function Colour({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <span className="flex items-center gap-2"><span className="tabular font-mono text-xs uppercase text-muted">{value}</span><span className="relative size-9 overflow-hidden rounded-xl border border-[var(--line-strong)]" style={{ background: value }}><input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" aria-label={label} /></span></span>
    </label>
  );
}
const Presets = ({ items, onPick, active }: { items: string[]; onPick: (i: number) => void; active?: number }) => <div className="grid grid-cols-3 gap-2">{items.map((n, i) => <button key={n} onClick={() => onPick(i)} aria-pressed={active === i} className={cx("h-10 rounded-xl border text-[13px] font-medium", active === i ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-surface hover:bg-[var(--line)]")}>{n}</button>)}</div>;
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return a >= 100 ? hex : `rgb(${n >> 16} ${(n >> 8) & 255} ${n & 255} / ${a}%)`; };
const lum = (h: string) => { const n = parseInt(h.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
const mixHex = (a: string, b: string, t: number) => { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), [x, y] = [p(a), p(b)]; return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ======================= text shadow ======================= */
type Sh = { id: string; x: number; y: number; b: number; c: string; a: number };
const sh = (x: number, y: number, b: number, c: string, a = 100): Sh => ({ id: uid(), x, y, b, c, a });
const TS: { n: string; bg: string; fg: string; s: () => Sh[] }[] = [
  { n: "Soft", bg: "#eef3ea", fg: "#1f4a33", s: () => [sh(0, 2, 4, "#1f4a33", 25), sh(0, 10, 24, "#1f4a33", 25)] },
  { n: "Long", bg: "#e07a1f", fg: "#ffffff", s: () => Array.from({ length: 8 }, (_, i) => sh((i + 1) * 3, (i + 1) * 3, 0, "#b85c10")) },
  { n: "Neon", bg: "#0e1420", fg: "#f4fff9", s: () => [sh(0, 0, 6, "#9dffcf"), sh(0, 0, 18, "#23e08c"), sh(0, 0, 46, "#13b56b"), sh(0, 0, 80, "#0c8b51", 80)] },
  { n: "3D", bg: "#f7e7c4", fg: "#c8483f", s: () => ["#a93a33", "#9a332d", "#8b2c27", "#7c2622", "#6d201c"].map((c, i) => sh(0, i + 1, 0, c)).concat(sh(0, 12, 14, "#3b1210", 45)) },
  { n: "Outline", bg: "#dbeaf0", fg: "#ffffff", s: () => [[-2, -2], [2, -2], [-2, 2], [2, 2], [0, 3], [3, 0], [-3, 0], [0, -3]].map(([x, y]) => sh(x, y, 0, "#17465c")) },
  { n: "Retro", bg: "#fdf4e3", fg: "#1f6f5c", s: () => [sh(3, 3, 0, "#fdf4e3"), sh(6, 6, 0, "#e9a13b"), sh(9, 9, 0, "#d4552f")] },
  { n: "Pressed", bg: "#9fb8a4", fg: "#8aa590", s: () => [sh(0, 1, 1, "#ffffff", 70), sh(0, -1, 1, "#33503c", 80)] },
  { n: "Glitch", bg: "#111317", fg: "#ffffff", s: () => [sh(-3, 0, 0, "#ff2e63"), sh(3, 0, 0, "#08d9d6")] },
  { n: "Fire", bg: "#1b0d08", fg: "#fff3d1", s: () => [sh(0, 0, 4, "#fff0a8"), sh(0, -4, 8, "#ffc23c"), sh(2, -10, 14, "#ff7a18"), sh(-2, -18, 24, "#e0341c")] },
];
export function TextShadow() {
  const [t, setT] = useState("Kitnuvo"), [bg, setBg] = useState(TS[0].bg), [fg, setFg] = useState(TS[0].fg), [ls, setLs] = useState<Sh[]>(() => TS[0].s()), [size, setSize] = useState(96), [cur, setCur] = useState(0), [on, setOn] = useState<string | null>(null);
  const css = ls.map((s) => `${s.x}px ${s.y}px ${s.b}px ${rgba(s.c, s.a)}`), sel = ls.find((x) => x.id === on) ?? ls[0], upd = (p: Partial<Sh>) => { setCur(-1); setLs(ls.map((x) => (x.id === sel.id ? { ...x, ...p } : x))); };
  return (
    <Lab style={{ background: bg }} stage={<div className="max-w-full break-words text-center font-display font-bold leading-tight outline-none" contentEditable suppressContentEditableWarning onBlur={(e) => setT(e.currentTarget.textContent || "Kitnuvo")} style={{ color: fg, fontSize: `min(${size}px, 17vw)`, textShadow: css.join(", ") }}>{t}</div>}
      code={`.title {\n  color: ${fg};\n  text-shadow: ${css.join(",\n    ") || "none"};\n}`}>
      <Panel title="Start from"><Presets items={TS.map((x) => x.n)} active={cur} onPick={(i) => { const p = TS[i]; setBg(p.bg); setFg(p.fg); setLs(p.s()); setCur(i); setOn(null); }} /></Panel>
      <Panel title="Text"><div className="space-y-3"><Colour label="Text" value={fg} onChange={setFg} /><Colour label="Background" value={bg} onChange={setBg} /><Range label="Size" min={24} max={180} value={size} onChange={setSize} suffix="px" /><p className="text-xs text-muted">Click the words to change them.</p></div></Panel>
      <Panel title="Shadows" action={<Button size="sm" variant="soft" onClick={() => { const n = sh(4, 4, 8, "#1f4a33", 40); setLs([...ls, n]); setOn(n.id); setCur(-1); }}><Plus className="size-3.5" /> Add</Button>}>
        <div className="mb-4 flex flex-wrap gap-1.5">{ls.map((s, i) => <button key={s.id} onClick={() => setOn(s.id)} aria-pressed={sel?.id === s.id} className={cx("flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold", sel?.id === s.id ? "border-brand-500 ring-2 ring-brand-500/30" : "border-line")}><i className="size-3.5 rounded" style={{ background: s.c }} />{i + 1}</button>)}</div>
        {sel && <div className="space-y-3"><Range label="Across" min={-60} max={60} value={sel.x} onChange={(x) => upd({ x })} suffix="px" /><Range label="Down" min={-60} max={60} value={sel.y} onChange={(y) => upd({ y })} suffix="px" /><Range label="Blur" min={0} max={100} value={sel.b} onChange={(b) => upd({ b })} suffix="px" /><Range label="Strength" min={0} max={100} value={sel.a} onChange={(a) => upd({ a })} suffix="%" /><Colour label="Colour" value={sel.c} onChange={(c) => upd({ c })} /><Button size="sm" variant="danger" onClick={() => { setLs(ls.filter((x) => x.id !== sel.id)); setCur(-1); }}><Trash2 className="size-3.5" /> Remove this one</Button></div>}
      </Panel>
    </Lab>
  );
}

/* ======================= border radius ======================= */
const BR: [string, number[]][] = [["Card", [8, 8, 8, 8, 8, 8, 8, 8]], ["Egg", [50, 50, 50, 50, 60, 60, 40, 40]], ["Leaf", [0, 100, 0, 100, 0, 100, 0, 100]], ["Drop", [50, 0, 50, 50, 50, 0, 50, 50]], ["Blob", [62, 38, 30, 70, 45, 58, 42, 55]], ["Pebble", [30, 70, 70, 30, 30, 30, 70, 70]], ["Arch", [50, 50, 0, 0, 60, 60, 0, 0]], ["Ticket", [16, 16, 0, 16, 16, 16, 0, 16]], ["Circle", [50, 50, 50, 50, 50, 50, 50, 50]]];
export function BorderRadius() {
  const [v, setV] = useState(BR[4][1]), [free, setFree] = useState(true), [w, setW] = useState(340), [h, setH] = useState(300), [c, setC] = useState("#2f8f63"), [c2, setC2] = useState("#f0c75e");
  const box = useRef<HTMLDivElement>(null), drag = useRef(-1);
  const [tl, tr, br, bl, TL, TR, BRy, BL] = v;
  const r = free ? `${tl}% ${tr}% ${br}% ${bl}% / ${TL}% ${TR}% ${BRy}% ${BL}%` : v.slice(0, 4).every((x) => x === v[0]) ? `${v[0]}%` : `${tl}% ${tr}% ${br}% ${bl}%`;
  const dots: [number, number, number][] = [[tl, 0, 0], [100 - tr, 0, 1], [100 - br, 100, 2], [bl, 100, 3], [0, TL, 4], [100, TR, 5], [100, 100 - BRy, 6], [0, 100 - BL, 7]];
  const move = (e: React.PointerEvent) => {
    const i = drag.current;
    if (i < 0 || !box.current) return;
    const b = box.current.getBoundingClientRect(), x = Math.min(100, Math.max(0, ((e.clientX - b.left) / b.width) * 100)), y = Math.min(100, Math.max(0, ((e.clientY - b.top) / b.height) * 100));
    const val = Math.round([x, 100 - x, 100 - x, x, y, y, 100 - y, 100 - y][i]);
    setV((o) => { const n = [...o]; n[i] = val; if (!free) n[i % 4] = n[(i % 4) + 4] = val; const pair = [1, 0, 3, 2, 7, 6, 5, 4][i]; if (n[i] + n[pair] > 100) { n[pair] = 100 - n[i]; if (!free) n[pair % 4] = n[(pair % 4) + 4] = n[pair]; } return n; });
  };
  return (
    <Lab stage={<div ref={box} className="relative max-w-full touch-none" style={{ width: w, aspectRatio: `${w}/${h}` }} onPointerMove={move} onPointerUp={() => (drag.current = -1)}>
      <div className="absolute inset-0 border border-dashed border-[var(--line-strong)]" /><div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${c}, ${c2})`, borderRadius: r }} />
      {dots.filter((d) => free || d[2] < 4).map(([x, y, i]) => <button key={i} aria-label={`Corner handle ${i + 1}`} onPointerDown={(e) => { drag.current = i; e.currentTarget.parentElement!.setPointerCapture(e.pointerId); }} onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) (e.preventDefault(), setV((o) => o.map((q, k) => (k === i || (!free && k === i + 4) ? Math.min(100, Math.max(0, q + d)) : q)))); }} className="absolute size-5 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-md border-2 border-white bg-brand-600 shadow-md" style={{ left: `${x}%`, top: `${y}%` }} />)}
    </div>} code={`.shape {\n  border-radius: ${r};\n}`}>
      <Panel title="Start from"><Presets items={BR.map((x) => x[0])} active={BR.findIndex((x) => x[1].join() === v.join())} onPick={(i) => { setV(BR[i][1]); setFree(true); }} /></Panel>
      <Panel title="Corners"><div className="space-y-4"><Segmented value={free ? "8" : "4"} onChange={(x) => { setFree(x === "8"); if (x === "4") setV([...v.slice(0, 4), ...v.slice(0, 4)]); }} options={[{ value: "4", label: "4 corners" }, { value: "8", label: "8 points" }]} />
        {["Top left", "Top right", "Bottom right", "Bottom left"].map((n, i) => <Range key={n} label={n} min={0} max={100} value={v[i]} suffix="%" onChange={(x) => setV(v.map((q, k) => (k === i || (!free && k === i + 4) ? x : q)))} />)}
        <Button variant="soft" className="w-full" onClick={() => { const q = () => 25 + Math.round(Math.random() * 50), a = q(), b = q(), d = q(), e = q(); setFree(true); setV([a, 100 - a, 100 - b, b, d, e, 100 - e, 100 - d]); }}><Dices className="size-4" /> Surprise me</Button></div></Panel>
      <Panel title="Shape"><div className="space-y-3"><Range label="Width" min={60} max={600} value={w} onChange={setW} suffix="px" /><Range label="Height" min={60} max={480} value={h} onChange={setH} suffix="px" /><Colour label="Colour 1" value={c} onChange={setC} /><Colour label="Colour 2" value={c2} onChange={setC2} /></div></Panel>
    </Lab>
  );
}

/* ======================= neo-brutalism ======================= */
const NB = [["Sunny", "#fff3c4", "#ffd23f", "#ff6b4a"], ["Mint", "#e3f8ea", "#7be0a4", "#ffd23f"], ["Bubble", "#ffe6f0", "#ff8fb8", "#8fd3ff"], ["Sky", "#e3f2ff", "#74b9ff", "#ffd23f"], ["Grape", "#f0e8ff", "#b79cff", "#b8f36b"], ["Paper", "#f6f1e7", "#ffffff", "#ff6b4a"]];
export function NeoBrutalism() {
  const [i, setI] = useState(0), [c, setC] = useState(NB[0].slice(1)), [ink, setInk] = useState("#111111"), [b, setB] = useState(3), [s, setS] = useState(6), [r, setR] = useState(10);
  const base = { border: `${b}px solid ${ink}`, borderRadius: r, color: ink } as const, shd = `${s}px ${s}px 0 ${ink}`;
  const code = `:root {\n  --ink: ${ink};\n  --page: ${c[0]};\n  --card: ${c[1]};\n  --pop: ${c[2]};\n}\n\n.card {\n  background: var(--card);\n  border: ${b}px solid var(--ink);\n  border-radius: ${r}px;\n  box-shadow: ${s}px ${s}px 0 var(--ink);\n  padding: 24px;\n}\n\n.button {\n  background: var(--pop);\n  border: ${b}px solid var(--ink);\n  border-radius: ${r}px;\n  box-shadow: ${Math.ceil(s * 0.7)}px ${Math.ceil(s * 0.7)}px 0 var(--ink);\n  color: var(--ink);\n  font-weight: 700;\n  padding: 12px 20px;\n  transition: transform 0.12s, box-shadow 0.12s;\n}\n.button:hover {\n  transform: translate(2px, 2px);\n}\n.button:active {\n  box-shadow: 0 0 0 var(--ink);\n  transform: translate(${Math.ceil(s * 0.7)}px, ${Math.ceil(s * 0.7)}px);\n}`;
  const k = Math.ceil(s * 0.7);
  return (
    <Lab style={{ background: c[0] }} code={code} stage={<div className="w-full max-w-sm p-6" style={{ ...base, background: c[1], boxShadow: shd }}>
      <span className="inline-block px-2.5 py-1 text-xs font-bold" style={{ ...base, borderWidth: Math.max(1, b - 1), background: c[2] }}>NEW BATCH</span><h3 className="mt-4 font-display text-3xl font-bold leading-tight">Learn to draw in 30 days</h3><p className="mt-2 text-[15px] font-medium">Short lessons, loud colours and no homework on Sundays.</p>
      <input aria-label="Sample box" placeholder="Your email" className="mt-5 w-full bg-white px-3.5 py-2.5 text-sm font-medium outline-none placeholder:text-black/50" style={base} />
      <style>{`.nb-b{box-shadow:${k}px ${k}px 0 ${ink};transition:transform .12s,box-shadow .12s}.nb-b:hover{transform:translate(2px,2px);box-shadow:${Math.max(0, k - 2)}px ${Math.max(0, k - 2)}px 0 ${ink}}.nb-b:active{transform:translate(${k}px,${k}px);box-shadow:0 0 0 ${ink}}`}</style><button className="nb-b mt-4 px-5 py-3 font-bold" style={{ ...base, background: c[2] }}>Join the class</button>
    </div>}>
      <Panel title="Colours"><div className="space-y-4"><Presets items={NB.map((x) => x[0])} active={i} onPick={(n) => { setI(n); setC(NB[n].slice(1)); }} />{["Page", "Card", "Button"].map((n, q) => <Colour key={n} label={n} value={c[q]} onChange={(v) => { setI(-1); setC(c.map((x, m) => (m === q ? v : x))); }} />)}<Colour label="Lines" value={ink} onChange={setInk} /></div></Panel>
      <Panel title="Shape"><div className="space-y-3"><Range label="Line" min={1} max={8} value={b} onChange={setB} suffix="px" /><Range label="Shadow" min={0} max={20} value={s} onChange={setS} suffix="px" /><Range label="Corners" min={0} max={32} value={r} onChange={setR} suffix="px" /><p className="text-xs text-muted">Hover and press the button to feel it.</p></div></Panel>
    </Lab>
  );
}

/* ======================= spacing scale ======================= */
export function SpacingScale() {
  const [base, setBase] = useState(4), [kind, setKind] = useState<"steps" | "ratio">("steps"), [ratio, setRatio] = useState("1.5"), [n, setN] = useState(10), [out, setOut] = useState<"css" | "tw" | "scss" | "json">("css"), [rem, setRem] = useState(true), [at, setAt] = useState(4);
  const names = ["3xs", "2xs", "xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl"];
  const v = Array.from({ length: n }, (_, i) => (kind === "steps" ? base * [0.5, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 40, 48, 64][i] : Math.round((base * 4 * (+ratio) ** (i - 4)) * 2) / 2)), u = (x: number) => (rem ? `${+(x / 16).toFixed(4)}rem` : `${x}px`), g = (k: number) => v[Math.min(v.length - 1, Math.max(0, k))], max = v.at(-1)!;
  const code = { css: `:root {\n${v.map((x, i) => `  --space-${names[i]}: ${u(x)};${rem ? ` /* ${x}px */` : ""}`).join("\n")}\n}`, tw: `@theme {\n${v.map((x, i) => `  --spacing-${names[i]}: ${u(x)};`).join("\n")}\n}\n/* then use p-md, gap-sm, mt-xl … */`, scss: `$space: (\n${v.map((x, i) => `  "${names[i]}": ${u(x)},`).join("\n")}\n);`, json: JSON.stringify({ space: Object.fromEntries(v.map((x, i) => [names[i], { value: u(x), type: "dimension" }])) }, null, 2) }[out];
  return (
    <Lab code={code} stageClass="bg-[var(--card)] !place-items-stretch" stage={<div className="grid w-full gap-6 md:grid-cols-2">
      <ul className="space-y-1.5 self-center">{v.map((x, i) => <li key={i}><button onClick={() => setAt(i)} className={cx("flex w-full items-center gap-3 rounded-lg px-2 py-1 text-left text-sm", at === i && "bg-surface")}><span className="w-9 font-semibold">{names[i]}</span><span className="tabular w-16 text-muted">{x}px</span><motion.i className="h-4 rounded-[4px]" style={{ background: at === i ? "#e07a1f" : "var(--color-brand-500)" }} animate={{ width: `${Math.max(1, (x / max) * 46)}%` }} transition={{ duration: dur.base, ease }} /></button></li>)}</ul>
      <div className="self-center overflow-hidden rounded-2xl border border-[var(--line-strong)] bg-[var(--raise)]" style={{ padding: g(at) }}>
        <div className="h-24 rounded-xl bg-[linear-gradient(135deg,#2f8f63,#f0c75e)]" /><div style={{ marginTop: g(at - 1) }} className="font-display text-lg font-semibold">Weekend market</div><div style={{ marginTop: g(at - 3) }} className="text-sm text-muted">Fresh fruit, books and music by the lake.</div><div className="flex flex-wrap" style={{ marginTop: g(at), gap: g(at - 2) }}>{["Get directions", "Save"].map((t, i) => <span key={t} className={cx("rounded-lg text-sm font-medium", i ? "border border-[var(--line-strong)]" : "bg-brand-600 text-white")} style={{ padding: `${g(at - 2)}px ${g(at - 1)}px` }}>{t}</span>)}</div>
      </div>
    </div>}>
      <Panel title="Scale"><div className="space-y-4"><Segmented value={kind} onChange={setKind} options={[{ value: "steps", label: "Even steps" }, { value: "ratio", label: "Growing" }]} /><div><Label>Base</Label><Chips value={String(base)} onChange={(x) => setBase(+x)} options={[["2", "2 px"], ["4", "4 px"], ["5", "5 px"], ["8", "8 px"]]} /></div>{kind === "ratio" && <div><Label>Each step grows by</Label><Select value={ratio} onChange={setRatio}><option value="1.25">1.25</option><option value="1.333">1.333</option><option value="1.5">1.5</option><option value="1.618">1.618 (golden)</option><option value="2">2 (double)</option></Select></div>}<Range label="Steps" min={5} max={14} value={n} onChange={setN} /><p className="text-xs text-muted">Tap a size to use it as the padding of the sample card.</p></div></Panel>
      <Panel title="Write it as"><div className="space-y-4"><Chips value={out} onChange={setOut} options={[["css", "CSS"], ["tw", "Tailwind 4"], ["scss", "SCSS"], ["json", "Tokens"]]} /><Toggle checked={rem} onChange={setRem} label="Use rem" /></div></Panel>
    </Lab>
  );
}

/* ======================= mesh gradient ======================= */
type Pt = { x: number; y: number; c: string; r: number };
const MG: [string, string, string[]][] = [["Meadow", "#eef7d9", ["#6fc38a", "#f6e27a", "#1f7a5c", "#bfe6a8"]], ["Peach", "#ffe9d6", ["#ff9f7a", "#ffd36e", "#f2678a", "#fff1c9"]], ["Lagoon", "#d8f6f2", ["#2aa7b8", "#8fe3c8", "#155a80", "#f1f7c8"]], ["Dusk", "#2a1f4a", ["#e2543a", "#7d5aa6", "#ffb35c", "#1c2a5c"]], ["Berry", "#ffe1ea", ["#ff5d8f", "#ffc78a", "#8a1c5b", "#ffb3cf"]], ["Night", "#10172a", ["#3c4f8f", "#1f8a70", "#7d5aa6", "#0c1020"]]];
const spots = (r = Math.random) => [[0.14, 0.18], [0.84, 0.16], [0.8, 0.84], [0.2, 0.82], [0.5, 0.5], [0.5, 0.1], [0.95, 0.5]].map(([x, y]) => [Math.min(0.98, Math.max(0.02, x + (r() - 0.5) * 0.3)), Math.min(0.98, Math.max(0.02, y + (r() - 0.5) * 0.3))]);
export function MeshGradient() {
  const [bg, setBg] = useState(MG[0][1]), [p, setP] = useState<Pt[]>(() => { const r = rng(4); return MG[0][2].map((c, i) => ({ x: spots(r)[i][0], y: spots(r)[i][1], c, r: 62 })); }), [on, setOn] = useState(0), [grain, setGrain] = useState(0), [size, setSize] = useState("1920x1080"), [cur, setCur] = useState(0);
  const box = useRef<HTMLDivElement>(null), drag = useRef(-1);
  const use = (i: number) => { const s = spots(); setBg(MG[i][1]); setP(MG[i][2].map((c, k) => ({ x: s[k][0], y: s[k][1], c, r: 50 + Math.round(Math.random() * 30) }))); setCur(i); setOn(0); };
  const layers = p.map((q) => `radial-gradient(circle at ${Math.round(q.x * 100)}% ${Math.round(q.y * 100)}%, ${q.c} 0%, ${q.c}00 ${q.r}%)`), [W, H] = size.split("x").map(Number), sel = p[on];
  const render = (k: number) => {
    const { canvas, ctx: c } = makeCanvas(W * k, H * k), w = canvas.width, h = canvas.height;
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    [...p].reverse().forEach((q) => { const x = q.x * w, y = q.y * h, R = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) * (q.r / 100), g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, q.c); g.addColorStop(1, q.c + "00"); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    if (grain) { const n = makeCanvas(256, 256), im = n.ctx.createImageData(256, 256), r = rng(9); for (let i = 0; i < im.data.length; i += 4) { im.data[i] = im.data[i + 1] = im.data[i + 2] = r() * 255; im.data[i + 3] = grain * 1.1; } n.ctx.putImageData(im, 0, 0); c.globalCompositeOperation = "overlay"; c.fillStyle = c.createPattern(n.canvas, "repeat")!; c.fillRect(0, 0, w, h); }
    return canvas;
  };
  const noise = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E")`;
  return (
    <Lab stageClass="!p-0" code={`.mesh {\n  background-color: ${bg};\n  background-image:\n    ${layers.join(",\n    ")};\n}`} stage={<div ref={box} className="absolute inset-0 touch-none" style={{ backgroundColor: bg, backgroundImage: layers.join(",") }}
      onPointerMove={(e) => { const i = drag.current; if (i < 0) return; const b = box.current!.getBoundingClientRect(); setP(p.map((q, k) => (k === i ? { ...q, x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) } : q))); }} onPointerUp={() => (drag.current = -1)}>
      {grain > 0 && <div className="absolute inset-0 mix-blend-overlay" style={{ backgroundImage: noise, opacity: grain / 60 }} />}
      {p.map((q, i) => <button key={i} aria-label={`Colour point ${i + 1}`} onPointerDown={(e) => { drag.current = i; setOn(i); box.current!.setPointerCapture(e.pointerId); }} className={cx("absolute size-8 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-[3px] border-white shadow-lg", on === i && "ring-2 ring-black/60")} style={{ left: `${q.x * 100}%`, top: `${q.y * 100}%`, background: q.c }} />)}
    </div>}>
      <Panel title="Start from" action={<Button size="sm" variant="soft" onClick={() => use(cur < 0 ? Math.floor(Math.random() * MG.length) : cur)}><Dices className="size-3.5" /> Shuffle</Button>}><div className="grid grid-cols-3 gap-2">{MG.map(([n, b, c], i) => <button key={n} onClick={() => use(i)} aria-pressed={cur === i} className={cx("overflow-hidden rounded-xl border text-xs font-medium", cur === i ? "border-brand-500 ring-2 ring-brand-500/40" : "border-line")}><i className="block h-10" style={{ background: `radial-gradient(circle at 15% 20%, ${c[0]}, transparent 60%), radial-gradient(circle at 85% 15%, ${c[1]}, transparent 60%), radial-gradient(circle at 80% 90%, ${c[2]}, transparent 60%), ${b}` }} /><span className="block py-1">{n}</span></button>)}</div></Panel>
      <Panel title={`Point ${on + 1}`} action={<div className="flex gap-1.5"><Button size="sm" variant="soft" disabled={p.length >= 8} onClick={() => { setP([...p, { x: 0.5, y: 0.5, c: SWATCH[4], r: 45 }]); setOn(p.length); }}><Plus className="size-3.5" /> Add</Button><Button size="sm" variant="soft" aria-label="Remove point" disabled={p.length < 2} onClick={() => { setP(p.filter((_, i) => i !== on)); setOn(0); }}><Trash2 className="size-3.5" /></Button></div>}><div className="space-y-3">{sel && <><Colour label="Colour" value={sel.c} onChange={(c) => { setP(p.map((q, i) => (i === on ? { ...q, c } : q))); setCur(-1); }} /><Range label="Spread" min={15} max={110} value={sel.r} onChange={(r) => setP(p.map((q, i) => (i === on ? { ...q, r } : q)))} suffix="%" /></>}<Colour label="Base" value={bg} onChange={setBg} /><Range label="Grain" min={0} max={50} value={grain} onChange={setGrain} suffix="%" /></div></Panel>
      <Panel title="Save as a picture"><div className="space-y-4"><Select value={size} onChange={setSize}><option value="1920x1080">Desktop, 1920 × 1080</option><option value="3840x2160">4K, 3840 × 2160</option><option value="1080x1920">Phone or story, 1080 × 1920</option><option value="1080x1080">Square, 1080 × 1080</option><option value="1584x396">LinkedIn cover, 1584 × 396</option></Select><ExportPanel name="mesh-gradient" w={W} h={H} render={render} scales={false} /></div></Panel>
    </Lab>
  );
}

/* ======================= backgrounds ======================= */
const PAL: [string, string[]][] = [["Forest", ["#e8f1e4", "#a9cfa6", "#4f8a5b", "#1f4a33"]], ["Sunrise", ["#fff1d6", "#ffc98b", "#f0805a", "#8e3b56"]], ["Ocean", ["#e2f5f7", "#8fd3de", "#2f8fae", "#134a68"]], ["Candy", ["#fff0f5", "#ffc2d9", "#f27ba5", "#7a3f8f"]], ["Clay", ["#f8ecdf", "#e2b48f", "#b8694a", "#5a2f28"]], ["Ink", ["#1b2430", "#2e3f52", "#4f6d87", "#e9b44c"]]];
const BK = [["waves", "Waves"], ["hills", "Hills"], ["bubbles", "Bubbles"], ["poly", "Triangles"], ["rays", "Rays"], ["topo", "Contours"], ["tiles", "Tiles"], ["confetti", "Confetti"], ["rings", "Rings"]] as const;
type BKind = (typeof BK)[number][0];
const f1 = (n: number) => +n.toFixed(1);
export function bgSvg(kind: BKind, c: string[], W: number, H: number, seed: number, d: number): string {
  const r = rng(seed * 7919 + 13), M = Math.max(W, H), at = (t: number) => { const k = Math.min(0.9999, Math.max(0, t)) * (c.length - 1), i = Math.floor(k); return mixHex(c[i], c[i + 1], k - i); };
  let s = "";
  const smooth = (pts: number[][]) => pts.map(([x, y], i) => { if (!i) return `M${f1(x)},${f1(y)}`; const [a, b] = pts[i - 1], m = (a + x) / 2; return `C${f1(m)},${f1(b)} ${f1(m)},${f1(y)} ${f1(x)},${f1(y)}`; }).join("");
  if (kind === "waves" || kind === "hills") {
    const n = 3 + Math.round(d / 14);
    for (let i = 0; i < n; i++) { const y = H * (kind === "waves" ? 0.18 + (0.8 * i) / n : 0.34 + (0.62 * i) / n), a = H * (kind === "waves" ? 0.07 : 0.17) * (1 - (i / n) * 0.4), k = kind === "waves" ? 4 : 3 + Math.round(r() * 3), pts = Array.from({ length: k + 1 }, (_, j) => [(W * j) / k, y + (kind === "waves" ? (j % 2 ? -1 : 1) * a * (0.5 + r() * 0.6) * (i % 2 ? -1 : 1) : (r() - 0.6) * a * 1.6)]); s += `<path d="${smooth(pts)}V${H}H0Z" fill="${at((i + 1) / n)}"/>`; }
    if (kind === "hills") s = `<circle cx="${f1(W * (0.2 + r() * 0.6))}" cy="${f1(H * 0.26)}" r="${f1(M * 0.06)}" fill="${mixHex(c[1], "#ffffff", 0.45)}"/>` + s;
  } else if (kind === "bubbles") {
    for (let i = 0; i < 6 + d * 0.7; i++) { const R = M * (0.02 + r() ** 2.2 * 0.17); s += `<circle cx="${f1(r() * W)}" cy="${f1(r() * H)}" r="${f1(R)}" fill="${at(0.25 + r() * 0.75)}" opacity="${f1(0.25 + r() * 0.6)}"/>`; }
  } else if (kind === "poly") {
    const g = M / (4 + d / 7), nx = Math.ceil(W / g) + 1, ny = Math.ceil(H / g) + 1, P = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => [(i - 0.5) * g + (r() - 0.5) * g * 0.75, (j - 0.5) * g + (r() - 0.5) * g * 0.75])), tri = (a: number[][]) => { const x = (a[0][0] + a[1][0] + a[2][0]) / 3 / W, y = (a[0][1] + a[1][1] + a[2][1]) / 3 / H, f = at((x + y) / 2 + (r() - 0.5) * 0.16); s += `<path d="M${a.map((q) => q.map(f1).join()).join("L")}Z" fill="${f}" stroke="${f}" stroke-width="1"/>`; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [a, b, e, q] = [P[j][i], P[j][i + 1], P[j + 1][i], P[j + 1][i + 1]]; if (r() > 0.5) (tri([a, b, e]), tri([b, q, e])); else (tri([a, b, q]), tri([a, q, e])); }
  } else if (kind === "rays") {
    const n = 8 + Math.round(d / 4) * 2, x = W * (0.25 + r() * 0.5), y = H * (0.5 + r() * 0.6), R = Math.hypot(W, H) * 1.3, o = r();
    for (let i = 0; i < n; i++) { const a = ((i + o) / n) * 2 * Math.PI, b = ((i + o + 1) / n) * 2 * Math.PI; s += `<path d="M${f1(x)},${f1(y)}L${f1(x + Math.cos(a) * R)},${f1(y + Math.sin(a) * R)}L${f1(x + Math.cos(b) * R)},${f1(y + Math.sin(b) * R)}Z" fill="${i % 2 ? c[1] : c[0]}"/>`; }
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(M * 0.1)}" fill="${c[2]}"/>`;
  } else if (kind === "topo") {
    const n = 5 + Math.round(d / 5), px = r() * 6, py = r() * 6, X = W * (0.3 + r() * 0.4), Y = H * (0.3 + r() * 0.4);
    for (let i = n; i > 0; i--) { const R = (i / n) * M * 0.85, pts = Array.from({ length: 40 }, (_, k) => { const a = (k / 40) * 2 * Math.PI, q = R * (1 + 0.16 * Math.sin(a * 3 + px + i * 0.12) + 0.1 * Math.sin(a * 5 + py - i * 0.2)); return [X + Math.cos(a) * q, Y + Math.sin(a) * q]; }), m = pts.map((q, k) => { const z = pts[(k + 1) % 40]; return [(q[0] + z[0]) / 2, (q[1] + z[1]) / 2]; }); s += `<path d="M${m[39].map(f1).join()}${pts.map((q, k) => `Q${q.map(f1).join()} ${m[k].map(f1).join()}`).join("")}Z" fill="${at(1 - i / n)}" fill-opacity="${i === n ? 0.5 : 0.35}" stroke="${mixHex(c[2], c[3], 0.4)}" stroke-width="${f1(M / 900)}" stroke-opacity=".55"/>`; }
  } else if (kind === "tiles") {
    const g = M / (4 + d / 8);
    for (let y = 0; y < H; y += g) for (let x = 0; x < W; x += g) { const t = Math.floor(r() * 5), a = c[Math.floor(r() * 4)], b = c[Math.floor(r() * 4)], q = [`<path d="M${f1(x)},${f1(y)}h${f1(g)}a${f1(g)},${f1(g)} 0 0 1 ${f1(-g)},${f1(g)}z" fill="${a}"/>`, `<path d="M${f1(x + g)},${f1(y + g)}h${f1(-g)}a${f1(g)},${f1(g)} 0 0 1 ${f1(g)},${f1(-g)}z" fill="${a}"/>`, `<circle cx="${f1(x + g / 2)}" cy="${f1(y + g / 2)}" r="${f1(g * 0.36)}" fill="${a}"/>`, `<path d="M${f1(x)},${f1(y)}h${f1(g)}L${f1(x)},${f1(y + g)}z" fill="${a}"/>`, `<path d="M${f1(x)},${f1(y + g / 2)}a${f1(g / 2)},${f1(g / 2)} 0 0 1 ${f1(g)},0z" fill="${a}"/>`][t]; s += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(g + 0.6)}" height="${f1(g + 0.6)}" fill="${b}"/>${q}`; }
  } else if (kind === "confetti") {
    for (let i = 0; i < 20 + d * 3; i++) { const x = r() * W, y = r() * H, k = M * (0.006 + r() * 0.012), f = c[1 + Math.floor(r() * 3)], t = r(); s += t < 0.35 ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(k)}" fill="${f}"/>` : t < 0.7 ? `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(k * 2.6)}" height="${f1(k)}" rx="${f1(k / 2)}" fill="${f}" transform="rotate(${Math.round(r() * 180)} ${f1(x)} ${f1(y)})"/>` : `<path d="M${f1(x)},${f1(y)}q${f1(k)},${f1(-k * 1.8)} ${f1(k * 2)},0t${f1(k * 2)},0" fill="none" stroke="${f}" stroke-width="${f1(k * 0.6)}" stroke-linecap="round" transform="rotate(${Math.round(r() * 180)} ${f1(x)} ${f1(y)})"/>`; }
  } else {
    for (let k = 0; k < 2 + d / 20; k++) { const x = r() * W, y = r() * H, n = 4 + Math.floor(r() * 5), g = M * (0.025 + r() * 0.03); for (let i = n; i > 0; i--) s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(i * g)}" fill="${i % 2 ? c[1 + (k % 3)] : mixHex(c[0], c[1 + (k % 3)], 0.25)}"/>`; }
  }
  const sky = kind === "hills" || kind === "waves" ? `<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${c[0]}"/><stop offset="1" stop-color="${mixHex(c[0], c[1], 0.7)}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#s)"/>` : `<rect width="${W}" height="${H}" fill="${c[0]}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${sky}${s}</svg>`;
}
const svgUrl = (s: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
export function Backgrounds() {
  const [k, setK] = useState<BKind>("hills"), [c, setC] = useState(PAL[0][1]), [seed, setSeed] = useState(3), [d, setD] = useState(40), [size, setSize] = useState("1920x1080");
  const [W, H] = size.split("x").map(Number), svg = useMemo(() => bgSvg(k, c, W, H, seed, d), [k, c, W, H, seed, d]);
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <Lab stageClass="bg-surface" stage={<img src={svgUrl(svg)} alt={`${k} background`} className="max-h-[60vh] max-w-full rounded-xl object-contain shadow-lg" style={{ aspectRatio: `${W}/${H}` }} />}>
      <Panel title="Pattern" action={<Button size="sm" variant="primary" onClick={() => setSeed(Math.floor(Math.random() * 1e6))}><Dices className="size-3.5" /> New one</Button>}><div className="grid grid-cols-3 gap-2">{BK.map(([v, n]) => <button key={v} aria-pressed={k === v} onClick={() => setK(v)} className={cx("overflow-hidden rounded-xl border text-xs font-medium", k === v ? "border-brand-500 ring-2 ring-brand-500/40" : "border-line")}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={svgUrl(bgSvg(v, c, 320, 180, 3, v === "tiles" ? 10 : 34))} alt="" className="block aspect-video w-full" /><span className="block py-1">{n}</span></button>)}</div><div className="mt-4"><Range label="Detail" min={5} max={100} value={d} onChange={setD} /></div></Panel>
      <Panel title="Colours" action={<Button size="sm" variant="soft" onClick={() => { const h = Math.random() * 360, w = (a: number, s: number, l: number) => { const { ctx } = makeCanvas(1, 1); ctx.fillStyle = `hsl(${(h + a) % 360} ${s}% ${l}%)`; return ctx.fillStyle as string; }, g = 20 + Math.random() * 50; setC([w(0, 60, 93), w(g * 0.4, 58, 74), w(g, 55, 50), w(g * 1.6, 45, 24)]); }}><Dices className="size-3.5" /> Any</Button>}><div className="grid grid-cols-3 gap-2">{PAL.map(([n, p]) => <button key={n} onClick={() => setC(p)} aria-label={n} aria-pressed={p.join() === c.join()} className={cx("flex h-9 overflow-hidden rounded-xl", p.join() === c.join() && "ring-2 ring-brand-500 ring-offset-2 ring-offset-[var(--card)]")}>{p.map((x) => <i key={x} className="flex-1" style={{ background: x }} />)}</button>)}</div><div className="mt-4 space-y-2">{["Back", "Light", "Middle", "Deep"].map((n, i) => <Colour key={n} label={n} value={c[i]} onChange={(v) => setC(c.map((x, j) => (j === i ? v : x)))} />)}</div></Panel>
      <Panel title="Save"><div className="space-y-4"><Select value={size} onChange={setSize}><option value="1920x1080">Desktop, 1920 × 1080</option><option value="3840x2160">4K, 3840 × 2160</option><option value="1080x1920">Phone, 1080 × 1920</option><option value="1080x1080">Square, 1080 × 1080</option><option value="2480x3508">A4 page, 2480 × 3508</option></Select><ExportPanel name={`${k}-background`} w={W} h={H} scales={false} render={async () => { const im = new Image(); im.src = svgUrl(svg); await im.decode(); const { canvas, ctx } = makeCanvas(W, H); ctx.drawImage(im, 0, 0, W, H); return canvas; }} /><Button variant="soft" className="w-full" onClick={() => { const a = document.createElement("a"); a.href = svgUrl(svg); a.download = `${k}-background.svg`; a.click(); }}>Save SVG</Button></div></Panel>
    </Lab>
  );
}

/* ======================= noise ======================= */
const NK = [["grain", "Film grain"], ["paper", "Paper"], ["cloud", "Clouds"], ["fabric", "Fabric"], ["marble", "Marble"], ["wood", "Wood"]] as const;
/** Value noise that wraps round, so tiles meet without a seam. */
function field(size: number, cells: number, r: () => number) { const g = Float32Array.from({ length: cells * cells }, r), f = (t: number) => t * t * (3 - 2 * t); return (x: number, y: number) => { const X = ((x / size) * cells + cells * 8) % cells, Y = ((y / size) * cells + cells * 8) % cells, i = Math.floor(X), j = Math.floor(Y), u = f(X - i), v = f(Y - j), a = (p: number, q: number) => g[((q % cells) + cells) % cells * cells + (((p % cells) + cells) % cells)]; return (a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - v) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * v; }; }
export function noiseTile(kind: (typeof NK)[number][0], size: number, base: string, ink: string, amt: number, scale: number, seed: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(size, size), im = ctx.createImageData(size, size), r = rng(seed * 31 + 7), p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = p(base), b = p(ink), c0 = Math.max(2, Math.round(scale)), oct = [1, 2, 4, 8, 16].map((k) => field(size, Math.min(size, c0 * k), r)), fbm = (x: number, y: number) => oct.reduce((s, f, i) => s + f(x, y) / 2 ** (i + 1), 0) / 0.97, w = Math.max(2, Math.round(size / Math.max(8, Math.round(scale * 16)))), T = 2 * Math.PI;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    if (kind === "grain") v = r();
    else if (kind === "paper") v = fbm(x, y) * 0.55 + r() * 0.25 + (fbm(x + 1, y + 1) - fbm(x, y)) * 6 + 0.1;
    else if (kind === "cloud") v = Math.min(1, Math.max(0, (fbm(x, y) - 0.3) * 2.4));
    else if (kind === "fabric") { const over = (Math.floor(x / w) + Math.floor(y / w)) % 2, t = ((over ? x : y) % w) / w; v = 0.25 + Math.sin(t * Math.PI) * 0.45 * (over ? 1 : 0.8) + r() * 0.25; v = 1 - v; }
    else if (kind === "marble") v = Math.abs(Math.sin((T * (Math.round(scale / 2) || 1) * (x + y)) / size / 2 * 2 + fbm(x, y) * 9)) ** 0.35 * -1 + 1.05;
    else v = 0.5 + 0.5 * Math.sin((T * Math.max(2, Math.round(scale)) * y) / size + oct[0](x / 1, y) * 5 + Math.sin((T * x) / size) * 0.9) * 0.8 + (r() - 0.5) * 0.18;
    const k = Math.min(1, Math.max(0, v)) * (amt / 100), i = (y * size + x) * 4;
    for (let q = 0; q < 3; q++) im.data[i + q] = a[q] + (b[q] - a[q]) * k;
    im.data[i + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  return canvas;
}
const NP: Record<string, [string, string, number, number]> = { grain: ["#2f6b4c", "#ffffff", 18, 6], paper: ["#f6efdf", "#a08b63", 34, 6], cloud: ["#5fa8d8", "#ffffff", 90, 4], fabric: ["#4b7f8c", "#17343c", 70, 5], marble: ["#f4f2ee", "#6d6a70", 60, 4], wood: ["#c98f55", "#6f4222", 65, 8] };
export function NoiseTexture() {
  const [k, setK] = useState<(typeof NK)[number][0]>("paper"), [b, setB] = useState(NP.paper[0]), [i, setI] = useState(NP.paper[1]), [a, setA] = useState(NP.paper[2]), [s, setS] = useState(NP.paper[3]), [seed, setSeed] = useState(1), [size, setSize] = useState("512"), [url, setUrl] = useState("");
  useEffect(() => { const t = setTimeout(() => setUrl(noiseTile(k, 256, b, i, a, s, seed).toDataURL()), 60); return () => clearTimeout(t); }, [k, b, i, a, s, seed]);
  return (
    <Lab stage={<div className="rounded-2xl px-8 py-6 text-center font-display text-4xl font-semibold" style={{ color: lum(b) > 0.55 ? "#1b241e" : "#ffffff" }}>Touch it</div>} style={{ backgroundImage: `url(${url})`, backgroundColor: b, backgroundSize: 256 }} code={`.textured {\n  background: ${b} url("${k}-texture.png") repeat;\n  background-size: ${Math.round(+size / 2)}px;\n}`}>
      <Panel title="Texture" action={<Button size="sm" variant="soft" onClick={() => setSeed(Math.floor(Math.random() * 1e5))}><Dices className="size-3.5" /> New one</Button>}><Presets items={NK.map((x) => x[1])} active={NK.findIndex((x) => x[0] === k)} onPick={(n) => { const v = NK[n][0], p = NP[v]; setK(v); setB(p[0]); setI(p[1]); setA(p[2]); setS(p[3]); }} /><div className="mt-4 space-y-3"><Colour label="Base" value={b} onChange={setB} /><Colour label="Marks" value={i} onChange={setI} /><Range label="Strength" min={2} max={100} value={a} onChange={setA} suffix="%" />{k !== "grain" && <Range label="Fineness" min={2} max={16} value={s} onChange={setS} />}</div></Panel>
      <Panel title="Save the tile"><div className="space-y-4"><Select value={size} onChange={setSize}><option value="256">256 × 256</option><option value="512">512 × 512</option><option value="1024">1024 × 1024</option><option value="2048">2048 × 2048</option></Select><ExportPanel name={`${k}-texture`} w={+size} h={+size} scales={false} render={() => noiseTile(k, +size, b, i, a, s, seed)} /></div></Panel>
    </Lab>
  );
}

/* ======================= fonts ======================= */
const FN: Record<string, [string, number[], string]> = { "Playfair Display": ["playfair-display", [400, 700], "serif"], "Source Sans 3": ["source-sans-3", [400, 700], "sans-serif"], Montserrat: ["montserrat", [400, 700], "sans-serif"], Merriweather: ["merriweather", [400, 700], "serif"], "Space Grotesk": ["space-grotesk", [400, 700], "sans-serif"], Inter: ["inter", [400, 700], "sans-serif"], Poppins: ["poppins", [400, 700], "sans-serif"], Lora: ["lora", [400, 700], "serif"], "DM Serif Display": ["dm-serif-display", [400], "serif"], "DM Sans": ["dm-sans", [400, 700], "sans-serif"], Oswald: ["oswald", [400, 700], "sans-serif"], "Open Sans": ["open-sans", [400, 700], "sans-serif"], "Bebas Neue": ["bebas-neue", [400], "sans-serif"], Fraunces: ["fraunces", [400, 700], "serif"], "Work Sans": ["work-sans", [400, 700], "sans-serif"], "Libre Baskerville": ["libre-baskerville", [400, 700], "serif"], Nunito: ["nunito", [400, 700], "sans-serif"], Syne: ["syne", [400, 700], "sans-serif"], "Archivo Black": ["archivo-black", [400], "sans-serif"], "Cormorant Garamond": ["cormorant-garamond", [400, 700], "serif"], Raleway: ["raleway", [400, 700], "sans-serif"] };
const fam = (n: string) => `"KN ${n}", ${FN[n][2]}`;
let loaded = false;
function useFonts() {
  useEffect(() => {
    if (loaded) return;
    loaded = true;
    for (const [n, [f, w]] of Object.entries(FN)) for (const k of w) document.fonts.add(new FontFace(`KN ${n}`, `url(/vendor/fonts/${f}-${k}.woff2)`, { weight: w.length === 1 ? "400 700" : String(k), display: "swap" }));
  }, []);
}
const PAIRS: [string, string, string, string][] = [["Playfair Display", "Source Sans 3", "Magazine", "Elegant headings, easy reading. News, food, fashion."], ["Space Grotesk", "Inter", "Tech", "Sharp and modern. Apps, start-ups, portfolios."], ["Poppins", "Lora", "Friendly", "Round and warm together. Blogs and schools."], ["DM Serif Display", "DM Sans", "Studio", "Made as a family. Brands and agencies."], ["Bebas Neue", "Montserrat", "Poster", "Tall and loud. Events, sport, gyms."], ["Fraunces", "Work Sans", "Craft", "Soft and full of character. Cafés, handmade goods."], ["Montserrat", "Merriweather", "Classic", "Clean headings, book-like text. Long articles."], ["Oswald", "Open Sans", "News", "Narrow headings fit more words. News and reports."], ["Libre Baskerville", "Nunito", "Literary", "Old book meets soft round text. Writers and tutors."], ["Archivo Black", "Work Sans", "Bold", "One heavy voice, one calm voice. Landing pages."], ["Syne", "Inter", "Art", "Wide and unusual. Galleries, music, design."], ["Cormorant Garamond", "Raleway", "Wedding", "Light and graceful. Invites, jewellery, hotels."]];
const gurl = (a: string, b: string) => `https://fonts.googleapis.com/css2?${[...new Set([a, b])].map((n) => `family=${n.replace(/ /g, "+")}${FN[n][1].length > 1 ? ":wght@400;700" : ""}`).join("&")}&display=swap`;
export function FontPairing() {
  useFonts();
  const [h, setH] = useState(PAIRS[0][0]), [b, setB] = useState(PAIRS[0][1]), [t, setT] = useState("A quiet morning by the lake"), [p, setP] = useState("The first boats leave before sunrise. By eight the tea stalls are open, the birds are loud, and nobody is in a hurry."), [dark, setDark] = useState(false), [hs, setHs] = useState(52), [bs, setBs] = useState(18);
  const names = Object.keys(FN), cur = PAIRS.findIndex((x) => x[0] === h && x[1] === b), code = `<!-- In your page's <head> -->\n<link href="${gurl(h, b).replace(/&/g, "&amp;")}" rel="stylesheet">\n\n<style>\n  h1, h2, h3 { font-family: "${h}", ${FN[h][2]}; font-weight: 700; line-height: 1.15; }\n  body { font-family: "${b}", ${FN[b][2]}; font-size: ${bs}px; line-height: 1.6; }\n</style>`;
  return (
    <Lab code={code} lang="html" style={{ background: dark ? "#17201b" : "#fffdf7", color: dark ? "#eef4ee" : "#1c2620" }} stageClass="!place-items-center" stage={<article className="w-full max-w-xl py-4">
      <div style={{ fontFamily: fam(b), fontSize: 13, letterSpacing: ".08em" }} className="font-bold uppercase opacity-60">Weekend stories</div>
      <h2 contentEditable suppressContentEditableWarning onBlur={(e) => setT(e.currentTarget.textContent ?? "")} className="mt-3 break-words outline-none" style={{ fontFamily: fam(h), fontSize: `min(${hs}px, 11vw)`, lineHeight: 1.1, fontWeight: 700, textWrap: "balance" }}>{t}</h2>
      <p contentEditable suppressContentEditableWarning onBlur={(e) => setP(e.currentTarget.textContent ?? "")} className="mt-4 outline-none" style={{ fontFamily: fam(b), fontSize: bs, lineHeight: 1.6 }}>{p}</p>
      <div className="mt-6 flex items-center gap-4"><span className="rounded-lg px-4 py-2.5" style={{ fontFamily: fam(b), fontWeight: 700, fontSize: 15, background: dark ? "#b9e08a" : "#2f7044", color: dark ? "#17201b" : "#fff" }}>Read more</span><span style={{ fontFamily: fam(h), fontSize: 24, fontWeight: 700 }}>₹499</span></div>
    </article>}>
      <Panel title="Good pairs"><div className="grid max-h-[430px] grid-cols-2 gap-2 overflow-y-auto pr-1">{PAIRS.map((x, i) => <button key={x[2]} title={x[3]} aria-pressed={cur === i} onClick={() => { setH(x[0]); setB(x[1]); }} className={cx("rounded-xl border p-3 text-left", cur === i ? "border-brand-500 bg-brand-500/10 ring-2 ring-brand-500/30" : "border-line bg-surface hover:bg-[var(--line)]")}><div className="truncate text-xl font-bold leading-tight" style={{ fontFamily: fam(x[0]) }}>{x[2]}</div><div className="mt-1 line-clamp-2 text-[12px] leading-snug text-muted" style={{ fontFamily: fam(x[1]) }}>{x[0]} + {x[1]}</div></button>)}</div>{cur >= 0 && <p className="mt-3 text-sm text-muted">{PAIRS[cur][3]}</p>}</Panel>
      <Panel title="Mix your own"><div className="space-y-3"><div><Label>Headings</Label><Select value={h} onChange={setH}>{names.map((n) => <option key={n}>{n}</option>)}</Select></div><div><Label>Text</Label><Select value={b} onChange={setB}>{names.map((n) => <option key={n}>{n}</option>)}</Select></div><Range label="Heading size" min={24} max={90} value={hs} onChange={setHs} suffix="px" /><Range label="Text size" min={13} max={24} value={bs} onChange={setBs} suffix="px" /><Toggle checked={dark} onChange={setDark} label="Dark page" /><Button variant="soft" className="w-full" onClick={() => { const r = () => names[Math.floor(Math.random() * names.length)]; setH(r()); setB(r()); }}><Dices className="size-4" /> Surprise me</Button></div></Panel>
    </Lab>
  );
}

type FI = { name: string; fam: string; size: number; info: [string, string][]; chars: number[] };
/** Reads names and the letter list straight from a TTF or OTF file. */
function readFont(buf: ArrayBuffer): { info: [string, string][]; chars: number[] } {
  const d = new DataView(buf), info: [string, string][] = [], chars: number[] = [], tag = (o: number) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
  let base = 0;
  if (tag(0) === "ttcf") base = d.getUint32(12);
  if (["wOFF", "wOF2"].includes(tag(0))) return { info: [["Type", tag(0) === "wOF2" ? "WOFF2 web font" : "WOFF web font"]], chars };
  const T: Record<string, number> = {};
  for (let i = 0; i < d.getUint16(base + 4); i++) T[tag(base + 12 + i * 16)] = d.getUint32(base + 12 + i * 16 + 8);
  if (T.name) { const n = T.name, so = n + d.getUint16(n + 4), want: Record<number, string> = { 1: "Family", 2: "Style", 5: "Version", 0: "Copyright", 9: "Designer", 13: "Licence" }, got = new Map<number, string>(); for (let i = 0; i < d.getUint16(n + 2); i++) { const o = n + 6 + i * 12, pl = d.getUint16(o), id = d.getUint16(o + 6), l = d.getUint16(o + 8), at = so + d.getUint16(o + 10); if (!want[id] || (got.has(id) && pl !== 3)) continue; let s = ""; if (pl === 3 || pl === 0) for (let k = 0; k < l; k += 2) s += String.fromCharCode(d.getUint16(at + k)); else for (let k = 0; k < l; k++) s += String.fromCharCode(d.getUint8(at + k)); got.set(id, s); } [1, 2, 5, 9, 0, 13].forEach((k) => got.get(k) && info.push([want[k], got.get(k)!.slice(0, 220)])); }
  if (T.cmap) { const c = T.cmap; let o4 = 0, o12 = 0; for (let i = 0; i < d.getUint16(c + 2); i++) { const o = c + d.getUint32(c + 4 + i * 8 + 4), f = d.getUint16(o); if (f === 4) o4 = o; if (f === 12) o12 = o; } if (o12) for (let i = 0; i < d.getUint32(o12 + 12); i++) { const a = d.getUint32(o12 + 16 + i * 12), b = d.getUint32(o12 + 20 + i * 12); for (let k = a; k <= b && chars.length < 70000; k++) chars.push(k); } else if (o4) { const n = d.getUint16(o4 + 6) / 2; for (let i = 0; i < n; i++) { const e = d.getUint16(o4 + 14 + i * 2), s = d.getUint16(o4 + 16 + n * 2 + i * 2); if (s === 0xffff) continue; for (let k = s; k <= e; k++) chars.push(k); } } }
  info.push(["Characters", chars.length.toLocaleString("en-IN")]);
  return { info, chars: chars.filter((x) => x > 32 && !(x >= 0x7f && x <= 0xa0)) };
}
export function FontPreview() {
  useFonts();
  const [t, setT] = useState("The quick brown fox jumps over the lazy dog 0123456789"), [size, setSize] = useState(34), [bold, setBold] = useState(false), [kind, setKind] = useState<"all" | "serif" | "sans-serif">("all"), [mine, setMine] = useState<FI[]>([]), [on, setOn] = useState<string | null>(null), [all, setAll] = useState(false);
  const open = (f: File[]) => void (async () => { for (const x of f) try { const buf = await x.arrayBuffer(), id = `Mine ${uid()}`, face = new FontFace(id, buf.slice(0)); await face.load(); document.fonts.add(face); const r = readFont(buf); setMine((m) => [{ name: r.info.find((q) => q[0] === "Family")?.[1] ?? x.name.replace(/\.\w+$/, ""), fam: `"${id}"`, size: x.size, ...r }, ...m]); setOn(`"${id}"`); setAll(false); } catch { toast.error(`${x.name} isn't a font this browser can open`); } })();
  const cur = mine.find((m) => m.fam === on), list = [...mine.map((m) => [m.name, m.fam, "Yours"]), ...Object.entries(FN).filter((x) => kind === "all" || x[1][2] === kind).map(([n, x]) => [n, fam(n), x[2] === "serif" ? "Serif" : "Sans"])];
  const save = useCallback(async (f: string, n: string) => { await document.fonts.load(`${bold ? 700 : 400} 100px ${f}`); const m = makeCanvas(1, 1).ctx; m.font = `${bold ? 700 : 400} 100px ${f}`; const { canvas, ctx } = makeCanvas(Math.min(6000, m.measureText(t).width + 60), 180); ctx.font = m.font; ctx.fillStyle = "#111"; ctx.textBaseline = "middle"; ctx.fillText(t, 30, 92, canvas.width - 60); canvas.toBlob((b) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b!); a.download = `${n.replace(/\W+/g, "-")}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }); }, [bold, t]);
  return (
    <div className="space-y-4" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files.length) open([...e.dataTransfer.files]); }}>
      <div className="glass grid gap-4 rounded-3xl p-5 md:grid-cols-[minmax(0,1fr)_200px]"><Input value={t} onChange={(e) => setT(e.target.value)} aria-label="Words to try" className="!h-12 !text-lg" /><Range label="Size" min={14} max={120} value={size} onChange={setSize} suffix="px" /><div className="flex flex-wrap items-center gap-2 md:col-span-2"><FileButton variant="primary" size="sm" accept=".ttf,.otf,.woff,.woff2" multiple onFiles={open}><Type className="size-3.5" /> Open a font file</FileButton><Chips value={kind} onChange={setKind} options={[["all", "All"], ["serif", "Serif"], ["sans-serif", "Sans"]]} /><Chips value={bold ? "b" : "r"} onChange={(v) => setBold(v === "b")} options={[["r", "Regular"], ["b", "Bold"]]} /></div></div>
      {cur && <Panel title={cur.name} action={<Button size="sm" variant="soft" onClick={() => setOn(null)}>Close</Button>}><div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[300px_minmax(0,1fr)]"><dl className="space-y-2.5 text-sm">{[["File", `${Math.round(cur.size / 1024)} KB`], ...cur.info].map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}</dl><div>{cur.chars.length ? <><div className="grid max-h-96 grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-1 overflow-y-auto">{cur.chars.slice(0, all ? 3000 : 240).map((c) => <button key={c} title={`U+${c.toString(16).toUpperCase().padStart(4, "0")}, tap to copy`} onClick={() => { void navigator.clipboard.writeText(String.fromCodePoint(c)); toast.success(`${String.fromCodePoint(c)} copied`); }} className="grid aspect-square place-items-center rounded-lg bg-surface text-2xl hover:bg-[var(--line)]" style={{ fontFamily: cur.fam }}>{String.fromCodePoint(c)}</button>)}</div>{cur.chars.length > 240 && <Button size="sm" variant="soft" className="mt-3" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${Math.min(3000, cur.chars.length).toLocaleString("en-IN")} characters`}</Button>}</> : <p style={{ fontFamily: cur.fam }} className="text-3xl leading-relaxed">AaBbCcDdEeFfGgHhIiJjKkLlMmNnOoPpQqRrSsTtUuVvWwXxYyZz 0123456789 &amp;!?@₹</p>}</div></div></Panel>}
      <ul className="space-y-2">{list.map(([n, f, k]) => <li key={f} className="glass flex items-center gap-4 rounded-2xl px-5 py-3.5"><div className="min-w-0 flex-1"><div className="flex items-center gap-2 text-xs text-muted"><b className="font-semibold text-fg">{n}</b>{k}</div><div className="overflow-x-auto whitespace-nowrap py-1 leading-snug" style={{ fontFamily: f, fontSize: size, fontWeight: bold ? 700 : 400 }}>{t || "Type something"}</div></div>{k === "Yours" && on !== f && <Button size="sm" variant="soft" onClick={() => setOn(f)}>Letters</Button>}<Button size="sm" variant="soft" onClick={() => void save(f, n)}>PNG</Button></li>)}</ul>
    </div>
  );
}
