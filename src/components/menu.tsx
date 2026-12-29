"use client";

// Kitnuvo's own drop-down list, drawn in the colours of the chosen theme.
// It sits in the browser's top layer, so no panel edge can cut it off.
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";
import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { dur, ease } from "@/lib/motion";
import { cx, inputCls } from "./ui";

export type Choice = { value: string; face: React.ReactNode; /** What typing on the keyboard looks for. */ text: string; group?: string; off?: boolean; style?: React.CSSProperties; lang?: string; keep?: boolean };

const words = (n: React.ReactNode): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(words).join("") : isValidElement(n) ? words((n.props as { children?: React.ReactNode }).children) : "");
type Opt = React.OptionHTMLAttributes<HTMLOptionElement>;
function collect(kids: React.ReactNode, out: Choice[] = [], group?: string): Choice[] {
  Children.forEach(kids, (c) => {
    if (!isValidElement(c)) return;
    const p = c.props as Opt & { label?: string };
    if (c.type === Fragment) collect(p.children, out, group);
    else if (c.type === "optgroup") collect(p.children, out, p.label);
    else if (c.type === "option") out.push({ value: String(p.value ?? words(p.children)), face: p.children, text: words(p.children), group, off: p.disabled, style: p.style, keep: p.translate === "no" });
  });
  return out;
}

/** Phones and tablets keep their own picker for long lists: it is made for thumbs. */
const query = "(pointer: coarse)";
const useNative = () => useSyncExternalStore(
  (f) => { const m = matchMedia(query); m.addEventListener("change", f); return () => m.removeEventListener("change", f); },
  () => matchMedia(query).matches || !("showPopover" in HTMLElement.prototype),
  () => false,
);

type Spot = { left: number; width: number; max: number; top?: number; bottom?: number };

export function Menu({ value, onPick, items, label, className, style, disabled, up, face }: {
  value: string; onPick: (v: string) => void; items: Choice[]; label?: string; className?: string; style?: React.CSSProperties; disabled?: boolean; /** Opens above the button when there is room. */ up?: boolean;
  face?: (open: boolean, now: Choice | undefined) => React.ReactNode;
}) {
  const id = useId(), btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<Spot | null>(null), [on, setOn] = useState(0), [bar, setBar] = useState({ y: 0, height: 0 });
  const typed = useRef({ s: "", at: 0 }), byKey = useRef(false), open = !!spot, at = items.findIndex((x) => x.value === value);

  const show = (from = at) => {
    const r = btn.current!.getBoundingClientRect(), above = r.top - 14, below = innerHeight - r.bottom - 14, want = Math.min(340, items.length * 42 + 14);
    const high = up ? above >= want || above > below : below < want && above > below;
    const width = Math.min(Math.max(r.width, 150), innerWidth - 16);
    byKey.current = true;
    setOn(Math.max(0, from));
    setSpot({ left: Math.max(8, Math.min(innerWidth - width - 8, r.left)), width, max: Math.min(340, high ? above : below), ...(high ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
  };
  const shut = () => setSpot(null);
  const pick = (i: number) => {
    const x = items[i];
    if (!x || x.off) return;
    shut();
    btn.current?.focus({ preventScroll: true });
    if (x.value !== value) onPick(x.value);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const el = box.current!;
    if (!el.matches(":popover-open")) el.showPopover();
    const row = el.querySelector<HTMLElement>(`[data-i="${on}"]`);
    if (!row) return;
    setBar({ y: row.offsetTop, height: row.offsetHeight });
    if (byKey.current) row.scrollIntoView({ block: "nearest" });
  }, [open, on]);
  useEffect(() => {
    if (!open) return;
    const inside = (t: EventTarget | null) => t instanceof Node && (box.current?.contains(t) || btn.current?.contains(t));
    const away = (e: Event) => void (!inside(e.target) && shut()), gone = () => shut();
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("scroll", away, true);
    addEventListener("resize", gone);
    addEventListener("blur", gone);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("scroll", away, true); removeEventListener("resize", gone); removeEventListener("blur", gone); };
  }, [open]);

  const step = (from: number, by: number) => {
    let i = from + by;
    while (items[i]?.off) i += by;
    return items[i] ? i : from;
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || (e.altKey && !/^Arrow/.test(e.key))) return;
    const k = e.key, take = () => (e.preventDefault(), e.stopPropagation()), go = (i: number) => { byKey.current = true; setOn(i); };
    if (k.length === 1 && (k !== " " || (typed.current.s && Date.now() - typed.current.at < 700))) {
      take();
      const t = typed.current, now = Date.now(), same = now - t.at < 700;
      t.s = same ? t.s + k.toLowerCase() : k.toLowerCase();
      t.at = now;
      // The same letter again goes to the next match.
      const s = /^(.)\1+$/u.test(t.s) ? t.s[0] : t.s, base = open ? on : at, start = s.length === 1 ? base + 1 : Math.max(0, base);
      const n = items.map((_, i) => (start + i + items.length) % items.length).find((i) => !items[i].off && items[i].text.toLowerCase().split(" · ").some((w) => w.trim().startsWith(s)));
      if (!open) show(n ?? at);
      else if (n !== undefined) go(n);
      return;
    }
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(k)) (take(), show());
      return;
    }
    if (k === "ArrowDown") (take(), go(step(on, 1)));
    else if (k === "ArrowUp") (take(), go(step(on, -1)));
    else if (k === "Home" || k === "PageUp") (take(), go(step(k === "Home" ? -1 : Math.max(-1, on - 9), 1)));
    else if (k === "End" || k === "PageDown") (take(), go(step(k === "End" ? items.length : Math.min(items.length, on + 9), -1)));
    else if (k === "Enter" || k === " ") (take(), pick(on));
    else if (k === "Escape") (take(), shut());
    else if (k === "Tab") shut();
  };

  return (
    <>
      <button
        ref={btn} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-activedescendant={open ? `${id}-${on}` : undefined} aria-label={label} disabled={disabled}
        data-value={value} onClick={() => (open ? shut() : show())} onKeyDown={key} style={style} className={className}
      >
        {face ? face(open, items[at]) : (
          <>
            <span translate="no" className="min-w-0 flex-1 truncate text-left">{items[at]?.face ?? value}</span>
            <ChevronDown className={cx("size-4 shrink-0 text-muted transition-transform duration-200", open && "rotate-180")} />
          </>
        )}
      </button>
      <AnimatePresence>
        {spot && (
          <motion.div
            ref={box} popover="manual" data-menu
            initial={{ opacity: 0, y: spot.bottom === undefined ? -6 : 6, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: spot.bottom === undefined ? -4 : 4, transition: { duration: 0.12 } }} transition={{ duration: 0.18, ease }}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); }} onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
            className="kit-menu rounded-2xl border border-[var(--line-strong)] bg-[var(--card)] p-1.5 text-sm font-normal normal-case tracking-normal text-fg shadow-[0_14px_36px_-14px_rgb(0_0_0/0.4)]"
            style={{ left: spot.left, width: spot.width, top: spot.top ?? "auto", bottom: spot.bottom ?? "auto", maxHeight: spot.max, transformOrigin: spot.bottom === undefined ? "50% 0" : "50% 100%" }}
          >
            <div id={id} role="listbox" aria-label={label} className="relative">
              {bar.height > 0 && <motion.i aria-hidden initial={false} animate={bar} transition={{ duration: dur.fast, ease }} className="absolute inset-x-0 top-0 rounded-xl bg-[color-mix(in_oklab,var(--color-brand-500)_16%,transparent)]" />}
              {items.map((x, i) => (
                <Fragment key={`${x.group ?? ""}|${x.value}|${i}`}>
                  {x.group && x.group !== items[i - 1]?.group && <div role="presentation" className="px-2.5 pb-1 pt-2.5 text-xs text-muted">{x.group}</div>}
                  <div
                    id={`${id}-${i}`} data-i={i} data-value={x.value} role="option" aria-selected={i === at} aria-disabled={x.off || undefined} lang={x.lang} translate="no" style={x.style}
                    onPointerMove={() => { if (!x.off && i !== on) { byKey.current = false; setOn(i); } }} onClick={() => pick(i)}
                    className={cx("relative flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-xl px-2.5 py-1.5 leading-[1.7] pointer-coarse:min-h-11", i === at && "font-semibold", x.off && "cursor-default opacity-50")}
                  >
                    <span translate="no" className="min-w-0 flex-1 break-words">{x.face}</span>
                    {i === at && !x.off && <Check className="size-4 shrink-0 text-brand-500" />}
                  </div>
                </Fragment>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** A drop-down list for any screen. Give it ordinary <option> children. */
export function Select({ value, onChange, children, className, face, style, label, disabled }: { value: string; onChange: (v: string) => void; children: React.ReactNode; className?: string; /** Looks of the box itself. */ face?: string; style?: React.CSSProperties; label?: string; disabled?: boolean }) {
  const native = useNative(), items = useMemo(() => collect(children), [children]), look = face ?? inputCls;
  return (
    <div className={cx("relative", className)}>
      {native ? (
        <>
          <select aria-label={label} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} className={cx(look, "appearance-none pr-9")} style={style}>
            {children}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        </>
      ) : (
        <Menu label={label} disabled={disabled} value={value} onPick={onChange} items={items} className={cx(look, "flex cursor-pointer items-center gap-2 disabled:opacity-50")} style={style} />
      )}
    </div>
  );
}
