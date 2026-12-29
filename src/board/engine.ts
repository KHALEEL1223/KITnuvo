"use client";

// The board itself: items, choice, view and undo. React only listens; drawing goes straight to the canvas.
import { fit, fitMind, keepPrims } from "./draw";
import { boxOf, copies, family, meets, shift, uid, union, type It, type Pt, type R } from "./model";
import type { Grid, Paper, Saved, View } from "./store";

type Snap = { items: It[]; sel: string[] };
export class Board {
  id: string; name: string; paper: Paper; grid: Grid; items: It[]; view: View;
  sel = new Set<string>();
  map = new Map<string, It>();
  editing: string | null = null;
  w = 800; h = 600;
  ver = 0;
  private past: Snap[] = []; private next: Snap[] = []; private open: Snap | null = null; private tag = ""; private tagAt = 0;
  private subs = new Set<() => void>();
  dirty = () => {};
  redraw = () => {};
  constructor(s: Saved) {
    this.id = s.id; this.name = s.name; this.paper = s.paper; this.grid = s.grid; this.items = s.items; this.view = s.view ?? { x: 0, y: 0, z: 1 };
    this.map = new Map(s.items.map((i) => [i.id, i]));
  }
  get = (id: string) => this.map.get(id);
  on = (f: () => void) => (this.subs.add(f), () => void this.subs.delete(f));
  version = () => this.ver;
  tell() { this.ver++; this.subs.forEach((f) => f()); this.redraw(); }

  /* changes */
  put(items: It[]) { this.items = items; this.map = new Map(items.map((i) => [i.id, i])); }
  begin() { this.open ??= { items: this.items, sel: [...this.sel] }; }
  end() {
    const o = this.open;
    this.open = null;
    if (o && o.items !== this.items) { this.past.push(o); if (this.past.length > 250) this.past.shift(); this.next = []; this.tag = ""; this.dirty(); }
    this.tell();
  }
  cancel() { if (this.open) { this.put(this.open.items); this.open = null; this.tell(); } }
  /** One change, one undo step. Changes with the same tag close together share a step (sliders, typing). */
  change(f: (items: It[]) => It[], tag = "") {
    const n = f(this.items);
    if (n === this.items) return;
    if (!this.open && !(tag && tag === this.tag && Date.now() - this.tagAt < 900)) { this.past.push({ items: this.items, sel: [...this.sel] }); if (this.past.length > 250) this.past.shift(); }
    this.next = [];
    this.tag = tag; this.tagAt = Date.now();
    this.put(n);
    this.dirty();
    this.tell();
  }
  canUndo = () => !!this.past.length;
  canRedo = () => !!this.next.length;
  undo = () => this.go(this.past, this.next);
  redo = () => this.go(this.next, this.past);
  private go(from: Snap[], to: Snap[]) {
    const s = from.pop();
    if (!s) return;
    to.push({ items: this.items, sel: [...this.sel] });
    this.put(s.items);
    this.sel = new Set(s.sel.filter((i) => this.map.has(i)));
    this.editing = null; this.tag = "";
    this.dirty(); this.tell();
  }

  /* choosing */
  chosen = () => this.items.filter((i) => this.sel.has(i.id));
  pick(ids: Iterable<string>) {
    const s = new Set(ids), g = new Set([...s].map((i) => this.map.get(i)?.g).filter(Boolean));
    if (g.size) for (const i of this.items) if (i.g && g.has(i.g)) s.add(i.id);
    this.sel = s;
    this.tell();
  }
  bounds = (l: It[] = this.items): R | null => union(l.map((i) => boxOf(i, this.get)));
  add(l: It[], pick = true) { this.change((x) => [...x, ...l]); if (pick) this.pick(l.map((i) => i.id)); }
  patch(ids: Set<string>, f: (i: It) => It, tag = "") { this.change((x) => x.map((i) => (ids.has(i.id) ? f(i) : i)), tag); }
  /** Deleting an item also deletes the lines stuck to it. */
  remove(ids: Set<string>) {
    const gone = new Set([...ids].filter((i) => !this.map.get(i)?.lock));
    if (!gone.size) return 0;
    this.change((x) => x.filter((i) => !gone.has(i.id) && !(i.k === "line" && ((i.a!.id && gone.has(i.a!.id)) || (i.b!.id && gone.has(i.b!.id))))).map((i) => (i.mind && gone.has(i.mind) ? { ...i, mind: undefined } : i)));
    this.sel = new Set([...this.sel].filter((i) => this.map.has(i)));
    this.tell();
    return gone.size;
  }
  /** What moves along: things inside a frame, and the branches of a mind map. */
  carried(ids: Iterable<string>): Set<string> {
    const out = new Set<string>();
    for (const id of ids) {
      const i = this.map.get(id);
      if (!i || i.lock) continue;
      out.add(id);
      if (i.k === "frame") for (const o of this.items) { const b = boxOf(o, this.get); if (o.id !== id && !o.lock && b.x + b.w / 2 > i.x && b.x + b.w / 2 < i.x + i.w && b.y + b.h / 2 > i.y && b.y + b.h / 2 < i.y + i.h && !(o.k === "frame" && o.w * o.h >= i.w * i.h)) out.add(o.id); }
      if (i.mind !== undefined) family(this.items, id).forEach((x) => out.add(x));
    }
    return out;
  }
  moved(from: It[], ids: Set<string>, dx: number, dy: number) {
    // A line whose ends are both stuck follows by itself.
    this.put(from.map((i) => { if (!ids.has(i.id)) return i; const n = shift(i, dx, dy); return i.k === "line" ? n : keepPrims(i, n); }));
    this.tell();
  }
  duplicate(dx = 24, dy = 24) {
    const l = this.items.filter((i) => this.sel.has(i.id) || (i.k === "line" && i.a!.id && i.b!.id && this.sel.has(i.a!.id) && this.sel.has(i.b!.id)));
    if (l.length) this.add(copies(l, dx, dy, this.get));
  }
  order(top: boolean) { this.change((x) => { const a = x.filter((i) => this.sel.has(i.id)), b = x.filter((i) => !this.sel.has(i.id)); return top ? [...b, ...a] : [...a, ...b]; }); }
  group() { const g = uid(); this.patch(this.sel, (i) => ({ ...i, g })); }
  ungroup() { this.patch(this.sel, (i) => ({ ...i, g: undefined })); }
  align(how: "l" | "c" | "r" | "t" | "m" | "b" | "dx" | "dy") {
    const l = this.chosen().filter((i) => i.k !== "line" && !i.lock), u = union(l);
    if (!u || l.length < 2) return;
    const to = new Map<string, Pt>();
    if (how === "dx" || how === "dy") {
      const x = how === "dx", s = [...l].sort((a, b) => (x ? a.x - b.x : a.y - b.y)), gap = ((x ? u.w : u.h) - l.reduce((n, i) => n + (x ? i.w : i.h), 0)) / (l.length - 1);
      let at = x ? u.x : u.y;
      for (const i of s) { to.set(i.id, x ? { x: at, y: i.y } : { x: i.x, y: at }); at += (x ? i.w : i.h) + gap; }
    } else for (const i of l) to.set(i.id, { x: how === "l" ? u.x : how === "c" ? u.x + (u.w - i.w) / 2 : how === "r" ? u.x + u.w - i.w : i.x, y: how === "t" ? u.y : how === "m" ? u.y + (u.h - i.h) / 2 : how === "b" ? u.y + u.h - i.h : i.y });
    this.change((x) => x.map((i) => (to.has(i.id) ? { ...i, ...to.get(i.id)! } : i)));
  }
  /** Puts the chosen items in neat rows. */
  tidy() {
    const l = this.chosen().filter((i) => i.k !== "line" && !i.lock).sort((a, b) => a.y - b.y || a.x - b.x), u = union(l);
    if (!u || l.length < 2) return;
    const cols = Math.max(1, Math.round(Math.sqrt(l.length * 1.4))), gap = 20, cw = Math.max(...l.map((i) => i.w)), to = new Map<string, Pt>();
    let y = u.y;
    for (let r = 0; r < l.length; r += cols) { const row = l.slice(r, r + cols).sort((a, b) => a.x - b.x); row.forEach((i, c) => to.set(i.id, { x: u.x + c * (cw + gap), y })); y += Math.max(...row.map((i) => i.h)) + gap; }
    this.change((x) => x.map((i) => (to.has(i.id) ? { ...i, ...to.get(i.id)! } : i)));
  }
  text(id: string, text: string) { this.patch(new Set([id]), (i) => (i.k === "line" || i.k === "frame" ? { ...i, text } : i.mind !== undefined ? fitMind({ ...i, text }) : fit({ ...i, text })), `text${id}`); }

  /* view */
  toBoard = (p: Pt): Pt => ({ x: p.x / this.view.z + this.view.x, y: p.y / this.view.z + this.view.y });
  toScreen = (p: Pt): Pt => ({ x: (p.x - this.view.x) * this.view.z, y: (p.y - this.view.y) * this.view.z });
  see = (): R => ({ x: this.view.x, y: this.view.y, w: this.w / this.view.z, h: this.h / this.view.z });
  zoom(z: number, at: Pt = { x: this.w / 2, y: this.h / 2 }) {
    const n = Math.max(0.05, Math.min(6, z)), p = this.toBoard(at);
    this.view = { z: n, x: p.x - at.x / n, y: p.y - at.y / n };
    this.tell();
  }
  fitView(l: It[] = this.items, most = 1.5) {
    const b = this.bounds(l);
    if (!b) { this.view = { x: -this.w / 2, y: -this.h / 2, z: 1 }; return this.tell(); }
    const pad = Math.min(90, this.w * 0.1), z = Math.max(0.05, Math.min(most, (this.w - pad * 2) / Math.max(1, b.w), (this.h - pad * 2) / Math.max(1, b.h)));
    this.view = { z, x: b.x + b.w / 2 - this.w / 2 / z, y: b.y + b.h / 2 - this.h / 2 / z };
    this.tell();
  }
  lost = () => this.items.length > 0 && !this.items.some((i) => meets(boxOf(i, this.get), this.see()));
}
