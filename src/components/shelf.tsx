"use client";

import { AnimatePresence, motion } from "motion/react";
import { Download, FileArchive, FileAudio, FileIcon, FileText, FileVideo, GripVertical, ImageIcon, Layers, Pencil, Pin, Plus, Send, Trash2, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { downloadBlob, formatBytes } from "@/lib/helpers";
import { look } from "@/lib/look";
import { dur, ease } from "@/lib/motion";
import { keepOnShelf, openShelf, patchShelf, removeFromShelf, shelfPrefs, shelfSize, useShelf, type ShelfItem } from "@/lib/shelf";
import { dragProps, sendTo } from "@/lib/transfer";
import { Button, Toggle, cx } from "./ui";
import { dateLang } from "@/lib/i18n";

const ext = (n: string) => /\.([a-z0-9]{1,5})$/i.exec(n)?.[1].toUpperCase();
const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : new Date(t).toLocaleDateString(dateLang(), { day: "numeric", month: "short" });
};
const iconFor = (i: ShelfItem) => (i.type.startsWith("image/") ? ImageIcon : i.type.startsWith("audio/") ? FileAudio : i.type.startsWith("video/") ? FileVideo : /zip/.test(i.type) ? FileArchive : /pdf|text|json|csv/.test(i.type) ? FileText : FileIcon);

function Row({ i }: { i: ShelfItem }) {
  const [edit, setEdit] = useState(false);
  const Icon = iconFor(i);
  const rename = (v: string) => {
    setEdit(false);
    const e = ext(i.name);
    const n = v.trim().replace(/[\\/:*?"<>|]/g, "-").slice(0, 120);
    // Keep the ending, or other tools won't recognise the file.
    if (n && n !== i.name) void patchShelf(i.id, { name: e && ext(n) !== e ? `${n}.${e.toLowerCase()}` : n });
  };
  const act = "grid size-7 place-items-center rounded-lg text-muted transition hover:bg-[var(--line)] hover:text-fg";
  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: dur.base, ease }}>
      <div {...(edit ? {} : dragProps(() => [{ kind: "file", blob: i.blob, name: i.name }], "shelf"))} data-shelf-item={i.name} className="group cursor-grab rounded-2xl border border-line bg-surface p-2.5 active:cursor-grabbing">
        <div className="flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-[var(--line)] text-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {i.thumb ? <img src={i.thumb} alt="" draggable={false} className="size-full object-cover" /> : <Icon className="size-5" />}
          </span>
          <div className="min-w-0 flex-1">
            {edit ? (
              <input
                autoFocus
                defaultValue={i.name}
                aria-label="File name"
                onFocus={(e) => e.target.setSelectionRange(0, i.name.replace(/\.[^.]+$/, "").length)}
                onBlur={(e) => rename(e.target.value)}
                onKeyDown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && (e.stopPropagation(), setEdit(false)))}
                className="w-full rounded-md border border-brand-400 bg-transparent px-1.5 py-0.5 text-sm outline-none"
              />
            ) : (
              <div className="truncate text-sm font-medium" title={i.name} translate="no">{i.name}</div>
            )}
            <div className="tabular truncate text-xs text-muted">
              {ext(i.name) ?? "File"} · {formatBytes(i.size)} · {ago(i.at)}
            </div>
          </div>
          <GripVertical className="size-4 shrink-0 text-muted opacity-50" />
        </div>
        <div className="mt-2 flex items-center gap-0.5">
          <Button size="sm" variant="soft" className="mr-auto !h-7 !px-2.5" onClick={() => sendTo([{ kind: "file", blob: i.blob, name: i.name }])}>
            <Send className="size-3.5" /> Use in…
          </Button>
          <button className={cx(act, i.pinned && "text-brand-500")} aria-label={i.pinned ? `Unpin ${i.name}` : `Pin ${i.name}`} aria-pressed={i.pinned} title={i.pinned ? "Unpin" : "Pin: never removed automatically"} onClick={() => void patchShelf(i.id, { pinned: !i.pinned })}>
            <Pin className={cx("size-3.5", i.pinned && "fill-current")} />
          </button>
          <button className={act} aria-label={`Rename ${i.name}`} title="Rename" onClick={() => setEdit(true)}><Pencil className="size-3.5" /></button>
          <button className={act} aria-label={`Download ${i.name}`} title="Download" onClick={() => downloadBlob(i.blob, i.name, true)}><Download className="size-3.5" /></button>
          <button className={act} aria-label={`Remove ${i.name}`} title="Remove" onClick={() => void removeFromShelf([i])}><Trash2 className="size-3.5" /></button>
        </div>
      </div>
    </motion.li>
  );
}

function Tray() {
  const s = useShelf();
  const prefs = shelfPrefs.use();
  const file = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const used = shelfSize(s.items);
  const limit = prefs.limit * 1e6;
  const pinned = s.items.filter((i) => i.pinned);
  const rest = s.items.filter((i) => !i.pinned);
  const list = (title: string, items: ShelfItem[]) =>
    items.length > 0 && (
      <section>
        <h3 className="mb-1.5 text-xs font-semibold text-muted">{title}</h3>
        <ul className="space-y-2">
          <AnimatePresence initial={false}>{items.map((i) => <Row key={i.id} i={i} />)}</AnimatePresence>
        </ul>
      </section>
    );
  return (
    <div
      className={cx("flex h-full flex-col transition-colors", over && "bg-brand-500/8")}
      data-dropzone
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void keepOnShelf([...e.dataTransfer.files].map((f) => ({ blob: f, name: f.name })));
      }}
    >
      <div className="flex items-center gap-2 px-4 pb-2 pt-4">
        <Layers className="size-5 text-brand-500" />
        <h2 className="flex-1 font-display text-lg font-semibold">File shelf</h2>
        <Button size="sm" variant="soft" onClick={() => file.current?.click()}><Plus className="size-3.5" /> Add</Button>
        <button onClick={() => openShelf(false)} aria-label="Close file shelf" className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-fg"><X className="size-5" /></button>
        <input ref={file} type="file" multiple hidden aria-label="Add files to the shelf" onChange={(e) => (void keepOnShelf([...(e.target.files ?? [])].map((f) => ({ blob: f, name: f.name }))), (e.target.value = ""))} />
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto scroll-thin px-4 py-2">
        {s.memory && <p className="rounded-xl border border-[var(--warn)]/40 bg-[var(--warn)]/10 p-3 text-[13px]">This browser is blocking storage, so the shelf empties when you close or reload the page.</p>}
        {s.ready && !s.items.length && (
          <div className="grid place-items-center gap-2 rounded-2xl border-2 border-dashed border-line px-5 py-12 text-center">
            <Layers className="size-8 text-muted" />
            <p className="text-sm font-medium">Your shelf is empty</p>
            <p className="text-[13px] text-muted">Drag files or results here, or press the shelf button on any result. Then use them in any tool.</p>
          </div>
        )}
        {list("Pinned", pinned)}
        {list(pinned.length ? "Recent" : "Files", rest)}
      </div>
      <div className="space-y-2 border-t border-line px-4 py-3">
        <Toggle label="Remember recent files" hint="Adds files you open and results you make" checked={prefs.remember} onChange={(remember) => shelfPrefs.set((p) => ({ ...p, remember }))} />
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--line)]" role="meter" aria-label="Shelf space used" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}>
          <div className={cx("h-full rounded-full transition-[width] duration-200", used > limit * 0.9 ? "bg-[var(--warn)]" : "bg-brand-500")} style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-muted">
          <span className="tabular">{formatBytes(used)} of {formatBytes(limit)} used</span>
          <span className="flex gap-3">
            <Link href="/settings#data" className="hover:text-fg">Change limit</Link>
            <button disabled={!s.items.length} onClick={() => void removeFromShelf(s.items)} className="hover:text-fg disabled:opacity-40">Clear all</button>
          </span>
        </div>
        <p className="text-xs text-muted">These files stay on this device. When space runs out, the oldest unpinned files go first.</p>
      </div>
    </div>
  );
}

/** The tray and the small tab that opens it. Lives on every page, closed until asked for. */
export function Shelf() {
  const { open, items } = useShelf();
  const right = look.use().side !== "right"; // sits opposite the side menu
  const path = usePathname();
  useEffect(() => {
    document.documentElement.toggleAttribute("data-shelf-open", open);
  }, [open]);
  const opening = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (
    <>
      {path !== "/workspace" && (
        <button
          data-shelf
          data-tour="shelf"
          onClick={() => openShelf(true)}
          onDragEnter={() => (clearTimeout(opening.current), (opening.current = setTimeout(() => openShelf(true), 350)))}
          onDragLeave={() => clearTimeout(opening.current)}
          onDragOver={(e) => e.preventDefault()}
          aria-label={`Open file shelf, ${items.length} files`}
          title="File shelf (F)"
          className={cx("fixed top-1/2 z-30 hidden -translate-y-1/2 flex-col items-center gap-1.5 border border-line bg-[var(--raise)] px-1.5 py-3 text-muted shadow-sm transition-[color,opacity] duration-200 hover:text-fg lg:flex", right ? "right-0 rounded-l-xl border-r-0" : "left-0 rounded-r-xl border-l-0", open && "pointer-events-none opacity-0")}
        >
          <Layers className="size-4" />
          {items.length > 0 && <span className="tabular text-[11px] font-semibold">{items.length}</span>}
        </button>
      )}
      <AnimatePresence>
        {open && (
          <>
            <motion.div key="shade" className="fixed inset-0 z-[55] bg-black/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.base }} onClick={() => openShelf(false)} />
            <motion.aside
              key="tray"
              data-shelf
              aria-label="File shelf"
              initial={{ opacity: 0, x: right ? 24 : -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: right ? 24 : -24 }}
              transition={{ duration: dur.slow, ease }}
              className={cx("fixed z-[56] bg-[var(--card)] max-lg:inset-x-0 max-lg:bottom-0 max-lg:h-[78dvh] max-lg:rounded-t-3xl max-lg:border-t lg:inset-y-0 lg:z-40 lg:w-80", right ? "lg:right-0 lg:border-l" : "lg:left-0 lg:border-r", "overflow-hidden border-[var(--line-strong)]")}
            >
              <Tray />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
