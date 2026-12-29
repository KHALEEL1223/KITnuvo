"use client";

// The Studio's front page: start something new, pick a template, or carry on with a saved project.
import { motion } from "motion/react";
import { Clapperboard, Copy, FileUp, Film, ImagePlus, Trash2 } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { FileButton, usePasteFiles } from "@/components/editor";
import { SectionTitle, cx } from "@/components/ui";
import { baseName } from "@/lib/helpers";
import { stagger } from "@/lib/motion";
import { DesignEditor, SizeGrid } from "./design";
import { studioFonts } from "./fonts";
import { FilmSizes } from "./filmsheet";
import { page, sizeName, uid, type Design } from "./model";
import { clip, fromDesign, lengthOf, movie, stamp, type Movie } from "./movie";
import { TemplateGrid, tile } from "./panels";
import { addPicture, copyProject, deleteProject, getProject, refresh, saveProject, unpackProject, useProjects, type Project } from "./store";
import { build } from "./templates";

// The video editor is only fetched when a video is opened.
const VideoEditor = lazy(() => import("./video").then((m) => ({ default: m.VideoEditor })));
const LAST = "tv.studio.open";
const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

export const VideoStudio = () => <Studio video />;
export function Studio({ video }: { video?: boolean }) {
  const [open, setOpen] = useState<Project | null>(null);
  const [full, setFull] = useState(false);
  const [boot, setBoot] = useState(true);
  studioFonts();

  const enter = useCallback(async (p: Project) => {
    await saveProject(p);
    try { sessionStorage.setItem(LAST, p.id); } catch {}
    setOpen(p);
  }, []);
  // After a reload, go straight back to the project that was open.
  useEffect(() => {
    let id: string | null = null;
    try { id = sessionStorage.getItem(LAST); } catch {}
    if (!id) return setBoot(false);
    void refresh().then(() => getProject(id!)).then((p) => (p && setOpen(p), setBoot(false)));
  }, []);
  useEffect(() => {
    const d = document.documentElement;
    d.toggleAttribute("data-studio", !!open);
    if (open) scrollTo({ top: 0 });
    return () => d.removeAttribute("data-studio");
  }, [open]);
  useEffect(() => {
    if (!full) return;
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = was);
  }, [full]);
  const home = () => {
    try { sessionStorage.removeItem(LAST); } catch {}
    setFull(false);
    setOpen(null);
  };
  /** A copy of the design as a video, one scene per page. The design itself stays as it is. */
  const animate = (p: Project) => {
    const m = fromDesign(p.data as Design);
    void enter({ ...film(`${p.name} video`, m, p.assets), thumb: p.thumb });
  };
  if (boot) return <div className="skeleton h-[60vh] rounded-3xl" />;
  if (open) return <div className={cx(full ? "fixed inset-0 z-50 !m-0" : "h-[calc(100dvh-7.5rem)] min-h-[560px] [[data-pane]_&]:h-[calc(100dvh-1.5rem)]")}>{open.kind === "video" ? <Suspense fallback={<div className="skeleton h-full rounded-3xl" />}><VideoEditor key={open.id} project={open} onHome={home} shell={{ full, setFull }} /></Suspense> : <DesignEditor key={open.id} project={open} onHome={home} shell={{ full, setFull }} animate={animate} />}</div>;
  return <Home enter={enter} video={video} />;
}

const fresh = (name: string, d: Design, assets: string[] = []): Project => ({ id: uid(), kind: "design", name, at: Date.now(), w: d.w, h: d.h, n: d.pages.length, data: d, assets });

const film = (name: string, m: Movie, assets: string[] = []): Project => ({ id: uid(), kind: "video", name, at: Date.now(), w: m.w, h: m.h, n: Math.round(lengthOf(m)), data: m, assets });
const isVideo = (f: File) => f.type.startsWith("video/") || /\.(mp4|mov|m4v|webm|mkv|avi|3gp|wmv|flv)$/i.test(f.name);

function Home({ enter, video }: { enter: (p: Project) => Promise<void>; video?: boolean }) {
  const { list, ready } = useProjects();
  const [more, setMore] = useState(false);
  const [sizes, setSizes] = useState(false);
  const [note, setNote] = useState("");
  const busy = useRef(false);
  /** A new video from clips, shaped like the first one. Photos can be mixed in. */
  const fromClips = async (files: File[]) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const { addVideo } = await import("./media");
      const ctx = { signal: new AbortController().signal, progress: (_: number, s?: string) => setNote(s ?? "") };
      const m = movie(1920, 1080), ids: string[] = [];
      let first: [number, number] | null = null;
      for (const f of files.filter((f) => isVideo(f) || f.type.startsWith("image/"))) {
        setNote(`Opening ${f.name}`);
        try {
          const v = isVideo(f);
          const o = v ? await addVideo(f, ctx) : { ...(await addPicture(f, f.name)), name: baseName(f.name), len: 4 };
          first ??= [o.w, o.h];
          ids.push(o.id);
          m.clips.push(clip(v ? "video" : "pic", { src: o.id, name: o.name, b: o.len, len: v ? o.len : undefined, move: v ? undefined : "in" }));
        } catch (e) {
          toast.error((e as Error).message);
        }
      }
      if (!first) return;
      const r = first[0] / first[1], [w, h] = r > 1.2 ? [1920, 1080] : r < 0.7 ? [1080, 1920] : r < 0.9 ? [1080, 1350] : [1080, 1080];
      await enter(film(m.clips[0].name ?? "My video", { ...m, w, h, clips: m.clips.map((c) => ({ ...c, fit: "fill" as const })) }, ids));
    } finally {
      busy.current = false;
      setNote("");
    }
  };
  const fromPhotos = async (files: File[]) => {
    if (files.some(isVideo)) return void fromClips(files);
    const proj = files.find((f) => /\.kitnuvo$/i.test(f.name));
    if (proj) return void unpackProject(proj).then(enter, (e: Error) => toast.error(e.message));
    if (busy.current) return;
    busy.current = true;
    try {
      const pics = [];
      for (const f of files.slice(0, 40)) pics.push({ ...(await addPicture(f, f.name)), name: f.name });
      // One page per photo, all the size of the first.
      const k = Math.min(1, 4000 / Math.max(pics[0].w, pics[0].h)), w = Math.round(pics[0].w * k), h = Math.round(pics[0].h * k);
      await enter(fresh(baseName(pics[0].name), { w, h, pages: pics.map((p) => page({ k: "paint", v: "#ffffff" }, [{ id: uid(), k: "pic", name: "Photo", src: p.id, x: 0, y: 0, w, h }])) }, pics.map((p) => p.id)));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      busy.current = false;
    }
  };
  usePasteFiles(fromPhotos);
  const shown = more ? list : list.slice(0, 8);
  return (
    <div data-dropzone className="space-y-8" onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()} onDrop={(e) => e.dataTransfer.files.length && (e.preventDefault(), void fromPhotos([...e.dataTransfer.files]))}>
      <div className="flex flex-wrap items-center gap-2">
        {(video ? ["v", "p"] : ["p", "v"]).map((k, i) => k === "p"
          ? <FileButton key={k} variant={i ? "soft" : "primary"} size="lg" accept="image/*,.heic,.heif,.avif,.svg" multiple onFiles={(f) => void fromPhotos(f)}><ImagePlus className="size-5" /> Edit a photo</FileButton>
          : <FileButton key={k} variant={i ? "soft" : "primary"} size="lg" accept="video/*,.mkv,.avi,.mov,.m4v,.wmv,.flv" multiple onFiles={(f) => void fromClips(f)}><Clapperboard className="size-5" /> Edit a video</FileButton>)}
        <FileButton variant="soft" size="lg" accept=".kitnuvo" onFiles={(f) => void fromPhotos(f)}><FileUp className="size-5" /> Open a project file</FileButton>
        <p className="text-sm text-muted">{note || "Or drop photos and videos anywhere here. Everything stays on this device."}</p>
      </div>
      {ready && !!list.length && (
        <section>
          <SectionTitle action={list.length > 8 ? <button type="button" onClick={() => setMore(!more)} className="text-sm text-muted hover:text-fg">{more ? "Show fewer" : `Show all ${list.length}`}</button> : undefined}>Your projects</SectionTitle>
          <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3">
            {shown.map((p, i) => (
              <motion.li key={p.id} {...stagger(i)} className="group relative">
                <button type="button" onClick={() => void getProject(p.id).then((x) => x && enter({ ...x, at: Date.now() }))} aria-label={`Open ${p.name}`} className={cx(tile, "w-full !place-items-stretch overflow-hidden text-left")}>
                  <span className="grid h-36 place-items-center bg-[color-mix(in_oklab,var(--fg)_8%,var(--bg))] p-3">
                    {p.thumb && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.thumb} alt="" className="max-h-full max-w-full rounded shadow-md" draggable={false} />
                    )}
                  </span>
                  <span className="block px-3 py-2"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block truncate text-xs text-muted">{p.kind === "video" ? <><Film className="mr-1 inline size-3 -translate-y-px" />{stamp(p.n)}</> : sizeName(p.w, p.h)}{p.kind !== "video" && p.n > 1 ? `, ${p.n} pages` : ""} · {ago(p.at)}</span></span>
                </button>
                <span className="absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100">
                  <button type="button" aria-label={`Copy ${p.name}`} title="Make a copy" onClick={() => void copyProject(p)} className="grid size-8 place-items-center rounded-lg border border-line bg-[var(--card)]"><Copy className="size-4" /></button>
                  <button type="button" aria-label={`Delete ${p.name}`} title="Delete" onClick={() => deleteProject(p)} className="grid size-8 place-items-center rounded-lg border border-line bg-[var(--card)]"><Trash2 className="size-4" /></button>
                </span>
              </motion.li>
            ))}
          </ul>
        </section>
      )}
      <section className={cx(!video && "order-1")}>
        <SectionTitle>Start a blank video</SectionTitle>
        <div className="mt-3"><FilmSizes onPick={(w, h, n) => void enter(film(`${n} video`, movie(w, h)))} /></div>
      </section>
      <section>
        <SectionTitle action={<button type="button" onClick={() => setSizes(!sizes)} className="text-sm text-muted hover:text-fg">{sizes ? "Fewer sizes" : "All sizes"}</button>}>Start with a blank page</SectionTitle>
        <div className="mt-3"><SizeGrid few={sizes ? undefined : ["ig", "story", "yt", "a4", "slide", "card"]} onPick={(w, h) => void enter(fresh(sizeName(w, h), { w, h, pages: [page()] }))} /></div>
      </section>
      <section>
        <SectionTitle>{video ? "Start with a moving template" : "Start with a template"}</SectionTitle>
        <div className="mt-3"><TemplateGrid cols="columns-2 sm:columns-3 lg:columns-4 2xl:columns-6" onPick={(t) => void build(t).then((d) => enter(video ? film(t.name, fromDesign(d)) : fresh(t.name, d)))} /></div>
      </section>
      <p className="text-xs text-muted">Fonts, icons and engines are free to use. <a href="/licences.txt" target="_blank" className="underline underline-offset-2 hover:text-fg">See their licences</a></p>
    </div>
  );
}
