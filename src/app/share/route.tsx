// The picture that shows when a link is shared: /share?p=merge-pdf
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BY, CAT, inCat, TOTAL } from "@/guides/data";
import { PATHS } from "@/lib/glyph-paths";
import { GLYPHS } from "@/lib/glyphs";
import { ABOUT } from "@/lib/site";

const font = (f: string) => readFile(join(process.cwd(), "node_modules/@fontsource", f));
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams.get("p") ?? "", t = BY.get(p), c = CAT.get(t?.category ?? p.replace(/-tools$/, ""));
  const title = t?.name ?? (c ? `${c.name} tools` : "Every tool you need. Zero uploads."), blurb = t?.blurb ?? (c ? `${c.blurb}. ${inCat(c.id).length} free tools.` : `${TOTAL} free tools that run in your browser.`);
  const hue = c?.hue ?? "#8a4f1d", art = PATHS[GLYPHS[p]] ?? PATHS[c?.glyph ?? "sparkle"] ?? PATHS.sparkle;
  const pic = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="${art[0]}" fill="#fff" opacity=".35"/><path d="${art[1]}" fill="#fff"/></svg>`;
  const [head, body] = await Promise.all([font("fraunces/files/fraunces-latin-700-normal.woff"), font("inter/files/inter-latin-500-normal.woff")]);
  if (p === "about") {
    const photo = ABOUT.sharePhoto && (await readFile(join(process.cwd(), "public", ABOUT.sharePhoto)).catch(() => null));
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 64, padding: 72, background: "#f5ecdb", color: "#2b2018", fontFamily: "Inter" }}>
          <div style={{ display: "flex", padding: 18, paddingBottom: 26, borderRadius: 22, background: "#fffdf6", border: "2px solid #d9c7a8", transform: "rotate(-3deg)" }}>
            {photo ? <img width={360} height={360} style={{ borderRadius: 14 }} src={`data:image/jpeg;base64,${photo.toString("base64")}`} alt="" /> : <div style={{ width: 360, height: 360, borderRadius: 14, background: "#8a4f1d", color: "#fff", fontFamily: "Fraunces", fontSize: 150, display: "flex", alignItems: "center", justifyContent: "center" }}>{ABOUT.initials}</div>}
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ fontFamily: "Fraunces", fontSize: ABOUT.name.length > 14 ? 60 : 72, lineHeight: 1.05, display: "flex" }}>{ABOUT.name}</div>
            <div style={{ fontSize: 34, lineHeight: 1.4, color: "#5e4d3d", display: "flex" }}>{ABOUT.study}</div>
            <div style={{ fontSize: 30, display: "flex", borderTop: "3px solid #d9c7a8", paddingTop: 26 }}>The person behind Kitnuvo</div>
          </div>
        </div>
      ),
      { width: 1200, height: 630, fonts: [{ name: "Fraunces", data: head, weight: 700 }, { name: "Inter", data: body, weight: 500 }], headers: { "Cache-Control": "public, max-age=86400" } },
    );
  }
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#f5ecdb", color: "#2b2018", fontFamily: "Inter" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
          <div style={{ width: 168, height: 168, borderRadius: 36, background: hue, display: "flex", alignItems: "center", justifyContent: "center" }}><img width={104} height={104} src={`data:image/svg+xml;base64,${Buffer.from(pic).toString("base64")}`} alt="" /></div>
          <div style={{ flex: 1, fontFamily: "Fraunces", fontSize: title.length > 28 ? 68 : 84, lineHeight: 1.05, display: "flex" }}>{title}</div>
        </div>
        <div style={{ fontSize: 36, lineHeight: 1.4, color: "#5e4d3d", display: "flex" }}>{blurb}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: 30, borderTop: "3px solid #d9c7a8", paddingTop: 28 }}>
          <div style={{ fontFamily: "Fraunces", fontSize: 44 }}>Kitnuvo</div>
          <div>Free · no sign-up · files stay on your device</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: [{ name: "Fraunces", data: head, weight: 700 }, { name: "Inter", data: body, weight: 500 }], headers: { "Cache-Control": "public, max-age=604800, immutable" } },
  );
}
