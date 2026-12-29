"use client";

import { useMemo } from "react";
import { CHART, CompareBars, Donut, inr, StackBars } from "@/components/charts";
import { NumberField, Range, Segmented, Select, Label, Toggle } from "@/components/ui";
import { Big, Panel, Split, usePersist } from "./kit";

/* ======================= EMI ======================= */
export function EmiCalc() {
  const [s, set] = usePersist("emi", { p: 1500000, r: 8.75, y: 15 });
  const r = useMemo(() => {
    const i = s.r / 12 / 100;
    const n = Math.round(s.y * 12);
    const emi = i ? (s.p * i * (1 + i) ** n) / ((1 + i) ** n - 1) : s.p / n;
    let bal = s.p;
    const years: { y: string; pr: number; int: number; bal: number }[] = [];
    for (let m = 1; m <= n; m++) {
      const int = bal * i;
      const pr = emi - int;
      bal = Math.max(0, bal - pr);
      if ((m - 1) % 12 === 0) years.push({ y: `Y${Math.ceil(m / 12)}`, pr: 0, int: 0, bal: 0 });
      const row = years[years.length - 1];
      row.pr += pr;
      row.int += int;
      row.bal = bal;
    }
    return { emi, total: emi * n, interest: emi * n - s.p, years };
  }, [s]);
  return (
    <Split
      left={
        <>
          <NumberField label="Loan amount" prefix="₹" value={s.p} onChange={(p) => set({ ...s, p })} step={10000} />
          <Range label="Loan amount" value={s.p} min={50000} max={10000000} step={50000} onChange={(p) => set({ ...s, p })} />
          <Range label="Interest rate" value={s.r} min={5} max={24} step={0.05} suffix="% p.a." onChange={(r) => set({ ...s, r })} />
          <Range label="Tenure" value={s.y} min={1} max={30} suffix=" years" onChange={(y) => set({ ...s, y })} />
        </>
      }
      right={
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
            <Big label="Monthly EMI" value={inr(r.emi)} tone="var(--color-brand-500)" />
            <Big label="Total interest" value={inr(r.interest)} />
            <Big label="Total payable" value={inr(r.total)} />
          </div>
          <Panel title="Where your money goes">
            <Donut center={inr(r.total, true)} sub="total payable" data={[{ label: "Principal", value: s.p, color: CHART.a }, { label: "Interest", value: r.interest, color: CHART.b }]} />
          </Panel>
          <Panel title="Yearly breakdown">
            <StackBars labels={r.years.map((y) => y.y)} series={[{ name: "Principal paid", color: CHART.a, values: r.years.map((y) => y.pr) }, { name: "Interest paid", color: CHART.b, values: r.years.map((y) => y.int) }]} />
          </Panel>
        </>
      }
    />
  );
}

/* ======================= SIP ======================= */
export function SipCalc() {
  const [s, set] = usePersist("sip", { mode: "sip", m: 5000, r: 12, y: 15, step: 10, lump: 100000 });
  const r = useMemo(() => {
    const i = s.r / 12 / 100;
    let value = s.mode === "lump" ? s.lump : 0,
      invested = s.mode === "lump" ? s.lump : 0,
      monthly = s.m;
    const years: { y: string; inv: number; gain: number }[] = [];
    for (let m = 1; m <= s.y * 12; m++) {
      if (s.mode === "sip") {
        value += monthly;
        invested += monthly;
      }
      value *= 1 + i;
      if (m % 12 === 0) {
        years.push({ y: `Y${m / 12}`, inv: invested, gain: value - invested });
        if (s.mode === "sip") monthly *= 1 + s.step / 100;
      }
    }
    return { value, invested, gain: value - invested, years };
  }, [s]);
  return (
    <Split
      left={
        <>
          <Segmented value={s.mode} onChange={(mode) => set({ ...s, mode })} options={[{ value: "sip", label: "Monthly SIP" }, { value: "lump", label: "Lump sum" }]} />
          {s.mode === "sip" ? (
            <>
              <NumberField label="Monthly investment" prefix="₹" value={s.m} onChange={(m) => set({ ...s, m })} step={500} />
              <Range label="Yearly step-up" value={s.step} min={0} max={25} suffix="%" onChange={(step) => set({ ...s, step })} />
            </>
          ) : (
            <NumberField label="One-time investment" prefix="₹" value={s.lump} onChange={(lump) => set({ ...s, lump })} step={5000} />
          )}
          <Range label="Expected return" value={s.r} min={1} max={30} step={0.5} suffix="% p.a." onChange={(r) => set({ ...s, r })} />
          <Range label="Time period" value={s.y} min={1} max={40} suffix=" years" onChange={(y) => set({ ...s, y })} />
        </>
      }
      right={
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
            <Big label="Future value" value={inr(r.value, true)} tone="var(--color-brand-500)" />
            <Big label="You invest" value={inr(r.invested, true)} />
            <Big label="Wealth gained" value={inr(r.gain, true)} tone="var(--ok)" sub={`${(r.value / Math.max(1, r.invested)).toFixed(1)}× your money`} />
          </div>
          <Panel title="Growth over time">
            <StackBars labels={r.years.map((y) => y.y)} series={[{ name: "Invested", color: CHART.a, values: r.years.map((y) => y.inv) }, { name: "Returns", color: CHART.c, values: r.years.map((y) => y.gain) }]} />
          </Panel>
          <p className="px-1 text-xs text-muted">Returns are estimates. Mutual fund investments are subject to market risk.</p>
        </>
      }
    />
  );
}

/* ======================= GST ======================= */
export function GstCalc() {
  const [s, set] = usePersist("gst", { amt: 10000, rate: 18, mode: "add", inter: false });
  const base = s.mode === "add" ? s.amt : s.amt / (1 + s.rate / 100);
  const tax = base * (s.rate / 100);
  const total = base + tax;
  return (
    <Split
      left={
        <>
          <Segmented value={s.mode} onChange={(mode) => set({ ...s, mode })} options={[{ value: "add", label: "Add GST" }, { value: "remove", label: "Remove GST" }]} />
          <NumberField label={s.mode === "add" ? "Amount before GST" : "Amount including GST"} prefix="₹" value={s.amt} onChange={(amt) => set({ ...s, amt })} />
          <div>
            <Label>GST rate</Label>
            <div className="grid grid-cols-4 gap-2">
              {[0.25, 3, 5, 12, 18, 28, 40].map((r) => (
                <button key={r} onClick={() => set({ ...s, rate: r })} className={`h-9 rounded-xl border text-sm font-medium transition ${s.rate === r ? "border-brand-500 bg-brand-500/15 text-brand-600 dark:text-brand-300" : "border-line hover:bg-surface"}`}>
                  {r}%
                </button>
              ))}
            </div>
          </div>
          <Toggle label="Inter-state sale (IGST)" hint="Off = CGST + SGST split" checked={s.inter} onChange={(inter) => set({ ...s, inter })} />
        </>
      }
      right={
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
            <Big label="Net amount" value={inr(base)} />
            <Big label="GST" value={inr(tax)} tone="var(--color-brand-500)" />
            <Big label="Total" value={inr(total)} />
          </div>
          <Panel title="Tax split">
            <Donut
              center={inr(total)}
              sub="invoice total"
              data={s.inter ? [{ label: "Net amount", value: base, color: CHART.a }, { label: `IGST ${s.rate}%`, value: tax, color: CHART.b }] : [{ label: "Net amount", value: base, color: CHART.a }, { label: `CGST ${s.rate / 2}%`, value: tax / 2, color: CHART.b }, { label: `SGST ${s.rate / 2}%`, value: tax / 2, color: CHART.d }]}
            />
          </Panel>
        </>
      }
    />
  );
}

/* ======================= Income tax ======================= */
type Slab = [upto: number, rate: number];
const NEW_SLABS: Slab[] = [[400000, 0], [800000, 5], [1200000, 10], [1600000, 15], [2000000, 20], [2400000, 25], [Infinity, 30]];
const oldSlabs = (age: string): Slab[] => [[age === "80" ? 500000 : age === "60" ? 300000 : 250000, 0], [500000, 5], [1000000, 20], [Infinity, 30]];

function slabTax(income: number, slabs: Slab[]) {
  let tax = 0,
    prev = 0;
  for (const [upto, rate] of slabs) {
    if (income > prev) tax += ((Math.min(income, upto) - prev) * rate) / 100;
    prev = upto;
  }
  return tax;
}
function surcharge(income: number, tax: number, isNew: boolean) {
  const r = income > 5e7 ? (isNew ? 25 : 37) : income > 2e7 ? 25 : income > 1e7 ? 15 : income > 5e6 ? 10 : 0;
  return (tax * r) / 100;
}

export function taxNew(gross: number, salaried: boolean, extra = 0) {
  const taxable = Math.max(0, gross - (salaried ? 75000 : 0) - extra);
  let tax = slabTax(taxable, NEW_SLABS);
  if (taxable <= 1200000) tax = 0;
  else tax = Math.min(tax, taxable - 1200000); // marginal relief over ₹12 L
  tax += surcharge(taxable, tax, true);
  return { taxable, tax: tax * 1.04 };
}
export function taxOld(gross: number, salaried: boolean, ded: number, age: string) {
  const taxable = Math.max(0, gross - (salaried ? 50000 : 0) - ded);
  let tax = slabTax(taxable, oldSlabs(age));
  if (taxable <= 500000) tax = 0;
  tax += surcharge(taxable, tax, false);
  return { taxable, tax: tax * 1.04 };
}

export function TaxCalc() {
  const [s, set] = usePersist("tax", { gross: 1500000, salaried: true, age: "below", c80: 150000, d80: 25000, hra: 0, home: 0, nps: 0, other: 0, npsEmp: 0 });
  const ded = Math.min(150000, s.c80) + s.d80 + s.hra + Math.min(200000, s.home) + Math.min(50000, s.nps) + s.other;
  const n = taxNew(s.gross, s.salaried, s.npsEmp);
  const o = taxOld(s.gross, s.salaried, ded + s.npsEmp, s.age);
  const better = n.tax <= o.tax ? "new" : "old";
  const save = Math.abs(n.tax - o.tax);
  return (
    <Split
      left={
        <>
          <NumberField label="Yearly gross income" prefix="₹" value={s.gross} onChange={(gross) => set({ ...s, gross })} step={10000} />
          <Toggle label="Salaried / pensioner" hint="Standard deduction ₹75,000 new, ₹50,000 old" checked={s.salaried} onChange={(salaried) => set({ ...s, salaried })} />
          <div>
            <Label>Age</Label>
            <Select value={s.age} onChange={(age) => set({ ...s, age })}>
              <option value="below">Below 60</option>
              <option value="60">60 to 79</option>
              <option value="80">80 and above</option>
            </Select>
          </div>
          <div className="border-t border-line pt-3 text-xs font-semibold uppercase tracking-wider text-muted">Old regime deductions</div>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="80C (max 1.5 L)" prefix="₹" value={s.c80} onChange={(c80) => set({ ...s, c80 })} />
            <NumberField label="80D health" prefix="₹" value={s.d80} onChange={(d80) => set({ ...s, d80 })} />
            <NumberField label="HRA exempt" prefix="₹" value={s.hra} onChange={(hra) => set({ ...s, hra })} />
            <NumberField label="Home loan int." prefix="₹" value={s.home} onChange={(home) => set({ ...s, home })} />
            <NumberField label="NPS 80CCD(1B)" prefix="₹" value={s.nps} onChange={(nps) => set({ ...s, nps })} />
            <NumberField label="Other" prefix="₹" value={s.other} onChange={(other) => set({ ...s, other })} />
          </div>
          <NumberField label="Employer NPS 80CCD(2) (both)" prefix="₹" value={s.npsEmp} onChange={(npsEmp) => set({ ...s, npsEmp })} />
        </>
      }
      right={
        <>
          <div className="rounded-3xl border border-brand-500/30 bg-gradient-to-br from-brand-500/15 to-cyan-glow/10 p-5">
            <div className="text-sm text-muted">Best for you</div>
            <div className="font-display text-2xl font-bold">{better === "new" ? "New regime" : "Old regime"}</div>
            <div className="mt-1 text-sm">
              You save <b className="tabular text-[var(--ok)]">{inr(save)}</b> a year ({inr(save / 12)} a month).
            </div>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            <Big label="New regime tax" value={inr(n.tax)} sub={`Taxable ${inr(n.taxable)} · ${((n.tax / Math.max(1, s.gross)) * 100).toFixed(1)}% effective`} tone={better === "new" ? "var(--ok)" : undefined} />
            <Big label="Old regime tax" value={inr(o.tax)} sub={`Taxable ${inr(o.taxable)} · ${((o.tax / Math.max(1, s.gross)) * 100).toFixed(1)}% effective`} tone={better === "old" ? "var(--ok)" : undefined} />
          </div>
          <Panel title="Side by side">
            <CompareBars items={[{ label: "New regime", value: n.tax, color: CHART.a, note: "Nil up to ₹12 L taxable (87A rebate), then 15–30%." }, { label: "Old regime", value: o.tax, color: CHART.b, note: `Deductions used: ${inr(ded)}` }]} />
          </Panel>
          <p className="px-1 text-xs text-muted">FY 2026-27 slabs incl. 4% cess and surcharge. Indicative only; confirm with a CA before filing.</p>
        </>
      }
    />
  );
}

/* ======================= FD / RD ======================= */
export function FdRdCalc() {
  const [s, set] = usePersist("fdrd", { mode: "fd", p: 100000, m: 5000, r: 7.1, y: 5, comp: 4 });
  const r = useMemo(() => {
    const years: { y: string; inv: number; gain: number }[] = [];
    let invested = 0,
      value = 0;
    if (s.mode === "fd") {
      invested = s.p;
      for (let y = 1; y <= s.y; y++) {
        value = s.p * (1 + s.r / 100 / s.comp) ** (s.comp * y);
        years.push({ y: `Y${y}`, inv: s.p, gain: value - s.p });
      }
    } else {
      // Indian banks: monthly deposits, quarterly compounding.
      const n = s.y * 12;
      const q = s.r / 400;
      for (let m = 1; m <= n; m++) {
        invested += s.m;
        const monthsLeft = n - m + 1;
        value += s.m * (1 + q) ** (monthsLeft / 3);
        if (m % 12 === 0) years.push({ y: `Y${m / 12}`, inv: invested, gain: 0 });
      }
      // Recompute yearly value for the chart.
      years.forEach((row, i) => {
        const months = (i + 1) * 12;
        let v = 0;
        for (let k = 1; k <= months; k++) v += s.m * (1 + q) ** ((months - k + 1) / 3);
        row.gain = v - row.inv;
      });
    }
    return { value, invested, gain: value - invested, years };
  }, [s]);
  return (
    <Split
      left={
        <>
          <Segmented value={s.mode} onChange={(mode) => set({ ...s, mode })} options={[{ value: "fd", label: "Fixed deposit" }, { value: "rd", label: "Recurring deposit" }]} />
          {s.mode === "fd" ? <NumberField label="Deposit" prefix="₹" value={s.p} onChange={(p) => set({ ...s, p })} step={5000} /> : <NumberField label="Monthly deposit" prefix="₹" value={s.m} onChange={(m) => set({ ...s, m })} step={500} />}
          <Range label="Interest rate" value={s.r} min={3} max={10} step={0.05} suffix="% p.a." onChange={(r) => set({ ...s, r })} />
          <Range label="Tenure" value={s.y} min={1} max={10} suffix=" years" onChange={(y) => set({ ...s, y })} />
          {s.mode === "fd" && (
            <div>
              <Label>Compounding</Label>
              <Select value={String(s.comp)} onChange={(c) => set({ ...s, comp: +c })}>
                <option value="4">Quarterly (most banks)</option>
                <option value="12">Monthly</option>
                <option value="2">Half-yearly</option>
                <option value="1">Yearly</option>
              </Select>
            </div>
          )}
        </>
      }
      right={
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
            <Big label="Maturity value" value={inr(r.value)} tone="var(--color-brand-500)" />
            <Big label="Total deposited" value={inr(r.invested)} />
            <Big label="Interest earned" value={inr(r.gain)} tone="var(--ok)" />
          </div>
          <Panel title="Growth by year">
            <StackBars labels={r.years.map((y) => y.y)} series={[{ name: "Deposited", color: CHART.a, values: r.years.map((y) => y.inv) }, { name: "Interest", color: CHART.c, values: r.years.map((y) => y.gain) }]} />
          </Panel>
        </>
      }
    />
  );
}

/* ======================= Salary in-hand ======================= */
export function SalaryCalc() {
  const [s, set] = usePersist("salary", { ctc: 1200000, basicPct: 50, pfCap: true, pt: 2500, bonus: 0, regime: "new" });
  const r = useMemo(() => {
    const variable = s.bonus;
    const fixed = s.ctc - variable;
    const basic = (fixed * s.basicPct) / 100;
    const pfBase = s.pfCap ? Math.min(basic, 15000 * 12) : basic;
    const employerPf = pfBase * 0.12;
    const gratuity = basic * 0.0481;
    const gross = fixed - employerPf - gratuity;
    const employeePf = pfBase * 0.12;
    const tax = s.regime === "new" ? taxNew(gross + variable, true).tax : taxOld(gross + variable, true, Math.min(150000, employeePf), "below").tax;
    const inHand = gross - employeePf - s.pt - tax * (gross / Math.max(1, gross + variable));
    return { basic, employerPf, gratuity, gross, employeePf, tax, inHand, monthly: inHand / 12 };
  }, [s]);
  return (
    <Split
      left={
        <>
          <NumberField label="CTC per year" prefix="₹" value={s.ctc} onChange={(ctc) => set({ ...s, ctc })} step={10000} />
          <NumberField label="Variable / bonus (in CTC)" prefix="₹" value={s.bonus} onChange={(bonus) => set({ ...s, bonus })} step={5000} />
          <Range label="Basic salary" value={s.basicPct} min={30} max={60} suffix="% of fixed" onChange={(basicPct) => set({ ...s, basicPct })} />
          <Toggle label="PF on ₹15,000 wage ceiling" hint="Off = 12% of full basic" checked={s.pfCap} onChange={(pfCap) => set({ ...s, pfCap })} />
          <NumberField label="Professional tax / year" prefix="₹" value={s.pt} onChange={(pt) => set({ ...s, pt })} />
          <Segmented value={s.regime} onChange={(regime) => set({ ...s, regime })} options={[{ value: "new", label: "New regime" }, { value: "old", label: "Old regime" }]} />
        </>
      }
      right={
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
            <Big label="In-hand / month" value={inr(r.monthly)} tone="var(--color-brand-500)" />
            <Big label="In-hand / year" value={inr(r.inHand)} />
            <Big label="Income tax / year" value={inr(r.tax)} />
          </div>
          <Panel title="Your CTC, broken down">
            <Donut
              center={inr(s.ctc, true)}
              sub="CTC"
              data={[
                { label: "Take-home", value: r.inHand, color: CHART.a },
                { label: "Income tax", value: r.tax * (r.gross / Math.max(1, r.gross + s.bonus)), color: CHART.d },
                { label: "Your PF", value: r.employeePf, color: CHART.b },
                { label: "Employer PF + gratuity", value: r.employerPf + r.gratuity, color: CHART.c },
                { label: "Prof. tax", value: s.pt, color: CHART.e },
                ...(s.bonus ? [{ label: "Variable (paid separately)", value: s.bonus - r.tax * (s.bonus / Math.max(1, r.gross + s.bonus)), color: "#94a3b8" }] : []),
              ]}
            />
          </Panel>
          <p className="px-1 text-xs text-muted">Estimate. Actual pay depends on your employer&apos;s salary structure.</p>
        </>
      }
    />
  );
}
