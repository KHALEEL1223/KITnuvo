// Reads QR codes and barcodes on the device (ZXing, WebAssembly).
export type Code = { text: string; format: string; box?: [number, number][] };
let ready: Promise<typeof import("zxing-wasm/reader")> | null = null;
export function scanner() {
  return (ready ??= import("zxing-wasm/reader").then(async (m) => {
    await m.prepareZXingModule({ overrides: { locateFile: (p: string, pre: string) => (p.endsWith(".wasm") ? "/vendor/zxing/zxing_reader.wasm" : pre + p) }, fireImmediately: true });
    return m;
  }).catch((e) => { ready = null; throw e; }));
}
export async function readCodes(src: Blob | ImageData, fast = false): Promise<Code[]> {
  const m = await scanner();
  const r = await m.readBarcodes(src, { tryHarder: !fast, tryRotate: true, tryInvert: !fast, tryDownscale: true, maxNumberOfSymbols: fast ? 4 : 40 });
  return r.filter((x) => x.isValid && x.text).map((x) => ({ text: x.text, format: String(x.format).replace("QRCode", "QR code").replace(/^EAN(\d)/, "EAN-$1").replace(/^UPC(\w)/, "UPC-$1").replace(/^Code(\d)/, "Code $1"), box: [x.position.topLeft, x.position.topRight, x.position.bottomRight, x.position.bottomLeft].map((p) => [p.x, p.y]) }));
}
export type Meaning = { kind: string; rows: [string, string][]; link?: string; linkLabel?: string; warn?: string };
/** What the code is for, in plain words. */
export function explain(t: string): Meaning {
  const un = (s = "") => s.replace(/\\([\\;,:"])/g, "$1");
  if (/^WIFI:/i.test(t)) {
    const g = (k: string) => un(new RegExp(`(?:^|;|:)${k}:((?:\\\\.|[^;])*);`, "i").exec(t.slice(4))?.[1]);
    return { kind: "Wi-Fi network", rows: [["Name", g("S")], ["Password", g("P") || "None"], ["Security", g("T") || "None"]] };
  }
  if (/^BEGIN:VCARD/i.test(t)) return { kind: "Contact", rows: t.split(/\r?\n/).map((l) => /^(FN|TEL|EMAIL|ORG|TITLE|URL|ADR)[^:]*:(.*)$/i.exec(l)).filter((m): m is RegExpExecArray => !!m).map((m) => [{ FN: "Name", TEL: "Phone", EMAIL: "Email", ORG: "Company", TITLE: "Role", URL: "Website", ADR: "Address" }[m[1].toUpperCase()]!, un(m[2]).replace(/;+/g, " ").trim()]) };
  if (/^upi:/i.test(t)) { const q = new URLSearchParams(t.split("?")[1]); return { kind: "UPI payment", rows: [["Pay to", q.get("pn") ?? "Not named"], ["UPI ID", q.get("pa") ?? ""], ...((q.get("am") ? [["Amount", `₹${q.get("am")}`]] : []) as [string, string][]), ...((q.get("tn") ? [["Note", q.get("tn")!]] : []) as [string, string][])], link: t, linkLabel: "Open in a UPI app", warn: "Scanning only sends money. You never scan a code or type your PIN to receive it." }; }
  if (/^tel:/i.test(t)) return { kind: "Phone number", rows: [["Number", t.slice(4)]], link: t, linkLabel: "Call" };
  if (/^mailto:/i.test(t)) return { kind: "Email", rows: [["To", decodeURIComponent(t.slice(7).split("?")[0])]], link: t, linkLabel: "Write email" };
  if (/^smsto?:/i.test(t)) return { kind: "Text message", rows: [["To", t.split(":")[1]], ["Message", t.split(":").slice(2).join(":")]] };
  if (/^geo:/i.test(t)) return { kind: "Place", rows: [["Location", t.slice(4).split("?")[0]]] };
  if (/^https?:\/\//i.test(t)) try {
    const u = new URL(t), w = [u.protocol === "http:" && "The link isn't encrypted.", /^\d+(\.\d+){3}$/.test(u.hostname) && "It goes to a bare number instead of a name.", u.hostname.includes("xn--") && "The site name uses look-alike letters.", u.username && "It hides its real address behind an @ sign.", /^(bit\.ly|tinyurl\.com|t\.co|goo\.gl|cutt\.ly|rb\.gy|is\.gd|shorturl\.at|tiny\.cc)$/.test(u.hostname) && "It's a short link, so you can't see where it ends up.", /\.(apk|exe|msi|bat|scr|zip)$/i.test(u.pathname) && "It downloads a file."].filter(Boolean);
    return { kind: "Web link", rows: [["Site", u.hostname], ["Page", u.pathname + u.search]], link: t, linkLabel: "Open link", warn: w.join(" ") || undefined };
  } catch {}
  return { kind: /^\d{8,14}$/.test(t) ? "Product number" : "Text", rows: [] };
}
