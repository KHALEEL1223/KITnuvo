// Gets a PDF ready to be read or changed: asks for its password, unlocks files that only limit printing or copying, and mends damaged ones.
import { root } from "./bridge";

const has = (b: Uint8Array, word: string, from = 0) => {
  const w = [...word].map((c) => c.charCodeAt(0));
  for (let i = b.indexOf(w[0], from); i >= 0; i = b.indexOf(w[0], i + 1)) if (w.every((c, k) => b[i + k] === c)) return true;
  return false;
};
const pdf = (b: Uint8Array) => new Blob([b as BlobPart], { type: "application/pdf" });
const ready = new WeakMap<Blob, Promise<Blob>>();

/** The same PDF without a lock and without damage. The same blob comes back when nothing was wrong with it. */
export function readyPdf(blob: Blob): Promise<Blob> {
  let p = ready.get(blob);
  if (!p) {
    p = fix(blob);
    ready.set(blob, p);
    p.catch(() => ready.delete(blob));
  }
  return p;
}
async function fix(blob: Blob): Promise<Blob> {
  const b = new Uint8Array(await blob.arrayBuffer()), name = (blob as File).name || "This PDF";
  if (!has(b.subarray(0, 1100), "%PDF-")) throw new Error(b.length ? `${name} isn't a PDF, even if its name ends in .pdf.` : `${name} is empty.`);
  if (has(b, "/Encrypt")) {
    const { qpdf } = await import("./qpdf");
    let pw = "", wrong = false;
    for (;;) {
      try {
        return pdf(await qpdf(b, [`--password=${pw}`, "--decrypt", "IN", "OUT"]));
      } catch (e) {
        if (!/password/i.test((e as Error).message)) break;
        const ask = root().kitPass;
        if (!ask) throw new Error(`${name} is locked with a password. Open it in Unlock PDF first.`);
        const a = await ask(name, wrong);
        if (a === null) throw new DOMException("Cancelled", "AbortError");
        (pw = a), (wrong = true);
      }
    }
  }
  if (has(b, "startxref", Math.max(0, b.length - 2100)) && has(b, "%%EOF", Math.max(0, b.length - 2100))) return blob;
  // The end of the file is missing, usually because a download stopped early.
  try {
    const { qpdf } = await import("./qpdf"), mended = await qpdf(b, ["IN", "OUT"]);
    const { PDFDocument } = await import("pdf-lib");
    if ((await PDFDocument.load(mended)).getPageCount()) return pdf(mended);
  } catch {}
  throw new Error(`${name} is damaged: part of the file is missing. Download it or ask for it again.`);
}

/** A PDF opened for changes. */
export async function loadPdf(blob: Blob, o: { updateMetadata?: boolean } = {}) {
  const [{ PDFDocument }, b] = await Promise.all([import("pdf-lib"), readyPdf(blob)]);
  return PDFDocument.load(await b.arrayBuffer(), { ignoreEncryption: true, ...o });
}
