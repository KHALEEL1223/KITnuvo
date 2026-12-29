"use client";
// Small animated previews: drawn in code, tinted by --h. Used by section banners and Featured cards.
import type { ReactNode } from "react";
import { cx } from "./ui";

const Sheet = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx("scene-card rounded-xl border border-black/10 bg-white p-3 text-[#16211a] shadow-[0_18px_36px_-18px_rgb(0_0_0/0.55)]", className)}>{children}</div>
);
const Dark = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx("scene-card rounded-xl border border-white/10 bg-[#101713] p-3 font-mono text-[11px] leading-[1.7] text-[#dfe9e1] shadow-[0_18px_36px_-18px_rgb(0_0_0/0.7)]", className)}>{children}</div>
);
const Bar = ({ w, h = 6, c = "#16211a22" }: { w: number | string; h?: number; c?: string }) => <span className="block rounded-full" style={{ width: w, height: h, background: c }} />;
const H = "var(--h)";
const Bars = ({ n = 26, max = 56, w = 4, speed = 1.1 }: { n?: number; max?: number; w?: number; speed?: number }) => (
  <div className="flex items-center gap-[3px]" style={{ height: max }}>
    {Array.from({ length: n }, (_, i) => {
      const a = 0.25 + 0.75 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37));
      return <span key={i} className="scene-bar rounded-full" style={{ width: `${w}px`, height: `${Math.round(a * 100)}%`, background: H, animationDelay: `${-i * 0.13}s`, animationDuration: `${speed + (i % 5) * 0.12}s` }} />;
    })}
  </div>
);
const Photo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 160 100" className={cx("block w-full", className)} preserveAspectRatio="xMidYMid slice" aria-hidden>
    <defs>
      <linearGradient id="sc-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffb26b" />
        <stop offset="0.6" stopColor="#ffe2b0" />
        <stop offset="1" stopColor="#fdf3da" />
      </linearGradient>
    </defs>
    <rect width="160" height="100" fill="url(#sc-sky)" />
    <circle cx="112" cy="38" r="13" fill="#fff6dc" className="scene-sun" />
    <path d="M0 74 L34 44 L58 66 L84 36 L122 72 L160 50 V100 H0Z" fill="#5b8f74" />
    <path d="M0 86 L30 66 L70 84 L104 64 L160 84 V100 H0Z" fill="#2e6650" />
    <path d="M0 95 C40 86 90 99 160 90 V100 H0Z" fill="#1b4537" />
  </svg>
);

const S: Record<string, () => ReactNode> = {
  table: () => (
    <Sheet className="w-60 !p-0 overflow-hidden text-[11px]">
      {[["name", "city", "qty"], ["Asha", "Chennai", "12"], ["Rahul", "Pune", "8"], ["Meera", "Kochi", "21"], ["Dev", "Delhi", "17"]].map((r, i) => (
        <div key={i} className={cx("grid grid-cols-[1fr_1fr_48px] border-b border-black/5 px-3 py-1.5", i === 0 ? "font-semibold text-white" : i === 3 && "scene-row")} style={i === 0 ? { background: H } : undefined}>
          {r.map((c, j) => <span key={j} className={j === 2 ? "text-right tabular" : ""}>{c}</span>)}
        </div>
      ))}
    </Sheet>
  ),
  json: () => (
    <Dark className="w-56">
      {"{"}
      <div className="pl-4"><span style={{ color: "color-mix(in oklab, var(--h), white 45%)" }}>&quot;kit&quot;</span>: <span className="text-[#ffd48a]">&quot;Kitnuvo&quot;</span>,</div>
      <div className="scene-row rounded pl-4"><span style={{ color: "color-mix(in oklab, var(--h), white 45%)" }}>&quot;offline&quot;</span>: <span className="text-[#8be3b0]">true</span>,</div>
      <div className="pl-4"><span style={{ color: "color-mix(in oklab, var(--h), white 45%)" }}>&quot;tools&quot;</span>: [<span className="text-[#8be3b0]">1</span>, <span className="text-[#8be3b0]">2</span>, …]</div>
      {"}"}
    </Dark>
  ),
  sql: () => (
    <Dark className="w-64">
      <div className="mb-2 rounded-lg bg-white/10 px-2 py-1 font-sans text-[11px]">top students by CGPA?</div>
      <div><span className="text-[#ffb98a]">SELECT</span> name, cgpa</div>
      <div><span className="text-[#ffb98a]">FROM</span> students</div>
      <div><span className="text-[#ffb98a]">ORDER BY</span> cgpa <span className="text-[#ffb98a]">DESC</span><span className="scene-caret" /></div>
    </Dark>
  ),
  photo: () => (
    <Sheet className="w-64 !p-2">
      <div className="relative overflow-hidden rounded-lg">
        <Photo />
        <div className="scene-wipe absolute inset-0 grayscale"><Photo className="h-full" /></div>
      </div>
      <div className="mt-2 space-y-1.5 px-1 pb-1">
        {[72, 46].map((v, i) => (
          <span key={i} className="relative block h-1 rounded-full bg-black/10">
            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${v}%`, background: H }} />
            <span className="scene-knob absolute -top-1 size-3 rounded-full border-2 border-white shadow" style={{ left: `${v}%`, background: H, animationDelay: `${i * -1.2}s` }} />
          </span>
        ))}
      </div>
    </Sheet>
  ),
  cutout: () => (
    <div className="scene-card checker relative w-56 overflow-hidden rounded-xl shadow-[0_18px_36px_-18px_rgb(0_0_0/0.55)]">
      <svg viewBox="0 0 160 110" className="block w-full" aria-hidden>
        <g className="scene-wipe-svg"><rect width="160" height="110" fill="#f2c28b" /><circle cx="30" cy="25" r="26" fill="#e9a968" /><rect x="110" y="40" width="60" height="80" fill="#d98f4e" /></g>
        <circle cx="80" cy="44" r="19" fill="#7a4b32" /><path d="M62 40c2-20 34-20 36 0-8-6-26-8-36 0z" fill="#2b1a14" />
        <path d="M42 110c0-26 18-38 38-38s38 12 38 38z" style={{ fill: H }} />
      </svg>
    </div>
  ),
  window: () => (
    <div className="scene-card w-64 rounded-2xl p-5" style={{ background: "linear-gradient(135deg, color-mix(in oklab, var(--h), white 30%), color-mix(in oklab, var(--h), #ffb35c 55%))" }}>
      <div className="overflow-hidden rounded-lg bg-[#111814] shadow-2xl">
        <div className="flex gap-1.5 px-2.5 py-2">{["#ff5f57", "#febc2e", "#28c840"].map((c) => <span key={c} className="size-2 rounded-full" style={{ background: c }} />)}</div>
        <div className="space-y-1.5 px-3 pb-4">{[70, 46, 84, 38].map((w, i) => <Bar key={i} w={`${w}%`} h={5} c={i % 2 ? "#ffffff40" : "color-mix(in oklab, var(--h), white 40%)"} />)}</div>
      </div>
    </div>
  ),
  compress: () => (
    <Sheet className="w-60">
      <div className="flex items-end justify-between"><span className="text-[11px] text-black/50">Before<b className="block font-grotesk text-lg text-black">8.4 MB</b></span><span className="text-right text-[11px]" style={{ color: H }}>After<b className="block font-grotesk text-lg">196 KB</b></span></div>
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-black/10"><span className="scene-shrink block h-full rounded-full" style={{ background: H }} /></div>
      <div className="mt-2 flex justify-between text-[10px] text-black/50"><span>any size you type</span><b style={{ color: H }}>−98%</b></div>
    </Sheet>
  ),
  pdf: () => (
    <div className="relative h-40 w-56">
      {[-9, 4].map((r, i) => <Sheet key={i} className="absolute left-10 top-1 h-36 w-28" ><span className="hidden">{r}</span></Sheet>)}
      <Sheet className="scene-fan-a absolute left-10 top-1 h-36 w-28"><Bar w="70%" /></Sheet>
      <Sheet className="scene-fan-b absolute left-16 top-1 h-36 w-28 space-y-2">
        <Bar w="60%" h={8} c="var(--h)" />{[90, 80, 86, 50].map((w, i) => <Bar key={i} w={`${w}%`} h={4} />)}
        <span className="block h-7 rounded" style={{ background: "color-mix(in oklab, var(--h) 18%, white)" }} /><Bar w="66%" h={4} />
      </Sheet>
    </div>
  ),
  sign: () => (
    <Sheet className="w-56 space-y-2">
      {[92, 84, 60].map((w, i) => <Bar key={i} w={`${w}%`} h={5} />)}
      <div className="relative mt-3 rounded-lg border-2 border-dashed p-1" style={{ borderColor: "color-mix(in oklab, var(--h) 55%, white)" }}>
        <svg viewBox="0 0 180 46" className="w-full" aria-hidden><path className="scene-draw" d="M8 34C20 4 32 4 28 28s14 6 20-6 8 18 18 6 6-14 14-2 10 10 18-4 12 14 22 4 16-12 44-8" fill="none" stroke="#1d3f8f" strokeWidth="3" strokeLinecap="round" /></svg>
      </div>
    </Sheet>
  ),
  code: () => (
    <Dark className="w-64">
      <div><span className="text-[#8be3b0]">const</span> kit = <span className="text-[#ffd48a]">build</span>({"{"}</div>
      <div className="pl-4">uploads: <span className="text-[#ffb98a]">0</span>,</div>
      <div className="pl-4">offline: <span className="text-[#ffb98a]">true</span>,</div>
      <div>{"}"});</div>
      <div className="mt-1 text-white/50">{"// "}runs as you type<span className="scene-caret" /></div>
    </Dark>
  ),
  regex: () => (
    <Dark className="w-64">
      <div className="mb-2 rounded-lg bg-white/10 px-2 py-1 text-[#ffd48a]">/[\w.]+@[\w.]+/g</div>
      <div>mail <mark className="rounded px-1 text-white" style={{ background: H }}>asha@kit.in</mark> or</div>
      <div><mark className="scene-row rounded px-1 text-white" style={{ background: H }}>dev@mail.com</mark> today</div>
    </Dark>
  ),
  chat: () => (
    <div className="scene-card w-60 space-y-2 text-[12px]">
      <div className="ml-auto w-fit rounded-2xl rounded-br-md px-3 py-2 text-white shadow-lg" style={{ background: "color-mix(in oklab, var(--h), black 15%)" }}>Make my notes simpler</div>
      <Sheet className="w-fit rounded-bl-md !py-2 !text-[12px]">Sure! Plants turn light<br />into food.</Sheet>
      <Sheet className="w-fit !rounded-full !px-3 !py-2"><span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="scene-dot size-1.5 rounded-full" style={{ background: H, animationDelay: `${i * 0.18}s` }} />)}</span></Sheet>
    </div>
  ),
  handwriting: () => (
    <div className="flex items-center gap-3">
      <div className="scene-card -rotate-3 rounded-lg bg-[#fffbe8] px-4 py-3 font-hand text-[21px] leading-tight text-[#20418f] shadow-xl">Photosynthesis<br />needs light ✓</div>
      <Dark className="hidden sm:block">Photosynthesis<br />needs light<span className="scene-caret" /></Dark>
    </div>
  ),
  voice: () => (
    <Sheet className="w-64">
      <div className="mb-2 flex items-center gap-2"><span className="grid size-8 place-items-center rounded-full font-grotesk text-sm font-bold text-white" style={{ background: H }}>H</span><span className="text-[12px] font-semibold leading-tight">Heart<span className="block text-[10px] font-normal text-black/50">American · warm</span></span><span className="ml-auto font-mono text-[10px] text-black/50">0:07</span></div>
      <Bars n={30} max={46} />
    </Sheet>
  ),
  dialogue: () => (
    <div className="w-64 space-y-2">
      {[["E", "Welcome to the show!", false], ["M", "Glad to be here.", true]].map(([a, t, r]) => (
        <div key={String(a)} className={cx("flex items-center gap-2", r && "flex-row-reverse")}>
          <span className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-white font-grotesk text-sm font-bold text-white" style={{ background: r ? "#2a7b66" : H }}>{a}</span>
          <Sheet className="!py-2 text-[12px]"><span className="flex items-center gap-2">{t}<Bars n={7} max={16} w={2.5} /></span></Sheet>
        </div>
      ))}
    </div>
  ),
  book: () => (
    <Sheet className="w-60">
      <div className="text-[10px] font-semibold" style={{ color: H }}>Chapter 3 of 12</div>
      <p className="mt-1 font-serif text-[15px] leading-snug">The rain had <mark className="scene-row rounded px-0.5" style={{ background: "color-mix(in oklab, var(--h) 32%, white)" }}>stopped</mark> by the time they reached the old library.</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/10"><span className="scene-progress block h-full rounded-full" style={{ background: H }} /></div>
    </Sheet>
  ),
  markdown: () => (
    <div className="flex items-stretch">
      <Dark className="rounded-r-none"># Trip plan<br />- **Day 1** beach<br />- Day 2 fort<span className="scene-caret" /></Dark>
      <Sheet className="rounded-l-none text-[12px]"><b className="font-display text-base">Trip plan</b><ul className="mt-1 list-disc pl-4"><li><b>Day 1</b> beach</li><li>Day 2 fort</li></ul></Sheet>
    </div>
  ),
  latex: () => <Sheet className="px-6 py-5 font-serif text-2xl italic">x = <span className="inline-block text-center align-middle text-lg"><span className="block border-b border-black px-1">−b ± √(b² − 4ac)</span>2a</span></Sheet>,
  diff: () => (
    <Dark className="w-60"><div className="rounded bg-[#ff6b6b]/20 px-2 text-[#ffb3b3]">− the quick fox</div><div className="scene-row rounded bg-[#4ade80]/20 px-2 text-[#b4f5cb]">+ the quick brown fox</div><div className="px-2 text-white/50">&nbsp; jumps over</div></Dark>
  ),
  palette: () => (
    <Sheet className="flex h-36 w-64 gap-1.5 !p-2">
      {["#264b3a", "#4f8a5b", "#c9d77a", "#f3c98b", "#dd6b4d"].map((c, i) => <span key={c} className="scene-swatch flex-1 rounded-lg" style={{ background: c, animationDelay: `${i * 0.25}s` }} />)}
    </Sheet>
  ),
  mesh: () => <div className="scene-card scene-mesh h-36 w-60 rounded-2xl shadow-xl" />,
  type: () => <Sheet className="w-56"><span className="font-serif text-4xl italic">Aa</span><span className="ml-3 font-grotesk text-4xl font-extrabold">Bg</span><p className="mt-1 text-[11px] text-black/60">Instrument Serif + Bricolage</p></Sheet>,
  inspect: () => (
    <Sheet className="w-60 font-mono text-[10.5px]"><div className="mb-1 font-sans text-[12px] font-semibold">report.pdf</div>{[["type", "PDF 1.7"], ["bytes", "25 50 44 46"], ["sha-256", "9f2c…e1"]].map(([a, b], i) => <div key={a} className={cx("flex justify-between rounded px-1 py-0.5", i === 1 && "scene-row")}><span className="text-black/50">{a}</span>{b}</div>)}</Sheet>
  ),
  zip: () => (
    <div className="relative h-36 w-56">
      {["DOC", "JPG", "CSV"].map((x, i) => <Sheet key={x} className="scene-drop absolute top-0 grid h-14 w-12 place-items-center !p-0 font-grotesk text-[10px] font-bold" ><span style={{ color: H }}>{x}</span><i className="hidden">{i}</i></Sheet>)}
      <div className="absolute inset-x-6 bottom-0 grid h-20 place-items-center rounded-xl border border-white/25 font-grotesk text-xl font-extrabold text-white shadow-xl" style={{ background: "color-mix(in oklab, var(--h), black 14%)" }}>.zip</div>
    </div>
  ),
  rename: () => <Sheet className="w-60 space-y-1 font-mono text-[11px]">{["IMG_2041 → goa-01.jpg", "IMG_2042 → goa-02.jpg", "IMG_2043 → goa-03.jpg"].map((x, i) => <div key={x} className={cx("rounded px-1 py-0.5", i === 1 && "scene-row")}>{x}</div>)}</Sheet>,
  qr: () => (
    <Sheet className="relative overflow-hidden"><svg viewBox="0 0 21 21" className="size-28" shapeRendering="crispEdges" aria-hidden>{Array.from({ length: 441 }, (_, i) => { const x = i % 21, y = (i / 21) | 0; const f = (a: number, b: number) => { const dx = x - a, dy = y - b; if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return null; return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx > 1 && dx < 5 && dy > 1 && dy < 5); }; const k = f(0, 0) ?? f(14, 0) ?? f(0, 14); const on = k ?? ((x * 7 + y * 13 + x * y * 3) % 5 < 2); return on ? <rect key={i} x={x} y={y} width="1" height="1" fill="#16211a" /> : null; })}</svg><span className="scene-scan absolute inset-x-2 h-0.5 rounded" style={{ background: H, boxShadow: `0 0 12px 2px ${H}` }} /></Sheet>
  ),
  timer: () => (
    <Sheet className="grid size-36 place-items-center !rounded-full"><svg viewBox="0 0 100 100" className="col-start-1 row-start-1 size-32 -rotate-90" aria-hidden><circle cx="50" cy="50" r="44" fill="none" stroke="#0001" strokeWidth="7" /><circle className="scene-ring" cx="50" cy="50" r="44" fill="none" style={{ stroke: H }} strokeWidth="7" strokeLinecap="round" pathLength="100" /></svg><span className="col-start-1 row-start-1 font-grotesk text-2xl font-extrabold tabular">24:59</span></Sheet>
  ),
  units: () => (
    <Sheet className="w-60"><div className="flex items-baseline justify-between font-grotesk"><span className="text-2xl font-extrabold">5 km</span><span className="text-black/40">=</span><span className="text-2xl font-extrabold" style={{ color: H }}>3.11 mi</span></div><svg viewBox="0 0 200 22" className="mt-3 w-full" aria-hidden>{Array.from({ length: 41 }, (_, i) => <path key={i} d={`M${i * 5} 0v${i % 5 ? 8 : 16}`} stroke="#16211a66" />)}</svg><span className="scene-knob block size-3 rounded-full" style={{ background: H, marginLeft: "58%" }} /></Sheet>
  ),
  chart: () => (
    <Sheet className="w-60"><div className="flex h-28 items-end gap-2">{[30, 44, 38, 60, 72, 96].map((v, i) => <span key={i} className="scene-grow flex-1 rounded-t-md" style={{ height: `${v}%`, background: i === 5 ? H : "color-mix(in oklab, var(--h) 38%, white)", animationDelay: `${i * 0.08}s` }} />)}</div><div className="mt-2 flex justify-between text-[10px] text-black/50"><span>2021</span><span>2026</span></div></Sheet>
  ),
  invoice: () => (
    <Sheet className="w-52 space-y-1.5 text-[11px]"><div className="flex items-center justify-between"><b className="font-display text-sm">Invoice</b><span className="rounded px-1.5 py-0.5 text-[9px] font-bold text-white" style={{ background: H }}>PAID</span></div>{[["Design", "₹12,000"], ["Hosting", "₹2,400"]].map(([a, b]) => <div key={a} className="flex justify-between border-b border-black/10 pb-1"><span>{a}</span><span className="tabular">{b}</span></div>)}<div className="flex justify-between font-bold"><span>Total</span><span className="scene-row rounded px-1 tabular">₹14,400</span></div></Sheet>
  ),
  post: () => (
    <Sheet className="w-52 !p-2"><div className="mb-2 flex items-center gap-2 px-1"><span className="size-6 rounded-full" style={{ background: H }} /><Bar w={70} /></div><div className="relative overflow-hidden rounded-lg"><Photo /><span className="absolute inset-x-2 bottom-2 font-grotesk text-lg font-extrabold leading-none text-white drop-shadow">Weekend escape</span></div><div className="mt-2 flex gap-2 px-1"><span className="scene-beat text-sm" style={{ color: H }}>♥</span><Bar w={50} /></div></Sheet>
  ),
  fancy: () => <Sheet className="w-56 space-y-1 text-lg"><div>𝓗𝓮𝓵𝓵𝓸 𝔀𝓸𝓻𝓵𝓭</div><div>𝐇𝐞𝐥𝐥𝐨 𝐰𝐨𝐫𝐥𝐝</div><div>Ⓗⓔⓛⓛⓞ ⓦⓞⓡⓛⓓ</div></Sheet>,
  lock: () => (
    <Sheet className="grid size-36 place-items-center"><svg viewBox="0 0 80 90" className="size-24" aria-hidden><path className="scene-shackle" d="M22 42V26a18 18 0 0 1 36 0v16" fill="none" stroke="#16211a" strokeWidth="8" strokeLinecap="round" /><rect x="10" y="40" width="60" height="44" rx="11" style={{ fill: H }} /><circle cx="40" cy="59" r="6" fill="#fff" /><path d="M40 60v11" stroke="#fff" strokeWidth="5" strokeLinecap="round" /></svg></Sheet>
  ),
  password: () => <Sheet className="w-60"><div className="font-mono text-lg tracking-wider">k7#Rm!2vQz</div><div className="mt-2 flex gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className="scene-swatch h-1.5 flex-1 rounded-full" style={{ background: H, animationDelay: `${i * 0.2}s` }} />)}</div><div className="mt-1 text-[10px] text-black/50">Strong · centuries to crack</div></Sheet>,
  record: () => (
    <Dark className="w-60 !p-2"><div className="relative overflow-hidden rounded-lg"><Photo /><span className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px]"><span className="scene-beat size-2 rounded-full bg-[#ff5a5a]" />REC 00:12</span></div></Dark>
  ),
  film: () => (
    <Dark className="w-64 !p-2"><div className="relative flex gap-1 overflow-hidden rounded-lg">{[0, 1, 2, 3].map((i) => <div key={i} className="w-1/4 overflow-hidden rounded"><Photo className="h-14" /></div>)}<span className="absolute inset-y-0 left-[18%] right-[24%] rounded-lg border-[3px]" style={{ borderColor: "color-mix(in oklab, var(--h), white 40%)" }} /><span className="scene-play absolute inset-y-0 w-0.5 bg-white" /></div><div className="mt-2 flex justify-between text-[10px] text-white/60"><span>00:04</span><span>00:21</span></div></Dark>
  ),
  subtitle: () => <Dark className="w-60 !p-2"><div className="relative overflow-hidden rounded-lg"><Photo /><span className="absolute inset-x-6 bottom-2 rounded bg-black/70 py-0.5 text-center font-sans text-[11px]">and that&apos;s how it works.</span></div></Dark>,
  wave: () => <Sheet className="relative w-64"><Bars n={34} max={64} speed={2.4} /><span className="absolute inset-y-2 left-[22%] right-[30%] rounded-lg border-2" style={{ borderColor: H, background: "color-mix(in oklab, var(--h) 12%, transparent)" }} /></Sheet>,
  eq: () => <Sheet className="flex w-60 justify-between gap-2">{[40, 70, 55, 80, 34, 62].map((v, i) => <span key={i} className="relative h-28 w-2 rounded-full bg-black/10"><span className="scene-slide absolute -left-1.5 h-3.5 w-5 rounded-md shadow" style={{ background: H, top: `${100 - v}%`, animationDelay: `${i * -0.5}s` }} /></span>)}</Sheet>,
  cards: () => (
    <div className="relative h-36 w-56"><Sheet className="absolute left-8 top-4 h-28 w-40 -rotate-6 opacity-80"><i /></Sheet><Sheet className="scene-flip absolute left-8 top-3 grid h-28 w-40 place-items-center text-center font-display text-lg font-semibold">What is osmosis?</Sheet></div>
  ),
  timetable: () => <Sheet className="grid w-60 grid-cols-5 gap-1 !p-2">{Array.from({ length: 20 }, (_, i) => <span key={i} className={cx("h-6 rounded", [1, 7, 13].includes(i) && "scene-swatch")} style={{ background: [1, 7, 13].includes(i) ? H : [3, 5, 10, 16, 19].includes(i) ? "color-mix(in oklab, var(--h) 38%, white)" : "#0000000d" }} />)}</Sheet>,
};

/** Each section gets its own backdrop texture so no two banners look alike. */
const TEXTURE: Record<string, string> = {
  dots: "radial-gradient(rgb(255 255 255 / 0.28) 1.4px, transparent 1.6px) 0 0 / 18px 18px",
  rings: "repeating-radial-gradient(circle at 78% 50%, rgb(255 255 255 / 0.13) 0 1.5px, transparent 1.5px 26px)",
  diag: "repeating-linear-gradient(125deg, rgb(255 255 255 / 0.09) 0 10px, transparent 10px 30px)",
  grid: "linear-gradient(rgb(255 255 255 / 0.11) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, rgb(255 255 255 / 0.11) 1px, transparent 1px) 0 0 / 28px 28px",
  waves: "radial-gradient(60% 120% at 90% 120%, rgb(255 255 255 / 0.2), transparent 60%), radial-gradient(40% 90% at 60% -20%, rgb(255 255 255 / 0.16), transparent 60%)",
};
export const texture = (i: number) => Object.values(TEXTURE)[i % 5];

export const Scene = ({ name, className }: { name: string; className?: string }) => (
  <div className={cx("pointer-events-none select-none", className)} aria-hidden>
    {(S[name] ?? S.chat)()}
  </div>
);
