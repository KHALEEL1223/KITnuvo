import { compressPdf, sizeFields } from "@/lib/compress";
import { baseName, file, needFiles } from "@/lib/helpers";
import type { Item, Tool } from "@/lib/types";
import { compressImage } from "../image";
import { compressAudio, compressGif, compressVideo } from "./av";

export const ANYFILE_TOOLS: Tool[] = [
  {
    id: "compress-any", name: "Compress Anything", category: "files", also: ["images", "pdf", "media"], badge: "star", works: "Any file",
    blurb: "Drop photos, PDFs, videos, music and GIFs together. One size limit for all of them, in KB or MB.",
    keywords: ["compress", "file compressor", "reduce file size", "batch compress", "under 100 kb", "under 1 mb", "custom size"],
    input: { kind: "files", accept: "image/*,application/pdf,.pdf,video/*,audio/*", multiple: true, label: "Photos, PDFs, videos or audio" }, output: "files",
    options: sizeFields({ mode: "kb", max: 500, min: 100, quality: 60 }),
    async run(items, o, ctx) {
      const out: Item[] = [];
      for (const f of needFiles(items, "some files")) {
        const t = f.blob.type;
        if (t === "image/gif") out.push(await compressGif(f, o, ctx));
        else if (t.startsWith("image/")) out.push(await compressImage(f, { ...o, format: "same" }, ctx));
        else if (t === "application/pdf" || /\.pdf$/i.test(f.name)) out.push(file(new Blob([(await compressPdf(f.blob, o, ctx)).bytes as BlobPart], { type: "application/pdf" }), `${baseName(f.name)}-compressed.pdf`));
        else if (t.startsWith("audio/")) out.push(await compressAudio(f, { ...o, mono: true }, ctx));
        else if (t.startsWith("video/")) out.push(await compressVideo(f, { ...o, h: "0" }, ctx));
        else throw new Error(`${f.name} isn't a photo, PDF, video or audio file. Use Zip Files for documents and other formats.`);
      }
      return out;
    },
  },
];
