"use client";

// Where files from other apps arrive: the phone's share sheet, "Open with" on a computer, or picked here.
import { useAbout } from "@/lib/about";
import { motion } from "motion/react";
import { ClipboardPaste, FolderOpen, Layers, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import { FileButton } from "@/components/editor";
import { ToolIcon } from "@/components/tool-card";
import { Button, Input } from "@/components/ui";
import { detectKind, suggestFor, type Kind } from "@/lib/detect";
import { formatBytes } from "@/lib/helpers";
import { device } from "@/lib/install";
import { stagger } from "@/lib/motion";
import { forgetShared, sharedIn } from "@/lib/share";
import { thumbOf } from "@/lib/shelf";
import { useTitle } from "@/lib/title";
import { asFile, canTake, keep, openWith } from "@/lib/transfer";
import type { Item, Tool } from "@/lib/types";
import { TOOL, TOOLS } from "@/tools";

type Launch = { launchQueue?: { setConsumer: (f: (p: { files?: { getFile: () => Promise<File> }[] }) => void) => void } };
const FIRST: Partial<Record<Kind, string[]>> = {
  image: ["compress-image", "studio", "photo-editor", "handwriting-ocr", "remove-background", "images-to-pdf", "passport-photo", "whiteboard"],
  pdf: ["pdf-studio", "compress-pdf", "merge-pdf", "sign-pdf", "study-room", "pdf-to-word"],
  video: ["video-editor", "compress-video", "speech-to-text"],
  csv: ["spreadsheet-studio", "csv-studio", "text-to-sql", "csv-to-json"],
  text: ["study-room", "summarize", "flashcards", "text-to-pdf"],
};
const WORDS = ["summarize", "word-counter", "study-room", "flashcards", "voice-studio", "translate", "qr-generator", "text-to-pdf", "ai-assistant"];

// Kept outside the page, which is drawn a second time when a language other than English loads.
let box: Promise<{ files: File[]; text: string } | null> | null = null, launched: File[] | null = null;

export default function OpenPage() {
  useAbout();
  useTitle("Open a file");
  const [items, setItems] = useState<Item[] | null>(null), [kind, setKind] = useState<Kind>("other"), [wait, setWait] = useState(true), [q, setQ] = useState(""), [thumbs, setThumbs] = useState<(string | undefined)[]>([]);
  const take = async (files: File[], text = "") => {
    const l: Item[] = files.length ? files.map((f) => ({ kind: "file", blob: f, name: f.name })) : text ? [{ kind: "text", text, name: "Shared text" }] : [];
    if (!l.length) return;
    // A file only one tool can open goes straight there.
    const only = files.length ? (/\.kitboard$/i.test(files[0].name) ? "whiteboard" : /\.apkg$/i.test(files[0].name) ? "study-room" : "") : "";
    if (only) return void openWith(TOOL[only], l);
    setKind(files.length ? await detectKind(files[0]) : "text");
    setThumbs([]);
    setItems(l);
    setWait(false);
    if (files.length) setThumbs(await Promise.all(files.slice(0, 6).map((f) => thumbOf(f, f.name).catch(() => undefined))));
  };
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    (window as Launch).launchQueue?.setConsumer((l) => { if (l.files?.length) void Promise.all(l.files.map((f) => f.getFile())).then((f) => take((launched = f)), () => toast.error("That file couldn't be opened.")); });
    if (launched) return void take(launched);
    if (p.get("from") !== "share") return setWait(false);
    if (p.get("full")) toast.error("There isn't enough free space on this device for that file.");
    void (box ??= sharedIn()).then((s) => (s && (s.files.length || s.text) ? take(s.files, s.text) : undefined), () => {}).then(() => setWait(false));
    // Only needed until a tool has it.
    return () => { if (location.pathname !== "/open") ((box = null), void forgetShared()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const d = e.clipboardData!; if ((e.target as HTMLElement).tagName === "INPUT") return; if (d.files.length || d.getData("text/plain").trim()) (e.preventDefault(), void take([...d.files], d.getData("text/plain").trim())); };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, []);
  const fits = useMemo(() => {
    if (!items) return [];
    const f = items[0].kind === "file" ? suggestFor(kind, items.map((i) => { const x = asFile(i); return new File([x.blob], x.name, { type: x.blob.type }); })).tools : [], first = [...(items[0].kind === "text" ? WORDS : (FIRST[kind] ?? [])).map((id) => TOOL[id]).filter(Boolean), ...f];
    return [...new Set([...first, ...TOOLS])].filter((t) => canTake(t, items));
  }, [items, kind]);
  const list = q ? fits.filter((t) => `${t.name} ${t.blurb} ${t.keywords?.join(" ") ?? ""}`.toLowerCase().includes(q.toLowerCase().trim())) : fits.slice(0, 12);
  const clip = async () => {
    try {
      const l = await navigator.clipboard.read(), files: File[] = [];
      let text = "";
      for (const i of l) { const t = i.types.find((x) => x.startsWith("image/")); if (t) files.push(new File([await i.getType(t)], `pasted.${t.split("/")[1]}`, { type: t })); else if (i.types.includes("text/plain")) text = await (await i.getType("text/plain")).text(); }
      if (files.length || text.trim()) await take(files, text.trim()); else toast("There's no picture or text copied.");
    } catch { toast("Your browser didn't allow pasting here. Choose the file instead."); }
  };
  const pick = (t: Tool) => void openWith(t, items!);
  if (wait) return <div className="space-y-4" aria-busy><div className="skeleton h-28 rounded-3xl" /><div className="skeleton h-64 rounded-3xl" /></div>;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header><h1 className="font-display text-3xl font-bold tracking-tight">{items ? "What would you like to do with it?" : "Open a photo or file"}</h1><p className="mt-1 text-muted">{items ? "It's on this device only. Pick a tool to open it there." : "Choose it here and Kitnuvo shows the tools that fit."}</p></header>
      {items ? (
        <>
          <div className="flex flex-wrap items-center gap-4 rounded-3xl border border-[var(--line-strong)] bg-[var(--card)] p-4">
            {items[0].kind === "text" ? <p className="line-clamp-4 min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]" translate="no">{items[0].text}</p> : (
              <>
                <div className="flex -space-x-5">{thumbs.map((t, i) => t && <img key={i} src={t} alt="" className="size-16 rounded-xl border-2 border-[var(--card)] bg-surface object-cover" />)}</div>
                <div className="min-w-40 flex-1"><b className="block truncate">{items.length > 1 ? `${items.length} files` : items[0].name}</b><span className="text-sm text-muted">{formatBytes(items.reduce((n, i) => n + (i.kind === "file" ? i.blob.size : 0), 0))}</span></div>
              </>
            )}
            <Button variant="soft" size="sm" onClick={() => (void keep(items), toast.success("Kept on your shelf"))}><Layers className="size-4" /> Keep on the shelf</Button>
          </div>
          <label className="relative block"><Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" /><Input aria-label="Search tools for this" placeholder={`Search ${fits.length} tools that can open this`} value={q} onChange={(e) => setQ(e.target.value)} className="!pl-10" /></label>
          {list.length ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {list.map((t, i) => <motion.button key={t.id} {...stagger(i)} onClick={() => pick(t)} className="flex items-center gap-3 rounded-2xl border border-line bg-[var(--card)] p-3 text-left transition-colors hover:border-[var(--line-strong)] hover:bg-surface"><ToolIcon t={t} /><span className="min-w-0 flex-1"><b className="block text-[15px] font-semibold">{t.name}</b><span className="line-clamp-1 text-[13px] text-muted">{t.blurb}</span></span></motion.button>)}
            </div>
          ) : <p className="rounded-2xl border border-line p-5 text-muted">{q ? "Nothing matches that. Try another word." : "No tool here can open this kind of file yet. You can still keep it on your shelf."}</p>}
        </>
      ) : (
        <div className="rounded-3xl border border-[var(--line-strong)] bg-[var(--card)] p-6">
          <div className="flex flex-wrap gap-3">
            <FileButton variant="primary" size="lg" accept="" multiple onFiles={(f) => void take(f)}><FolderOpen className="size-5" /> Choose photos or files</FileButton>
            <Button variant="soft" size="lg" onClick={() => void clip()}><ClipboardPaste className="size-4" /> Paste</Button>
          </div>
          <p className="mt-4 text-sm text-muted">{device() === "iphone" ? "In Photos you can also press Share, then Copy, and paste it here." : device() === "android" ? "With Kitnuvo installed, it also appears when you press Share in Photos, Files or WhatsApp." : "With Kitnuvo installed, it also appears under Open with when you right-click a file."}</p>
        </div>
      )}
    </div>
  );
}
