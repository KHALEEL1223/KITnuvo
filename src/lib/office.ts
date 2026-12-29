// Word, PowerPoint and Excel files to PDF, on the device.
import { strFromU8, unzipSync } from "fflate";
import { readXlsx } from "@/tools/gen/data";
import { esc } from "./highlight";
import { addPages, hiddenPage, htmlToPdf, newPdf } from "./htmlpdf";
import type { RunContext } from "./types";

const pdfBlob = async (doc: import("pdf-lib").PDFDocument) => { doc.setProducer("Kitnuvo"); return new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" }); };

/* ---------- Word ---------- */
export async function docxToPdf(blob: Blob, ctx: RunContext): Promise<Blob> {
  const { renderAsync } = await import("docx-preview");
  const { doc, close } = await hiddenPage(`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#fff}*{box-sizing:border-box}</style></head><body><div id="s"></div><div id="d"></div></body></html>`, 1100);
  try {
    ctx.progress(0.15, "Reading the document");
    const d = doc.getElementById("d")!;
    try {
      await renderAsync(blob, d, doc.getElementById("s")!, { className: "docx", inWrapper: false, breakPages: true, ignoreLastRenderedPageBreak: true, useBase64URL: true, experimental: false, renderHeaders: true, renderFooters: true, renderFootnotes: true });
    } catch {
      throw new Error("This Word file couldn't be read. Old .doc files need saving as .docx first.");
    }
    await Promise.all([...doc.images].map((i) => i.decode().catch(() => {})));
    await doc.fonts?.ready;
    const out = await newPdf(), pages = [...d.querySelectorAll<HTMLElement>("section.docx")];
    if (!pages.length) throw new Error("This Word file looks empty.");
    for (const [i, s] of pages.entries()) {
      ctx.progress(0.3 + (0.6 * i) / pages.length, `Writing part ${i + 1} of ${pages.length}`);
      const c = doc.defaultView!.getComputedStyle(s), w = parseFloat(c.width), h = parseFloat(c.minHeight) || w * 1.414, top = parseFloat(c.paddingTop), bottom = parseFloat(c.paddingBottom);
      const body = s.querySelector<HTMLElement>("article") ?? s, head = s.querySelector<HTMLElement>(":scope > header"), foot = s.querySelector<HTMLElement>(":scope > footer");
      const first = out.doc.getPageCount();
      // The page box keeps its side margins; only the text column is cut into pages.
      body.style.marginLeft = `-${c.paddingLeft}`;
      body.style.marginRight = `-${c.paddingRight}`;
      body.style.paddingLeft = c.paddingLeft;
      body.style.paddingRight = c.paddingRight;
      const n = await addPages(out, body, { w, h, top, bottom });
      for (const [el, isHead] of [[head, true], [foot, false]] as const) {
        if (!el?.textContent?.trim() && !el?.querySelector("img")) continue;
        const r = el.getBoundingClientRect(), side = r.left - s.getBoundingClientRect().left, at = isHead ? Math.max(12, Math.min(48, top - r.height - 6)) : h - Math.max(r.height + 12, Math.min(bottom, r.height + 48));
        const tmp = await newPdf();
        await addPages(tmp, el, { w: r.width, h: r.height + 2, top: 0, bottom: 0 }, { single: true });
        const [ep] = await out.doc.embedPdf(await tmp.doc.save(), [0]);
        for (let p = first; p < first + n; p++) out.doc.getPage(p).drawPage(ep, { x: side * 0.75, y: (h - at - r.height - 2) * 0.75 });
      }
    }
    return pdfBlob(out.doc);
  } finally {
    close();
  }
}

/* ---------- PowerPoint ---------- */
const lin = (x: number) => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), sq = (x: number) => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
type G = { sx: number; sy: number; dx: number; dy: number };
export async function pptxToPdf(blob: Blob, ctx: RunContext): Promise<Blob> {
  let z: Record<string, Uint8Array>;
  try {
    z = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  } catch {
    throw new Error("This isn't a .pptx file. Old .ppt files need saving as .pptx first.");
  }
  if (!z["ppt/presentation.xml"]) throw new Error("This isn't a PowerPoint file.");
  const cache = new Map<string, Document>();
  const X = (p: string) => { if (!cache.has(p)) cache.set(p, new DOMParser().parseFromString(z[p] ? strFromU8(z[p]) : "<x/>", "application/xml")); return cache.get(p)!; };
  const kids = (e: Element | null | undefined, n?: string) => [...(e?.children ?? [])].filter((c) => !n || c.localName === n);
  const at = (e: Element | null | undefined, path: string): Element | null => path.split("/").reduce<Element | null>((a, n) => kids(a, n)[0] ?? null, e ?? null);
  const all = (e: Element | Document, n: string) => [...e.getElementsByTagNameNS("*", n)];
  const rels = (p: string) => { const [, dir, f] = /^(.*\/)([^/]+)$/.exec(p)!; return Object.fromEntries(all(X(`${dir}_rels/${f}.rels`), "Relationship").map((r) => { const t = r.getAttribute("Target") ?? ""; const abs = t.startsWith("/") ? t.slice(1) : (dir + t).split("/").reduce<string[]>((a, s) => (s === ".." ? a.slice(0, -1) : s === "." ? a : [...a, s]), []).join("/"); return [r.getAttribute("Id")!, { t: abs, type: (r.getAttribute("Type") ?? "").split("/").pop()!, raw: t }]; })); };
  const pres = X("ppt/presentation.xml"), size = all(pres, "sldSz")[0], EMU = 9525, W = +(size?.getAttribute("cx") ?? 12192000) / EMU, H = +(size?.getAttribute("cy") ?? 6858000) / EMU;
  const pr = rels("ppt/presentation.xml"), slides = all(pres, "sldId").map((s) => pr[s.getAttribute("r:id") ?? ""]?.t).filter((p) => p && z[p]);
  if (!slides.length) throw new Error("This presentation has no slides.");
  const mime = (p: string) => ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp", bmp: "image/bmp" })[p.split(".").pop()!.toLowerCase()];
  const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const pages: string[] = [];
  for (const path of slides) {
    if (X(path).documentElement.getAttribute("show") === "0") continue;
    const r = rels(path), layP = Object.values(r).find((q) => q.type === "slideLayout")?.t ?? "", layR = layP ? rels(layP) : {}, masP = Object.values(layR).find((q) => q.type === "slideMaster")?.t ?? "", masR = masP ? rels(masP) : {}, themeP = Object.values(masR).find((q) => q.type === "theme")?.t ?? "";
    const theme: Record<string, string> = {}, scheme = all(X(themeP), "clrScheme")[0];
    for (const c of kids(scheme)) theme[c.localName] = c.firstElementChild?.getAttribute("lastClr") ?? c.firstElementChild?.getAttribute("val") ?? "000000";
    const map = all(X(masP), "clrMap")[0], fontOf = (k: string) => all(X(themeP), k)[0]?.getElementsByTagNameNS("*", "latin")[0]?.getAttribute("typeface") ?? "", major = fontOf("majorFont"), minor = fontOf("minorFont");
    const color = (e: Element | null): string => {
      const c = e?.firstElementChild ?? null;
      if (!c) return "";
      let h = c.localName === "srgbClr" ? c.getAttribute("val")! : c.localName === "sysClr" ? (c.getAttribute("lastClr") ?? "000000") : c.localName === "prstClr" ? ({ black: "000000", white: "ffffff", red: "ff0000", blue: "0000ff", green: "008000", yellow: "ffff00", gray: "808080" }[c.getAttribute("val") ?? ""] ?? "000000") : theme[map?.getAttribute(c.getAttribute("val") ?? "") ?? c.getAttribute("val") ?? ""] ?? "000000";
      let v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), a = 1;
      for (const m of kids(c)) {
        const p = +(m.getAttribute("val") ?? 0) / 100000;
        if (m.localName === "lumMod") v = v.map((x) => x * p);
        if (m.localName === "lumOff") v = v.map((x) => x + 255 * p);
        if (m.localName === "shade") v = v.map((x) => sq(lin(x) * p));
        if (m.localName === "tint") v = v.map((x) => sq(1 - (1 - lin(x)) * p));
        if (m.localName === "alpha") a = p;
      }
      h = v.map((x) => Math.round(Math.min(255, x))).join(",");
      return a < 1 ? `rgba(${h},${a})` : `rgb(${h})`;
    };
    const fill = (pr0: Element | null, rl: typeof r): string => {
      for (const f of kids(pr0)) {
        if (f.localName === "noFill") return "none";
        if (f.localName === "solidFill") return color(f);
        if (f.localName === "gradFill") return color(all(f, "gs")[0] ?? null);
        if (f.localName === "blipFill") { const id = all(f, "blip")[0]?.getAttribute("r:embed") ?? "", p = rl[id]?.t, m = p && mime(p); return m && z[p] ? `url(data:${m};base64,${b64(z[p])})` : "none"; }
      }
      return "";
    };
    const ph = (sp: Element) => { const p = all(sp, "ph")[0]; return p ? { type: p.getAttribute("type") ?? "body", idx: p.getAttribute("idx") ?? "" } : null; };
    const find = (doc: Document, p: { type: string; idx: string }) => { const l = all(doc, "sp").map((s) => [s, ph(s)] as const).filter((q) => q[1]); const norm = (t: string) => (t === "ctrTitle" ? "title" : t === "subTitle" || t === "obj" ? "body" : t); return (l.find((q) => p.idx && q[1]!.idx === p.idx && doc !== X(masP)) ?? l.find((q) => q[1]!.type === p.type) ?? l.find((q) => norm(q[1]!.type) === norm(p.type)))?.[0] ?? null; };

    const text = (sp: Element, chain: Element[], kind: string, own = ""): string => {
      const tx = at(sp, "txBody");
      if (!tx) return "";
      const styles = X(masP).documentElement ? all(X(masP), kind === "title" ? "titleStyle" : kind === "body" ? "bodyStyle" : "otherStyle")[0] : null;
      const lists = [tx, ...chain.map((c) => at(c, "txBody"))].map((t) => at(t, "lstStyle")).concat(styles ?? null);
      const fit = +(at(tx, "bodyPr/normAutofit")?.getAttribute("fontScale") ?? 100000) / 100000;
      let auto = 0;
      return kids(tx, "p").map((p) => {
        const pp = at(p, "pPr"), lvl = +(pp?.getAttribute("lvl") ?? 0), pps = [pp, ...lists.map((l) => at(l, `lvl${lvl + 1}pPr`))].filter(Boolean) as Element[];
        const A = (n: string) => pps.map((e) => e.getAttribute(n)).find((v) => v !== null && v !== undefined) ?? null;
        const rp = (e: Element | null, n: string) => [e, ...pps.map((q) => at(q, "defRPr"))].map((q) => q?.getAttribute(n)).find((v) => v !== null && v !== undefined) ?? null;
        const ps = (rr: Element | null) => (+(rp(rr, "sz") ?? 1800) / 100) * (96 / 72) * fit;
        const runs = kids(p).map((q) => {
          if (q.localName === "br") return "<br>";
          if (q.localName !== "r" && q.localName !== "fld") return "";
          const rr = at(q, "rPr"), c = color(at(rr, "solidFill")) || own || pps.map((e) => color(at(at(e, "defRPr"), "solidFill"))).find(Boolean), face = [rr, ...pps.map((e) => at(e, "defRPr"))].map((e) => at(e, "latin")?.getAttribute("typeface")).find(Boolean) ?? (kind === "title" ? "+mj-lt" : "+mn-lt"), f = face === "+mj-lt" ? major : face === "+mn-lt" ? minor : face, u = rp(rr, "u"), base = +(rr?.getAttribute("baseline") ?? 0);
          const link = r[at(rr, "hlinkClick")?.getAttribute("r:id") ?? ""]?.raw;
          const st = `font-size:${ps(rr) * (base ? 0.66 : 1)}px;${c ? `color:${c};` : ""}${rp(rr, "b") === "1" ? "font-weight:700;" : ""}${rp(rr, "i") === "1" ? "font-style:italic;" : ""}${u && u !== "none" ? "text-decoration:underline;" : ""}${rp(rr, "cap") === "all" ? "text-transform:uppercase;" : ""}${base ? `vertical-align:${base > 0 ? "super" : "sub"};` : ""}font-family:${/times|georgia|cambria|garamond|serif/i.test(f) ? "'Times New Roman','Liberation Serif',serif" : /courier|consolas|mono/i.test(f) ? "'Courier New','Liberation Mono',monospace" : "Arial,'Liberation Sans','Noto Sans',sans-serif"}`;
          const t = `<span style="${st}">${esc(at(q, "t")?.textContent ?? "")}</span>`;
          return link && /^(https?:|mailto:)/.test(link) ? `<a href="${esc(link)}" style="color:inherit">${t}</a>` : t;
        }).join("");
        const none = pps.map((e) => (at(e, "buNone") ? "none" : at(e, "buChar") ? at(e, "buChar")!.getAttribute("char") : at(e, "buAutoNum") ? "#" : null)).find((v) => v !== null), bul = runs && none && none !== "none" ? (none === "#" ? `${++auto}.` : /[\uf000-\uf0ff]/.test(none!) ? "•" : none!) : "";
        if (none !== "#") auto = 0;
        const sz = ps(at(kids(p, "r")[0], "rPr") ?? at(p, "endParaRPr")), ln = pps.map((e) => at(e, "lnSpc/spcPct")?.getAttribute("val")).find(Boolean), bef = pps.map((e) => at(e, "spcBef/spcPts")?.getAttribute("val") ?? (at(e, "spcBef/spcPct") ? String(+at(e, "spcBef/spcPct")!.getAttribute("val")! * (sz / 96) * 0.072) : null)).find(Boolean);
        const algn = { ctr: "center", r: "right", just: "justify" }[A("algn") ?? ""] ?? "left", mar = +(A("marL") ?? 0) / EMU, ind = +(A("indent") ?? 0) / EMU, c0 = [at(kids(p, "r")[0], "rPr"), ...pps.map((e) => at(e, "defRPr"))].map((e) => color(at(e, "solidFill"))).find(Boolean) ?? "#000";
        return `<div style="text-align:${algn};padding-left:${mar}px;text-indent:${bul ? 0 : ind}px;line-height:${(ln ? +ln / 100000 : 1) * 1.17};margin-top:${bef ? (+bef / 100) * 1.33 : 0}px;font-size:${sz}px;min-height:${sz * 1.17}px;position:relative">${bul ? `<span style="position:absolute;left:${mar + ind}px;color:${c0};font-size:${sz}px">${esc(bul)}</span>` : ""}${runs}</div>`;
      }).join("");
    };

    const box = (xf: Element | null, g: G) => { const o = at(xf, "off"), e = at(xf, "ext"); return o && e ? { x: +o.getAttribute("x")! / EMU * g.sx + g.dx, y: +o.getAttribute("y")! / EMU * g.sy + g.dy, w: +e.getAttribute("cx")! / EMU * g.sx, h: +e.getAttribute("cy")! / EMU * g.sy, rot: +(xf!.getAttribute("rot") ?? 0) / 60000 } : null; };
    const draw = (tree: Element | null, rl: typeof r, g: G, master: boolean): string => kids(tree).map((e): string => {
      if (e.localName === "grpSp") {
        const xf = at(e, "grpSpPr/xfrm"), b = box(xf, g), co = at(xf, "chOff"), ce = at(xf, "chExt");
        if (!b || !co || !ce) return draw(e, rl, g, master);
        const sx = b.w / (+ce.getAttribute("cx")! / EMU || 1), sy = b.h / (+ce.getAttribute("cy")! / EMU || 1);
        return draw(e, rl, { sx, sy, dx: b.x - (+co.getAttribute("x")! / EMU) * sx, dy: b.y - (+co.getAttribute("y")! / EMU) * sy }, master);
      }
      const p = ph(e);
      if (p && master) return ""; // placeholders on masters only give positions
      const chain = p ? ([find(X(layP), p), find(X(masP), p)].filter(Boolean) as Element[]) : [];
      const sp = at(e, "spPr"), b = box(at(sp, "xfrm") ?? (e.localName === "graphicFrame" ? at(e, "xfrm") : null), g) ?? chain.map((c) => box(at(c, "spPr/xfrm"), g)).find(Boolean);
      if (!b) return "";
      const pos = `position:absolute;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;`;
      if (e.localName === "pic") {
        const id = all(e, "blip")[0]?.getAttribute("r:embed") ?? "", t = rl[id]?.t, m = t && mime(t);
        if (!m || !z[t]) return "";
        const c = all(e, "srcRect")[0], q = (n: string) => +(c?.getAttribute(n) ?? 0) / 100000, sw = 1 - q("l") - q("r") || 1, sh = 1 - q("t") - q("b") || 1;
        return `<div style="${pos}overflow:hidden" class="clip"><img src="data:${m};base64,${b64(z[t])}" data-crop="${q("l")},${q("t")},${sw},${sh}" style="width:${b.w}px;height:${b.h}px;display:block"></div>`;
      }
      if (e.localName === "graphicFrame") {
        const tb = all(e, "tbl")[0];
        if (!tb) return `<div style="${pos}display:flex;align-items:center;justify-content:center;border:1px solid #c4ccc6;color:#66736b;font:15px Arial">${all(e, "chart").length ? "Chart (open in PowerPoint to see it)" : ""}</div>`;
        const cw = all(tb, "gridCol").map((c) => +c.getAttribute("w")! / EMU * g.sx), hd = at(tb, "tblPr")?.getAttribute("firstRow") === "1", band = at(tb, "tblPr")?.getAttribute("bandRow") === "1", acc = `rgb(${[0, 2, 4].map((i) => parseInt((theme.accent1 ?? "4472C4").slice(i, i + 2), 16)).join(",")})`, soft = acc.replace("rgb", "rgba").replace(")", ",.2)");
        return `<table style="${pos}height:auto;border-collapse:collapse;table-layout:fixed"><colgroup>${cw.map((w) => `<col style="width:${w}px">`).join("")}</colgroup>${kids(tb, "tr").map((tr, i) => `<tr style="height:${+tr.getAttribute("h")! / EMU * g.sy}px">${kids(tr, "tc").filter((c) => !c.getAttribute("hMerge") && !c.getAttribute("vMerge")).map((c) => { const f = fill(at(c, "tcPr"), rl) || (hd && !i ? acc : band && i % 2 ? soft : ""); return `<td colspan="${c.getAttribute("gridSpan") ?? 1}" rowspan="${c.getAttribute("rowSpan") ?? 1}" style="border:1px solid #fff;outline:0;padding:5px 9px;vertical-align:${{ ctr: "middle", b: "bottom" }[at(c, "tcPr")?.getAttribute("anchor") ?? ""] ?? "top"};${f && f !== "none" ? `background-color:${f};` : ""}${hd && !i ? "color:#fff;font-weight:700" : ""}">${text(c, [], "other", hd && !i ? "#ffffff" : "")}</td>`; }).join("")}</tr>`).join("")}</table>`;
      }
      if (e.localName !== "sp" && e.localName !== "cxnSp") return "";
      const geo = at(sp, "prstGeom")?.getAttribute("prst") ?? (at(sp, "custGeom") ? "custom" : "rect"), ref = at(e, "style"), ln = at(sp, "ln");
      let bg = fill(sp, rl) || chain.map((c) => fill(at(c, "spPr"), layR)).find(Boolean) || (at(ref, "fillRef") && at(ref, "fillRef")!.getAttribute("idx") !== "0" ? color(at(ref, "fillRef")) : "");
      if (bg === "none") bg = "";
      let lc = fill(ln, rl) || (at(ref, "lnRef") && at(ref, "lnRef")!.getAttribute("idx") !== "0" ? color(at(ref, "lnRef")) : "");
      if (lc === "none") lc = "";
      const lw = +(ln?.getAttribute("w") ?? 9525) / EMU, dash = at(ln, "prstDash")?.getAttribute("val"), pts: Record<string, string> = { triangle: "50,0 100,100 0,100", rtTriangle: "0,0 100,100 0,100", diamond: "50,0 100,50 50,100 0,50", parallelogram: "25,0 100,0 75,100 0,100", hexagon: "25,0 75,0 100,50 75,100 25,100 0,50", pentagon: "50,0 100,38 81,100 19,100 0,38", chevron: "0,0 75,0 100,50 75,100 0,100 25,50", homePlate: "0,0 75,0 100,50 75,100 0,100", rightArrow: "0,25 65,25 65,0 100,50 65,100 65,75 0,75", leftArrow: "100,25 35,25 35,0 0,50 35,100 35,75 100,75", upArrow: "25,100 25,35 0,35 50,0 100,35 75,35 75,100", downArrow: "25,0 25,65 0,65 50,100 100,65 75,65 75,0", star5: "50,0 61,35 98,35 68,57 79,91 50,70 21,91 32,57 2,35 39,35" };
      let shape = "";
      if (/line|Connector/i.test(geo) || e.localName === "cxnSp") {
        const xf = at(sp, "xfrm"), up = (xf?.getAttribute("flipV") === "1") !== (xf?.getAttribute("flipH") === "1"), W0 = Math.max(b.w, lw), H0 = Math.max(b.h, lw);
        if (lc) shape = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W0} ${H0}" style="position:absolute;left:${b.x}px;top:${b.y}px;width:${W0}px;height:${H0}px"><line x1="${b.w < lw ? lw / 2 : 0}" x2="${b.w < lw ? lw / 2 : W0}" y1="${b.h < lw ? lw / 2 : up ? H0 : 0}" y2="${b.h < lw ? lw / 2 : up ? 0 : H0}" stroke="${lc}" stroke-width="${lw}" ${dash && dash !== "solid" ? `stroke-dasharray="${lw * 4} ${lw * 3}"` : ""}/></svg>`;
      } else if ((bg && !bg.startsWith("url")) || lc) {
        const rad = geo === "ellipse" ? "50%" : /round/i.test(geo) ? `${(Math.min(b.w, b.h) * +(all(sp!, "gd")[0]?.getAttribute("fmla")?.split(" ")[1] ?? 16667)) / 100000}px` : "0";
        shape = pts[geo] || b.rot || geo === "ellipse"
          ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${b.w} ${b.h}" style="${pos}${b.rot ? `transform:rotate(${b.rot}deg);` : ""}">${pts[geo] ? `<polygon points="${pts[geo].split(" ").map((q) => q.split(",").map((v, i) => (+v / 100) * (i ? b.h : b.w)).join(",")).join(" ")}"` : geo === "ellipse" ? `<ellipse cx="${b.w / 2}" cy="${b.h / 2}" rx="${b.w / 2 - (lc ? lw / 2 : 0)}" ry="${b.h / 2 - (lc ? lw / 2 : 0)}"` : `<rect width="${b.w}" height="${b.h}" rx="${parseFloat(rad) || 0}"`} fill="${bg || "none"}" stroke="${lc || "none"}" stroke-width="${lw}"/></svg>`
          : `<div style="${pos}${bg ? `background-color:${bg};` : ""}${lc ? `border:${Math.max(1, lw)}px solid ${lc};` : ""}border-radius:${rad}"></div>`;
      } else if (bg.startsWith("url")) shape = `<img src="${bg.slice(4, -1)}" style="${pos}">`;
      const bodies = [e, ...chain].map((c) => at(c, "txBody/bodyPr")).filter(Boolean) as Element[], BA = (n: string) => bodies.map((q) => q.getAttribute(n)).find((v) => v !== null) ?? null, ins = (n: string, d: number) => +(BA(n) ?? d) / EMU;
      const kind = p ? (/title/i.test(p.type) ? "title" : ["dt", "ftr", "sldNum"].includes(p.type) ? "other" : "body") : "other", fc = color(at(ref, "fontRef")), t = text(e, chain, kind, fc);
      return shape + (t ? `<div style="${pos}padding:${ins("tIns", 45720)}px ${ins("rIns", 91440)}px ${ins("bIns", 45720)}px ${ins("lIns", 91440)}px;display:flex;flex-direction:column;justify-content:${{ ctr: "center", b: "flex-end" }[BA("anchor") ?? ""] ?? "flex-start"};${fc ? `color:${fc};` : ""}${BA("wrap") === "none" ? "white-space:nowrap;" : ""}">${t}</div>` : "");
    }).join("");
    const bgOf = (p: string, rl: typeof r) => { const b = all(X(p), "bg")[0]; return b ? fill(at(b, "bgPr"), rl) || color(at(b, "bgRef")) : ""; };
    const bg = bgOf(path, r) || bgOf(layP, layR) || bgOf(masP, masR) || "#fff", I: G = { sx: 1, sy: 1, dx: 0, dy: 0 }, tree = (p: string) => at(X(p).documentElement, "cSld/spTree"), hide = X(path).documentElement.getAttribute("showMasterSp") === "0", hideL = layP && X(layP).documentElement.getAttribute("showMasterSp") === "0";
    const tx1 = theme[map?.getAttribute("tx1") ?? "dk1"] ?? "000000";
    pages.push(`<div class="slide" style="position:relative;width:${W}px;height:${H}px;overflow:hidden;color:#${tx1};${bg.startsWith("url") || bg === "none" ? "" : `background-color:${bg}`}">${bg.startsWith("url") ? `<img src="${bg.slice(4, -1)}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px">` : ""}${hide || hideL ? "" : draw(tree(masP), masR, I, true)}${hide ? "" : draw(tree(layP), layR, I, true)}${draw(tree(path), r, I, false)}</div>`);
  }
  const { doc, close } = await hiddenPage(`<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;font-family:Arial,"Liberation Sans",sans-serif}</style></head><body>${pages.join("")}</body></html>`, Math.ceil(W));
  try {
    for (const im of doc.querySelectorAll<HTMLImageElement>("img[data-crop]")) {
      const [l, t, w, h] = im.dataset.crop!.split(",").map(Number);
      if (l || t || w < 1 || h < 1) { const c = document.createElement("canvas"); c.width = im.naturalWidth * w; c.height = im.naturalHeight * h; c.getContext("2d")!.drawImage(im, -im.naturalWidth * l, -im.naturalHeight * t); im.src = c.toDataURL("image/png"); await im.decode(); }
    }
    const out = await newPdf(), list = [...doc.querySelectorAll<HTMLElement>(".slide")];
    for (const [i, s] of list.entries()) { ctx.progress(0.2 + (0.75 * i) / list.length, `Slide ${i + 1} of ${list.length}`); await addPages(out, s, { w: W, h: H, top: 0, bottom: 0 }, { single: true }); }
    return pdfBlob(out.doc);
  } finally {
    close();
  }
}

/* ---------- Excel ---------- */
export async function xlsxToPdf(blob: Blob, o: { size: string; land: string; head: boolean; grid: boolean }): Promise<Blob> {
  const sheets = (await readXlsx(blob)).filter((s) => s.rows.length);
  if (!sheets.length) throw new Error("This workbook has no filled cells.");
  const num = (v: string) => /^[-(]?[₹$€£]?\s?-?[\d,]*\.?\d+%?\)?$/.test(v.trim());
  const need = Math.max(...sheets.map((s) => s.rows[0].reduce((a, _, i) => a + Math.min(34, Math.max(4, ...s.rows.slice(0, 300).map((r) => (r[i] ?? "").length))) * 7 + 14, 0)));
  const land = o.land === "auto" ? need > 700 : o.land === "yes", wide = (o.size === "letter" ? 816 : 794) * (land ? (o.size === "letter" ? 1056 / 816 : 1.414) : 1) - 72, fs = Math.max(6, Math.min(12.5, (12 * wide) / need));
  const html = sheets.map((s, k) => `<div${k ? ' class="pagebreak"' : ""}>${sheets.length > 1 ? `<h3>${esc(s.name)}</h3>` : ""}<table>${o.head ? `<thead><tr>${s.rows[0].map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>` : ""}<tbody>${s.rows.slice(o.head ? 1 : 0).map((r) => `<tr>${r.map((c) => `<td${num(c) ? ' class="n"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`).join("");
  return htmlToPdf(html, { size: o.size, land, margin: 36, numbers: true, css: `table{font-size:${fs}px;line-height:1.35;margin:0}td,th{padding:${fs * 0.32}px ${fs * 0.5}px;overflow-wrap:anywhere;${o.grid ? "" : "border-color:transparent;border-bottom-color:#e3e9e3"}}td.n{text-align:right;white-space:nowrap}h3{margin-top:0}` });
}
