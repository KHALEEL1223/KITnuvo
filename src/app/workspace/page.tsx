"use client";

import { AnimatePresence, motion } from "motion/react";
import { Columns2, Copy, ExternalLink, Grid2x2, Layers, MoreHorizontal, MoveRight, Pencil, Plus, Square, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { go, here } from "@/lib/bridge";
import { rank } from "@/lib/meta";
import { dur, ease } from "@/lib/motion";
import { openShelf, useShelf } from "@/lib/shelf";
import { prepare } from "@/lib/transfer";
import { recents } from "@/lib/store";
import type { Item } from "@/lib/types";
import { addTab, clearWorkspace, closeTab, focusPane, moveTab, nudgeTab, openSet, renameTab, setPanes, setSplit, showTab, workspace, type Tab } from "@/lib/workspace";
import { TOOL, TOOLS } from "@/tools";
import { ToolPicker } from "@/components/tool-picker";
import { ToolIcon, toolHref } from "@/components/tool-card";
import { Button, cx } from "@/components/ui";

const GAP = 10;
const BAR = 44;
const TAB = "application/x-kit-tab";
const SETS: { name: string; blurb: string; tools: string[] }[] = [
  { name: "Photo to PDF", blurb: "Shrink pictures, then drag them into one PDF", tools: ["compress-image", "images-to-pdf"] },
  { name: "Study desk", blurb: "Learn, read, write and calculate", tools: ["study-room", "pdf-viewer", "markdown-editor", "scientific-calculator"] },
  { name: "Data desk", blurb: "Clean a table and chart it", tools: ["spreadsheet-studio", "csv-charts"] },
].map((s) => ({ ...s, tools: s.tools.filter((t) => TOOL[t]) }));

const useNarrow = () => {
  const [n, set] = useState<boolean | null>(null);
  useEffect(() => {
    const m = matchMedia("(max-width: 767px)");
    const f = () => set(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return n;
};
const titleOf = (t: Tab) => t.name ?? TOOL[t.tool].name;

function Menu({ tab, pane, panes, at, onRename, onClose }: { tab: Tab; pane: number; panes: number; at: { x: number; y: number }; onRename: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const b = [...ref.current!.querySelectorAll("button")];
      b[(b.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : b.length - 1)) % b.length]?.focus();
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  const row = (icon: React.ReactNode, label: string, run: () => void) => (
    <button role="menuitem" onClick={() => (onClose(), run())} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm outline-none hover:bg-surface focus-visible:bg-surface">
      {icon}
      {label}
    </button>
  );
  const names = panes === 2 ? ["the left side", "the right side"] : ["top left", "top right", "bottom left", "bottom right"];
  return (
    <div className="fixed inset-0 z-[70]" onClick={onClose} onContextMenu={(e) => (e.preventDefault(), onClose())}>
      <motion.div ref={ref} role="menu" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.fast, ease }} onClick={(e) => e.stopPropagation()} className="glass-strong absolute w-56 rounded-2xl p-1.5 shadow-lg" style={{ left: Math.max(8, Math.min(at.x, innerWidth - 236)), top: Math.min(at.y, innerHeight - 330) }}>
        {row(<Pencil className="size-4 text-muted" />, "Rename", onRename)}
        {row(<Copy className="size-4 text-muted" />, "Open another one", () => void addTab(tab.tool, pane))}
        {row(<MoveRight className="size-4 rotate-180 text-muted" />, "Move left", () => nudgeTab(tab.id, -1))}
        {row(<MoveRight className="size-4 text-muted" />, "Move right", () => nudgeTab(tab.id, 1))}
        {panes > 1 && names.map((n, i) => i !== pane && <div key={n}>{row(<Columns2 className="size-4 text-muted" />, `Move to ${n}`, () => moveTab(tab.id, i))}</div>)}
        {row(<ExternalLink className="size-4 text-muted" />, "Open on its own page", () => go(toolHref(tab.tool)))}
        {row(<X className="size-4 text-muted" />, "Close", () => closeTab(tab.id))}
      </motion.div>
    </div>
  );
}

export default function Workspace() {
  const l = workspace.use();
  const narrow = useNarrow();
  const shelf = useShelf();
  const rec = recents.use();
  const box = useRef<HTMLDivElement>(null);
  const frames = useRef(new Map<number, HTMLIFrameElement>());
  const [picker, setPicker] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ tab: number; x: number; y: number } | null>(null);
  const [rename, setRename] = useState<number | null>(null);
  const [dragTab, setDragTab] = useState<number | null>(null);
  const [split, setLive] = useState<{ x: number; y: number } | null>(null); // while a divider is moving
  const hover = useRef<ReturnType<typeof setTimeout>>(undefined);
  const byId = useMemo(() => new Map(l.tabs.map((t) => [t.id, t])), [l.tabs]);

  // On a phone there is one pane, and every tab is in its bar.
  const panes = narrow ? [{ ids: l.panes.flatMap((p) => p.ids), active: l.panes[l.focus]?.active ?? l.panes.find((p) => p.active)?.active ?? null }] : l.panes;
  const visible = panes.map((p) => p.active).filter((x): x is number => x !== null);

  // A tool starts when its tab is first shown, then stays alive so nothing typed in it is lost.
  const started = useRef(new Set<string>());
  const keyOf = (t: Tab) => `${t.id}-${t.tool}`;
  if (narrow !== null) for (const id of visible) started.current.add(keyOf(byId.get(id)!));

  useEffect(() => {
    const w = here();
    const send = (id: number, items: Item[]) => {
      const f = frames.current.get(id)?.contentWindow as (Window & { kitReceive?: (i: Item[]) => void }) | null | undefined;
      if (f?.kitReceive) f.kitReceive(items);
      else (w.kitMail ??= {})[id] = items;
      showTab(id);
    };
    w.kitWs = {
      async send(id, items) {
        const t = workspace.get().tabs.find((x) => x.id === id);
        if (!t) return;
        const ready = await prepare(TOOL[t.tool], items);
        send(id, ready.length ? ready : items); // the tool says so itself when it can't open something
      },
      open(tool, items) {
        const now = workspace.get();
        const old = now.tabs.find((t) => t.tool === tool);
        if (old) return items ? send(old.id, items) : showTab(old.id);
        // Beside the tool it came from, so both stay in view.
        const empty = now.panes.findIndex((p) => !p.ids.length);
        const id = addTab(tool, empty >= 0 ? empty : (now.focus + 1) % now.panes.length);
        if (id !== null && items) send(id, items);
      },
    };
    // Clicking into a pane makes it the one new tools open in.
    const blur = () => setTimeout(() => {
      for (const [id, f] of frames.current) if (document.activeElement === f) focusPane(workspace.get().panes.findIndex((p) => p.ids.includes(id)));
    });
    addEventListener("blur", blur);
    return () => {
      delete w.kitWs;
      removeEventListener("blur", blur);
    };
  }, []);

  // Keep the tab in use in view when there are more than fit.
  const shown = visible.join();
  useEffect(() => box.current?.querySelectorAll('[role="tab"][aria-selected="true"]').forEach((t) => t.parentElement!.scrollIntoView({ block: "nearest", inline: "nearest" })), [shown, narrow]);

  if (narrow === null) return null;

  const { x, y } = split ?? l;
  const n = panes.length;
  const rect = (i: number): React.CSSProperties => {
    const col = i % 2, row = i > 1 ? 1 : 0, h = GAP / 2;
    return {
      left: n > 1 && col ? `calc(${x}% + ${h}px)` : 0,
      width: n > 1 ? (col ? `calc(${100 - x}% - ${h}px)` : `calc(${x}% - ${h}px)`) : "100%",
      top: n === 4 && row ? `calc(${y}% + ${h}px)` : 0,
      height: n === 4 ? (row ? `calc(${100 - y}% - ${h}px)` : `calc(${y}% - ${h}px)`) : "100%",
    };
  };
  const inner = (i: number): React.CSSProperties => {
    const r = rect(i), px = (v: unknown) => (typeof v === "number" ? `${v}px` : String(v));
    return { left: `calc(${px(r.left)} + 1px)`, top: `calc(${px(r.top)} + ${BAR}px)`, width: `calc(${px(r.width)} - 2px)`, height: `calc(${px(r.height)} - ${BAR + 1}px)` };
  };
  const paneOf = (id: number) => panes.findIndex((p) => p.ids.includes(id));

  const divider = (axis: "x" | "y") => {
    const move = (e: React.PointerEvent) => {
      const b = box.current!.getBoundingClientRect();
      const v = Math.min(80, Math.max(20, axis === "x" ? ((e.clientX - b.left) / b.width) * 100 : ((e.clientY - b.top) / b.height) * 100));
      setLive({ x, y, [axis]: v });
    };
    const end = () => split && (setSplit(split.x, split.y), setLive(null));
    const now = Math.round(axis === "x" ? x : y);
    return (
      <div
        role="separator"
        tabIndex={0}
        aria-label={axis === "x" ? "Resize left and right" : "Resize top and bottom"}
        aria-orientation={axis === "x" ? "vertical" : "horizontal"}
        aria-valuenow={now}
        aria-valuemin={20}
        aria-valuemax={80}
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), setLive({ x: l.x, y: l.y }))}
        onPointerMove={(e) => split && move(e)}
        onPointerUp={end}
        onPointerCancel={end}
        onDoubleClick={() => setSplit(axis === "x" ? 50 : l.x, axis === "y" ? 50 : l.y)}
        onKeyDown={(e) => {
          const d = { ArrowLeft: -2, ArrowUp: -2, ArrowRight: 2, ArrowDown: 2 }[e.key];
          if (d) (e.preventDefault(), setSplit(l.x + (axis === "x" ? d : 0), l.y + (axis === "y" ? d : 0)));
        }}
        className={cx("group absolute z-10 grid touch-none place-items-center outline-none", axis === "x" ? "inset-y-0 cursor-col-resize" : "inset-x-0 cursor-row-resize")}
        style={axis === "x" ? { left: `calc(${x}% - ${GAP / 2}px)`, width: GAP } : { top: `calc(${y}% - ${GAP / 2}px)`, height: GAP }}
      >
        <span className={cx("rounded-full bg-[var(--line-strong)] transition-colors duration-200 group-hover:bg-brand-500 group-focus-visible:bg-brand-500", axis === "x" ? "h-12 w-1" : "h-1 w-12")} />
      </div>
    );
  };

  const dropTab = (e: React.DragEvent, pane: number, before?: number) => {
    const id = +e.dataTransfer.getData(TAB);
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    setDragTab(null);
    moveTab(id, pane, before);
  };
  const allowTab = (e: React.DragEvent) => e.dataTransfer.types.includes(TAB) && (e.preventDefault(), (e.dataTransfer.dropEffect = "move"));
  const layouts = [[1, Square, "One tool"], [2, Columns2, "Side by side"], [4, Grid2x2, "Four tools"]] as const;
  const quick = [...rec.map((id) => TOOL[id]).filter(Boolean), ...[...TOOLS].sort((a, b) => rank(a.id) - rank(b.id))].filter((t, i, a) => a.indexOf(t) === i).slice(0, 6);

  return (
    <div className="flex h-full flex-col gap-3" data-workspace>
      <header className="flex items-center gap-2">
        <h1 className="mr-auto font-display text-2xl font-semibold tracking-tight">Workspace</h1>
        {!narrow && (
          <div className="flex rounded-xl border border-line bg-surface p-1" role="group" aria-label="Layout">
            {layouts.map(([c, Icon, label]) => (
              <button key={c} onClick={() => setPanes(c)} aria-pressed={n === c} aria-label={label} title={label} className={cx("rounded-lg px-2.5 py-1.5 transition-colors", n === c ? "bg-[var(--glass-strong)] text-fg shadow-sm" : "text-muted hover:text-fg")}>
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        )}
        {l.tabs.length > 0 && (
          <Button
            variant="soft"
            aria-label="Close all tools"
            title="Close all"
            onClick={() => {
              const old = workspace.get();
              clearWorkspace();
              toast("Workspace cleared", { action: { label: "Undo", onClick: () => workspace.set(old) } });
            }}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
        <Button data-shelf variant="soft" aria-pressed={shelf.open} onClick={() => openShelf()}>
          <Layers className="size-4" /> Shelf {shelf.items.length > 0 && <span className="tabular text-muted">{shelf.items.length}</span>}
        </Button>
      </header>

      <div ref={box} className="relative min-h-0 flex-1">
        {panes.map((p, i) => (
          <section key={i} aria-label={n > 1 ? `Pane ${i + 1}` : "Tools"} style={rect(i)} onPointerDown={() => narrow || focusPane(i)} className={cx("absolute flex flex-col overflow-hidden rounded-2xl border bg-[var(--card)] transition-colors duration-200", n > 1 && l.focus === i ? "border-brand-500/60" : "border-line")}>
            <div className="flex shrink-0 items-center gap-1 border-b border-line px-1.5" style={{ height: BAR - 1 }} onDragOver={allowTab} onDrop={(e) => dropTab(e, i)}>
              <div role="tablist" aria-label="Open tools" onWheel={(e) => void (e.currentTarget.scrollLeft += e.deltaY)} className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
                {p.ids.map((id) => {
                  const t = byId.get(id)!;
                  const on = p.active === id;
                  return (
                    <div
                      key={id}
                      draggable={rename !== id}
                      onDragStart={(e) => (e.dataTransfer.setData(TAB, String(id)), (e.dataTransfer.effectAllowed = "move"), setTimeout(() => setDragTab(id)))}
                      onDragEnd={() => setDragTab(null)}
                      onDragOver={allowTab}
                      onDrop={(e) => dropTab(e, i, id)}
                      // Holding a dragged result over a tab brings that tool forward.
                      onDragEnter={(e) => e.dataTransfer.types.includes(TAB) || (clearTimeout(hover.current), (hover.current = setTimeout(() => showTab(id), 450)))}
                      onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node) || clearTimeout(hover.current)}
                      onContextMenu={(e) => (e.preventDefault(), setMenu({ tab: id, x: e.clientX, y: e.clientY }))}
                      className={cx("flex shrink-0 items-center rounded-xl pr-1 transition-colors duration-200", on ? "bg-[var(--raise)] shadow-sm ring-1 ring-[var(--line)]" : "text-muted hover:bg-surface hover:text-fg", dragTab === id && "opacity-40")}
                    >
                      {rename === id ? (
                        <input autoFocus defaultValue={titleOf(t)} aria-label="Tab name" maxLength={40} onFocus={(e) => e.target.select()} onBlur={(e) => (renameTab(id, e.target.value === TOOL[t.tool].name ? "" : e.target.value), setRename(null))} onKeyDown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && setRename(null))} className="mx-1 h-7 w-36 rounded-md border border-brand-400 bg-transparent px-2 text-[13px] outline-none" />
                      ) : (
                        <button
                          role="tab"
                          aria-selected={on}
                          tabIndex={on ? 0 : -1}
                          onClick={() => showTab(id)}
                          onDoubleClick={() => setRename(id)}
                          onKeyDown={(e) => {
                            const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                            if (d) {
                              const to = p.ids[(p.ids.indexOf(id) + d + p.ids.length) % p.ids.length];
                              showTab(to);
                              (e.currentTarget.closest("[role=tablist]")!.querySelectorAll<HTMLElement>("[role=tab]")[p.ids.indexOf(to)])?.focus();
                            } else if (e.key === "Delete") closeTab(id);
                            else if (e.key === "F2") setRename(id);
                          }}
                          title={titleOf(t)}
                          className="flex h-8 items-center gap-2 pl-1 pr-1.5 text-[13px] font-medium"
                        >
                          <ToolIcon t={TOOL[t.tool]} size="sm" className="!size-6" />
                          <span className="max-w-40 truncate">{titleOf(t)}</span>
                        </button>
                      )}
                      {on && (
                        <button aria-label={`More for ${titleOf(t)}`} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ tab: id, x: r.left, y: r.bottom + 6 }); }} className="rounded-md p-1 text-muted hover:bg-[var(--line)] hover:text-fg">
                          <MoreHorizontal className="size-3.5" />
                        </button>
                      )}
                      <button aria-label={`Close ${titleOf(t)}`} onClick={() => closeTab(id)} className="rounded-md p-1 text-muted hover:bg-[var(--line)] hover:text-fg">
                        <X className="size-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <button onClick={() => setPicker(i)} aria-label="Open a tool here" title="Open a tool" className="grid size-8 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-surface hover:text-fg">
                <Plus className="size-4" />
              </button>
            </div>
            {!p.ids.length && (
              <div className="grid min-h-0 flex-1 overflow-y-auto scroll-thin p-5" onDragOver={allowTab} onDrop={(e) => dropTab(e, i)}>
                <div className="m-auto w-full max-w-md py-4 text-center">
                  <h2 className="font-display text-xl font-semibold">{l.tabs.length ? "Open a tool here" : "Put your tools side by side"}</h2>
                  <p className="mt-1.5 text-sm text-muted">{l.tabs.length ? "Or drag a tab into this space." : "Drag a result from one tool straight into the next. Your layout is saved for next time."}</p>
                  <Button variant="primary" className="mt-4" onClick={() => setPicker(i)}>
                    <Plus className="size-4" /> Choose a tool
                  </Button>
                  {!l.tabs.length && i === 0 ? (
                    <div className="mt-6 space-y-2 text-left">
                      {SETS.map((s) => (
                        <button key={s.name} onClick={() => openSet(s.tools)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left transition hover:border-brand-400/60">
                          <span className="flex w-24 shrink-0 -space-x-2">{s.tools.map((t) => <ToolIcon key={t} t={TOOL[t]} size="sm" />)}</span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold">{s.name}</span>
                            <span className="block text-[13px] text-muted">{s.blurb}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-6 flex flex-wrap justify-center gap-2">
                      {quick.map((t) => (
                        <button key={t.id} onClick={() => addTab(t.id, i)} className="flex items-center gap-2 rounded-xl border border-line bg-surface py-1 pl-1 pr-3 text-[13px] transition hover:border-brand-400/60">
                          <ToolIcon t={t} size="sm" /> {t.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        ))}

        {/* The tools. Always in the same order here: moving a frame in the page would restart it. */}
        {[...l.tabs]
          .sort((a, b) => a.id - b.id)
          .filter((t) => started.current.has(keyOf(t)))
          .map((t) => {
            const i = paneOf(t.id);
            const on = visible.includes(t.id);
            return (
              <iframe
                key={keyOf(t)}
                ref={(el) => void (el ? frames.current.set(t.id, el) : frames.current.delete(t.id))}
                title={titleOf(t)}
                src={`/tool?id=${t.tool}&embed=${t.id}`}
                allow="clipboard-read; clipboard-write; microphone; camera; fullscreen; display-capture; cross-origin-isolated"
                style={inner(Math.max(0, i))}
                aria-hidden={!on}
                className={cx("absolute rounded-b-2xl bg-[var(--bg)]", on ? "z-[1]" : "invisible", (split || dragTab !== null) && "pointer-events-none")}
              />
            );
          })}

        {n > 1 && divider("x")}
        {n === 4 && divider("y")}

        <AnimatePresence>
          {dragTab !== null &&
            panes.map((_, i) => (
              <motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }} style={inner(i)} onDragOver={allowTab} onDrop={(e) => dropTab(e, i)} className="absolute z-[5] grid place-items-center rounded-b-2xl bg-brand-500/8 text-sm font-medium text-muted">
                {n > 1 && paneOf(dragTab) !== i && "Drop the tab here"}
              </motion.div>
            ))}
        </AnimatePresence>
      </div>

      {menu && byId.get(menu.tab) && <Menu tab={byId.get(menu.tab)!} pane={narrow ? l.panes.findIndex((p) => p.ids.includes(menu.tab)) : paneOf(menu.tab)} panes={n} at={menu} onRename={() => setRename(menu.tab)} onClose={() => setMenu(null)} />}
      <ToolPicker open={picker !== null} onClose={() => setPicker(null)} title="Open a tool" onPick={(t) => (addTab(t.id, narrow ? l.focus : picker!), setPicker(null))} />
    </div>
  );
}
