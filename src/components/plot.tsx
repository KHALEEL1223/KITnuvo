"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { short } from "@/lib/table";
import { cx } from "./ui";

export const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"];
export type PlotKind = "bar" | "line" | "area" | "scatter" | "donut" | "hbar";
export type Plot = { kind: PlotKind; labels: string[]; series: { name: string; values: number[] }[]; x?: number[]; xName?: string };

export function ticks(lo: number, hi: number, n = 5): number[] {
  if (lo === hi) hi = lo + 1;
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find((k) => k * p >= raw)! * p;
  const out: number[] = [];
  for (let v = Math.floor(lo / s) * s; v <= hi + s * 0.999; v += s) out.push(Number(v.toPrecision(12)));
  return out;
}
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** One chart with hover values, a legend for two or more series, and clean axes. */
export function PlotView({ p, height = 340, svgRef }: { p: Plot; height?: number; svgRef?: React.Ref<SVGSVGElement> }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  const [hov, setHov] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    ro.observe(wrap.current!);
    return () => ro.disconnect();
  }, []);
  const n = p.labels.length, S = p.series;
  const all = useMemo(() => S.flatMap((s) => s.values).filter(Number.isFinite), [S]);
  const legend = p.kind === "donut" ? p.labels.map((l, i) => [l, SERIES[i]] as const) : S.length > 1 ? S.map((s, i) => [s.name, SERIES[i]] as const) : [];
  const txt = { fill: "var(--muted)", fontSize: 12, fontFamily: "inherit" } as const;
  let body: React.ReactNode = null, tip: { x: number; y: number; title: string; rows: [string, string, string][] } | null = null, H = height;

  if (p.kind === "donut") {
    const v = S[0]?.values.map((x) => Math.max(0, x)) ?? [], tot = v.reduce((a, b) => a + b, 0) || 1, R = Math.min(height, w) / 2 - 12, r = R * 0.62, cx0 = w / 2, cy0 = height / 2;
    let a = -Math.PI / 2;
    const at = (q: number, d: number) => `${cx0 + Math.cos(q) * d},${cy0 + Math.sin(q) * d}`;
    body = (
      <>
        {v.map((x, i) => {
          const d = (x / tot) * Math.PI * 2, gap = Math.min(d / 3, 2 / R), b0 = a + gap / 2, b1 = a + d - gap / 2, big = d > Math.PI ? 1 : 0;
          a += d;
          if (!x) return null;
          const full = d > Math.PI * 1.999;
          return full ? <circle key={i} cx={cx0} cy={cy0} r={(R + r) / 2} fill="none" stroke={SERIES[i]} strokeWidth={R - r} /> : <path key={i} d={`M${at(b0, R)}A${R},${R} 0 ${big} 1 ${at(b1, R)}L${at(b1, r)}A${r},${r} 0 ${big} 0 ${at(b0, r)}Z`} fill={SERIES[i]} opacity={hov === null || hov === i ? 1 : 0.35} onPointerEnter={() => setHov(i)} />;
        })}
        <text x={cx0} y={cy0 + 2} textAnchor="middle" fill="var(--fg)" fontSize={24} fontWeight={650}>{hov === null ? short(tot) : `${((v[hov] / tot) * 100).toFixed(1)}%`}</text>
        <text x={cx0} y={cy0 + 24} textAnchor="middle" {...txt}>{hov === null ? "Total" : cut(p.labels[hov], 22)}</text>
      </>
    );
  } else if (p.kind === "hbar") {
    const left = Math.min(w * 0.36, 16 + Math.max(...p.labels.map((l) => Math.min(24, l.length))) * 7), top = Math.max(0, ...all) || 1, row = 32;
    H = n * row + 8;
    body = p.labels.map((l, i) => {
      const x = S[0].values[i], bw = Math.max(2, ((w - left - 70) * Math.max(0, x)) / top);
      return (
        <g key={i} onPointerEnter={() => setHov(i)}>
          <rect x={0} y={i * row} width={w} height={row} fill="transparent" />
          <text x={left - 10} y={i * row + 21} textAnchor="end" {...txt} fill="var(--fg)">{cut(l, 24)}</text>
          <path d={`M${left},${i * row + 6}h${bw - 4}a4,4 0 0 1 4,4v12a4,4 0 0 1 -4,4h${-(bw - 4)}z`} fill={SERIES[0]} opacity={hov === null || hov === i ? 1 : 0.55} />
          <text x={left + bw + 8} y={i * row + 21} {...txt} fontWeight={600} fill="var(--fg)">{short(x)}</text>
        </g>
      );
    });
  } else {
    const sc = p.kind === "scatter";
    const lo = Math.min(sc || p.kind === "line" ? Math.min(...all) : 0, ...all), hi = Math.max(p.kind === "line" || sc ? -Infinity : 0, ...all);
    const useZero = p.kind !== "scatter" && (p.kind !== "line" || lo >= 0 && lo < (hi - lo) * 1.5);
    const T = ticks(useZero ? Math.min(0, lo) : lo, hi), y0 = T[0], y1 = T.at(-1)!;
    const left = 14 + Math.max(...T.map((t) => short(t).length)) * 7, right = 12, top = 10, bot = sc ? 40 : 30;
    const Y = (v: number) => top + (1 - (v - y0) / (y1 - y0)) * (height - top - bot);
    const pw = w - left - right;
    const band = pw / Math.max(1, n);
    const XT = sc ? ticks(Math.min(...p.x!), Math.max(...p.x!), Math.max(3, Math.floor(w / 130))) : [];
    const X = sc ? (i: number) => left + ((p.x![i] - XT[0]) / (XT.at(-1)! - XT[0])) * pw : (i: number) => (p.kind === "bar" ? left + band * (i + 0.5) : left + (n > 1 ? (i / (n - 1)) * pw : pw / 2));
    const step = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(pw / 78))));
    const base = Y(Math.max(y0, Math.min(0, y1)));
    body = (
      <>
        {T.map((t) => (
          <g key={t}>
            <line x1={left} x2={w - right} y1={Y(t)} y2={Y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={left - 8} y={Y(t) + 4} textAnchor="end" {...txt}>{short(t)}</text>
          </g>
        ))}
        {sc ? XT.map((t) => <text key={t} x={left + ((t - XT[0]) / (XT.at(-1)! - XT[0])) * pw} y={height - 22} textAnchor="middle" {...txt}>{short(t)}</text>) : p.labels.map((l, i) => i % step === 0 && <text key={i} x={X(i)} y={height - 9} textAnchor={p.kind !== "bar" && i === 0 && n > 1 ? "start" : "middle"} {...txt}>{cut(l, Math.max(4, Math.floor((band * step) / 7.2)))}</text>)}
        {sc && <text x={left + pw / 2} y={height - 4} textAnchor="middle" {...txt}>{p.xName}</text>}
        {hov !== null && !sc && (p.kind === "bar" ? <rect x={left + band * hov} y={top} width={band} height={height - top - bot} fill="var(--fg)" opacity={0.05} /> : <line x1={X(hov)} x2={X(hov)} y1={top} y2={height - bot} stroke="var(--muted)" strokeWidth={1} />)}
        {S.map((s, k) => {
          const c = SERIES[k];
          if (p.kind === "bar") {
            const bw = Math.max(1.5, Math.min(24, (band * 0.72 - 2 * (S.length - 1)) / S.length)), tw = bw * S.length + 2 * (S.length - 1);
            return s.values.map((v, i) => {
              if (!Number.isFinite(v)) return null;
              const x = X(i) - tw / 2 + k * (bw + 2), y = Y(v), h = Math.abs(base - y), r = Math.min(4, bw / 2, h), up = v >= 0;
              return <path key={`${k}-${i}`} fill={c} d={up ? `M${x},${base}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}z` : `M${x},${base}v${h - r}q0,${r} ${r},${r}h${bw - 2 * r}q${r},0 ${r},${-r}v${-(h - r)}z`} />;
            });
          }
          const P = s.values.map((v, i) => [X(i), Y(v), Number.isFinite(v)] as const);
          if (sc) return P.map((q, i) => q[2] && <circle key={`${k}-${i}`} cx={q[0]} cy={q[1]} r={hov === i ? 6 : 4} fill={c} stroke="var(--glass-strong)" strokeWidth={n > 400 ? 0.5 : 2} onPointerEnter={() => setHov(i)} />);
          let d = "", pen = false;
          for (const q of P) (d += q[2] ? `${pen ? "L" : "M"}${q[0].toFixed(1)},${q[1].toFixed(1)}` : ""), (pen = q[2]);
          const good = P.filter((q) => q[2]);
          return (
            <g key={k}>
              {p.kind === "area" && good.length > 1 && <path d={`${d}L${good.at(-1)![0]},${base}L${good[0][0]},${base}Z`} fill={c} opacity={0.1} />}
              <path d={d} fill="none" stroke={c} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {(hov !== null ? [P[hov]] : [good.at(-1)]).map((q) => q?.[2] && <circle key="e" cx={q[0]} cy={q[1]} r={4.5} fill={c} stroke="var(--glass-strong)" strokeWidth={2} />)}
            </g>
          );
        })}
        {!sc && <rect x={left} y={0} width={pw} height={height} fill="transparent" onPointerMove={(e) => { const b = (e.currentTarget as SVGRectElement).getBoundingClientRect(), f = (e.clientX - b.left) / b.width; setHov(Math.max(0, Math.min(n - 1, p.kind === "bar" ? Math.floor(f * n) : Math.round(f * (n - 1))))); }} />}
      </>
    );
    if (hov !== null && hov < n) tip = { x: X(hov), y: Math.min(...S.map((s) => (Number.isFinite(s.values[hov]) ? Y(s.values[hov]) : height))), title: sc ? `${p.xName}: ${short(p.x![hov])}` : p.labels[hov], rows: S.map((s, k) => [s.name, short(s.values[hov]), SERIES[k]]) };
  }
  return (
    <div ref={wrap} className="relative" onPointerLeave={() => setHov(null)}>
      {legend.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {legend.map(([l, c]) => (
            <span key={l} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: c }} />
              {cut(l, 28)}
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <svg ref={svgRef} width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label="Chart" className="block touch-pan-y">
          {body}
        </svg>
        {tip && (
          <div className={cx("pointer-events-none absolute z-10 min-w-28 rounded-xl border border-line bg-[var(--glass-strong)] px-3 py-2 text-[13px] shadow-lg")} style={{ left: Math.max(60, Math.min(w - 70, tip.x)), top: tip.y < 90 ? tip.y + 14 : tip.y - 12, transform: `translate(-50%, ${tip.y < 90 ? "0" : "-100%"})` }}>
            <div className="mb-1 font-semibold">{cut(tip.title, 32)}</div>
            {tip.rows.map(([a, b, c]) => (
              <div key={a} className="flex items-center gap-2">
                <span className="size-2 rounded-sm" style={{ background: c }} />
                <span className="text-muted">{cut(a, 20)}</span>
                <span className="tabular ml-auto pl-3 font-semibold">{b}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Save an on-screen SVG chart as a sharp PNG. */
export async function chartPng(svg: SVGSVGElement, title: string): Promise<Blob> {
  const c = svg.cloneNode(true) as SVGSVGElement;
  c.style.fontFamily = "system-ui, sans-serif";
  const css = getComputedStyle(document.documentElement);
  const w = +svg.getAttribute("width")!, h = +svg.getAttribute("height")!;
  const s = new XMLSerializer().serializeToString(c).replace(/var\((--[\w-]+)\)/g, (_, v) => css.getPropertyValue(v).trim() || "#888");
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s.includes("xmlns=") ? s : s.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'));
  await img.decode();
  const k = 2, top = title ? 46 : 10, cv = document.createElement("canvas");
  cv.width = (w + 32) * k;
  cv.height = (h + top + 16) * k;
  const x = cv.getContext("2d")!;
  x.scale(k, k);
  x.fillStyle = css.getPropertyValue("--glass-strong").trim() || "#fff";
  x.fillRect(0, 0, w + 32, h + top + 16);
  if (title) (x.fillStyle = css.getPropertyValue("--fg").trim()), (x.font = `600 17px ${getComputedStyle(document.body).fontFamily}`), x.fillText(title, 18, 30);
  x.drawImage(img, 16, top, w, h);
  return new Promise((r) => cv.toBlob((b) => r(b!)));
}
