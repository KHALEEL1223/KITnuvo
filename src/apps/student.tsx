"use client";

import { calendarDay, isoDay } from "@/lib/helpers";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, Check, Download, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import { Button, CopyButton, Input, Label, NumberField, Range, Segmented, Select, cx, inputCls } from "@/components/ui";
import { dur, ease } from "@/lib/motion";
import { Big, Panel, Split, uid, usePersist } from "./kit";

/* ======================= CGPA ======================= */

type Scale = { name: string; grades: [string, number, string][]; pct?: { label: string; f: (c: number) => number }; note?: string };
// [grade, points, marks range]
export const UNIVERSITIES: Record<string, Scale> = {
  anna: {
    name: "Anna University (R2021)",
    grades: [["O", 10, "91–100"], ["A+", 9, "81–90"], ["A", 8, "71–80"], ["B+", 7, "61–70"], ["B", 6, "56–60"], ["C", 5, "50–55"], ["U / RA", 0, "< 50"]],
    pct: { label: "CGPA × 10", f: (c) => c * 10 },
  },
  vtu: {
    name: "VTU (2021 scheme)",
    grades: [["O", 10, "90–100"], ["A+", 9, "80–89"], ["A", 8, "70–79"], ["B+", 7, "60–69"], ["B", 6, "55–59"], ["C", 5, "50–54"], ["P", 4, "40–49"], ["F", 0, "< 40"]],
    pct: { label: "(CGPA − 0.75) × 10", f: (c) => (c - 0.75) * 10 },
  },
  jntuh: {
    name: "JNTU Hyderabad (R22)",
    grades: [["O", 10, "≥ 90"], ["A+", 9, "80–89"], ["A", 8, "70–79"], ["B+", 7, "60–69"], ["B", 6, "50–59"], ["C", 5, "40–49"], ["F", 0, "< 40"]],
    pct: { label: "(CGPA − 0.5) × 10", f: (c) => (c - 0.5) * 10 },
  },
  mu: {
    name: "University of Mumbai",
    grades: [["O", 10, "80+"], ["A+", 9, "75–79"], ["A", 8, "70–74"], ["B+", 7, "60–69"], ["B", 6, "55–59"], ["C", 5, "50–54"], ["D", 4, "45–49"], ["F", 0, "< 45"]],
    pct: { label: "7.1 × CGPA + 11", f: (c) => 7.1 * c + 11 },
  },
  sppu: {
    name: "Savitribai Phule Pune University",
    grades: [["O", 10, "90–100"], ["A+", 9, "80–89"], ["A", 8, "70–79"], ["B+", 7, "60–69"], ["B", 6, "50–59"], ["C", 5, "45–49"], ["P", 4, "40–44"], ["F", 0, "< 40"]],
  },
  aktu: {
    name: "AKTU (Uttar Pradesh)",
    grades: [["A+", 10, "90–100"], ["A", 9, "80–89"], ["B+", 8, "70–79"], ["B", 7, "60–69"], ["C", 6, "50–59"], ["D", 5, "45–49"], ["E", 4, "40–44"], ["F", 0, "< 40"]],
    pct: { label: "(CGPA − 0.75) × 10", f: (c) => (c - 0.75) * 10 },
  },
  du: {
    name: "Delhi University",
    grades: [["O", 10, "90–100"], ["A+", 9, "80–89"], ["A", 8, "70–79"], ["B+", 7, "60–69"], ["B", 6, "50–59"], ["C", 5, "45–49"], ["P", 4, "40–44"], ["F", 0, "< 40"]],
    pct: { label: "CGPA × 9.5", f: (c) => c * 9.5 },
  },
  ktu: {
    name: "APJ Abdul Kalam Tech. Univ. (KTU)",
    grades: [["S", 10, "≥ 90"], ["A+", 9, "85–89"], ["A", 8.5, "80–84"], ["B+", 8, "75–79"], ["B", 7.5, "70–74"], ["C+", 7, "65–69"], ["C", 6.5, "60–64"], ["D", 6, "55–59"], ["P", 5.5, "50–54"], ["F", 0, "< 50"]],
    pct: { label: "(CGPA × 10) − 3.75", f: (c) => c * 10 - 3.75 },
  },
  vit: {
    name: "VIT",
    grades: [["S", 10, "≥ 90"], ["A", 9, "80–89"], ["B", 8, "70–79"], ["C", 7, "60–69"], ["D", 6, "55–59"], ["E", 5, "50–54"], ["F", 0, "< 50"]],
    pct: { label: "CGPA × 10", f: (c) => c * 10 },
  },
  srm: {
    name: "SRM Institute",
    grades: [["O", 10, "91–100"], ["A+", 9, "81–90"], ["A", 8, "71–80"], ["B+", 7, "61–70"], ["B", 6, "56–60"], ["C", 5, "50–55"], ["F", 0, "< 50"]],
    pct: { label: "CGPA × 10", f: (c) => c * 10 },
  },
  amrita: {
    name: "Amrita Vishwa Vidyapeetham",
    grades: [["O", 10, "≥ 90"], ["A+", 9.5, "85–89"], ["A", 9, "80–84"], ["B+", 8, "70–79"], ["B", 7, "60–69"], ["C", 6, "50–59"], ["P", 5, "pass"], ["F", 0, "fail"]],
  },
  cbse: {
    name: "CBSE (school CGPA)",
    grades: [["A1", 10, "91–100"], ["A2", 9, "81–90"], ["B1", 8, "71–80"], ["B2", 7, "61–70"], ["C1", 6, "51–60"], ["C2", 5, "41–50"], ["D", 4, "33–40"], ["E", 0, "< 33"]],
    pct: { label: "CGPA × 9.5", f: (c) => c * 9.5 },
  },
  ugc: {
    name: "UGC 10-point (most other universities)",
    grades: [["O", 10, "Outstanding"], ["A+", 9, "Excellent"], ["A", 8, "Very good"], ["B+", 7, "Good"], ["B", 6, "Above avg."], ["C", 5, "Average"], ["P", 4, "Pass"], ["F", 0, "Fail"]],
    pct: { label: "CGPA × 9.5", f: (c) => c * 9.5 },
  },
};

type Subject = { id: string; name: string; credits: number; grade: string };
type Sem = { id: string; subjects: Subject[]; sgpa?: number; credits?: number };

const newSubject = (g: string): Subject => ({ id: uid(), name: "", credits: 3, grade: g });

export function CgpaCalc() {
  const [s, set] = usePersist("cgpa", {
    uni: "anna",
    mode: "subjects" as "subjects" | "quick",
    sems: [{ id: uid(), subjects: [newSubject("O"), newSubject("A+"), newSubject("A")] }] as Sem[],
    quick: [{ id: uid(), sgpa: 8.2, credits: 22 }] as { id: string; sgpa: number; credits: number }[],
    target: 8.5,
    remainingSems: 4,
    creditsPerSem: 22,
  });
  const scale = UNIVERSITIES[s.uni] ?? UNIVERSITIES.anna;
  const gp = (g: string) => scale.grades.find((x) => x[0] === g)?.[1] ?? 0;

  const semResults = s.sems.map((sem) => {
    const credits = sem.subjects.reduce((a, b) => a + (b.credits || 0), 0);
    const pts = sem.subjects.reduce((a, b) => a + (b.credits || 0) * gp(b.grade), 0);
    return { credits, gpa: credits ? pts / credits : 0, pts };
  });
  const totals = s.mode === "subjects" ? semResults.reduce((a, r) => ({ c: a.c + r.credits, p: a.p + r.pts }), { c: 0, p: 0 }) : s.quick.reduce((a, q) => ({ c: a.c + q.credits, p: a.p + q.sgpa * q.credits }), { c: 0, p: 0 });
  const cgpa = totals.c ? totals.p / totals.c : 0;
  const needed = s.remainingSems > 0 ? (s.target * (totals.c + s.remainingSems * s.creditsPerSem) - totals.p) / (s.remainingSems * s.creditsPerSem) : NaN;

  const upd = (sems: Sem[]) => set({ ...s, sems });
  return (
    <Split
      left={
        <>
          <div>
            <Label>University / board</Label>
            <Select value={s.uni} onChange={(uni) => set({ ...s, uni })}>
              {Object.entries(UNIVERSITIES).map(([k, u]) => (
                <option key={k} value={k}>
                  {u.name}
                </option>
              ))}
            </Select>
          </div>
          <Segmented value={s.mode} onChange={(mode) => set({ ...s, mode })} options={[{ value: "subjects", label: "Subject grades" }, { value: "quick", label: "Semester GPAs" }]} />
          <div className="rounded-2xl border border-line bg-surface p-3">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Grade scale</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px]">
              {scale.grades.map(([g, p, m]) => (
                <div key={g} className="flex justify-between">
                  <span>
                    <b>{g}</b> <span className="text-muted">{m}</span>
                  </span>
                  <span className="tabular">{p}</span>
                </div>
              ))}
            </div>
            {scale.pct && <div className="mt-2 text-xs text-muted">Percentage = {scale.pct.label}</div>}
          </div>
          <div className="border-t border-line pt-3">
            <div className="mb-2 text-sm font-semibold">Target planner</div>
            <div className="grid grid-cols-3 gap-2">
              <NumberField label="Target" value={s.target} step={0.1} onChange={(target) => set({ ...s, target })} />
              <NumberField label="Sems left" value={s.remainingSems} onChange={(remainingSems) => set({ ...s, remainingSems })} />
              <NumberField label="Credits/sem" value={s.creditsPerSem} onChange={(creditsPerSem) => set({ ...s, creditsPerSem })} />
            </div>
          </div>
        </>
      }
      right={
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
            <Big label="CGPA" value={cgpa.toFixed(2)} tone="var(--color-brand-500)" sub={`${totals.c} credits`} />
            <Big label="Percentage" value={scale.pct ? `${Math.max(0, scale.pct.f(cgpa)).toFixed(1)}%` : "–"} sub={scale.pct?.label ?? "No official formula"} />
            <Big
              label={`GPA needed for ${s.target}`}
              value={Number.isFinite(needed) ? (needed > 10 ? "Not possible" : Math.max(0, needed).toFixed(2)) : "–"}
              tone={needed > 10 ? "var(--bad)" : needed > 9 ? "var(--warn)" : "var(--ok)"}
              sub={`in each of the next ${s.remainingSems} semesters`}
            />
          </div>
          {s.mode === "subjects" ? (
            <AnimatePresence initial={false}>
              {s.sems.map((sem, si) => (
                <motion.div key={sem.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: dur.base, ease }}>
                  <Panel
                    title={
                      <span>
                        Semester {si + 1} <span className="ml-2 rounded-lg bg-brand-500/12 px-2 py-0.5 text-sm text-brand-600 dark:text-brand-300">GPA {semResults[si].gpa.toFixed(2)}</span>
                      </span>
                    }
                    action={
                      s.sems.length > 1 && (
                        <Button size="sm" variant="ghost" onClick={() => upd(s.sems.filter((x) => x.id !== sem.id))} aria-label="Remove semester">
                          <Trash2 className="size-4" />
                        </Button>
                      )
                    }
                  >
                    <div className="space-y-2">
                      {sem.subjects.map((sub) => (
                        <div key={sub.id} className="grid grid-cols-[1fr_72px_100px_32px] items-center gap-2">
                          <Input placeholder="Subject (optional)" value={sub.name} onChange={(e) => upd(s.sems.map((x) => (x.id === sem.id ? { ...x, subjects: x.subjects.map((y) => (y.id === sub.id ? { ...y, name: e.target.value } : y)) } : x)))} />
                          <input aria-label="Credits" type="number" min={0} max={10} className={cx(inputCls, "tabular text-center")} value={sub.credits} onChange={(e) => upd(s.sems.map((x) => (x.id === sem.id ? { ...x, subjects: x.subjects.map((y) => (y.id === sub.id ? { ...y, credits: +e.target.value } : y)) } : x)))} />
                          <Select value={sub.grade} onChange={(grade) => upd(s.sems.map((x) => (x.id === sem.id ? { ...x, subjects: x.subjects.map((y) => (y.id === sub.id ? { ...y, grade } : y)) } : x)))}>
                            {scale.grades.map(([g]) => (
                              <option key={g}>{g}</option>
                            ))}
                          </Select>
                          <button className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface hover:text-[var(--bad)]" aria-label="Remove subject" onClick={() => upd(s.sems.map((x) => (x.id === sem.id ? { ...x, subjects: x.subjects.filter((y) => y.id !== sub.id) } : x)))}>
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ))}
                      <div className="grid grid-cols-[1fr_72px_100px_32px] px-1 text-[11px] text-muted">
                        <span />
                        <span className="text-center">credits</span>
                        <span className="text-center">grade</span>
                      </div>
                      <Button size="sm" variant="soft" onClick={() => upd(s.sems.map((x) => (x.id === sem.id ? { ...x, subjects: [...x.subjects, newSubject(scale.grades[0][0])] } : x)))}>
                        <Plus className="size-3.5" /> Add subject
                      </Button>
                    </div>
                  </Panel>
                </motion.div>
              ))}
              <Button key="add" variant="soft" onClick={() => upd([...s.sems, { id: uid(), subjects: [newSubject(scale.grades[0][0]), newSubject(scale.grades[1][0])] }])}>
                <Plus className="size-4" /> Add semester
              </Button>
            </AnimatePresence>
          ) : (
            <Panel title="Semester GPAs">
              <div className="space-y-2">
                {s.quick.map((q, i) => (
                  <div key={q.id} className="grid grid-cols-[80px_1fr_1fr_32px] items-end gap-2">
                    <div className="pb-2.5 text-sm text-muted">Sem {i + 1}</div>
                    <NumberField label="SGPA" value={q.sgpa} step={0.01} onChange={(sgpa) => set({ ...s, quick: s.quick.map((x) => (x.id === q.id ? { ...x, sgpa } : x)) })} />
                    <NumberField label="Credits" value={q.credits} onChange={(credits) => set({ ...s, quick: s.quick.map((x) => (x.id === q.id ? { ...x, credits } : x)) })} />
                    <button className="mb-1 grid size-8 place-items-center rounded-lg text-muted hover:text-[var(--bad)]" aria-label="Remove" onClick={() => set({ ...s, quick: s.quick.filter((x) => x.id !== q.id) })}>
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
                <Button size="sm" variant="soft" onClick={() => set({ ...s, quick: [...s.quick, { id: uid(), sgpa: 8, credits: 22 }] })}>
                  <Plus className="size-3.5" /> Add semester
                </Button>
              </div>
            </Panel>
          )}
          <p className="px-1 text-xs text-muted">Scales and conversion formulas change between regulations. Check your university&apos;s official notice.</p>
        </>
      }
    />
  );
}

/* ======================= Attendance ======================= */

export function AttendancePlanner() {
  const [s, set] = usePersist("attendance", { attended: 42, total: 60, target: 75, remaining: 30, perDay: 6 });
  const pct = s.total ? (s.attended / s.total) * 100 : 0;
  const t = s.target / 100;
  const canBunk = Math.max(0, Math.floor(s.attended / t - s.total));
  const mustAttend = pct >= s.target ? 0 : Math.ceil((t * s.total - s.attended) / (1 - t));
  const endMax = ((s.attended + s.remaining) / (s.total + s.remaining)) * 100;
  const skipInRemaining = Math.max(0, Math.floor(s.attended + s.remaining - t * (s.total + s.remaining)));
  const ok = pct >= s.target;
  const R = 64,
    C = 2 * Math.PI * R;
  return (
    <Split
      left={
        <>
          <NumberField label="Classes attended" value={s.attended} onChange={(attended) => set({ ...s, attended })} />
          <NumberField label="Classes held so far" value={s.total} onChange={(total) => set({ ...s, total: Math.max(total, 0) })} />
          <Range label="Required attendance" value={s.target} min={50} max={95} suffix="%" onChange={(target) => set({ ...s, target })} />
          <NumberField label="Classes left this semester" value={s.remaining} onChange={(remaining) => set({ ...s, remaining })} />
          <NumberField label="Classes per day" value={s.perDay} onChange={(perDay) => set({ ...s, perDay: Math.max(1, perDay) })} />
        </>
      }
      right={
        <>
          <Panel>
            <div className="flex flex-col items-center gap-6 sm:flex-row">
              <div className="relative size-40 shrink-0">
                <svg viewBox="0 0 160 160" className="size-full -rotate-90">
                  <circle cx="80" cy="80" r={R} fill="none" stroke="var(--line)" strokeWidth="14" />
                  <motion.circle cx="80" cy="80" r={R} fill="none" stroke={ok ? "var(--ok)" : "var(--bad)"} strokeWidth="14" strokeLinecap="round" initial={false} animate={{ strokeDasharray: `${(Math.min(100, pct) / 100) * C} ${C}` }} transition={{ duration: 0.5, ease }} />
                  <circle cx={80 + R * Math.cos((s.target / 100) * 2 * Math.PI)} cy={80 + R * Math.sin((s.target / 100) * 2 * Math.PI)} r="4" fill="var(--fg)" />
                </svg>
                <div className="absolute inset-0 grid place-items-center text-center">
                  <div>
                    <div className="tabular font-display text-3xl font-bold">{pct.toFixed(1)}%</div>
                    <div className="text-xs text-muted">now</div>
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <div className={cx("font-display text-xl font-bold", ok ? "text-[var(--ok)]" : "text-[var(--bad)]")}>{ok ? `You're safe. You can skip ${canBunk} class${canBunk === 1 ? "" : "es"}.` : `Attend the next ${mustAttend} classes in a row.`}</div>
                <p className="text-sm text-muted">{ok ? `Skipping ${canBunk} keeps you at or above ${s.target}%. That's about ${(canBunk / s.perDay).toFixed(1)} days.` : `That's about ${Math.ceil(mustAttend / s.perDay)} full days without missing anything to reach ${s.target}%.`}</p>
              </div>
            </div>
          </Panel>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
            <Big label="Best possible by end" value={`${endMax.toFixed(1)}%`} sub="if you attend every class left" tone={endMax >= s.target ? "var(--ok)" : "var(--bad)"} />
            <Big label="Can skip in the rest of sem" value={endMax >= s.target ? String(skipInRemaining) : "0"} sub={`of ${s.remaining} remaining classes`} />
            <Big label="Missed so far" value={String(s.total - s.attended)} />
          </div>
          {endMax < s.target && <p className="rounded-2xl bg-[var(--bad)]/10 p-3 text-sm text-[var(--bad)]">Even with full attendance you can reach only {endMax.toFixed(1)}%. Talk to your advisor about condonation early.</p>}
        </>
      }
    />
  );
}

/* ======================= Timetable ======================= */

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SWATCH = ["#4f8a5b", "#8fb996", "#c9d77a", "#f472b6", "#fbbf24", "#fb7185", "#34d399", "#60a5fa", "#c084fc", "#f97316"];

export function TimetableMaker() {
  const [s, set] = usePersist("timetable", {
    title: "Semester 3 timetable",
    days: 5,
    slots: ["09:00", "09:50", "10:40", "11:40", "12:30", "14:00", "14:50"],
    cells: {} as Record<string, string>,
  });
  const [edit, setEdit] = useState<string | null>(null);
  const subjects = useMemo(() => [...new Set(Object.values(s.cells).filter(Boolean))], [s.cells]);
  const color = (sub: string) => SWATCH[subjects.indexOf(sub) % SWATCH.length];
  return (
    <div className="space-y-4">
      <div className="glass no-print flex flex-wrap items-end gap-3 rounded-3xl p-4">
        <label className="min-w-48 flex-1">
          <Label>Title</Label>
          <Input value={s.title} onChange={(e) => set({ ...s, title: e.target.value })} />
        </label>
        <div className="w-40">
          <Label>Days</Label>
          <Segmented value={String(s.days)} onChange={(d) => set({ ...s, days: +d })} options={[{ value: "5", label: "Mon–Fri" }, { value: "6", label: "Mon–Sat" }]} />
        </div>
        <Button variant="soft" onClick={() => set({ ...s, slots: [...s.slots, "15:40"] })}>
          <Plus className="size-4" /> Period
        </Button>
        <Button variant="soft" onClick={() => s.slots.length > 1 && set({ ...s, slots: s.slots.slice(0, -1) })}>
          <Trash2 className="size-4" /> Last period
        </Button>
        <Button variant="primary" onClick={() => window.print()}>
          <Printer className="size-4" /> Print / PDF
        </Button>
      </div>
      <div className="glass overflow-x-auto rounded-3xl p-4">
        <h3 className="mb-3 font-display text-xl font-bold">{s.title}</h3>
        <table className="w-full min-w-[640px] border-separate border-spacing-1.5 text-sm">
          <thead>
            <tr>
              <th className="w-16" />
              {s.slots.map((t, i) => (
                <th key={i} className="font-medium text-muted">
                  <input aria-label={`Period ${i + 1} time`} value={t} onChange={(e) => set({ ...s, slots: s.slots.map((x, j) => (j === i ? e.target.value : x)) })} className="w-full rounded-lg bg-transparent text-center text-xs outline-none focus:bg-surface" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.slice(0, s.days).map((d) => (
              <tr key={d}>
                <td className="font-semibold text-muted">{d}</td>
                {s.slots.map((_, i) => {
                  const k = `${d}-${i}`;
                  const v = s.cells[k] ?? "";
                  return (
                    <td key={k} className="h-14 p-0">
                      {edit === k ? (
                        <input
                          autoFocus
                          list="tt-subjects"
                          defaultValue={v}
                          onBlur={(e) => {
                            set({ ...s, cells: { ...s.cells, [k]: e.target.value.trim() } });
                            setEdit(null);
                          }}
                          onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && (e.target as HTMLInputElement).blur()}
                          className="h-14 w-full rounded-xl border border-brand-400 bg-[var(--glass-strong)] px-2 text-center text-sm outline-none"
                        />
                      ) : (
                        <button onClick={() => setEdit(k)} className="h-14 w-full rounded-xl border border-dashed border-line px-1 text-center text-[13px] font-medium transition hover:border-brand-400" style={v ? { background: `${color(v)}22`, borderStyle: "solid", borderColor: `${color(v)}66` } : undefined}>
                          {v || <span className="text-muted/50">+</span>}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <datalist id="tt-subjects">
          {subjects.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        {subjects.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {subjects.map((x) => (
              <span key={x} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1">
                <span className="size-2 rounded-full" style={{ background: color(x) }} />
                {x} · {Object.values(s.cells).filter((c) => c === x).length}/week
              </span>
            ))}
          </div>
        )}
      </div>
      <p className="no-print px-1 text-xs text-muted">Click a cell to type a subject. Names you reuse get the same colour. Saved on this device automatically.</p>
    </div>
  );
}

/* ======================= Citations ======================= */

type Src = { type: "book" | "website" | "journal"; authors: string; title: string; year: string; publisher: string; url: string; journal: string; volume: string; issue: string; pages: string; accessed: string; city: string };
const blank: Src = { type: "website", authors: "", title: "", year: "", publisher: "", url: "", journal: "", volume: "", issue: "", pages: "", accessed: isoDay(), city: "" };

function names(a: string) {
  return a
    .split(/;|\band\b|\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((full) => {
      const parts = full.includes(",") ? full.split(",").map((x) => x.trim()) : [full.split(" ").slice(-1)[0], full.split(" ").slice(0, -1).join(" ")];
      return { last: parts[0], first: parts[1] ?? "" };
    });
}
const ini = (f: string) => f.split(/\s+/).filter(Boolean).map((x) => `${x[0]}.`).join(" ");

export function cite(s: Src, style: string): string {
  const A = names(s.authors);
  const yr = s.year || "n.d.";
  const date = s.accessed ? calendarDay(s.accessed).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
  if (style === "apa") {
    const au = A.length ? A.map((a) => `${a.last}, ${ini(a.first)}`).join(A.length > 2 ? ", " : " & ").replace(/, ([^,]*)$/, A.length > 2 ? ", & $1" : ", $1") : "";
    if (s.type === "book") return `${au} (${yr}). *${s.title}*. ${s.publisher}.`.trim();
    if (s.type === "journal") return `${au} (${yr}). ${s.title}. *${s.journal}*, *${s.volume}*${s.issue ? `(${s.issue})` : ""}${s.pages ? `, ${s.pages}` : ""}.${s.url ? ` ${s.url}` : ""}`.trim();
    return `${au || s.publisher} (${yr}). *${s.title}*. ${au ? s.publisher + ". " : ""}${s.url}`.trim();
  }
  if (style === "mla") {
    const au = A.length === 0 ? "" : A.length === 1 ? `${A[0].last}, ${A[0].first}. ` : A.length === 2 ? `${A[0].last}, ${A[0].first}, and ${A[1].first} ${A[1].last}. ` : `${A[0].last}, ${A[0].first}, et al. `;
    if (s.type === "book") return `${au}*${s.title}*. ${s.publisher}, ${yr}.`;
    if (s.type === "journal") return `${au}"${s.title}." *${s.journal}*, vol. ${s.volume}${s.issue ? `, no. ${s.issue}` : ""}, ${yr}${s.pages ? `, pp. ${s.pages}` : ""}.`;
    return `${au}"${s.title}." *${s.publisher}*, ${yr}, ${s.url.replace(/^https?:\/\//, "")}. Accessed ${date}.`;
  }
  if (style === "ieee") {
    const au = A.map((a) => `${ini(a.first)} ${a.last}`).join(", ").replace(/, ([^,]*)$/, A.length > 1 ? ", and $1" : "$1");
    if (s.type === "book") return `${au}, *${s.title}*. ${s.city ? s.city + ": " : ""}${s.publisher}, ${yr}.`;
    if (s.type === "journal") return `${au}, "${s.title}," *${s.journal}*, vol. ${s.volume}${s.issue ? `, no. ${s.issue}` : ""}${s.pages ? `, pp. ${s.pages}` : ""}, ${yr}.`;
    return `${au ? au + ", " : ""}"${s.title}," ${s.publisher}. [Online]. Available: ${s.url} (accessed ${date}).`;
  }
  // Harvard
  const au = A.map((a) => `${a.last}, ${ini(a.first)}`).join(A.length > 1 ? " and " : "");
  if (s.type === "book") return `${au} (${yr}) *${s.title}*. ${s.city ? s.city + ": " : ""}${s.publisher}.`;
  if (s.type === "journal") return `${au} (${yr}) '${s.title}', *${s.journal}*, ${s.volume}${s.issue ? `(${s.issue})` : ""}${s.pages ? `, pp. ${s.pages}` : ""}.`;
  return `${au || s.publisher} (${yr}) *${s.title}*. Available at: ${s.url} (Accessed: ${date}).`;
}

const plain = (s: string) => s.replace(/\*/g, "");
const rich = (s: string) => s.split(/(\*[^*]+\*)/).map((p, i) => (p.startsWith("*") ? <i key={i}>{p.slice(1, -1)}</i> : p));

export function CitationGenerator() {
  const [s, set] = usePersist("cite", { style: "apa", src: { ...blank, authors: "Sharma, Priya; Kumar, Arjun", title: "Machine learning for crop disease detection", year: "2024", publisher: "Springer", journal: "Journal of AI in Agriculture", volume: "12", issue: "3", pages: "45-58", type: "journal" } as Src, list: [] as { id: string; text: string }[] });
  const out = cite(s.src, s.style);
  const f = (k: keyof Src, label: string, ph = "") => (
    <label className="block">
      <Label>{label}</Label>
      <Input value={s.src[k]} placeholder={ph} onChange={(e) => set({ ...s, src: { ...s.src, [k]: e.target.value } })} />
    </label>
  );
  return (
    <Split
      left={
        <>
          <Segmented value={s.src.type} onChange={(type) => set({ ...s, src: { ...s.src, type } })} options={[{ value: "website", label: "Website" }, { value: "book", label: "Book" }, { value: "journal", label: "Journal" }]} />
          {f("authors", "Authors", "Last, First; Last, First")}
          {f("title", "Title")}
          <div className="grid grid-cols-2 gap-3">
            {f("year", "Year")}
            {f("publisher", s.src.type === "website" ? "Website name" : "Publisher")}
          </div>
          {s.src.type === "journal" && (
            <>
              {f("journal", "Journal")}
              <div className="grid grid-cols-3 gap-3">
                {f("volume", "Volume")}
                {f("issue", "Issue")}
                {f("pages", "Pages")}
              </div>
            </>
          )}
          {s.src.type === "book" && f("city", "City (IEEE/Harvard)")}
          {(s.src.type !== "book") && f("url", "URL / DOI")}
          {s.src.type === "website" && f("accessed", "Accessed on", "YYYY-MM-DD")}
        </>
      }
      right={
        <>
          <Panel title="Citation" action={<Segmented value={s.style} onChange={(style) => set({ ...s, style })} options={[{ value: "apa", label: "APA 7" }, { value: "mla", label: "MLA 9" }, { value: "ieee", label: "IEEE" }, { value: "harvard", label: "Harvard" }]} />}>
            <motion.p key={out} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-2xl border border-line bg-surface p-4 pl-8 -indent-4 leading-relaxed">
              {rich(out)}
            </motion.p>
            <div className="mt-3 flex gap-2">
              <CopyButton text={plain(out)} />
              <Button size="sm" variant="primary" onClick={() => (set({ ...s, list: [...s.list, { id: uid(), text: out }] }), toast.success("Added to bibliography"))}>
                <Plus className="size-3.5" /> Add to list
              </Button>
            </div>
          </Panel>
          <Panel title={`Bibliography (${s.list.length})`} action={s.list.length > 0 && <CopyButton label="Copy all" text={s.list.map((x) => plain(x.text)).sort().join("\n\n")} />}>
            {s.list.length === 0 ? (
              <p className="text-sm text-muted">Add citations to build your reference list. It is sorted A–Z and saved on this device.</p>
            ) : (
              <ol className="space-y-2">
                {[...s.list]
                  .sort((a, b) => plain(a.text).localeCompare(plain(b.text)))
                  .map((x) => (
                    <li key={x.id} className="group flex items-start gap-2 text-sm">
                      <span className="flex-1 pl-4 -indent-4">{rich(x.text)}</span>
                      <button
                        aria-label="Remove"
                        className="opacity-0 transition group-hover:opacity-100"
                        onClick={() => {
                          const prev = s.list;
                          set({ ...s, list: s.list.filter((y) => y.id !== x.id) });
                          toast("Citation removed", { action: { label: "Undo", onClick: () => set({ ...s, list: prev }) } });
                        }}
                      >
                        <Trash2 className="size-3.5 text-muted" />
                      </button>
                    </li>
                  ))}
              </ol>
            )}
          </Panel>
        </>
      }
    />
  );
}

/* ======================= Study planner ======================= */

type Exam = { id: string; subject: string; date: string; difficulty: number };
type Task = { id: string; date: string; subject: string; kind: "study" | "revise" | "exam"; hours: number; done?: boolean };

export function makePlan(exams: Exam[], hoursPerDay: number, start = new Date()): Task[] {
  const day0 = new Date(start.toDateString());
  const valid = exams.filter((e) => e.subject && e.date && calendarDay(e.date) > day0).sort((a, b) => +calendarDay(a.date) - +calendarDay(b.date));
  const tasks: Task[] = [];
  const last = valid.length ? calendarDay(valid[valid.length - 1].date) : day0;
  for (let d = new Date(day0); d < last; d.setDate(d.getDate() + 1)) {
    const iso = isoDay(d);
    const upcoming = valid.filter((e) => calendarDay(e.date) > d);
    if (!upcoming.length) continue;
    const next = upcoming[0];
    const daysToNext = Math.round((+calendarDay(next.date) - +d) / 864e5);
    if (daysToNext === 1) {
      tasks.push({ id: uid(), date: iso, subject: next.subject, kind: "revise", hours: hoursPerDay });
      continue;
    }
    // Weight: harder subjects and nearer exams get more time.
    const w = upcoming.map((e) => {
      const days = Math.max(1, (+calendarDay(e.date) - +d) / 864e5);
      return { e, w: e.difficulty / Math.sqrt(days) };
    });
    const total = w.reduce((a, b) => a + b.w, 0);
    let left = hoursPerDay;
    w.sort((a, b) => b.w - a.w)
      .slice(0, 3)
      .forEach(({ e, w: x }, i, arr) => {
        const h = i === arr.length - 1 ? left : Math.max(0.5, Math.round(((x / total) * hoursPerDay) * 2) / 2);
        if (h <= 0) return;
        left -= h;
        tasks.push({ id: uid(), date: iso, subject: e.subject, kind: "study", hours: h });
      });
  }
  valid.forEach((e) => tasks.push({ id: uid(), date: e.date, subject: e.subject, kind: "exam", hours: 0 }));
  return tasks.sort((a, b) => a.date.localeCompare(b.date));
}

export function StudyPlanner() {
  const inDays = (n: number) => isoDay(new Date(Date.now() + n * 864e5));
  const [s, set] = usePersist("study", {
    hours: 4,
    exams: [
      { id: uid(), subject: "Data Structures", date: inDays(9), difficulty: 3 },
      { id: uid(), subject: "Probability & Statistics", date: inDays(12), difficulty: 2 },
      { id: uid(), subject: "Python Programming", date: inDays(15), difficulty: 1 },
    ] as Exam[],
    plan: [] as Task[],
  });
  const grouped = useMemo(() => {
    const m = new Map<string, Task[]>();
    s.plan.forEach((t) => m.set(t.date, [...(m.get(t.date) ?? []), t]));
    return [...m.entries()];
  }, [s.plan]);
  const done = s.plan.filter((t) => t.kind !== "exam" && t.done).length;
  const all = s.plan.filter((t) => t.kind !== "exam").length;
  const colors = Object.fromEntries(s.exams.map((e, i) => [e.subject, SWATCH[i % SWATCH.length]]));
  return (
    <Split
      left={
        <>
          <div className="text-sm font-semibold">Your exams</div>
          {s.exams.map((e) => (
            <div key={e.id} className="space-y-2 rounded-2xl border border-line bg-surface p-3">
              <div className="flex gap-2">
                <Input value={e.subject} placeholder="Subject" onChange={(ev) => set({ ...s, exams: s.exams.map((x) => (x.id === e.id ? { ...x, subject: ev.target.value } : x)) })} />
                <button aria-label="Remove exam" className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:text-[var(--bad)]" onClick={() => set({ ...s, exams: s.exams.filter((x) => x.id !== e.id) })}>
                  <Trash2 className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" value={e.date} onChange={(ev) => set({ ...s, exams: s.exams.map((x) => (x.id === e.id ? { ...x, date: ev.target.value } : x)) })} />
                <Select value={String(e.difficulty)} onChange={(v) => set({ ...s, exams: s.exams.map((x) => (x.id === e.id ? { ...x, difficulty: +v } : x)) })}>
                  <option value="1">Easy</option>
                  <option value="2">Medium</option>
                  <option value="3">Hard</option>
                </Select>
              </div>
            </div>
          ))}
          <Button variant="soft" size="sm" onClick={() => set({ ...s, exams: [...s.exams, { id: uid(), subject: "", date: inDays(14), difficulty: 2 }] })}>
            <Plus className="size-3.5" /> Add exam
          </Button>
          <Range label="Study hours per day" value={s.hours} min={1} max={12} suffix=" h" onChange={(hours) => set({ ...s, hours })} />
          <Button
            variant="primary"
            className="w-full"
            onClick={() => {
              const plan = makePlan(s.exams, s.hours);
              if (!plan.length) return toast.error("Add at least one exam with a future date.");
              set({ ...s, plan });
              toast.success(`Plan ready: ${plan.filter((t) => t.kind !== "exam").length} sessions`);
            }}
          >
            <CalendarDays className="size-4" /> {s.plan.length ? "Rebuild plan" : "Make my plan"}
          </Button>
        </>
      }
      right={
        s.plan.length === 0 ? (
          <Panel>
            <div className="py-10 text-center text-sm text-muted">Add your exams and press “Make my plan”. Harder subjects and nearer exams get more hours, and the day before each exam is kept for revision.</div>
          </Panel>
        ) : (
          <>
            <Panel title="Progress" action={<Button size="sm" variant="ghost" onClick={() => set({ ...s, plan: s.plan.map((t) => ({ ...t, done: false })) })}><RotateCcw className="size-3.5" /> Reset</Button>}>
              <div className="h-3 overflow-hidden rounded-lg bg-surface">
                <motion.div className="h-full rounded-lg bg-gradient-to-r from-brand-500 to-cyan-glow" animate={{ width: `${(done / Math.max(1, all)) * 100}%` }} transition={{ duration: dur.slow, ease }} />
              </div>
              <div className="mt-2 text-sm text-muted">
                {done} of {all} sessions done
              </div>
            </Panel>
            <div className="space-y-3">
              {grouped.map(([date, tasks]) => (
                <div key={date} className="glass rounded-2xl p-4">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{calendarDay(date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</div>
                  <div className="space-y-1.5">
                    {tasks.map((t) =>
                      t.kind === "exam" ? (
                        <div key={t.id} className="flex items-center gap-2 rounded-xl bg-[var(--bad)]/10 px-3 py-2 text-sm font-semibold text-[var(--bad)]">
                          📝 Exam: {t.subject}
                        </div>
                      ) : (
                        <button key={t.id} onClick={() => set({ ...s, plan: s.plan.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) })} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm transition hover:bg-surface">
                          <span className={cx("grid size-5 place-items-center rounded-md border transition", t.done ? "border-brand-500 bg-brand-500 text-white" : "border-line")}>{t.done && <Check className="size-3.5" />}</span>
                          <span className="size-2 rounded-full" style={{ background: colors[t.subject] }} />
                          <span className={cx("flex-1", t.done && "text-muted line-through")}>
                            {t.kind === "revise" ? "Full revision: " : ""}
                            {t.subject}
                          </span>
                          <span className="tabular text-xs text-muted">{t.hours} h</span>
                        </button>
                      ),
                    )}
                  </div>
                </div>
              ))}
            </div>
            <Button
              variant="soft"
              onClick={() => {
                const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kitnuvo//Study//EN", ...s.plan.map((t) => `BEGIN:VEVENT\nUID:${t.id}@kitnuvo\nDTSTART;VALUE=DATE:${t.date.replace(/-/g, "")}\nSUMMARY:${t.kind === "exam" ? "Exam" : t.kind === "revise" ? "Revise" : "Study"}: ${t.subject}${t.hours ? ` (${t.hours}h)` : ""}\nEND:VEVENT`), "END:VCALENDAR"].join("\n");
                const a = document.createElement("a");
                a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
                a.download = "study-plan.ics";
                a.click();
              }}
            >
              <Download className="size-4" /> Add to calendar (.ics)
            </Button>
          </>
        )
      }
    />
  );
}
