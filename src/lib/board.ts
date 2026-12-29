"use client";

// “My dashboard”: which widgets are on the board, in what order and size, and what was typed into them. Saved on this device.
import { toast } from "@/lib/toast";
import { persisted } from "./store";

export type Todo = { id: string; text: string; done: boolean };
export type WidgetData = {
  text?: string;
  tint?: string;
  todos?: Todo[];
  ids?: string[];
  kit?: string;
  zone?: string;
  name?: string;
  date?: string;
  /** Timer: length, time left while paused, and when it ends while running. */
  ms?: number;
  left?: number;
  end?: number | null;
  expr?: string;
};
export type WidgetType = "hello" | "ask" | "drop" | "tools" | "kit" | "recent" | "shelf" | "note" | "todo" | "timer" | "calc" | "clock" | "month" | "days" | "flows";
export type Widget = { id: string; type: WidgetType; w: number; h: number; data: WidgetData };
/** Sizes in grid squares, on a board 12 squares wide. */
export const KINDS: Record<WidgetType, { name: string; blurb: string; w: number; h: number; minW: number; minH: number }> = {
  hello: { name: "Greeting", blurb: "Your name, the date and the time", w: 12, h: 2, minW: 4, minH: 2 },
  ask: { name: "Kit Assistant", blurb: "Drop a file and say what to do", w: 7, h: 3, minW: 4, minH: 3 },
  drop: { name: "Smart Drop", blurb: "Any file in, the right tools out", w: 5, h: 3, minW: 3, minH: 2 },
  tools: { name: "Pinned tools", blurb: "The tools you use most", w: 7, h: 4, minW: 3, minH: 2 },
  kit: { name: "Toolkit", blurb: "A whole set of tools for one job", w: 5, h: 4, minW: 3, minH: 2 },
  recent: { name: "Recently used", blurb: "Go back to what you had open", w: 4, h: 4, minW: 3, minH: 2 },
  shelf: { name: "File shelf", blurb: "Your latest files, ready to use", w: 5, h: 4, minW: 3, minH: 2 },
  note: { name: "Note", blurb: "Write something down", w: 4, h: 4, minW: 2, minH: 2 },
  todo: { name: "To-do list", blurb: "Tick things off", w: 4, h: 5, minW: 3, minH: 3 },
  timer: { name: "Timer", blurb: "Count down, with a soft bell", w: 4, h: 4, minW: 3, minH: 3 },
  calc: { name: "Calculator", blurb: "Quick sums", w: 4, h: 6, minW: 3, minH: 5 },
  clock: { name: "Clock", blurb: "The time here or in another city", w: 3, h: 3, minW: 2, minH: 2 },
  month: { name: "Calendar", blurb: "This month at a glance", w: 4, h: 5, minW: 3, minH: 5 },
  days: { name: "Days until", blurb: "Count down to an exam or a trip", w: 3, h: 3, minW: 2, minH: 2 },
  flows: { name: "Automations", blurb: "Run a saved chain of tools", w: 4, h: 4, minW: 3, minH: 2 },
};
export const MAX_H = 10;
const W = (type: WidgetType, w?: number, h?: number, data: WidgetData = {}): Widget => ({ id: `${type}-${Math.random().toString(36).slice(2, 9)}`, type, w: w ?? KINDS[type].w, h: h ?? KINDS[type].h, data });
export const newWidget = (type: WidgetType): Widget => W(type, undefined, undefined, type === "kit" ? { kit: "student" } : type === "timer" ? { ms: 25 * 60000, left: 25 * 60000, end: null } : {});
const START: [WidgetType, number, number][] = [["hello", 12, 2], ["ask", 7, 3], ["drop", 5, 3], ["tools", 7, 4], ["todo", 5, 4], ["note", 4, 4], ["timer", 4, 4], ["shelf", 4, 4]];
export const starter = (): Widget[] => START.map(([t, w, h]) => ({ ...newWidget(t), id: `${t}-1`, w, h }));

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : undefined);
/** Accepts only what a board can really hold, from storage or from a settings file. */
export function readBoard(v: unknown): Widget[] {
  if (!Array.isArray(v)) return starter();
  const seen = new Set<string>();
  return v.slice(0, 60).flatMap((x): Widget[] => {
    const k = KINDS[(x as Widget)?.type];
    if (!k || !Object.hasOwn(KINDS, x.type)) return [];
    let id = str(x.id, 40) || `${x.type}-${seen.size}`;
    while (seen.has(id)) id += "+";
    seen.add(id);
    const d = (x.data && typeof x.data === "object" ? x.data : {}) as WidgetData;
    const data: WidgetData = {
      text: str(d.text, 100_000), tint: str(d.tint, 20), kit: str(d.kit, 30), zone: str(d.zone, 60), name: str(d.name, 80), expr: str(d.expr, 200),
      date: /^\d{4}-\d{2}-\d{2}$/.test(d.date ?? "") ? d.date : undefined,
      ids: Array.isArray(d.ids) ? d.ids.filter((i) => typeof i === "string").slice(0, 60) : undefined,
      todos: Array.isArray(d.todos) ? d.todos.filter((t) => t && typeof t.text === "string").slice(0, 300).map((t, i) => ({ id: String(t.id ?? i), text: t.text.slice(0, 500), done: !!t.done })) : undefined,
      ms: d.ms === undefined ? undefined : num(d.ms, 1000, 86_400_000, 1_500_000),
      left: d.left === undefined ? undefined : num(d.left, 0, 86_400_000, 1_500_000),
      end: typeof d.end === "number" && isFinite(d.end) ? d.end : null,
    };
    for (const key of Object.keys(data) as (keyof WidgetData)[]) if (data[key] === undefined) delete data[key];
    return [{ id, type: x.type, w: num(x.w, k.minW, 12, k.w), h: num(x.h, k.minH, MAX_H, k.h), data }];
  });
}
export const board = persisted<Widget[]>("tv.board", starter(), (v) => readBoard(v));

export const setData = (id: string, d: Partial<WidgetData>) => board.set((l) => l.map((w) => (w.id === id ? { ...w, data: { ...w.data, ...d } } : w)));
export const sizeWidget = (id: string, w: number, h: number) => board.set((l) => l.map((x) => (x.id === id ? { ...x, w: num(w, KINDS[x.type].minW, 12, x.w), h: num(h, KINDS[x.type].minH, MAX_H, x.h) } : x)));
export const moveWidget = (id: string, to: number) =>
  board.set((l) => {
    const from = l.findIndex((x) => x.id === id);
    if (from < 0) return l;
    const next = [...l], [it] = next.splice(from, 1);
    next.splice(Math.max(0, Math.min(next.length, to)), 0, it);
    return next;
  });
/** Any change that takes something away can be undone. */
export function changeBoard(next: Widget[], said: string) {
  const old = board.get();
  board.set(next);
  toast(said, { duration: 8000, action: { label: "Undo", onClick: () => board.set(old) } });
}

/** Timers keep time from the clock, and ring on whichever page is open. */
export function watchTimers(ring: () => void) {
  const tick = () => {
    const due = board.get().filter((w) => w.type === "timer" && w.data.end && w.data.end <= Date.now());
    if (!due.length) return;
    const ids = new Set(due.map((d) => d.id));
    board.set((l) => l.map((w) => (ids.has(w.id) ? { ...w, data: { ...w.data, end: null, left: 0 } } : w)));
    if (due.some((d) => Date.now() - d.data.end! < 60_000)) ring();
    for (const d of due) toast.success(`${d.data.name || "Your timer"} is done`, { duration: 15000 });
  };
  tick();
  const t = setInterval(tick, 500);
  return () => clearInterval(t);
}

/* ---------- the calculator ---------- */

/** Works out + − × ÷ % ^ and brackets. Throws on anything else. */
export function sum(src: string): number {
  const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\s|,/g, "");
  let i = 0;
  const bad = () => new Error("Check the sum");
  const atom = (): number => {
    if (s[i] === "-") return i++, -pow();
    if (s[i] === "+") return i++, pow();
    if (s[i] === "(") {
      i++;
      const v = add();
      if (i < s.length && s[i++] !== ")") throw bad(); // a missing last bracket is fine
      return v;
    }
    const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (!m) throw bad();
    i += m[0].length;
    return +m[0];
  };
  const post = (): [number, boolean] => {
    let v = atom(), pct = false;
    while (s[i] === "%") i++, (v /= 100), (pct = true);
    return [v, pct];
  };
  const pow2 = (): [number, boolean] => {
    const [v, p] = post();
    if (s[i] !== "^") return [v, p];
    i++;
    return [v ** pow(), false];
  };
  const pow = () => pow2()[0];
  const mul = (): [number, boolean] => {
    let [v, p] = pow2();
    while (s[i] === "*" || s[i] === "/" || s[i] === "(") {
      p = false;
      if (s[i] === "/") {
        i++;
        const d = pow();
        if (d === 0) throw new Error("Can't divide by zero");
        v /= d;
      } else {
        if (s[i] === "*") i++;
        v *= pow();
      }
    }
    return [v, p];
  };
  const add = (): number => {
    let v = mul()[0];
    while (s[i] === "+" || s[i] === "-") {
      const minus = s[i++] === "-";
      const [r, pct] = mul();
      // 200 + 10% means 10% of 200, like a pocket calculator.
      const x = pct ? v * r : r;
      v += minus ? -x : x;
    }
    return v;
  };
  if (!s) throw bad();
  const v = add();
  if (i < s.length || !isFinite(v)) throw bad();
  return +v.toPrecision(12);
}
export const nice = (n: number) => (Math.abs(n) >= 1e15 || (n !== 0 && Math.abs(n) < 1e-9) ? String(n) : n.toLocaleString("en-IN", { maximumFractionDigits: 10 }));
