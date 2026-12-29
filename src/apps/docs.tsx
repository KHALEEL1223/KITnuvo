"use client";

import { ChevronDown, ChevronUp, Download, ImagePlus, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips, FileButton, saveBlob, Swatches } from "@/components/editor";
import { Button, Input, Label, Select, Toggle, cx } from "@/components/ui";
import { loadBitmap, makeCanvas } from "@/lib/helpers";
import { esc } from "@/lib/highlight";
import { htmlToPdf } from "@/lib/htmlpdf";
import { printHtml } from "@/lib/markdown";
import { numberWords } from "@/tools/gen/text";
import { usePersist } from "./kit";

type Row = { d: string; n?: string; q: string; r: string; t: string };
type Doc = {
  title: string; no: string; date: string; due: string; ref: string;
  from: string; fromInfo: string; to: string; toInfo: string; ship: string;
  rows: Row[]; tax: "none" | "gst" | "igst" | "vat"; disc: string; discPct: boolean; extra: string; paid: string;
  notes: string; terms: string; bank: string; upi: string; sign: string; signImg: string; logo: string;
  cur: string; look: "modern" | "classic" | "bold"; color: string; words: boolean; round: boolean;
};
type Kind = { title: string; pre: string; to: string; due?: string; ref?: string; ship?: boolean; prices?: boolean; cols: [string, string, string]; rows: Row[]; notes: string; terms?: string; paid?: boolean; bank?: boolean; tax?: Doc["tax"]; simple?: boolean; file: string; totalLabel?: string; fromLabel?: string; signs?: string[] };
const R = (d: string, q: string, r: string, t = "18", n = ""): Row => ({ d, q, r, t, n });
const STD: [string, string, string] = ["Description", "Qty", "Rate"];
export const KINDS: Record<string, Kind> = {
  invoice: { title: "Tax Invoice", pre: "INV", to: "Bill to", due: "Due date", ref: "PO number", cols: STD, rows: [R("Website design", "1", "15000", "18", "Five pages, mobile friendly"), R("Logo pack", "2", "2500"), R("Hosting, one year", "1", "3999")], notes: "Thank you for your business.", terms: "Please pay within 15 days of the invoice date.", paid: true, bank: true, file: "invoice", totalLabel: "Total due" },
  proforma: { title: "Proforma Invoice", pre: "PI", to: "Prepared for", due: "Valid until", ref: "Enquiry", ship: true, cols: STD, rows: [R("Cotton shirts, medium", "100", "420", "5"), R("Printing, one colour", "100", "35", "12")], notes: "This is not a tax invoice. It shows the expected cost before the goods are sent.", terms: "50% advance to confirm the order.", bank: true, file: "proforma-invoice", totalLabel: "Estimated total" },
  quotation: { title: "Quotation", pre: "QT", to: "Quote for", due: "Valid until", ref: "Subject", cols: STD, rows: [R("Interior painting, 2 coats", "1200", "18", "18", "Per square foot, paint included"), R("Wall putty", "1200", "9")], notes: "We look forward to working with you.", terms: "Prices hold for 30 days. Work starts within a week of approval.", file: "quotation", totalLabel: "Quoted total" },
  receipt: { title: "Receipt", pre: "RCP", to: "Received from", ref: "Paid by", cols: STD, rows: [R("Monthly rent, December", "1", "12000", "0")], notes: "Received with thanks.", paid: false, tax: "none", file: "receipt", totalLabel: "Amount received", signs: ["Received by"] },
  bill: { title: "Bill", pre: "", to: "Customer", cols: ["Item", "Qty", "Price"], rows: [R("Notebook, 200 pages", "3", "65", "0"), R("Blue pen", "10", "12", "0"), R("File folder", "2", "45", "0")], notes: "Goods once sold can be exchanged within 7 days.", tax: "none", simple: true, file: "bill" },
  expense: { title: "Expense Report", pre: "EXP", to: "Submitted to", ref: "Purpose", cols: ["Expense", "Days or qty", "Cost"], rows: [R("Train, Madurai to Chennai", "2", "745", "0", "12 Dec, return"), R("Hotel", "2", "1800", "0", "12 to 14 Dec"), R("Food", "3", "450", "0")], notes: "All bills are attached.", paid: true, tax: "none", file: "expense-report", totalLabel: "To be paid back", fromLabel: "Employee", signs: ["Employee", "Approved by"] },
  packing: { title: "Packing Slip", pre: "PS", to: "Ship to", ref: "Order number", prices: false, cols: ["Item", "Ordered", "Packed"], rows: [R("Ceramic mug, white", "24", "24", "0", "SKU MUG-01"), R("Gift box, small", "24", "20", "0", "4 to follow")], notes: "Please check the contents and tell us about any damage within 48 hours.", tax: "none", file: "packing-slip", signs: ["Packed by", "Received by"] },
  po: { title: "Purchase Order", pre: "PO", to: "Supplier", due: "Deliver by", ref: "Quote number", ship: true, cols: STD, rows: [R("A4 paper, 75 gsm, ream", "40", "285", "12"), R("Printer toner", "4", "2150")], notes: "Write the purchase order number on your invoice.", terms: "Payment 30 days after delivery.", file: "purchase-order", totalLabel: "Order total", fromLabel: "Buyer", signs: ["Authorised by"] },
  credit: { title: "Credit Note", pre: "CN", to: "Credit to", ref: "Original invoice", cols: ["Reason or item", "Qty", "Rate"], rows: [R("Returned: Logo pack", "1", "2500")], notes: "This amount will be adjusted in your next invoice.", file: "credit-note", totalLabel: "Total credit" },
  timesheet: { title: "Timesheet Invoice", pre: "TS", to: "Client", due: "Due date", ref: "Project", cols: ["Work done", "Hours", "Rate per hour"], rows: [R("Design review", "3.5", "800", "18", "Mon 15 Dec"), R("Front-end build", "12", "800", "18", "Tue 16 to Thu 18 Dec"), R("Testing and fixes", "4.25", "800", "18", "Fri 19 Dec")], notes: "Hours are rounded to the nearest quarter.", terms: "Please pay within 7 days.", bank: true, file: "timesheet-invoice", totalLabel: "Total due" },
};
const CUR = ["₹", "$", "€", "£", "AED ", "S$", "A$", "¥"];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = (s: string) => { const d = new Date(s + "T00:00"); return Number.isNaN(+d) ? s : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
const n = (s: string) => Number(String(s).replace(/[^\d.-]/g, "")) || 0;

const blank = (k: Kind): Doc => ({
  title: k.title, no: k.pre ? `${k.pre}-001` : "1", date: "", due: "", ref: "", from: "Your business name", fromInfo: "12 Lake Road, Chennai 600001\nhello@example.com", to: "Customer name", toInfo: "45 Hill Street, Madurai", ship: "",
  rows: k.rows, tax: k.tax ?? "gst", disc: "", discPct: true, extra: "", paid: "", notes: k.notes, terms: k.terms ?? "", bank: "", upi: "", sign: "", signImg: "", logo: "", cur: "₹", look: "modern", color: "#2f7d4f", words: true, round: false,
});

export function sums(d: Doc) {
  const lines = d.rows.map((r) => n(r.q) * n(r.r)), sub = lines.reduce((a, b) => a + b, 0), disc = Math.min(sub, d.discPct ? (sub * n(d.disc)) / 100 : n(d.disc)), k = sub ? 1 - disc / sub : 1;
  const rates = new Map<number, number>();
  if (d.tax !== "none") d.rows.forEach((r, i) => rates.set(n(r.t), (rates.get(n(r.t)) ?? 0) + lines[i] * k));
  const taxes = [...rates].filter(([t]) => t).sort((a, b) => a[0] - b[0]).flatMap(([t, base]): [string, number][] => (d.tax === "gst" ? [[`CGST ${t / 2}%`, (base * t) / 200], [`SGST ${t / 2}%`, (base * t) / 200]] : [[`${d.tax === "igst" ? "IGST" : "Tax"} ${t}%`, (base * t) / 100]]));
  const cents = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100, raw = cents(sub) - cents(disc) + taxes.reduce((a, t) => a + cents(t[1]), 0) + n(d.extra), total = d.round ? Math.round(raw) : cents(raw);
  return { lines, sub, disc, taxes, off: total - raw, total, due: total - n(d.paid) };
}

function build(d: Doc, k: Kind, qr: string): string {
  const s = sums(d), c = d.color, prices = k.prices !== false, money = (x: number) => (x < 0 ? "-" : "") + d.cur + Math.abs(x).toLocaleString(d.cur === "₹" ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), nl = (t: string) => esc(t).replace(/\n/g, "<br>");
  const bold = d.look === "bold", classic = d.look === "classic", taxed = d.tax !== "none" && prices;
  const meta: [string, string][] = [[k.title.includes("nvoice") ? "Invoice no." : "Number", d.no], ["Date", day(d.date)], ...(k.due && d.due ? [[k.due, day(d.due)] as [string, string]] : []), ...(k.ref && d.ref ? [[k.ref, d.ref] as [string, string]] : [])];
  const head = `<table class="p"><tr><td style="width:56%">${d.logo ? `<img src="${d.logo}" style="max-height:62px;max-width:220px;margin-bottom:10px"><br>` : ""}<div style="font-size:19px;font-weight:700">${esc(d.from)}</div><div class="m">${nl(d.fromInfo)}</div></td><td style="text-align:right"><div style="font-size:${bold ? 30 : 26}px;font-weight:700;line-height:1.15;color:${bold ? "#fff" : c};${classic ? "text-transform:uppercase;font-size:21px;" : ""}">${esc(d.title)}</div><table class="p" style="width:auto;margin:10px 0 0 auto">${meta.map(([a, b]) => `<tr><td class="m" style="padding:1px 14px 1px 0;text-align:right">${esc(a)}</td><td style="padding:1px 0;text-align:right;font-weight:700">${esc(b)}</td></tr>`).join("")}</table></td></tr></table>`;
  const party = (l: string, name: string, info: string) => `<td style="padding-right:24px"><div class="l">${l}</div><div style="font-weight:700;font-size:15px">${esc(name)}</div><div class="m">${nl(info)}</div></td>`;
  const cols = k.simple ? 4 : 5 + (taxed ? 1 : 0);
  return `<style>.p,.p td{border:0;padding:0;margin:0}.p td{vertical-align:top}.m{color:#5a675f;font-size:13px;line-height:1.5}.mm{font-size:13px;line-height:1.5}.l{font-size:11px;font-weight:700;letter-spacing:0;color:${c};margin-bottom:3px}.i{margin:22px 0 0}.i th{background:${classic ? "#fff" : bold ? "#1d2521" : c};color:${classic ? "#1d2521" : "#fff"};border:${classic ? "1px solid #aab5ad" : "0"};font-size:12.5px;padding:9px 10px}.i td{border:${classic ? "1px solid #aab5ad" : "0"};border-bottom:1px solid ${classic ? "#aab5ad" : "#dfe6e0"};padding:9px 10px;font-size:13.5px}.r{text-align:right!important;white-space:nowrap}.t td{padding:4px 10px;font-size:13.5px}</style>
${bold ? `<div style="background:${c};color:#fff;padding:26px 28px;margin:-24px -28px 26px;border-radius:14px" class="hd">${head.replace(/class="m"/g, 'class="mm"')}</div>` : `${head}<div style="border-top:${classic ? "2px solid #1d2521" : `3px solid ${c}`};margin:20px 0"></div>`}
<table class="p"><tr>${party(k.to, d.to, d.toInfo)}${k.ship && d.ship ? party("Deliver to", "", d.ship) : ""}</tr></table>
<table class="i"><thead><tr>${k.simple ? "" : `<th style="width:34px">#</th>`}<th>${k.cols[0]}</th><th class="r">${k.cols[1]}</th><th class="r">${k.cols[2]}</th>${taxed ? `<th class="r">${d.tax === "vat" ? "Tax" : "GST"}</th>` : ""}${prices ? `<th class="r">Amount</th>` : ""}</tr></thead><tbody>${d.rows.filter((r) => r.d || n(r.r)).map((r, i) => `<tr>${k.simple ? "" : `<td style="color:#5a675f">${i + 1}</td>`}<td><b style="font-weight:600">${esc(r.d)}</b>${r.n ? `<div class="m">${esc(r.n)}</div>` : ""}</td><td class="r">${esc(r.q)}</td><td class="r">${prices ? money(n(r.r)) : esc(r.r)}</td>${taxed ? `<td class="r">${n(r.t)}%</td>` : ""}${prices ? `<td class="r">${money(s.lines[d.rows.indexOf(r)])}</td>` : ""}</tr>`).join("")}${d.rows.length ? "" : `<tr><td colspan="${cols}"></td></tr>`}</tbody></table>
<div style="break-inside:avoid"><table class="p" style="margin-top:14px"><tr><td style="padding-right:30px">${prices && d.words ? `<div class="l">Amount in words</div><div class="m" style="margin-bottom:12px">${esc(words(s.total, d.cur))}</div>` : ""}${d.bank && k.bank ? `<div class="l">Bank details</div><div class="m" style="margin-bottom:12px">${nl(d.bank)}</div>` : ""}${qr ? `<img src="${qr}" style="width:104px;height:104px"><div class="m">Scan to pay by UPI</div>` : ""}</td>${prices ? `<td style="width:300px"><table class="p t">${s.taxes.length || s.disc || n(d.extra) ? `<tr><td>Subtotal</td><td class="r">${money(s.sub)}</td></tr>` : ""}${s.disc ? `<tr><td>Discount${d.discPct ? ` ${n(d.disc)}%` : ""}</td><td class="r">-${money(s.disc)}</td></tr>` : ""}${s.taxes.map(([l, v]) => `<tr><td>${l}</td><td class="r">${money(v)}</td></tr>`).join("")}${n(d.extra) ? `<tr><td>Delivery</td><td class="r">${money(n(d.extra))}</td></tr>` : ""}${Math.abs(s.off) > 0.004 ? `<tr><td>Rounding</td><td class="r">${money(s.off)}</td></tr>` : ""}<tr><td style="background:${classic ? "#eef1ee" : c};color:${classic ? "#1d2521" : "#fff"};font-weight:700;font-size:15.5px;padding:9px 10px">${n(d.paid) ? "Total" : (k.totalLabel ?? "Total")}</td><td class="r" style="background:${classic ? "#eef1ee" : c};color:${classic ? "#1d2521" : "#fff"};font-weight:700;font-size:15.5px;padding:9px 10px">${money(s.total)}</td></tr>${n(d.paid) ? `<tr><td>${k.file === "expense-report" ? "Advance taken" : "Already paid"}</td><td class="r">-${money(n(d.paid))}</td></tr><tr><td style="font-weight:700">${k.totalLabel ?? "Balance due"}</td><td class="r" style="font-weight:700">${money(s.due)}</td></tr>` : ""}</table></td>` : ""}</tr></table></div>
<div style="break-inside:avoid;margin-top:26px">${d.notes ? `<div class="l">Notes</div><div class="m">${nl(d.notes)}</div>` : ""}${d.terms ? `<div class="l" style="margin-top:12px">Terms</div><div class="m">${nl(d.terms)}</div>` : ""}
${d.sign || d.signImg || k.signs ? `<table class="p" style="margin-top:34px"><tr>${(k.signs ?? [""]).length < 2 ? "<td></td>" : ""}${(k.signs ?? ["Authorised signature"]).map((l, i, a) => { const mine = i === a.length - 1; return `<td style="width:240px;vertical-align:bottom;${i ? "padding-left:40px" : "padding-right:40px"}">${mine && d.signImg ? `<img src="${d.signImg}" style="max-height:58px;max-width:200px">` : `<div style="height:44px"></div>`}<div style="border-top:1px solid #8b978f;padding-top:5px" class="m">${l}${mine && d.sign ? `<br><b>${esc(d.sign)}</b>` : ""}</div></td>`; }).join("")}</tr></table>` : ""}</div>`;
}
function words(x: number, cur: string) {
  const [big, small] = ({ "₹": ["rupees", "paise"], $: ["dollars", "cents"], "€": ["euros", "cents"], "£": ["pounds", "pence"], "AED ": ["dirhams", "fils"], "S$": ["Singapore dollars", "cents"], "A$": ["Australian dollars", "cents"], "¥": ["yen", "sen"] } as Record<string, string[]>)[cur] ?? ["", ""], a = Math.abs(x), w = Math.floor(a + 1e-9), p = Math.round((a - w) * 100);
  const intl = cur !== "₹", s = numberWords(w, intl);
  return `${s} ${big}${p ? ` and ${numberWords(p, intl).toLowerCase()} ${small}` : ""} only`;
}
const shrink = async (f: File, max: number) => { const b = await loadBitmap(f), k = Math.min(1, max / Math.max(b.width, b.height)), c = makeCanvas(b.width * k, b.height * k); c.ctx.drawImage(b, 0, 0, c.canvas.width, c.canvas.height); return c.canvas.toDataURL("image/png"); };

const Field = ({ l, children }: { l: string; children: React.ReactNode }) => <label className="block min-w-0"><Label>{l}</Label>{children}</label>;
const Area = ({ value, onChange, label, rows = 2 }: { value: string; onChange: (v: string) => void; label: string; rows?: number }) => <textarea aria-label={label} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className="w-full resize-y rounded-xl border border-line bg-[var(--glass-strong)] px-3 py-2 text-sm outline-none focus:border-brand-400" />;
const Card = ({ t, children, open = true }: { t: string; children: React.ReactNode; open?: boolean }) => (
  <details open={open} className="glass group rounded-2xl">
    <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">{t}<ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" /></summary>
    <div className="space-y-3 px-4 pb-4">{children}</div>
  </details>
);

function Maker({ kind }: { kind: string }) {
  const k = KINDS[kind];
  const [saved, setD] = usePersist<Doc>(`doc-${kind}`, blank(k));
  const d = useMemo(() => ({ ...blank(k), ...saved }), [saved, k]);
  const [qr, setQr] = useState("");
  const [busy, setBusy] = useState(false);
  const [wide, setWide] = useState(600);
  const [tall, setTall] = useState(1123);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const set = (p: Partial<Doc>) => setD({ ...d, ...p });
  const row = (i: number, p: Partial<Row>) => set({ rows: d.rows.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const prices = k.prices !== false, taxed = d.tax !== "none" && prices, s = sums(d);
  useEffect(() => {
    if (d.date) return;
    const t = new Date(), later = new Date(+t + 15 * 864e5);
    setD((x) => ({ ...x, date: iso(t), due: k.due ? iso(later) : "" }));
  }, [d.date, k.due, setD]);
  useEffect(() => {
    if (!d.upi.includes("@") || d.cur !== "₹" || !k.bank) return setQr("");
    const t = setTimeout(async () => setQr(await (await import("qrcode")).toDataURL(`upi://pay?pa=${encodeURIComponent(d.upi.trim())}&pn=${encodeURIComponent(d.from)}&am=${s.due.toFixed(2)}&cu=INR&tn=${encodeURIComponent(d.no)}`, { width: 420, margin: 1 })), 200);
    return () => clearTimeout(t);
  }, [d.upi, d.cur, d.from, d.no, s.due, k.bank]);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setWide(e.contentRect.width));
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  const html = useDeferredValue(useMemo(() => build(d, k, qr), [d, k, qr]));
  const [css, setCss] = useState("");
  useEffect(() => void import("@/lib/htmlpdf").then((m) => setCss(m.PDF_CSS)), []);
  const page = `<!doctype html><meta charset="utf-8"><style>${css}</style><div class="page" style="padding:60px">${html}</div>`;
  const z = Math.min(1, wide / 794);
  const name = `${k.file}-${d.no || "1"}`.replace(/[^\w-]+/g, "-").toLowerCase();
  const save = async () => {
    setBusy(true);
    try {
      saveBlob(await htmlToPdf(html, { title: `${d.title} ${d.no}`, numbers: true }), `${name}.pdf`);
      toast.success("PDF saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const next = () => { const m = /^(.*?)(\d+)$/.exec(d.no); set({ no: m ? m[1] + String(+m[2] + 1).padStart(m[2].length, "0") : `${d.no}-2`, date: iso(new Date()), paid: "", rows: [{ d: "", q: "1", r: "", t: d.rows[0]?.t ?? "18" }], to: "", toInfo: "" }); toast("New one started. Your business details are kept"); };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-3">
        <Card t="Your details">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {d.logo && <img src={d.logo} alt="Your logo" className="h-11 max-w-32 rounded-lg border border-line bg-white object-contain p-1" />}
            <FileButton size="sm" variant="soft" accept="image/*" onFiles={async (f) => set({ logo: await shrink(f[0], 600) })}><ImagePlus className="size-4" /> {d.logo ? "Change logo" : "Add logo"}</FileButton>
            {d.logo && <Button size="sm" onClick={() => set({ logo: "" })}>Remove</Button>}
          </div>
          <Field l={k.fromLabel ?? "Name"}><Input value={d.from} onChange={(e) => set({ from: e.target.value })} /></Field>
          <Area label="Your address, GSTIN and contact" value={d.fromInfo} onChange={(fromInfo) => set({ fromInfo })} rows={3} />
        </Card>
        <Card t={k.to}>
          <Field l="Name"><Input value={d.to} onChange={(e) => set({ to: e.target.value })} /></Field>
          <Area label="Their address" value={d.toInfo} onChange={(toInfo) => set({ toInfo })} />
          {k.ship && <><Label>Deliver to, if different</Label><Area label="Delivery address" value={d.ship} onChange={(ship) => set({ ship })} /></>}
          <div className="grid grid-cols-2 gap-3">
            <Field l="Number"><Input value={d.no} onChange={(e) => set({ no: e.target.value })} /></Field>
            <Field l="Date"><Input type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} /></Field>
            {k.due && <Field l={k.due}><Input type="date" value={d.due} onChange={(e) => set({ due: e.target.value })} /></Field>}
            {k.ref && <Field l={k.ref}><Input value={d.ref} onChange={(e) => set({ ref: e.target.value })} placeholder="Optional" /></Field>}
          </div>
        </Card>
        <Card t="Items">
          {d.rows.map((r, i) => (
            <div key={i} className="rounded-xl border border-line bg-surface p-2.5">
              <div className="flex gap-1.5">
                <Input aria-label={`Item ${i + 1}`} value={r.d} onChange={(e) => row(i, { d: e.target.value })} placeholder={k.cols[0]} />
                <div className="flex shrink-0">
                  <button aria-label="Move up" disabled={!i} onClick={() => { const a = [...d.rows]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; set({ rows: a }); }} className="grid w-7 place-items-center text-muted hover:text-fg disabled:opacity-30"><ChevronUp className="size-4" /></button>
                  <button aria-label={`Remove item ${i + 1}`} onClick={() => set({ rows: d.rows.filter((_, j) => j !== i) })} className="grid w-7 place-items-center text-muted hover:text-[var(--bad)]"><Trash2 className="size-4" /></button>
                </div>
              </div>
              <div className={cx("mt-1.5 grid gap-1.5", taxed ? "grid-cols-[1.6fr_1fr_1.2fr_.9fr]" : "grid-cols-[2fr_1fr_1.2fr]")}>
                <Input aria-label="Small note" value={r.n ?? ""} onChange={(e) => row(i, { n: e.target.value })} placeholder="Small note" />
                <Input aria-label={k.cols[1]} inputMode="decimal" value={r.q} onChange={(e) => row(i, { q: e.target.value })} placeholder={k.cols[1]} title={k.cols[1]} />
                <Input aria-label={k.cols[2]} inputMode="decimal" value={r.r} onChange={(e) => row(i, { r: e.target.value })} placeholder={k.cols[2]} title={k.cols[2]} />
                {taxed && <Input aria-label="Tax percent" inputMode="decimal" value={r.t} onChange={(e) => row(i, { t: e.target.value })} placeholder="Tax %" title="Tax %" />}
              </div>
            </div>
          ))}
          <Button variant="soft" className="w-full" onClick={() => set({ rows: [...d.rows, { d: "", q: "1", r: "", t: d.rows.at(-1)?.t ?? "18" }] })}><Plus className="size-4" /> Add item</Button>
        </Card>
        {prices && (
          <Card t="Tax, discount and payment">
            <div className="grid grid-cols-2 gap-3">
              <Field l="Tax"><Select value={d.tax} onChange={(tax) => set({ tax: tax as Doc["tax"] })}><option value="none">No tax</option><option value="gst">GST, same state (CGST + SGST)</option><option value="igst">GST, other state (IGST)</option><option value="vat">VAT or sales tax</option></Select></Field>
              <Field l="Currency"><Select value={d.cur} onChange={(cur) => set({ cur })}>{CUR.map((c) => <option key={c} value={c}>{c.trim()}</option>)}</Select></Field>
              <Field l="Discount"><div className="flex gap-1.5"><Input inputMode="decimal" value={d.disc} onChange={(e) => set({ disc: e.target.value })} placeholder="0" /><Button type="button" variant="soft" onClick={() => set({ discPct: !d.discPct })} aria-label="Switch between percent and amount">{d.discPct ? "%" : d.cur}</Button></div></Field>
              <Field l="Delivery or extra charge"><Input inputMode="decimal" value={d.extra} onChange={(e) => set({ extra: e.target.value })} placeholder="0" /></Field>
              {k.paid && <Field l={kind === "expense" ? "Advance taken" : "Already paid"}><Input inputMode="decimal" value={d.paid} onChange={(e) => set({ paid: e.target.value })} placeholder="0" /></Field>}
              {k.bank && <Field l="UPI ID (adds a QR code)"><Input value={d.upi} onChange={(e) => set({ upi: e.target.value })} placeholder="name@bank" /></Field>}
            </div>
            {k.bank && <><Label>Bank details</Label><Area label="Bank details" value={d.bank} onChange={(bank) => set({ bank })} /></>}
            <Toggle label="Round the total to a whole number" checked={d.round} onChange={(round) => set({ round })} />
            <Toggle label="Write the total in words" checked={d.words} onChange={(w) => set({ words: w })} />
          </Card>
        )}
        <Card t="Notes and signature" open={false}>
          <Label>Notes</Label><Area label="Notes" value={d.notes} onChange={(notes) => set({ notes })} />
          <Label>Terms</Label><Area label="Terms" value={d.terms} onChange={(terms) => set({ terms })} />
          <Field l="Signed by"><Input value={d.sign} onChange={(e) => set({ sign: e.target.value })} placeholder="Name under the line" /></Field>
          <div className="flex gap-2"><FileButton size="sm" variant="soft" accept="image/*" onFiles={async (f) => set({ signImg: await shrink(f[0], 700) })}><ImagePlus className="size-4" /> Signature picture</FileButton>{d.signImg && <Button size="sm" onClick={() => set({ signImg: "" })}>Remove</Button>}</div>
        </Card>
      </div>
      <div className="min-w-0 space-y-3 self-start xl:sticky xl:top-4">
        <div className="glass flex flex-wrap items-center gap-2 rounded-2xl p-2.5">
          <Chips value={d.look} onChange={(look) => set({ look })} options={[["modern", "Modern"], ["bold", "Bold"], ["classic", "Classic"]]} />
          <span className="flex-1" />
          <Button size="sm" onClick={next}>Next one</Button>
          <Button size="sm" aria-label="Start over" title="Start over" onClick={() => setD(blank(k))}><RotateCcw className="size-4" /></Button>
          <Button size="sm" variant="soft" aria-label="Print" onClick={() => printHtml(page)}><Printer className="size-4" /></Button>
          <Button size="sm" variant="primary" disabled={busy} onClick={save}><Download className="size-4" /> {busy ? "Saving…" : "Save PDF"}</Button>
        </div>
        <div className="glass rounded-2xl p-3"><Swatches label="Colour" value={d.color} onChange={(color) => set({ color })} colors={["#2f7d4f", "#1f6f78", "#2a5fa8", "#6a45b8", "#b8432f", "#a3621b", "#1d2521"]} /></div>
        <div ref={box} className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm" style={{ height: tall * z }}>
          <iframe ref={frame} title="Preview" sandbox="allow-same-origin" srcDoc={page} onLoad={() => setTall(Math.max(1123, frame.current?.contentDocument?.documentElement.scrollHeight ?? 0))} className="origin-top-left border-0" style={{ width: 794, height: tall, transform: `scale(${z})` }} />
        </div>
      </div>
    </div>
  );
}
const make = (kind: string) => { const C = () => <Maker kind={kind} />; C.displayName = `Doc-${kind}`; return C; };
export const Invoice = make("invoice"), Proforma = make("proforma"), Quotation = make("quotation"), Receipt = make("receipt"), Bill = make("bill"), Expense = make("expense"), Packing = make("packing"), PurchaseOrder = make("po"), CreditNote = make("credit"), Timesheet = make("timesheet");
