"use client";

// Whiteboard: the list of boards, and the editor with its tools.
import { AnimatePresence, motion } from "motion/react";
import { AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignLeft, AlignRight, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, ArrowDownToLine, ArrowLeft, ArrowUpToLine, Bold, Circle, Cloud, Copy, CornerDownRight, Diamond, Download, Eraser, FileUp, Frame, Group, Hand, Hexagon, Highlighter, ImagePlus, Keyboard, LayoutGrid, Lock, LockOpen, Maximize2, Minimize2, Minus, MousePointer2, MoveUpRight, Network, PenLine, Pill, Plus, Presentation, Redo2, Scan, Slash, Spline, Square, SquareRoundCorner, StickyNote, Trash2, Triangle, Type, Undo2, Ungroup, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "@/lib/toast";
import { Chips, FileButton, Status, saveBlob, useJob, usePasteFiles } from "@/components/editor";
import { Button, SectionTitle, Select, cx } from "@/components/ui";
import { baseName, formatBytes } from "@/lib/helpers";
import { dur, ease, stagger } from "@/lib/motion";
import { branch, START, Surface, type Style, type Tool } from "./canvas";
import { drawItems, fit, fitMind } from "./draw";
import { Board } from "./engine";
import { COLORS, copies, mid, rootOf, tidyMind, tint, uid, union, type It, type Pt, type Shape } from "./model";
import { pack, pdf, picture, png, svg, unpack } from "./output";
import { addPic, dropBoard, listBoards, PAPER, pic, saveBoard, sweep, type Grid, type Paper, type Saved } from "./store";
import { TEMPLATES } from "./templates";

const LAST = "tv.board.open", LOOK = "tv.board.style";
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
const blank = (name = "My board", items: It[] = []): Saved => ({ id: uid(), name, at: Date.now(), items, paper: document.documentElement.classList.contains("dark") ? "dark" : "white", grid: "dots" });

/** A small picture of a board for its card. */
function shotOf(b: { items: It[]; paper: Paper }, w = 480, h = 300): HTMLCanvasElement {
  const e = new Board({ ...blank("", b.items), paper: b.paper }), c = document.createElement("canvas"), u = e.bounds() ?? { x: 0, y: 0, w: 1, h: 1 }, z = Math.min(1.4, (w - 40) / u.w, (h - 40) / u.h), x = c.getContext("2d")!;
  c.width = w; c.height = h;
  x.fillStyle = PAPER[b.paper].bg; x.fillRect(0, 0, w, h);
  x.setTransform(z, 0, 0, z, w / 2 - mid(u).x * z, h / 2 - mid(u).y * z);
  drawItems(x, b.items, e.get, u, PAPER[b.paper], z, pic);
  return c;
}

export function Whiteboard() {
  const [open, setOpen] = useState<Saved | null>(null), [full, setFull] = useState(false), [boot, setBoot] = useState(true), [list, setList] = useState<Saved[]>([]), job = useJob(), stored = useRef(true);
  const load = useCallback(() => listBoards().then(setList, () => void (stored.current = false)), []);
  const enter = useCallback(async (s: Saved) => {
    await saveBoard(s).catch(() => { if (stored.current) toast("This browser isn't letting Kitnuvo save. Use Save, Board file, before you close the page."); stored.current = false; });
    try { sessionStorage.setItem(LAST, s.id); } catch {}
    setOpen(s);
  }, []);
  useEffect(() => {
    let id: string | null = null;
    try { id = sessionStorage.getItem(LAST); } catch {}
    void listBoards().then((l) => { setList(l); const s = id && l.find((x) => x.id === id); if (s) setOpen(s); }, () => void (stored.current = false)).then(() => setBoot(false));
  }, []);
  useEffect(() => { const d = document.documentElement; d.toggleAttribute("data-studio", !!open); if (open) scrollTo({ top: 0 }); return () => d.removeAttribute("data-studio"); }, [open]);
  useEffect(() => { if (!full) return; const was = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => void (document.body.style.overflow = was); }, [full]);
  const files = (fs: File[]) => void job.run(async (c) => {
    c.progress(0, "Opening");
    const file = fs.find((f) => /\.(kitboard|json)$/i.test(f.name));
    if (file) return enter(await unpack(file));
    const s = blank(baseName(fs[0].name));
    s.items = await pictures(fs, { x: 0, y: 0 });
    if (s.items.length) await enter(s);
  });
  if (boot) return <div className="skeleton h-[60vh] rounded-3xl" />;
  if (open) return <div className={full ? "fixed inset-0 z-50 !m-0" : "h-[calc(100dvh-7.5rem)] min-h-[520px] [[data-pane]_&]:h-[calc(100dvh-1.5rem)]"}><Editor key={open.id} s={open} full={full} setFull={setFull} home={() => { try { sessionStorage.removeItem(LAST); } catch {} setFull(false); setOpen(null); void load(); }} /></div>;
  return <Home list={list} enter={enter} files={files} busy={job.busy} reload={load} />;
}

function Home({ list, enter, files, busy, reload }: { list: Saved[]; enter: (s: Saved) => void; files: (f: File[]) => void; busy: string | null; reload: () => void }) {
  usePasteFiles(files);
  const shots = useMemo(() => TEMPLATES.map((t) => shotOf({ items: t.make(), paper: "white" }).toDataURL()), []);
  const drop = async (s: Saved) => {
    await dropBoard(s.id);
    reload();
    const t = setTimeout(() => void sweep().catch(() => {}), 11000);
    toast(`${s.name} deleted`, { duration: 10000, action: { label: "Undo", onClick: () => (clearTimeout(t), void saveBoard(s).then(reload)) } });
  };
  const tile = "lift group block w-full overflow-hidden rounded-2xl border border-line bg-[var(--card)] text-left";
  return (
    <div className="space-y-8" data-dropzone onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files.length) (e.preventDefault(), files([...e.dataTransfer.files])); }}>
      <div className="glass flex flex-wrap items-center gap-3 rounded-3xl p-5 sm:p-7">
        <div className="min-w-60 flex-1"><h2 className="font-display text-2xl font-semibold">Think it out on an endless board</h2><p className="mt-1 text-muted">Pens, sticky notes, shapes and arrows that stay joined. Saved on this device as you go.</p></div>
        <Button variant="primary" size="lg" onClick={() => enter(blank())}><Plus className="size-5" /> New board</Button>
        <FileButton variant="soft" size="lg" accept="image/*,.kitboard,.json" multiple onFiles={files}><FileUp className="size-4" /> Open a picture or board</FileButton>
        <Status s={busy} className="basis-full" />
      </div>
      {list.length > 0 && (
        <section>
          <SectionTitle>Your boards</SectionTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {list.map((s, i) => (
              <motion.div key={s.id} {...stagger(i)} className="relative">
                <button className={tile} onClick={() => enter(s)}>
                  {s.thumb ? <img src={s.thumb} alt="" className="aspect-[8/5] w-full border-b border-line object-cover" /> : <div className="grid aspect-[8/5] place-items-center border-b border-line text-muted"><Presentation className="size-8" /></div>}
                  <span className="block p-3 pr-20"><b className="block truncate font-semibold">{s.name}</b><span className="text-[13px] text-muted">{s.items.length} items · {ago(s.at)}</span></span>
                </button>
                <span className="absolute bottom-2.5 right-2 flex">
                  <Icon icon={Copy} label={`Copy ${s.name}`} onClick={() => void saveBoard({ ...s, id: uid(), name: `${s.name} copy`, at: Date.now() }).then(reload)} />
                  <Icon icon={Trash2} label={`Delete ${s.name}`} onClick={() => void drop(s)} />
                </span>
              </motion.div>
            ))}
          </div>
        </section>
      )}
      <section>
        <SectionTitle>Start from a layout</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {TEMPLATES.map((t, i) => (
            <motion.button key={t.id} {...stagger(i)} className={tile} onClick={() => enter(blank(t.name, t.make()))}>
              <img src={shots[i]} alt="" className="aspect-[8/5] w-full border-b border-line object-cover" />
              <span className="block p-3"><b className="block font-semibold">{t.name}</b><span className="text-[13px] text-muted">{t.blurb}</span></span>
            </motion.button>
          ))}
        </div>
      </section>
    </div>
  );
}

async function pictures(fs: File[], at: Pt): Promise<It[]> {
  const out: It[] = [];
  let x = at.x;
  for (const f of fs) try {
    const p = await addPic(f), k = Math.min(1, 520 / Math.max(p.w, p.h));
    out.push({ id: uid(), k: "image", x, y: at.y, w: p.w * k, h: p.h * k, img: p.id });
    x += p.w * k + 24;
  } catch { toast.error(`${f.name} isn't a picture that can be opened here.`); }
  return out;
}

/* ---------- small parts ---------- */

function Icon({ icon: I, label, on, className, ...p }: { icon: LucideIcon; label: string; on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" title={label} aria-label={label} aria-pressed={on} {...p} className={cx("grid size-9 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-35", on ? "bg-brand-500/22" : "hover:bg-surface", className)}><I className="size-[18px]" /></button>;
}
const card = "rounded-2xl border border-[var(--line-strong)] bg-[var(--card)] shadow-lg";
const Rule = () => <i className="mx-1 h-6 w-px shrink-0 bg-[var(--line-strong)]" />;
/** A button with a small panel that closes when you press anywhere else. */
function Pop({ label, face, children, up, wide }: { label: string; face: React.ReactNode; children: React.ReactNode | ((close: () => void) => React.ReactNode); up?: boolean; wide?: boolean }) {
  const [on, setOn] = useState(false), ref = useRef<HTMLDivElement>(null), [pos, setPos] = useState<React.CSSProperties>({});
  useEffect(() => {
    if (!on) return;
    const f = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOn(false), k = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[data-menu]") && (e.stopPropagation(), setOn(false));
    document.addEventListener("pointerdown", f, true);
    document.addEventListener("keydown", k, true);
    return () => { document.removeEventListener("pointerdown", f, true); document.removeEventListener("keydown", k, true); };
  }, [on]);
  const open = () => {
    const r = ref.current!.getBoundingClientRect(), w = wide ? 300 : 220;
    setPos({ width: w, left: Math.max(8, Math.min(innerWidth - w - 8, r.left)), ...(up ? { bottom: innerHeight - r.top + 8 } : { top: r.bottom + 8 }) });
    setOn(!on);
  };
  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" title={label} aria-label={label} aria-expanded={on} onClick={open} className={cx("flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg px-1.5 text-sm transition-colors", on ? "bg-brand-500/22" : "hover:bg-surface")}>{face}</button>
      <AnimatePresence>{on && <motion.div initial={{ opacity: 0, y: up ? 6 : -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast, ease }} className={cx(card, "fixed z-[70] max-h-[60vh] overflow-y-auto p-3")} style={pos}>{typeof children === "function" ? children(() => setOn(false)) : children}</motion.div>}</AnimatePresence>
    </div>
  );
}
function Colours({ value, onChange }: { value?: string; onChange: (c: string) => void }) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {COLORS.map(([c, n]) => <button key={c} type="button" aria-label={n} title={n} aria-pressed={value === c} onClick={() => onChange(c)} className={cx("size-8 rounded-xl border border-[var(--line-strong)]", value === c && "ring-2 ring-fg ring-offset-2 ring-offset-[var(--card)]")} style={{ background: c === "ink" ? "linear-gradient(135deg,#1b211d 50%,#fff 50%)" : c }} />)}
      <label className="col-span-5 mt-1 flex items-center justify-between gap-2 text-[13px]">Another colour<input type="color" aria-label="Another colour" value={value && value !== "ink" ? value : "#2f6fdb"} onChange={(e) => onChange(e.target.value)} className="h-8 w-14 cursor-pointer rounded-lg border border-line bg-transparent" /></label>
    </div>
  );
}
const Dot = ({ c, t }: { c?: string; t?: boolean }) => <i className="size-5 rounded-md border border-[var(--line-strong)]" style={{ background: !c || c === "ink" ? "linear-gradient(135deg,#1b211d 50%,#fff 50%)" : t ? tint(c) : c }} />;
const Slide = ({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) => <label className="block text-[13px]">{label}<span className="tabular float-right text-muted">{Math.round(value)}</span><input type="range" aria-label={label} className="mt-1 w-full" min={min} max={max} value={value} onChange={(e) => onChange(+e.target.value)} /></label>;

const SHAPES: [Shape, string, LucideIcon][] = [["round", "Rounded box", SquareRoundCorner], ["rect", "Box", Square], ["ellipse", "Circle", Circle], ["diamond", "Diamond, for a choice", Diamond], ["pill", "Pill, for start or end", Pill], ["slant", "Slanted box, for input", Slash], ["cylinder", "Drum, for stored data", Presentation], ["triangle", "Triangle", Triangle], ["hexagon", "Hexagon", Hexagon], ["cloud", "Cloud", Cloud]];
const ShapeIcon = ({ s }: { s: Shape }) => { const I = SHAPES.find((x) => x[0] === s)![2]; return s === "slant" ? <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M8 5h13l-5 14H3z" /></svg> : s === "cylinder" ? <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2"><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /></svg> : <I className="size-[18px]" />; };
const ROUTES: [NonNullable<It["route"]>, string, LucideIcon][] = [["elbow", "Square corners", CornerDownRight], ["curve", "Curved", Spline], ["straight", "Straight", Minus]];

/* ---------- editor ---------- */

function Editor({ s, full, setFull, home }: { s: Saved; full: boolean; setFull: (v: boolean) => void; home: () => void }) {
  const [b] = useState(() => new Board(s)), [tool, setTool0] = useState<Tool>("select"), [name, setName] = useState(s.name), [saved, setSaved] = useState<"yes" | "no" | "off">("yes"), [help, setHelp] = useState(false), job = useJob(), pick = useRef<HTMLInputElement>(null);
  const [st, setSt] = useState<Style>(START);
  // Drawing tools start with nothing chosen, so no handles are in the way.
  const setTool = useCallback((t: Tool) => { if (t !== "select" && b.sel.size) b.pick([]); setTool0(t); }, [b]);
  useSyncExternalStore(b.on, b.version, b.version);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(LOOK) ?? "null"); if (v) setSt({ ...START, ...v }); } catch {} }, []);
  const style = (p: Partial<Style>) => setSt((v) => { const n = { ...v, ...p }; try { localStorage.setItem(LOOK, JSON.stringify(n)); } catch {} return n; });

  /* saving */
  const timer = useRef(0), at = useRef(s.at), thumb = useRef(s.thumb);
  const now = useCallback((shot = true): Saved => { if (shot && b.items.length) try { thumb.current = shotOf(b).toDataURL("image/jpeg", 0.75); } catch {} return { id: b.id, name: b.name, at: at.current, items: b.items, view: b.view, paper: b.paper, grid: b.grid, thumb: b.items.length ? thumb.current : undefined }; }, [b]);
  const save = useCallback(async (shot = true) => { clearTimeout(timer.current); timer.current = 0; try { await saveBoard(now(shot)); setSaved("yes"); } catch { setSaved("off"); } }, [now]);
  useEffect(() => {
    b.dirty = () => { at.current = Date.now(); setSaved((v) => (v === "off" ? v : "no")); clearTimeout(timer.current); timer.current = window.setTimeout(() => void save(b.items.length < 1500), 700); };
    const hide = () => { if (timer.current) void save(false); };
    addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", hide);
    if (s.view && s.items.length) (b.view = s.view); else requestAnimationFrame(() => requestAnimationFrame(() => b.fitView()));
    return () => { removeEventListener("pagehide", hide); document.removeEventListener("visibilitychange", hide); void save(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b]);

  const sel = b.chosen(), only = (k: It["k"]) => sel.length > 0 && sel.every((i) => i.k === k), same = <K extends keyof It>(k: K): It[K] | undefined => (sel.length && sel.every((i) => i[k] === sel[0][k]) ? sel[0][k] : undefined), free = sel.some((i) => !i.lock), mind = sel.length === 1 && sel[0].mind !== undefined;
  const patch = (p: Partial<It>, tag = "") => b.patch(b.sel, (i) => { const n = { ...i, ...p }; return n.mind !== undefined ? fitMind(n) : fit(n); }, tag);
  const addFiles = (fs: File[], p: Pt = mid(b.see())) => void job.run(async (c) => {
    c.progress(0, "Opening the pictures");
    const l = await pictures(fs, p), u = union(l);
    if (u) b.add(l.map((i) => ({ ...i, x: i.x - u.w / 2, y: i.y - u.h / 2 })));
    setTool("select");
  });
  const layout = (make: () => It[]) => {
    const l = make(), u = b.bounds();
    const m = new Map(l.map((i) => [i.id, i])), e = new Board(blank("", l)), v = e.bounds()!;
    // Next to what is already there.
    b.add(u ? copies(l, u.x + u.w + 160 - v.x, u.y - v.y, (id) => m.get(id)) : l);
    b.fitView(b.chosen());
  };
  const tools: [Tool, string, string, LucideIcon][] = [["select", "Choose and move", "V", MousePointer2], ["hand", "Move the board", "H", Hand], ["pen", "Pen", "P", PenLine], ["marker", "Highlighter", "M", Highlighter], ["eraser", "Eraser", "E", Eraser], ["note", "Sticky note", "N", StickyNote], ["shape", "Shape", "S", Square], ["text", "Text", "T", Type], ["line", "Arrow", "L", MoveUpRight], ["frame", "Frame", "F", Frame]];
  const penny = tool === "pen" || tool === "marker";
  const strip = tool !== "select" ? (
    penny ? <><Pop label="Colour" face={<Dot c={tool === "pen" ? st.pen : st.mark} />}><Colours value={tool === "pen" ? st.pen : st.mark} onChange={(c) => style(tool === "pen" ? { pen: c } : { mark: c === "ink" ? "#7a8580" : c })} /></Pop><Rule />{(tool === "pen" ? [2, 4, 8, 14] : [12, 20, 34]).map((w) => <button key={w} aria-label={`${w} thick`} aria-pressed={(tool === "pen" ? st.penW : st.markW) === w} onClick={() => style(tool === "pen" ? { penW: w } : { markW: w })} className={cx("grid size-9 place-items-center rounded-lg", (tool === "pen" ? st.penW : st.markW) === w ? "bg-brand-500/22" : "hover:bg-surface")}><i className="rounded-full bg-fg" style={{ width: Math.min(22, tool === "pen" ? w + 2 : w * 0.6), height: Math.min(22, tool === "pen" ? w + 2 : w * 0.6) }} /></button>)}</>
    : tool === "note" ? COLORS.map(([c, n]) => <button key={c} aria-label={`${n} note`} aria-pressed={st.note === c} onClick={() => style({ note: c })} className={cx("m-0.5 size-8 shrink-0 rounded-lg border border-[var(--line-strong)]", st.note === c && "ring-2 ring-fg ring-offset-1 ring-offset-[var(--card)]")} style={{ background: tint(c) }} />)
    : tool === "shape" ? <>{SHAPES.map(([v, n]) => <button key={v} title={n} aria-label={n} aria-pressed={st.sh === v} onClick={() => style({ sh: v })} className={cx("grid size-9 shrink-0 place-items-center rounded-lg", st.sh === v ? "bg-brand-500/22" : "hover:bg-surface")}><ShapeIcon s={v} /></button>)}<Rule /><Pop label="Colour" face={<Dot c={st.shape} />}><div className="space-y-3"><Colours value={st.shape} onChange={(c) => style({ shape: c })} /><Chips value={st.fill} onChange={(fill) => style({ fill })} options={[["none", "Outline"], ["tint", "Light"], ["solid", "Full"]]} /></div></Pop></>
    : tool === "line" ? <>{ROUTES.map(([v, n, I]) => <Icon key={v} icon={I} label={n} on={st.route === v} onClick={() => style({ route: v })} />)}<Rule /><Icon icon={MoveUpRight} label="Arrow at the end" on={st.hb} onClick={() => style({ hb: !st.hb })} /><Pop label="Colour" face={<Dot c={st.line} />}><Colours value={st.line} onChange={(line) => style({ line })} /></Pop></>
    : tool === "text" ? <span className="px-2 text-sm text-muted">Press where the text should go</span>
    : tool === "eraser" ? <span className="px-2 text-sm text-muted">Rub over pen lines and arrows</span>
    : tool === "frame" ? <span className="px-2 text-sm text-muted">Drag a frame. It holds things together and can be a PDF page</span> : null
  ) : sel.length && !b.editing ? (
    <>
      {!sel.every((i) => i.k === "image" || i.k === "frame") && <Pop label="Colour" face={<Dot c={same("c") ?? sel[0].c} t={only("note")} />}><div className="space-y-3"><Colours value={same("c")} onChange={(c) => { patch({ c }, "c"); if (only("note")) style({ note: c }); else if (only("shape")) style({ shape: c }); else if (only("line")) style({ line: c }); }} />{sel.some((i) => i.k === "shape") && <Chips value={same("fill") ?? "none"} onChange={(fill) => (patch({ fill }), style({ fill }))} options={[["none", "Outline"], ["tint", "Light"], ["solid", "Full"]]} />}</div></Pop>}
      {sel.some((i) => i.k === "shape") && !mind && <Pop label="Change shape" wide face={<ShapeIcon s={same("sh") ?? "round"} />}><div className="grid grid-cols-5 gap-1.5">{SHAPES.map(([v, n]) => <button key={v} title={n} aria-label={n} aria-pressed={same("sh") === v} onClick={() => b.patch(b.sel, (i) => (i.k === "shape" ? fit({ ...i, sh: v }) : i))} className={cx("grid h-10 place-items-center rounded-lg", same("sh") === v ? "bg-brand-500/22" : "hover:bg-surface")}><ShapeIcon s={v} /></button>)}</div></Pop>}
      {only("line") && <>{ROUTES.map(([v, n, I]) => <Icon key={v} icon={I} label={n} on={same("route") === v} onClick={() => (patch({ route: v }), style({ route: v }))} />)}<Rule /><Icon icon={ArrowLeft} label="Arrow at the start" on={!!same("ha")} onClick={() => patch({ ha: !sel[0].ha })} /><Icon icon={MoveUpRight} label="Arrow at the end" on={!!same("hb")} onClick={() => patch({ hb: !sel[0].hb })} /></>}
      {sel.some((i) => ["shape", "line", "draw"].includes(i.k)) && <Pop label="Line" face={<Minus className="size-[18px]" strokeWidth={3.5} />}><div className="space-y-3"><Slide label="Thickness" min={1} max={only("draw") ? 40 : 12} value={sel.find((i) => i.sw)?.sw ?? 2} onChange={(sw) => patch({ sw }, "sw")} />{!only("draw") && <Chips value={same("dash") ? "y" : "n"} onChange={(v) => patch({ dash: v === "y" || undefined })} options={[["n", "Solid"], ["y", "Dashed"]]} />}</div></Pop>}
      {sel.some((i) => ["text", "note", "shape", "line"].includes(i.k)) && (
        <Pop label="Text style" wide face={<Type className="size-[18px]" />}>
          <div className="space-y-3">
            <Chips value={same("font") ?? "sans"} onChange={(font) => patch({ font })} options={[["sans", "Plain"], ["hand", "Handwritten"], ["serif", "Bookish"]]} />
            <Slide label="Size" min={8} max={120} value={sel.find((i) => i.text !== undefined)?.size ?? (only("text") ? 24 : 16)} onChange={(size) => patch({ size }, "size")} />
            <div className="flex gap-1"><Icon icon={Bold} label="Bold" on={!!same("bold")} onClick={() => patch({ bold: !sel[0].bold })} />{([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([v, I]) => <Icon key={v} icon={I} label={`Text ${v === "center" ? "in the middle" : `on the ${v}`}`} on={same("al") === v} onClick={() => patch({ al: v })} />)}{only("note") && <Button size="sm" onClick={() => patch({ size: undefined })}>Fit to note</Button>}</div>
          </div>
        </Pop>
      )}
      {mind && <><Rule /><Button size="sm" onClick={() => { const id = branch(b, sel[0].id); if (id) ((b.editing = id), b.tell()); }}><Plus className="size-4" /> Branch</Button><Icon icon={Network} label="Tidy the mind map" onClick={() => b.change((l) => tidyMind(l, rootOf(sel[0].id, b.get)))} /></>}
      {sel.length > 1 && (
        <Pop label="Line up" wide face={<AlignStartVertical className="size-[18px]" />}>
          <div className="grid grid-cols-4 gap-1">{([["l", "Left edges", AlignStartVertical], ["c", "Middles, side to side", AlignCenterVertical], ["r", "Right edges", AlignEndVertical], ["dx", "Even gaps across", AlignHorizontalSpaceAround], ["t", "Top edges", AlignStartHorizontal], ["m", "Middles, up and down", AlignCenterHorizontal], ["b", "Bottom edges", AlignEndHorizontal], ["dy", "Even gaps down", AlignVerticalSpaceAround]] as const).map(([v, n, I]) => <Icon key={v} icon={I} label={n} className="w-full" onClick={() => b.align(v)} />)}</div>
          <Button size="sm" variant="soft" className="mt-2 w-full" onClick={() => b.tidy()}><LayoutGrid className="size-4" /> Put in neat rows</Button>
        </Pop>
      )}
      <Rule />
      {sel.length > 1 && <Icon icon={sel.every((i) => i.g && i.g === sel[0].g) ? Ungroup : Group} label={sel.every((i) => i.g && i.g === sel[0].g) ? "Ungroup" : "Group"} onClick={() => (sel.every((i) => i.g && i.g === sel[0].g) ? b.ungroup() : b.group())} />}
      <Icon icon={Copy} label="Duplicate" onClick={() => b.duplicate()} />
      <Icon icon={ArrowUpToLine} label="Bring to front" onClick={() => b.order(true)} />
      <Icon icon={ArrowDownToLine} label="Send to back" onClick={() => b.order(false)} />
      <Icon icon={free ? Lock : LockOpen} label={free ? "Lock in place" : "Unlock"} onClick={() => b.patch(b.sel, (i) => ({ ...i, lock: free || undefined }))} />
      <Icon icon={Trash2} label="Delete" disabled={!free} onClick={() => b.remove(b.sel)} />
    </>
  ) : null;

  return (
    <div data-dropzone data-studio-editor="board" className={cx("relative flex h-full flex-col overflow-hidden bg-[var(--card)]", !full && "rounded-3xl border border-line")}>
      <header className="flex items-center gap-1 border-b border-line p-1.5">
        <Icon icon={ArrowLeft} label="All boards" onClick={home} />
        <input aria-label="Board name" className="min-w-0 flex-1 truncate rounded-lg bg-transparent px-2 py-1.5 font-semibold outline-none focus:bg-surface sm:max-w-64" value={name} onChange={(e) => { setName(e.target.value); b.name = e.target.value.trim() || "My board"; b.dirty(); }} />
        <span className="hidden text-[13px] text-muted md:block" role="status">{saved === "yes" ? "Saved on this device" : saved === "no" ? "Saving…" : "Can't save here"}</span>
        <span className="flex-1" />
        <Icon icon={Undo2} label="Undo (Ctrl+Z)" disabled={!b.canUndo()} onClick={b.undo} />
        <Icon icon={Redo2} label="Redo (Ctrl+Y)" disabled={!b.canRedo()} onClick={b.redo} />
        <Pop label="Add a layout" wide face={<LayoutGrid className="size-[18px]" />}>{(close) => <div className="space-y-1"><div className="px-2 pb-1 text-[13px] text-muted">Added beside what you have</div>{TEMPLATES.map((t) => <button key={t.id} onClick={() => (layout(t.make), close())} className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-surface"><b className="text-sm font-semibold">{t.name}</b><span className="block text-[13px] text-muted">{t.blurb}</span></button>)}</div>}</Pop>
        <Pop label="Board look" face={<Dot c={PAPER[b.paper].bg} />}><div className="space-y-3"><div><div className="mb-1.5 text-[13px]">Paper</div><Chips<Paper> value={b.paper} onChange={(v) => { b.paper = v; b.dirty(); b.tell(); }} options={[["white", "White"], ["cream", "Cream"], ["dark", "Dark"]]} /></div><div><div className="mb-1.5 text-[13px]">Pattern</div><Chips<Grid> value={b.grid} onChange={(v) => { b.grid = v; b.dirty(); b.tell(); }} options={[["dots", "Dots"], ["lines", "Squares"], ["none", "Plain"]]} /></div></div></Pop>
        <span className="hidden sm:block"><Icon icon={Keyboard} label="Keys" on={help} onClick={() => setHelp(!help)} /></span>
        <Save b={b} run={job.run} now={now} />
        <Icon icon={full ? Minimize2 : Maximize2} label={full ? "Leave full screen" : "Full screen"} onClick={() => setFull(!full)} />
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <Surface b={b} tool={tool} setTool={setTool} st={st} full={full} onOpenFiles={(f, p) => addFiles(f.filter((x) => x.type.startsWith("image/") || /\.(heic|heif)$/i.test(x.name)), p)} />
        <input ref={pick} hidden type="file" accept="image/*" multiple onChange={(e) => (e.target.files?.length && addFiles([...e.target.files]), (e.target.value = ""))} />
        <nav aria-label="Board tools" className={cx(card, "absolute z-10 flex gap-0.5 p-1.5 max-md:inset-x-2 max-md:bottom-2 max-md:overflow-x-auto max-md:[scrollbar-width:none] md:left-3 md:top-1/2 md:-translate-y-1/2 md:flex-col")}>
          {tools.map(([v, n, k, I]) => <Icon key={v} icon={I} label={`${n} (${k})`} on={tool === v} onClick={() => setTool(v)} />)}
          <Icon icon={ImagePlus} label="Add a picture" onClick={() => pick.current?.click()} />
        </nav>
        <AnimatePresence>{strip && <motion.div key={tool === "select" ? "sel" : tool} data-strip initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast, ease }} className={cx(card, "absolute inset-x-2 top-2 z-10 mx-auto flex w-fit max-w-[calc(100%-1rem)] items-center gap-0.5 overflow-x-auto p-1.5 [scrollbar-width:none]")}>{strip}</motion.div>}</AnimatePresence>
        {!b.items.length && tool === "select" && <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center" style={{ color: PAPER[b.paper].dark ? "#a9b5ad" : "#66736b" }}><p className="max-w-sm">Double-press anywhere to write, or pick a tool. Two fingers or the wheel move around, and Ctrl with the wheel zooms.</p></div>}
        <div className={cx(card, "absolute right-2 z-10 flex items-center p-1 max-md:bottom-16 md:bottom-2")}>
          <Icon icon={Minus} label="Zoom out" onClick={() => b.zoom(b.view.z / 1.25)} />
          <button className="tabular w-12 rounded-lg py-1.5 text-[13px] hover:bg-surface" aria-label="Zoom to 100%" onClick={() => b.zoom(1)}>{Math.round(b.view.z * 100)}%</button>
          <Icon icon={Plus} label="Zoom in" onClick={() => b.zoom(b.view.z * 1.25)} />
          <Icon icon={Scan} label="Show everything (Shift+1)" onClick={() => b.fitView()} />
        </div>
        {b.lost() && <Button size="sm" variant="primary" className="!absolute bottom-20 left-1/2 z-10 -translate-x-1/2 md:bottom-4" onClick={() => b.fitView()}>Back to your work</Button>}
        <Status s={job.busy} onCancel={job.cancel} className="absolute bottom-16 left-1/2 z-30 w-72 max-w-[90%] -translate-x-1/2 !bg-[var(--card)] shadow-lg" />
        {help && <div className={cx(card, "absolute right-2 top-2 z-20 max-h-[calc(100%-1rem)] w-80 overflow-y-auto p-4")}><div className="mb-2 flex items-center justify-between"><h2 className="font-display text-lg font-semibold">Keys</h2><Icon icon={X} label="Close" onClick={() => setHelp(false)} /></div><dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">{[["V H P M E", "Choose, hand, pen, highlighter, eraser"], ["N S T L F", "Note, shape, text, arrow, frame"], ["Space + drag", "Move the board"], ["Ctrl + wheel", "Zoom"], ["Shift + 1", "Show everything"], ["Alt + drag", "Make a copy"], ["Shift", "Keep it straight or in proportion"], ["Ctrl while moving", "Don't line up with other things"], ["Tab, Enter", "New branch, or one beside it, in a mind map"], ["Ctrl + D, G", "Duplicate, group"], ["[ and ]", "Send to back, bring to front"], ["Ctrl + Z, Y", "Undo, redo"]].map(([k, v]) => <div key={k} className="contents"><dt className="font-medium">{k}</dt><dd className="text-muted">{v}</dd></div>)}</dl></div>}
      </div>
    </div>
  );
}

function Save({ b, run, now }: { b: Board; run: ReturnType<typeof useJob>["run"]; now: () => Saved }) {
  const [what, setWhat] = useState("all"), [scale, setScale] = useState<"1" | "2" | "4">("2"), [back, setBack] = useState(true), frames = b.items.filter((i) => i.k === "frame"), w = what === "sel" && !b.sel.size ? "all" : what !== "all" && what !== "sel" && !b.get(what) ? "all" : what, file = b.name.replace(/[\\/:*?"<>|]/g, " ").trim() || "board";
  const go = (f: () => Promise<void>) => () => void run(async (c) => { c.progress(0, "Saving"); await f(); });
  return (
    <Pop label="Save" wide face={<span className="flex items-center gap-1.5 px-1 font-medium"><Download className="size-[18px]" /><span className="max-sm:hidden">Save</span></span>}>
      {(close) => (
        <div className="space-y-3">
          <label className="block text-[13px]">What<Select label="What to save" value={w} onChange={setWhat} className="mt-1"><option value="all">The whole board</option>{b.sel.size > 0 && <option value="sel">What I chose ({b.sel.size})</option>}{frames.map((f) => <option key={f.id} value={f.id}>Frame: {f.text || "Untitled"}</option>)}</Select></label>
          <div><div className="mb-1.5 text-[13px]">Picture size</div><Chips value={scale} onChange={setScale} options={[["1", "Normal"], ["2", "Sharp"], ["4", "Very sharp"]]} /></div>
          <Chips value={back ? "y" : "n"} onChange={(v) => setBack(v === "y")} options={[["y", "With paper"], ["n", "See-through"]]} />
          <div className="grid gap-1.5">
            <Button variant="primary" size="sm" onClick={go(async () => { const r = await png(b, w, +scale, back); saveBlob(r.blob, `${file}.png`); toast.success(`Picture saved: ${r.w} × ${r.h}, ${formatBytes(r.blob.size)}`, r.k < +scale - 0.01 ? { description: "The board is too big for that sharpness, so it was saved as sharp as browsers allow." } : undefined); close(); })}>Picture (PNG)</Button>
            <Button variant="soft" size="sm" onClick={go(async () => { saveBlob(await svg(b, w, back), `${file}.svg`); close(); })}>Drawing that stays sharp (SVG)</Button>
            <Button variant="soft" size="sm" onClick={go(async () => { saveBlob((await pdf(b, w)).blob, `${file}.pdf`); close(); })}>PDF, one page</Button>
            {frames.length > 1 && <Button variant="soft" size="sm" onClick={go(async () => { const r = await pdf(b, "frames"); saveBlob(r.blob, `${file}.pdf`); toast.success(`PDF saved with ${r.pages} pages, one for each frame`); close(); })}>PDF, a page for each frame</Button>}
            <Button variant="soft" size="sm" onClick={go(async () => { const { c } = await picture(b, w, +scale, true); await navigator.clipboard.write([new ClipboardItem({ "image/png": new Promise<Blob>((ok) => c.toBlob((x) => ok(x!), "image/png")) })]); toast.success("Picture copied"); close(); })}>Copy as a picture</Button>
            <Button variant="soft" size="sm" onClick={go(async () => { saveBlob(await pack(now()), `${file}.kitboard`); close(); })}>Board file, to open here again</Button>
          </div>
        </div>
      )}
    </Pop>
  );
}
