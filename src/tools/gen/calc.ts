import { calendarDay } from "@/lib/helpers";
// Calculators: Business (money), Utilities (everyday, units, health) and Student (maths & science).
import type { CategoryId, Tool } from "@/lib/types";
import { calcTool, inr, nf, sel, statsItem, textStats, textTool, txt, type Field, type Stat } from "./factory";

type V = Record<string, number> & { _o: Record<string, string | number | boolean> };
const C = (category: CategoryId) => (id: string, name: string, blurb: string, keywords: string[], fields: Field[], fn: (v: V) => Stat[] | string) => calcTool({ id, name, category, blurb, keywords, fields, fn });
const B = C("business"), U = C("utilities"), S = C("student");
const fv = (pmt: number, r: number, n: number) => (r ? pmt * ((Math.pow(1 + r, n) - 1) / r) : pmt * n);
const emi = (p: number, r: number, n: number) => (r ? (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : p / n);

/* ======================= Business / money ======================= */
const money: Tool[] = [
  B("simple-interest", "Simple Interest Calculator", "Interest and total amount on a loan or deposit with simple interest.", ["simple interest", "si", "interest formula"], [["p", "Principal", 100000, "₹"], ["r", "Rate", 8, "% / yr", 0.1], ["t", "Time", 3, "years", 0.5]], ({ p, r, t }) => [{ label: "Interest", value: inr((p * r * t) / 100) }, { label: "Total amount", value: inr(p + (p * r * t) / 100) }]),
  B("compound-interest", "Compound Interest Calculator", "Growth with yearly, quarterly, monthly or daily compounding.", ["compound interest", "ci", "compounding"], [["p", "Principal", 100000, "₹"], ["r", "Rate", 8, "% / yr", 0.1], ["t", "Time", 5, "years", 0.5], sel("n", "Compounded", "4", [["1", "Yearly"], ["2", "Half-yearly"], ["4", "Quarterly"], ["12", "Monthly"], ["365", "Daily"]])], ({ p, r, t, n }) => {
    const a = p * Math.pow(1 + r / 100 / n, n * t);
    return [{ label: "Maturity amount", value: inr(a) }, { label: "Interest earned", value: inr(a - p) }, { label: "Effective annual rate", value: `${nf((Math.pow(1 + r / 100 / n, n) - 1) * 100)}%` }];
  }),
  B("ppf-calculator", "PPF Calculator", "Public Provident Fund maturity over 15+ years at the current rate.", ["ppf", "public provident fund", "tax free", "80c"], [["y", "Yearly deposit", 150000, "₹"], ["r", "Interest rate", 7.1, "%", 0.1], ["t", "Years", 15]], ({ y, r, t }) => {
    let bal = 0;
    for (let i = 0; i < t; i++) bal = (bal + Math.min(y, 150000)) * (1 + r / 100);
    const inv = Math.min(y, 150000) * t;
    return [{ label: "Maturity value", value: inr(bal) }, { label: "Total invested", value: inr(inv) }, { label: "Interest earned (tax-free)", value: inr(bal - inv) }];
  }),
  B("epf-calculator", "EPF Calculator", "Provident fund corpus at retirement from your basic salary and contributions.", ["epf", "pf", "provident fund", "retirement"], [["basic", "Monthly basic + DA", 30000, "₹"], ["age", "Current age", 23], ["ret", "Retirement age", 58], ["inc", "Yearly salary hike", 7, "%", 0.5], ["r", "EPF rate", 8.25, "%", 0.05], ["bal", "Current balance", 0, "₹"]], ({ basic, age, ret, inc, r, bal }) => {
    let b = bal, sal = basic, contrib = 0;
    for (let y = age; y < ret; y++) {
      const yearly = sal * 12 * (0.12 + 0.0367);
      contrib += yearly;
      b = b * (1 + r / 100) + yearly * (1 + r / 100 / 2);
      sal *= 1 + inc / 100;
    }
    return [{ label: "Corpus at retirement", value: inr(b) }, { label: "Total contributions", value: inr(contrib) }, { label: "Interest earned", value: inr(b - contrib - bal) }];
  }),
  B("nps-calculator", "NPS Calculator", "National Pension System corpus, lump sum and monthly pension estimate.", ["nps", "pension", "national pension system", "annuity"], [["m", "Monthly contribution", 5000, "₹"], ["age", "Current age", 25], ["r", "Expected return", 10, "%", 0.5], ["ann", "Annuity share", 40, "%"], ["ar", "Annuity rate", 6, "%", 0.5]], ({ m, age, r, ann, ar }) => {
    const n = (60 - age) * 12, c = fv(m, r / 1200, n) * (1 + r / 1200);
    return [{ label: "Corpus at 60", value: inr(c) }, { label: "Lump sum (tax-free)", value: inr(c * (1 - ann / 100)) }, { label: "Monthly pension", value: inr((c * (ann / 100) * (ar / 100)) / 12) }, { label: "You invest", value: inr(m * n) }];
  }),
  B("hra-calculator", "HRA Exemption Calculator", "How much of your HRA is tax-free (old regime), metro or non-metro.", ["hra", "house rent allowance", "rent exemption", "10(13a)"], [["basic", "Basic + DA (yearly)", 600000, "₹"], ["hra", "HRA received (yearly)", 240000, "₹"], ["rent", "Rent paid (yearly)", 180000, "₹"], sel("metro", "City", "1", [["1", "Metro (Delhi, Mumbai, Kolkata, Chennai)"], ["0", "Non-metro"]])], ({ basic, hra, rent, metro }) => {
    const a = hra, b = rent - 0.1 * basic, c = (metro ? 0.5 : 0.4) * basic, ex = Math.max(0, Math.min(a, b, c));
    return [{ label: "Exempt HRA", value: inr(ex) }, { label: "Taxable HRA", value: inr(hra - ex) }, { label: "Actual HRA", value: inr(a) }, { label: "Rent − 10% basic", value: inr(Math.max(0, b)) }, { label: `${metro ? 50 : 40}% of basic`, value: inr(c) }];
  }),
  B("gratuity-calculator", "Gratuity Calculator", "Gratuity payable after 5+ years of service (Payment of Gratuity Act).", ["gratuity", "resignation", "retirement benefit"], [["sal", "Last monthly basic + DA", 50000, "₹"], ["yrs", "Years of service", 7, "years", 0.5]], ({ sal, yrs }) => {
    const y = Math.floor(yrs) + (yrs % 1 >= 0.5 ? 1 : 0);
    const g = Math.min(2000000, (15 * sal * y) / 26);
    return [{ label: "Gratuity", value: yrs < 5 ? "Not eligible (needs 5 years)" : inr(g) }, { label: "Counted years", value: String(y) }, { label: "Tax-free limit", value: "₹20,00,000" }];
  }),
  B("retirement-calculator", "Retirement Planner", "How big a corpus you need, and the monthly SIP to get there.", ["retirement", "fire", "corpus", "pension planning"], [["age", "Current age", 25], ["ret", "Retire at", 55], ["life", "Plan till age", 85], ["exp", "Monthly expenses today", 40000, "₹"], ["inf", "Inflation", 6, "%", 0.5], ["pre", "Return before retirement", 11, "%", 0.5], ["post", "Return after retirement", 7, "%", 0.5]], ({ age, ret, life, exp, inf, pre, post }) => {
    const yrs = ret - age, e = exp * 12 * Math.pow(1 + inf / 100, yrs);
    const real = (1 + post / 100) / (1 + inf / 100) - 1, n = life - ret;
    const corpus = real ? e * ((1 - Math.pow(1 + real, -n)) / real) * (1 + real) : e * n;
    const sip = (corpus * (pre / 1200)) / ((Math.pow(1 + pre / 1200, yrs * 12) - 1) * (1 + pre / 1200));
    return [{ label: "Corpus needed", value: inr(corpus) }, { label: "Monthly SIP needed", value: inr(sip) }, { label: "Expenses at retirement", value: `${inr(e / 12)} / month` }];
  }),
  B("inflation-calculator", "Inflation Calculator", "What today's money will be worth, or cost, in the future.", ["inflation", "purchasing power", "future value", "price rise"], [["amt", "Amount today", 100000, "₹"], ["inf", "Inflation", 6, "%", 0.1], ["t", "Years", 10]], ({ amt, inf, t }) => [{ label: "Future cost of same things", value: inr(amt * Math.pow(1 + inf / 100, t)) }, { label: "Future value of today's money", value: inr(amt / Math.pow(1 + inf / 100, t)) }, { label: "Value lost", value: `${nf((1 - 1 / Math.pow(1 + inf / 100, t)) * 100)}%` }]),
  B("cagr-calculator", "CAGR Calculator", "Compound annual growth rate between a start and end value.", ["cagr", "growth rate", "annualised return", "stock return"], [["a", "Start value", 100000, "₹"], ["b", "End value", 250000, "₹"], ["t", "Years", 5, "years", 0.5]], ({ a, b, t }) => [{ label: "CAGR", value: `${nf((Math.pow(b / a, 1 / t) - 1) * 100)}%` }, { label: "Absolute return", value: `${nf(((b - a) / a) * 100)}%` }, { label: "Money multiplied", value: `${nf(b / a)}×` }]),
  B("roi-calculator", "ROI Calculator", "Return on investment, total and per year.", ["roi", "return on investment", "profit percentage"], [["inv", "Amount invested", 50000, "₹"], ["ret", "Amount returned", 65000, "₹"], ["t", "Period", 2, "years", 0.5]], ({ inv, ret, t }) => [{ label: "Profit", value: inr(ret - inv) }, { label: "ROI", value: `${nf(((ret - inv) / inv) * 100)}%` }, { label: "Annualised ROI", value: `${nf((Math.pow(ret / inv, 1 / t) - 1) * 100)}%` }]),
  B("break-even-calculator", "Break-Even Calculator", "Units you must sell to cover fixed costs, and the break-even revenue.", ["break even", "bep", "startup", "fixed cost", "contribution margin"], [["fc", "Fixed costs (monthly)", 50000, "₹"], ["price", "Price per unit", 500, "₹"], ["vc", "Variable cost per unit", 300, "₹"]], ({ fc, price, vc }) => {
    const cm = price - vc;
    if (cm <= 0) return "Price must be higher than the variable cost.";
    return [{ label: "Break-even units", value: Math.ceil(fc / cm).toLocaleString("en-IN") }, { label: "Break-even revenue", value: inr(Math.ceil(fc / cm) * price) }, { label: "Contribution margin", value: `${inr(cm)} (${nf((cm / price) * 100)}%)` }];
  }),
  B("discount-calculator", "Discount Calculator", "Final price after one or two stacked discounts, and what you save.", ["discount", "sale price", "offer", "percent off", "flat off"], [["mrp", "MRP", 2999, "₹"], ["d1", "Discount", 40, "%"], ["d2", "Extra discount", 10, "%"]], ({ mrp, d1, d2 }) => {
    const p = mrp * (1 - d1 / 100) * (1 - d2 / 100);
    return [{ label: "You pay", value: inr(p) }, { label: "You save", value: inr(mrp - p) }, { label: "Effective discount", value: `${nf(((mrp - p) / mrp) * 100)}%` }];
  }),
  B("bill-split-calculator", "Bill Split & Tip", "Split a restaurant bill with tip and tax among friends.", ["split bill", "tip", "restaurant", "share expense", "per person"], [["bill", "Bill amount", 2400, "₹"], ["tip", "Tip", 10, "%"], ["tax", "Tax / service charge", 5, "%"], ["n", "People", 4]], ({ bill, tip, tax, n }) => {
    const tot = bill * (1 + tip / 100 + tax / 100);
    return [{ label: "Each person pays", value: inr(tot / n) }, { label: "Total", value: inr(tot) }, { label: "Tip", value: inr((bill * tip) / 100) }];
  }),
  B("sales-tax-calculator", "VAT / Sales Tax Calculator", "Add or remove VAT or sales tax at any rate (for non-GST countries).", ["vat", "sales tax", "tax inclusive", "uk vat", "us sales tax"], [["amt", "Amount", 1000], ["rate", "Tax rate", 20, "%", 0.25], sel("mode", "Amount is", "ex", [["ex", "Before tax"], ["inc", "Including tax"]])], ({ amt, rate, _o }) => {
    const net = _o.mode === "inc" ? amt / (1 + rate / 100) : amt;
    return [{ label: "Net", value: nf(net) }, { label: "Tax", value: nf(net * (rate / 100)) }, { label: "Gross", value: nf(net * (1 + rate / 100)) }];
  }),
  B("depreciation-calculator", "Depreciation Calculator", "Straight-line or written-down value depreciation, year by year.", ["depreciation", "slm", "wdv", "asset value", "accounting"], [["cost", "Asset cost", 100000, "₹"], ["salv", "Salvage value", 10000, "₹"], ["life", "Useful life", 5, "years"], sel("m", "Method", "slm", [["slm", "Straight line (SLM)"], ["wdv", "Written down value (WDV)"]])], ({ cost, salv, life, _o }) => {
    const out: Stat[] = [];
    let v = cost;
    const rate = 1 - Math.pow(salv / cost || 0.0001, 1 / life);
    for (let y = 1; y <= life; y++) {
      const d = _o.m === "slm" ? (cost - salv) / life : v * rate;
      v -= d;
      out.push({ label: `Year ${y}`, value: `−${inr(d)} → ${inr(v)}` });
    }
    if (_o.m === "wdv") out.unshift({ label: "WDV rate", value: `${nf(rate * 100)}%` });
    return out;
  }),
  B("hourly-salary-calculator", "Hourly ↔ Salary Converter", "Turn an hourly rate into monthly and yearly pay, or the other way.", ["hourly rate", "salary to hourly", "per hour", "wage"], [["amt", "Amount", 500, "₹"], sel("per", "Per", "hour", ["hour", "day", "week", "month", "year"]), ["h", "Hours per day", 8], ["d", "Days per week", 5]], ({ amt, h, d, _o }) => {
    const perHour = { hour: amt, day: amt / h, week: amt / (h * d), month: (amt * 12) / (52 * h * d), year: amt / (52 * h * d) }[String(_o.per) as "hour"];
    return [{ label: "Hourly", value: inr(perHour) }, { label: "Daily", value: inr(perHour * h) }, { label: "Weekly", value: inr(perHour * h * d) }, { label: "Monthly", value: inr((perHour * h * d * 52) / 12) }, { label: "Yearly", value: inr(perHour * h * d * 52) }];
  }),
  B("freelance-rate-calculator", "Freelance Rate Calculator", "What to charge per hour to hit your target income after costs and time off.", ["freelance", "hourly rate", "pricing", "consultant rate"], [["income", "Target yearly income", 1200000, "₹"], ["cost", "Yearly expenses", 120000, "₹"], ["weeks", "Working weeks / year", 46], ["hours", "Billable hours / week", 25], ["tax", "Tax rate", 10, "%"]], ({ income, cost, weeks, hours, tax }) => {
    const need = (income + cost) / (1 - tax / 100), rate = need / (weeks * hours);
    return [{ label: "Charge per hour", value: inr(rate) }, { label: "Per day (8 h)", value: inr(rate * 8) }, { label: "Revenue needed", value: inr(need) }];
  }),
  B("sukanya-samriddhi-calculator", "Sukanya Samriddhi Calculator", "SSY maturity for a girl child: 15 years of deposits, matures at 21.", ["sukanya samriddhi", "ssy", "girl child", "savings scheme"], [["y", "Yearly deposit", 50000, "₹"], ["r", "Interest rate", 8.2, "%", 0.1], ["age", "Girl's age now", 2]], ({ y, r }) => {
    let b = 0;
    for (let i = 1; i <= 21; i++) b = (b + (i <= 15 ? Math.min(150000, y) : 0)) * (1 + r / 100);
    return [{ label: "Maturity value", value: inr(b) }, { label: "Total deposited", value: inr(Math.min(150000, y) * 15) }, { label: "Interest earned", value: inr(b - Math.min(150000, y) * 15) }];
  }),
  B("swp-calculator", "SWP Calculator", "Systematic withdrawal: how long your corpus lasts with monthly withdrawals.", ["swp", "systematic withdrawal", "monthly income", "retirement income"], [["c", "Corpus", 5000000, "₹"], ["w", "Monthly withdrawal", 30000, "₹"], ["r", "Expected return", 8, "%", 0.5], ["t", "Years", 20]], ({ c, w, r, t }) => {
    let b = c, months = 0;
    for (; months < t * 12 && b > 0; months++) b = b * (1 + r / 1200) - w;
    return [{ label: "Balance after period", value: b > 0 ? inr(b) : "₹0" }, { label: "Total withdrawn", value: inr(w * months) }, { label: "Money lasts", value: b > 0 ? `${t}+ years` : `${Math.floor(months / 12)} y ${months % 12} m` }];
  }),
  B("loan-prepayment-calculator", "Loan Prepayment Savings", "How much interest and how many EMIs a part-prepayment saves.", ["prepayment", "home loan", "part payment", "foreclose", "save interest"], [["p", "Outstanding loan", 3000000, "₹"], ["r", "Interest rate", 8.5, "%", 0.05], ["n", "Remaining tenure", 20, "years"], ["pre", "Prepayment now", 300000, "₹"]], ({ p, r, n, pre }) => {
    const i = r / 1200, e = emi(p, i, n * 12);
    const months = (bal: number) => Math.ceil(-Math.log(1 - (bal * i) / e) / Math.log(1 + i));
    const m2 = months(p - pre), saved = e * n * 12 - (e * m2 + pre);
    return [{ label: "EMI (unchanged)", value: inr(e) }, { label: "Interest saved", value: inr(saved) }, { label: "Tenure cut by", value: `${Math.floor((n * 12 - m2) / 12)} y ${(n * 12 - m2) % 12} m` }, { label: "Or, new EMI for same tenure", value: inr(emi(p - pre, i, n * 12)) }];
  }),
  B("rent-vs-buy-calculator", "Rent vs Buy Calculator", "Compare total wealth after N years if you rent and invest, or buy a home.", ["rent vs buy", "buy house", "home loan or rent", "property"], [["price", "Home price", 6000000, "₹"], ["down", "Down payment", 20, "%"], ["rate", "Loan rate", 8.5, "%", 0.05], ["rent", "Monthly rent", 20000, "₹"], ["appr", "Home price growth", 5, "%", 0.5], ["inv", "Investment return", 11, "%", 0.5], ["yrs", "Years", 15]], ({ price, down, rate, rent, appr, inv, yrs }) => {
    const loan = price * (1 - down / 100), e = emi(loan, rate / 1200, 20 * 12);
    let bal = loan, invest = price * (down / 100), r = rent;
    for (let m = 1; m <= yrs * 12; m++) {
      bal = bal * (1 + rate / 1200) - e;
      invest = invest * (1 + inv / 1200) + Math.max(0, e - r);
      if (m % 12 === 0) r *= 1.05;
    }
    const buy = price * Math.pow(1 + appr / 100, yrs) - Math.max(0, bal);
    return [{ label: "Buy: home equity", value: inr(buy) }, { label: "Rent: investments", value: inr(invest) }, { label: "Better choice", value: buy > invest ? "Buying" : "Renting + investing" }, { label: "EMI (20-year loan)", value: inr(e) }];
  }),
  B("stock-average-calculator", "Stock Average Calculator", "Average buy price after buying more shares at different prices.", ["average price", "stock average", "averaging down", "share average"], [["q1", "Shares bought (1st)", 10], ["p1", "Price (1st)", 1500, "₹"], ["q2", "Shares bought (2nd)", 10], ["p2", "Price (2nd)", 1200, "₹"], ["cmp", "Current price", 1350, "₹"]], ({ q1, p1, q2, p2, cmp }) => {
    const q = q1 + q2, avg = (q1 * p1 + q2 * p2) / q;
    return [{ label: "Average price", value: inr(avg) }, { label: "Total shares", value: String(q) }, { label: "Invested", value: inr(avg * q) }, { label: "P&L at current price", value: `${inr((cmp - avg) * q)} (${nf(((cmp - avg) / avg) * 100)}%)` }];
  }),
  B("capital-gains-calculator", "Capital Gains Tax (Equity)", "STCG 20% / LTCG 12.5% above ₹1.25 lakh on listed shares and equity funds.", ["capital gains", "ltcg", "stcg", "share tax", "mutual fund tax"], [["buy", "Buy value", 200000, "₹"], ["sell", "Sell value", 350000, "₹"], ["months", "Held for", 18, "months"]], ({ buy, sell, months }) => {
    const g = sell - buy, lt = months > 12;
    const tax = g <= 0 ? 0 : lt ? Math.max(0, g - 125000) * 0.125 : g * 0.2;
    return [{ label: "Gain", value: inr(g) }, { label: "Type", value: lt ? "Long-term (LTCG)" : "Short-term (STCG)" }, { label: "Tax (+4% cess)", value: inr(tax * 1.04) }, { label: "Post-tax profit", value: inr(g - tax * 1.04) }];
  }),
  B("budget-planner", "50/30/20 Budget Planner", "Split your take-home pay into needs, wants and savings.", ["budget", "50 30 20", "monthly budget", "personal finance", "savings rule"], [["inc", "Monthly take-home", 50000, "₹"], ["n", "Needs", 50, "%"], ["w", "Wants", 30, "%"], ["s", "Savings", 20, "%"]], ({ inc, n, w, s }) => [{ label: "Needs (rent, food, bills)", value: inr((inc * n) / 100) }, { label: "Wants (fun, shopping)", value: inr((inc * w) / 100) }, { label: "Savings & investing", value: inr((inc * s) / 100) }, { label: "Emergency fund target (6 months)", value: inr(((inc * n) / 100) * 6) }]),
  B("savings-goal-calculator", "Savings Goal Calculator", "How much to save each month to reach a goal by a date.", ["savings goal", "target", "save for", "goal planning"], [["goal", "Goal amount", 500000, "₹"], ["have", "Already saved", 50000, "₹"], ["m", "Months", 24], ["r", "Return", 7, "%", 0.5]], ({ goal, have, m, r }) => {
    const i = r / 1200, rest = goal - have * Math.pow(1 + i, m), pm = rest > 0 ? (i ? (rest * i) / (Math.pow(1 + i, m) - 1) : rest / m) : 0;
    return [{ label: "Save per month", value: inr(pm) }, { label: "Total you put in", value: inr(pm * m + have) }, { label: "Growth earned", value: inr(goal - pm * m - have) }];
  }),
  B("gold-price-calculator", "Gold Price by Karat", "Price for 24K, 22K, 18K and 14K gold with making charges and GST.", ["gold price", "22k", "24k", "jewellery", "making charges", "karat"], [["p24", "24K price per gram", 7800, "₹"], ["g", "Weight", 10, "grams", 0.1], sel("k", "Purity", "22", ["24", "22", "18", "14"]), ["mk", "Making charges", 12, "%"]], ({ p24, g, k, mk }) => {
    const base = p24 * (k / 24) * g, make = (base * mk) / 100;
    return [{ label: `${k}K price / gram`, value: inr(p24 * (k / 24)) }, { label: "Gold value", value: inr(base) }, { label: "Making charges", value: inr(make) }, { label: "GST 3%", value: inr((base + make) * 0.03) }, { label: "Total", value: inr((base + make) * 1.03) }];
  }),
  B("credit-card-interest", "Credit Card Interest Calculator", "What paying only the minimum costs you, and how long it takes.", ["credit card", "minimum due", "interest", "debt"], [["bal", "Outstanding", 50000, "₹"], ["apr", "Monthly interest", 3.6, "%", 0.1], ["min", "Minimum payment", 5, "%"]], ({ bal, apr, min }) => {
    let b = bal, m = 0, paid = 0;
    while (b > 1 && m < 600) {
      b *= 1 + apr / 100;
      const p = Math.max(200, (b * min) / 100);
      paid += Math.min(p, b);
      b -= p;
      m++;
    }
    return [{ label: "Months to clear", value: m >= 600 ? "50+ years" : `${Math.floor(m / 12)} y ${m % 12} m` }, { label: "Total paid", value: inr(paid) }, { label: "Interest paid", value: inr(paid - bal) }, { label: "Yearly rate (APR)", value: `${nf(apr * 12)}%` }];
  }),
];

/* ======================= Utilities: units ======================= */
type Pair = [id: string, name: string, from: string, to: string, f: (x: number) => number, def: number, kw: string[]];
const PAIRS: Pair[] = [
  ["cm-to-inches", "CM to Inches", "cm", "in", (x) => x / 2.54, 30, ["height"]],
  ["inches-to-cm", "Inches to CM", "in", "cm", (x) => x * 2.54, 12, ["screen size"]],
  ["kg-to-lbs", "KG to Pounds", "kg", "lb", (x) => x / 0.45359237, 60, ["weight"]],
  ["lbs-to-kg", "Pounds to KG", "lb", "kg", (x) => x * 0.45359237, 150, ["weight"]],
  ["km-to-miles", "KM to Miles", "km", "mi", (x) => x / 1.609344, 10, ["distance", "running"]],
  ["miles-to-km", "Miles to KM", "mi", "km", (x) => x * 1.609344, 5, ["distance"]],
  ["feet-to-meters", "Feet to Meters", "ft", "m", (x) => x * 0.3048, 10, ["length"]],
  ["meters-to-feet", "Meters to Feet", "m", "ft", (x) => x / 0.3048, 3, ["length"]],
  ["celsius-to-fahrenheit", "Celsius to Fahrenheit", "°C", "°F", (x) => (x * 9) / 5 + 32, 37, ["temperature", "fever"]],
  ["fahrenheit-to-celsius", "Fahrenheit to Celsius", "°F", "°C", (x) => ((x - 32) * 5) / 9, 98.6, ["temperature", "body temperature"]],
  ["acres-to-cents", "Acres to Cents", "acre", "cent", (x) => x * 100, 1, ["land", "plot", "kerala", "tamil nadu"]],
  ["cents-to-sqft", "Cents to Square Feet", "cent", "sq ft", (x) => x * 435.6, 5, ["land", "plot area"]],
  ["sqft-to-sqm", "Square Feet to Square Meters", "sq ft", "m²", (x) => x * 0.09290304, 1200, ["flat area", "carpet area"]],
  ["sqm-to-sqft", "Square Meters to Square Feet", "m²", "sq ft", (x) => x / 0.09290304, 100, ["area"]],
  ["hectares-to-acres", "Hectares to Acres", "ha", "acre", (x) => x * 2.4710538, 1, ["land", "farm"]],
  ["gaj-to-sqft", "Gaj (Sq Yard) to Square Feet", "gaj", "sq ft", (x) => x * 9, 100, ["plot", "north india", "square yard"]],
  ["liters-to-gallons", "Liters to Gallons (US)", "L", "gal", (x) => x / 3.785411784, 10, ["volume", "fuel"]],
  ["gallons-to-liters", "Gallons (US) to Liters", "gal", "L", (x) => x * 3.785411784, 5, ["volume"]],
  ["ml-to-cups", "ML to Cups", "ml", "cups", (x) => x / 240, 500, ["cooking", "baking"]],
  ["grams-to-ounces", "Grams to Ounces", "g", "oz", (x) => x / 28.349523125, 100, ["cooking", "weight"]],
  ["mb-to-gb", "MB to GB", "MB", "GB", (x) => x / 1024, 2048, ["data", "storage"]],
  ["gb-to-mb", "GB to MB", "GB", "MB", (x) => x * 1024, 2, ["data", "storage"]],
  ["kmph-to-mph", "KM/H to MPH", "km/h", "mph", (x) => x / 1.609344, 100, ["speed"]],
  ["mph-to-kmph", "MPH to KM/H", "mph", "km/h", (x) => x * 1.609344, 60, ["speed"]],
];
const units: Tool[] = [
  ...PAIRS.map(([id, name, from, to, f, def, kw]) =>
    U(id, `${name} Converter`, `Convert ${from} to ${to} instantly, with a handy table.`, [name.toLowerCase(), `${from} to ${to}`, ...kw], [["x", `Value (${from})`, def, from, 0.01]], ({ x }) => {
      const steps = [0.25, 0.5, 1, 2, 5, 10].map((k) => +(x * k).toPrecision(6));
      return [{ label: `${x} ${from}`, value: `${nf(f(x), 4)} ${to}` }, ...steps.filter((s) => s !== x).map((s) => ({ label: `${s} ${from}`, value: `${nf(f(s), 4)} ${to}` }))];
    }),
  ),
  U("height-converter", "Height Converter (ft/in ↔ cm)", "5 ft 8 in ↔ 172.7 cm, for forms, visas and matrimony profiles.", ["height", "feet inches to cm", "cm to feet"], [["ft", "Feet", 5], ["inch", "Inches", 8, "in", 0.5], ["cm", "or CM (overrides)", 0, "cm", 0.5]], ({ ft, inch, cm }) => {
    const c = cm > 0 ? cm : (ft * 12 + inch) * 2.54, ti = c / 2.54;
    return [{ label: "Centimetres", value: `${nf(c, 1)} cm` }, { label: "Feet & inches", value: `${Math.floor(ti / 12)} ft ${nf(ti % 12, 1)} in` }, { label: "Metres", value: `${nf(c / 100, 2)} m` }];
  }),
];

/* ======================= Utilities: everyday ======================= */
const pad = (n: number) => String(n).padStart(2, "0");
const parseDate = (s: unknown) => {
  const d = /\d:\d/.test(String(s)) ? new Date(String(s)) : calendarDay(s);
  if (isNaN(d.getTime())) throw new Error("Use dates like 2026-12-31 (or “today”).");
  return d;
};
const ZONES = ["Asia/Kolkata", "UTC", "Europe/London", "Europe/Berlin", "America/New_York", "America/Chicago", "America/Los_Angeles", "Asia/Dubai", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "Asia/Riyadh", "Asia/Dhaka", "Asia/Karachi", "Africa/Lagos", "America/Toronto"];
const rand = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const everyday: Tool[] = [
  textStats({ id: "time-zone-converter", name: "Time Zone Converter", category: "utilities", blurb: "A time in India shown in London, New York, Dubai, Tokyo and more.", keywords: ["time zone", "ist to est", "world clock", "meeting time", "gmt"], sample: "today 18:30", placeholder: "Date & time, e.g. 2026-12-25 18:30", fn: (t, o) => {
    const m = t.trim().match(/(\d{4}-\d{2}-\d{2})?\s*(\d{1,2}):(\d{2})/);
    const base = m?.[1] ? new Date(`${m[1]}T00:00:00Z`) : new Date();
    const [h, mi] = m ? [+m[2], +m[3]] : [new Date().getHours(), new Date().getMinutes()];
    const from = String(o.from);
    const guess = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), h, mi);
    const off = (tz: string, at: number) => {
      const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(at));
      const g = (k: string) => +p.find((x) => x.type === k)!.value;
      return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - at;
    };
    const instant = guess - off(from, guess);
    return ZONES.map((z) => ({ label: z.split("/").pop()!.replace(/_/g, " ") + (z === from ? " (from)" : ""), value: new Date(instant).toLocaleString("en-IN", { timeZone: z, weekday: "short", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) }));
  }, options: [sel("from", "Time is in", "Asia/Kolkata", ZONES)] }),
  textStats({ id: "date-calculator", name: "Add / Subtract Days from a Date", category: "utilities", blurb: "What date is 90 days from today? Or 6 months before an exam?", keywords: ["add days", "date calculator", "days from today", "due date", "subtract days"], sample: "today", placeholder: "Start date (YYYY-MM-DD or today)", fn: (t, o) => {
    const d = parseDate(t), sign = o.op === "sub" ? -1 : 1, r = new Date(d);
    r.setFullYear(r.getFullYear() + sign * Number(o.y));
    r.setMonth(r.getMonth() + sign * Number(o.m));
    r.setDate(r.getDate() + sign * Number(o.d));
    return [{ label: "Result", value: r.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) }, { label: "ISO", value: `${r.getFullYear()}-${pad(r.getMonth() + 1)}-${pad(r.getDate())}` }, { label: "Days between", value: String(Math.round(Math.abs(r.getTime() - d.getTime()) / 86400000)) }];
  }, options: [sel("op", "Operation", "add", [["add", "Add"], ["sub", "Subtract"]]), { key: "y", label: "Years", type: "number", default: 0 }, { key: "m", label: "Months", type: "number", default: 0 }, { key: "d", label: "Days", type: "number", default: 90 }] }),
  textStats({ id: "working-days-calculator", name: "Working Days Calculator", category: "utilities", blurb: "Business days between two dates, skipping weekends (and Saturdays if you like).", keywords: ["working days", "business days", "weekdays", "excluding weekends"], sample: "today\n2027-03-31", placeholder: "Start date\nEnd date", fn: (t, o) => {
    const [a, b] = t.split(/\n|,/).map(parseDate);
    if (!b) throw new Error("Enter a start and end date on two lines.");
    let w = 0, total = 0;
    for (let d = new Date(Math.min(+a, +b)); d <= new Date(Math.max(+a, +b)); d.setDate(d.getDate() + 1)) {
      total++;
      const day = d.getDay();
      if (day !== 0 && !(o.sat && day === 6)) w++;
    }
    return [{ label: "Working days", value: String(w) }, { label: "Calendar days", value: String(total) }, { label: "Weekend days", value: String(total - w) }, { label: "Working weeks", value: nf(w / (o.sat ? 5 : 6), 1) }];
  }, options: [{ key: "sat", label: "Saturday is a holiday", type: "toggle", default: true }] }),
  textStats({ id: "week-number", name: "Week Number & Day of Year", category: "utilities", blurb: "ISO week number, day of the year and quarter for any date.", keywords: ["week number", "iso week", "day of year", "which week", "quarter"], sample: "today", placeholder: "YYYY-MM-DD or today", fn: (t) => {
    const d = parseDate(t);
    const u = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    u.setUTCDate(u.getUTCDate() + 4 - (u.getUTCDay() || 7));
    const wk = Math.ceil(((+u - Date.UTC(u.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
    const doy = Math.round((+new Date(d.getFullYear(), d.getMonth(), d.getDate()) - +new Date(d.getFullYear(), 0, 0)) / 86400000);
    const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return [{ label: "ISO week", value: `W${wk}` }, { label: "Day of year", value: `${doy} / ${leap(d.getFullYear()) ? 366 : 365}` }, { label: "Weekday", value: d.toLocaleDateString("en-IN", { weekday: "long" }) }, { label: "Quarter", value: `Q${Math.floor(d.getMonth() / 3) + 1}` }, { label: "Leap year?", value: leap(d.getFullYear()) ? "Yes" : "No" }, { label: "Days left in year", value: String((leap(d.getFullYear()) ? 366 : 365) - doy) }];
  } }),
  textStats({ id: "countdown-calculator", name: "Days Until (Countdown)", category: "utilities", blurb: "Days, weeks and hours left until an exam, birthday or trip.", keywords: ["countdown", "days until", "days left", "how many days", "exam countdown"], sample: "2027-03-01", placeholder: "Target date, YYYY-MM-DD", fn: (t) => {
    const d = parseDate(t), ms = +d - Date.now(), days = Math.round((+new Date(d.getFullYear(), d.getMonth(), d.getDate()) - +calendarDay("today")) / 86400000);
    return [{ label: days >= 0 ? "Days left" : "Days ago", value: nf(Math.abs(days), 0) }, { label: "Weeks", value: nf(Math.abs(days) / 7, 1) }, { label: "Hours", value: nf(Math.abs(ms) / 3600000, 0) }, { label: "Weekends in between", value: String(Math.floor(Math.abs(days) / 7)) }, { label: "Date", value: d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) }];
  } }),
  U("random-number-generator", "Random Number Generator", "Fair random numbers in any range, with or without repeats.", ["random number", "rng", "lottery", "pick a number"], [["min", "From", 1], ["max", "To", 100], ["n", "How many", 5], sel("uniq", "Repeats", "no", [["no", "No repeats"], ["yes", "Allow repeats"]])], ({ min, max, n, _o }) => {
    const span = max - min + 1;
    if (span <= 0) return "“To” must be bigger than “From”.";
    const out = new Set<number>(), arr: number[] = [];
    while ((_o.uniq === "no" ? out.size : arr.length) < Math.min(n, _o.uniq === "no" ? span : 1e5)) {
      const x = min + rand(span);
      _o.uniq === "no" ? out.add(x) : arr.push(x);
    }
    return (_o.uniq === "no" ? [...out] : arr).join(", ");
  }),
  U("dice-roller", "Dice Roller", "Roll any number of dice (d4–d100) with totals.", ["dice", "roll dice", "d20", "board game"], [["n", "Dice", 2], sel("d", "Sides", "6", ["4", "6", "8", "10", "12", "20", "100"])], ({ n, d }) => {
    const r = Array.from({ length: Math.min(100, n) }, () => 1 + rand(d));
    return [{ label: "Rolls", value: r.map((x) => ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"][d === 6 ? x : 0] || x).join("  ") }, { label: "Total", value: String(r.reduce((a, b) => a + b, 0)) }];
  }),
  U("coin-flip", "Coin Flip", "Heads or tails? Flip one coin or a hundred.", ["coin toss", "heads or tails", "flip a coin", "toss"], [["n", "Flips", 1]], ({ n }) => {
    const r = Array.from({ length: Math.min(1000, n) }, () => (rand(2) ? "Heads" : "Tails"));
    const h = r.filter((x) => x === "Heads").length;
    return n === 1 ? `🪙 ${r[0]}!` : [{ label: "Heads", value: String(h) }, { label: "Tails", value: String(r.length - h) }, { label: "Sequence", value: r.map((x) => x[0]).join("") }];
  }),
  textTool({ id: "team-generator", name: "Random Team Generator", category: "utilities", blurb: "Split a list of names into fair random teams or groups.", keywords: ["team generator", "random groups", "split into teams", "group maker", "project groups"], sample: "Asha\nRavi\nMeena\nArjun\nFatima\nKarthik\nPriya\nRohan", placeholder: "One name per line", options: [{ key: "n", label: "Number of teams", type: "number", min: 2, default: 2 }], fn: (t, o) => {
    const names = t.split("\n").map((s) => s.trim()).filter(Boolean);
    for (let i = names.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [names[i], names[j]] = [names[j], names[i]];
    }
    const k = Math.max(2, Number(o.n)), teams: string[][] = Array.from({ length: k }, () => []);
    names.forEach((n, i) => teams[i % k].push(n));
    return teams.map((tm, i) => `Team ${i + 1}\n${tm.map((x) => `• ${x}`).join("\n")}`).join("\n\n");
  } }),
  U("fuel-cost-calculator", "Fuel Cost & Mileage Calculator", "Trip fuel cost, cost per km and cost split per person.", ["fuel cost", "petrol cost", "mileage", "trip cost", "diesel"], [["km", "Distance", 350, "km"], ["kmpl", "Mileage", 15, "km/l", 0.5], ["price", "Fuel price", 102, "₹/l", 0.5], ["n", "People", 1]], ({ km, kmpl, price, n }) => {
    const c = (km / kmpl) * price;
    return [{ label: "Fuel needed", value: `${nf(km / kmpl)} L` }, { label: "Trip cost", value: inr(c) }, { label: "Per km", value: `₹${nf(c / km)}` }, { label: "Per person", value: inr(c / n) }, { label: "Round trip", value: inr(c * 2) }];
  }),
  U("speed-distance-time", "Speed, Distance & Time", "Enter any two and get the third.", ["speed", "distance", "time", "travel time", "average speed"], [["s", "Speed (0 = solve)", 60, "km/h", 0.1], ["d", "Distance (0 = solve)", 150, "km", 0.1], ["t", "Time (0 = solve)", 0, "hours", 0.05]], ({ s, d, t }) => {
    if (!t) return [{ label: "Time", value: `${Math.floor(d / s)} h ${Math.round(((d / s) % 1) * 60)} min` }];
    if (!d) return [{ label: "Distance", value: `${nf(s * t)} km` }];
    return [{ label: "Speed", value: `${nf(d / t)} km/h` }];
  }),
  U("unit-price-calculator", "Which Pack Is Cheaper?", "Compare price per kg / litre / unit across two pack sizes.", ["unit price", "price per kg", "best value", "grocery", "compare price"], [["p1", "Pack A price", 120, "₹"], ["q1", "Pack A size", 500, "g / ml / pcs"], ["p2", "Pack B price", 210, "₹"], ["q2", "Pack B size", 1000, "g / ml / pcs"]], ({ p1, q1, p2, q2 }) => {
    const a = p1 / q1, b = p2 / q2;
    return [{ label: "Pack A per 1000", value: inr(a * 1000) }, { label: "Pack B per 1000", value: inr(b * 1000) }, { label: "Better value", value: a === b ? "Same" : a < b ? `Pack A (${nf(((b - a) / b) * 100)}% cheaper)` : `Pack B (${nf(((a - b) / a) * 100)}% cheaper)` }];
  }),
  textStats({ id: "time-duration-calculator", name: "Time Duration Calculator", category: "utilities", blurb: "Add up times like 1:45 + 2:30 + 0:50, or find the gap between two clock times.", keywords: ["add time", "hours minutes", "time sheet", "duration", "total hours"], sample: "1:45\n2:30\n0:50", placeholder: "Durations (h:mm), one per line — or two clock times like 09:15 - 17:40", fn: (t) => {
    const toM = (s: string) => {
      const [h, m = "0"] = s.trim().split(/[:.]/);
      return +h * 60 + +m;
    };
    const f = (m: number) => `${Math.floor(Math.abs(m) / 60)} h ${Math.abs(m) % 60} min`;
    const range = t.match(/(\d{1,2}[:.]\d{2})\s*(?:-|to|–)\s*(\d{1,2}[:.]\d{2})/);
    if (range) {
      let d = toM(range[2]) - toM(range[1]);
      if (d < 0) d += 1440;
      return [{ label: "Duration", value: f(d) }, { label: "Decimal hours", value: nf(d / 60) }];
    }
    const tot = t.split(/\n|\+|,/).filter((s) => s.trim()).reduce((a, s) => a + toM(s), 0);
    return [{ label: "Total", value: f(tot) }, { label: "Decimal hours", value: nf(tot / 60) }, { label: "Minutes", value: String(tot) }];
  } }),
  U("shoe-size-converter", "Shoe Size Converter", "India/UK, US, EU and foot length in cm.", ["shoe size", "uk to us", "eu size", "footwear size"], [["uk", "India / UK size", 8, "", 0.5], sel("g", "For", "m", [["m", "Men"], ["w", "Women"]])], ({ uk, _o }) => [{ label: "India / UK", value: String(uk) }, { label: "US", value: String(uk + (_o.g === "w" ? 2 : 1)) }, { label: "EU", value: String(Math.round((uk + (_o.g === "w" ? 2.5 : 1.5)) * 1.27 + 31.5)) }, { label: "Foot length", value: `${nf((uk + 23) * 0.846 + 0.5 * 0, 1)} cm` }]),
  U("bmi-calculator", "BMI Calculator", "Body mass index with the Asian-Indian cut-offs and a healthy weight range.", ["bmi", "body mass index", "healthy weight", "obesity"], [["w", "Weight", 65, "kg", 0.1], ["h", "Height", 170, "cm", 0.5]], ({ w, h }) => {
    const m = h / 100, b = w / (m * m);
    const cat = b < 18.5 ? "Underweight" : b < 23 ? "Normal (Asian cut-off)" : b < 25 ? "Overweight" : "Obese";
    return [{ label: "BMI", value: nf(b, 1) }, { label: "Category", value: cat }, { label: "Healthy weight", value: `${nf(18.5 * m * m, 1)} – ${nf(22.9 * m * m, 1)} kg` }];
  }),
  U("calorie-calculator", "Calorie (TDEE) Calculator", "Daily calories to maintain, lose or gain weight (Mifflin-St Jeor).", ["calories", "tdee", "bmr", "diet", "weight loss"], [["w", "Weight", 65, "kg", 0.1], ["h", "Height", 170, "cm"], ["age", "Age", 20], sel("sex", "Sex", "m", [["m", "Male"], ["f", "Female"]]), sel("act", "Activity", "1.55", [["1.2", "Sitting most of the day"], ["1.375", "Light exercise"], ["1.55", "Exercise 3–5 days"], ["1.725", "Hard exercise daily"]])], ({ w, h, age, act, _o }) => {
    const bmr = 10 * w + 6.25 * h - 5 * age + (_o.sex === "m" ? 5 : -161), t = bmr * act;
    return [{ label: "BMR", value: `${nf(bmr, 0)} kcal` }, { label: "Maintain", value: `${nf(t, 0)} kcal / day` }, { label: "Lose ~0.5 kg/week", value: `${nf(t - 500, 0)} kcal` }, { label: "Gain ~0.5 kg/week", value: `${nf(t + 500, 0)} kcal` }, { label: "Protein target", value: `${nf(w * 1.6, 0)} g / day` }];
  }),
  U("water-intake-calculator", "Water Intake Calculator", "How much water to drink a day for your weight, activity and climate.", ["water intake", "hydration", "how much water"], [["w", "Weight", 65, "kg"], ["ex", "Exercise", 30, "min / day"], sel("hot", "Climate", "1", [["1", "Hot / humid"], ["0", "Mild"]])], ({ w, ex, hot }) => {
    const l = w * 0.033 + (ex / 30) * 0.35 + (hot ? 0.5 : 0);
    return [{ label: "Daily water", value: `${nf(l, 1)} L` }, { label: "Glasses (250 ml)", value: String(Math.ceil((l * 1000) / 250)) }];
  }),
  U("ideal-weight-calculator", "Ideal Body Weight", "Ideal weight by the Devine, Robinson and Miller formulas.", ["ideal weight", "healthy weight", "ibw"], [["h", "Height", 170, "cm"], sel("sex", "Sex", "m", [["m", "Male"], ["f", "Female"]])], ({ h, _o }) => {
    const inch = h / 2.54 - 60, m = _o.sex === "m";
    return [{ label: "Devine", value: `${nf((m ? 50 : 45.5) + 2.3 * inch, 1)} kg` }, { label: "Robinson", value: `${nf((m ? 52 : 49) + (m ? 1.9 : 1.7) * inch, 1)} kg` }, { label: "Miller", value: `${nf((m ? 56.2 : 53.1) + (m ? 1.41 : 1.36) * inch, 1)} kg` }];
  }),
  U("body-fat-calculator", "Body Fat % (Navy Method)", "Estimate body fat from a tape measure: neck, waist (and hip for women).", ["body fat", "fat percentage", "navy method", "fitness"], [["h", "Height", 170, "cm"], ["neck", "Neck", 37, "cm", 0.5], ["waist", "Waist", 82, "cm", 0.5], ["hip", "Hip (women)", 95, "cm", 0.5], sel("sex", "Sex", "m", [["m", "Male"], ["f", "Female"]])], ({ h, neck, waist, hip, _o }) => {
    const bf = _o.sex === "m" ? 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(h)) - 450 : 495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(h)) - 450;
    const cat = _o.sex === "m" ? (bf < 6 ? "Essential" : bf < 14 ? "Athletic" : bf < 18 ? "Fit" : bf < 25 ? "Average" : "High") : bf < 14 ? "Essential" : bf < 21 ? "Athletic" : bf < 25 ? "Fit" : bf < 32 ? "Average" : "High";
    return [{ label: "Body fat", value: `${nf(bf, 1)}%` }, { label: "Category", value: cat }];
  }),
];

/* ======================= Student: maths & science ======================= */
// Safe expression evaluator (no eval): numbers, + - * / ^ %, parentheses, functions, constants, factorial.
export function evaluate(expr: string, deg = false): number {
  const toks = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, "pi").match(/\d*\.?\d+(?:e[+-]?\d+)?|[a-z]+|\*\*|[-+*/^%()!,]/gi);
  if (!toks) throw new Error("Type an expression like 2*(3+4)^2 or sin(30).");
  let i = 0;
  const ang = (x: number) => (deg ? (x * Math.PI) / 180 : x), inv = (x: number) => (deg ? (x * 180) / Math.PI : x);
  const fact = (n: number) => {
    if (n < 0 || n % 1 || n > 170) throw new Error("Factorial needs a whole number 0–170.");
    let r = 1;
    for (let k = 2; k <= n; k++) r *= k;
    return r;
  };
  const F: Record<string, (x: number) => number> = { sin: (x) => Math.sin(ang(x)), cos: (x) => Math.cos(ang(x)), tan: (x) => Math.tan(ang(x)), asin: (x) => inv(Math.asin(x)), acos: (x) => inv(Math.acos(x)), atan: (x) => inv(Math.atan(x)), sqrt: Math.sqrt, cbrt: Math.cbrt, log: Math.log10, ln: Math.log, abs: Math.abs, exp: Math.exp, round: Math.round, floor: Math.floor, ceil: Math.ceil };
  const K: Record<string, number> = { pi: Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2 };
  const peek = () => toks[i], next = () => toks[i++];
  const primary = (): number => {
    const t = next();
    if (t === undefined) throw new Error("Expression ends too early.");
    if (t === "(") {
      const v = add();
      if (next() !== ")") throw new Error("Missing )");
      return post(v);
    }
    if (t === "-") return -power();
    if (t === "+") return power();
    if (/^\d|^\./.test(t)) return post(Number(t));
    const lt = t.toLowerCase();
    if (lt in K) return post(K[lt]);
    if (lt in F) {
      const arg = peek() === "(" ? primary() : power();
      return post(F[lt](arg));
    }
    throw new Error(`Unknown “${t}”.`);
  };
  const post = (v: number): number => (peek() === "!" ? (next(), post(fact(v))) : v);
  const power = (): number => {
    const b = primary();
    if (peek() === "^" || peek() === "**") {
      next();
      return Math.pow(b, unary());
    }
    return b;
  };
  const unary = (): number => (peek() === "-" ? (next(), -unary()) : power());
  const mul = (): number => {
    let v = unary();
    while (["*", "/", "%"].includes(peek()) || (peek() && /^[\d(a-z.]/i.test(peek()))) {
      const op = /^[*/%]$/.test(peek()) ? next() : "*";
      const r = unary();
      v = op === "*" ? v * r : op === "/" ? v / r : v % r;
    }
    return v;
  };
  const add = (): number => {
    let v = mul();
    while (peek() === "+" || peek() === "-") v = next() === "+" ? v + mul() : v - mul();
    return v;
  };
  const v = add();
  if (i < toks.length) throw new Error(`Unexpected “${toks[i]}”.`);
  return v;
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const fmt = (x: number) => (Math.abs(x) > 1e12 || (Math.abs(x) < 1e-6 && x !== 0) ? x.toExponential(6) : String(Number(x.toPrecision(12))));
function det(m: number[][]): number {
  const n = m.length;
  if (n === 1) return m[0][0];
  if (n === 2) return m[0][0] * m[1][1] - m[0][1] * m[1][0];
  return m[0].reduce((s, v, j) => s + (j % 2 ? -1 : 1) * v * det(m.slice(1).map((r) => r.filter((_, k) => k !== j))), 0);
}
function solve(A: number[][], b: number[]): number[] {
  const n = A.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) throw new Error("No unique solution (the equations are dependent or inconsistent).");
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}
const matrix = (s: string) => s.trim().split("\n").filter((l) => l.trim()).map((l) => l.trim().split(/[\s,]+/).map(Number));
const ELEMENTS = "H,Hydrogen,1.008;He,Helium,4.0026;Li,Lithium,6.94;Be,Beryllium,9.0122;B,Boron,10.81;C,Carbon,12.011;N,Nitrogen,14.007;O,Oxygen,15.999;F,Fluorine,18.998;Ne,Neon,20.180;Na,Sodium,22.990;Mg,Magnesium,24.305;Al,Aluminium,26.982;Si,Silicon,28.085;P,Phosphorus,30.974;S,Sulfur,32.06;Cl,Chlorine,35.45;Ar,Argon,39.948;K,Potassium,39.098;Ca,Calcium,40.078;Sc,Scandium,44.956;Ti,Titanium,47.867;V,Vanadium,50.942;Cr,Chromium,51.996;Mn,Manganese,54.938;Fe,Iron,55.845;Co,Cobalt,58.933;Ni,Nickel,58.693;Cu,Copper,63.546;Zn,Zinc,65.38;Ga,Gallium,69.723;Ge,Germanium,72.630;As,Arsenic,74.922;Se,Selenium,78.971;Br,Bromine,79.904;Kr,Krypton,83.798;Rb,Rubidium,85.468;Sr,Strontium,87.62;Y,Yttrium,88.906;Zr,Zirconium,91.224;Nb,Niobium,92.906;Mo,Molybdenum,95.95;Tc,Technetium,98;Ru,Ruthenium,101.07;Rh,Rhodium,102.91;Pd,Palladium,106.42;Ag,Silver,107.87;Cd,Cadmium,112.41;In,Indium,114.82;Sn,Tin,118.71;Sb,Antimony,121.76;Te,Tellurium,127.60;I,Iodine,126.90;Xe,Xenon,131.29;Cs,Caesium,132.91;Ba,Barium,137.33;La,Lanthanum,138.91;Ce,Cerium,140.12;Pr,Praseodymium,140.91;Nd,Neodymium,144.24;Pm,Promethium,145;Sm,Samarium,150.36;Eu,Europium,151.96;Gd,Gadolinium,157.25;Tb,Terbium,158.93;Dy,Dysprosium,162.50;Ho,Holmium,164.93;Er,Erbium,167.26;Tm,Thulium,168.93;Yb,Ytterbium,173.05;Lu,Lutetium,174.97;Hf,Hafnium,178.49;Ta,Tantalum,180.95;W,Tungsten,183.84;Re,Rhenium,186.21;Os,Osmium,190.23;Ir,Iridium,192.22;Pt,Platinum,195.08;Au,Gold,196.97;Hg,Mercury,200.59;Tl,Thallium,204.38;Pb,Lead,207.2;Bi,Bismuth,208.98;Po,Polonium,209;At,Astatine,210;Rn,Radon,222;Fr,Francium,223;Ra,Radium,226;Ac,Actinium,227;Th,Thorium,232.04;Pa,Protactinium,231.04;U,Uranium,238.03;Np,Neptunium,237;Pu,Plutonium,244;Am,Americium,243;Cm,Curium,247;Bk,Berkelium,247;Cf,Californium,251;Es,Einsteinium,252;Fm,Fermium,257;Md,Mendelevium,258;No,Nobelium,259;Lr,Lawrencium,266;Rf,Rutherfordium,267;Db,Dubnium,268;Sg,Seaborgium,269;Bh,Bohrium,270;Hs,Hassium,269;Mt,Meitnerium,278;Ds,Darmstadtium,281;Rg,Roentgenium,282;Cn,Copernicium,285;Nh,Nihonium,286;Fl,Flerovium,289;Mc,Moscovium,290;Lv,Livermorium,293;Ts,Tennessine,294;Og,Oganesson,294".split(";").map((e, i) => {
  const [sym, name, mass] = e.split(",");
  return { n: i + 1, sym, name, mass: +mass };
});
const EL = Object.fromEntries(ELEMENTS.map((e) => [e.sym, e]));

const student: Tool[] = [
  textStats({ id: "scientific-calculator", name: "Scientific Calculator", category: "student", blurb: "Type any expression: trig, logs, powers, roots, factorials, π and e.", keywords: ["scientific calculator", "calculator", "sin cos tan", "log", "evaluate expression"], sample: "2*(3+4)^2 + sqrt(16) + sin(30)", placeholder: "e.g. 5! / (2*3) + log(1000)", fn: (t, o) => t.split("\n").filter((l) => l.trim()).map((l) => ({ label: l.trim(), value: `= ${fmt(evaluate(l, o.mode === "deg"))}` })), options: [sel("mode", "Angles in", "deg", [["deg", "Degrees"], ["rad", "Radians"]])] }),
  S("marks-percentage", "Marks Percentage Calculator", "Percentage from marks scored, with the grade and what you need for the next one.", ["percentage", "marks", "board exam", "score percentage"], [["got", "Marks scored", 452], ["tot", "Total marks", 500]], ({ got, tot }) => {
    const p = (got / tot) * 100;
    const g = p >= 91 ? "A1" : p >= 81 ? "A2" : p >= 71 ? "B1" : p >= 61 ? "B2" : p >= 51 ? "C1" : p >= 41 ? "C2" : p >= 33 ? "D" : "E (fail)";
    return [{ label: "Percentage", value: `${nf(p)}%` }, { label: "CBSE grade", value: g }, { label: "Marks lost", value: String(tot - got) }, { label: "For 90%", value: p >= 90 ? "Achieved ✓" : `${Math.ceil(tot * 0.9 - got)} more marks` }];
  }),
  S("final-exam-grade", "Final Exam Score Needed", "What you must score in the final to hit your target overall grade.", ["final exam", "grade needed", "what do i need", "target score"], [["cur", "Current score", 72, "%"], ["w", "Final exam weight", 40, "%"], ["target", "Target overall", 80, "%"]], ({ cur, w, target }) => {
    const need = (target - cur * (1 - w / 100)) / (w / 100);
    return [{ label: "Needed in final", value: `${nf(need)}%` }, { label: "Verdict", value: need > 100 ? "Not reachable this term 😕" : need <= 0 ? "Already safe ✓" : need > 90 ? "Tough, but possible" : "Doable 💪" }];
  }),
  textStats({ id: "weighted-average", name: "Weighted Average Calculator", category: "student", blurb: "Average of scores with different weights or credits (value, weight per line).", keywords: ["weighted average", "weighted mean", "credits", "internal marks"], sample: "85, 4\n72, 3\n90, 2\n65, 1", placeholder: "value, weight (one per line)", fn: (t) => {
    const rows = t.split("\n").map((l) => l.split(/[,\s]+/).map(Number)).filter((r) => r.length >= 2 && !r.some(isNaN));
    if (!rows.length) throw new Error("Enter lines like: 85, 4");
    const w = rows.reduce((a, r) => a + r[1], 0), s = rows.reduce((a, r) => a + r[0] * r[1], 0);
    return [{ label: "Weighted average", value: nf(s / w, 3) }, { label: "Simple average", value: nf(rows.reduce((a, r) => a + r[0], 0) / rows.length, 3) }, { label: "Total weight", value: nf(w) }];
  } }),
  textStats({ id: "us-gpa-calculator", name: "US GPA Calculator (4.0)", category: "student", blurb: "GPA on the 4.0 scale from letter grades and credits, for US applications.", keywords: ["gpa 4.0", "us gpa", "letter grade", "ms abroad", "wes"], sample: "A, 4\nB+, 3\nA-, 3\nB, 2", placeholder: "Grade, credits (one per line)", fn: (t) => {
    const G: Record<string, number> = { "A+": 4, A: 4, "A-": 3.7, "B+": 3.3, B: 3, "B-": 2.7, "C+": 2.3, C: 2, "C-": 1.7, "D+": 1.3, D: 1, F: 0 };
    let pts = 0, cr = 0;
    for (const l of t.split("\n").filter((x) => x.trim())) {
      const [g, c] = l.split(/[,\s]+/);
      if (!(g.toUpperCase() in G)) throw new Error(`Unknown grade “${g}”. Use A, A-, B+ …`);
      pts += G[g.toUpperCase()] * +c;
      cr += +c;
    }
    return [{ label: "GPA", value: `${nf(pts / cr, 2)} / 4.0` }, { label: "Credits", value: String(cr) }, { label: "Approx. %", value: `${nf((pts / cr) * 23.75 + 5, 1)}%` }];
  } }),
  S("quadratic-solver", "Quadratic Equation Solver", "Roots of ax² + bx + c = 0, real or complex, with the discriminant and vertex.", ["quadratic", "roots", "discriminant", "solve equation", "x squared"], [["a", "a", 1], ["b", "b", -5], ["c", "c", 6]], ({ a, b, c }) => {
    if (!a) return `Linear: x = ${fmt(-c / b)}`;
    const D = b * b - 4 * a * c, re = -b / (2 * a), im = Math.sqrt(Math.abs(D)) / (2 * a);
    return [{ label: "Discriminant", value: fmt(D) }, { label: "Roots", value: D >= 0 ? `x₁ = ${fmt(re + im)}, x₂ = ${fmt(re - im)}` : `x = ${fmt(re)} ± ${fmt(Math.abs(im))}i` }, { label: "Nature", value: D > 0 ? "Two real roots" : D === 0 ? "One repeated root" : "Complex roots" }, { label: "Vertex", value: `(${fmt(re)}, ${fmt(c - (b * b) / (4 * a))})` }, { label: "Sum / product", value: `${fmt(-b / a)} / ${fmt(c / a)}` }];
  }),
  textStats({ id: "linear-equation-solver", name: "Simultaneous Equations Solver", category: "student", blurb: "Solve 2 or 3 linear equations like 2x + 3y = 13.", keywords: ["simultaneous equations", "linear equations", "solve for x y", "system of equations"], sample: "2x + 3y = 13\nx - y = -1", placeholder: "One equation per line", fn: (t) => {
    const eqs = t.split("\n").filter((l) => l.includes("="));
    const vars = [...new Set((t.match(/[a-z]/gi) ?? []).map((v) => v.toLowerCase()))].sort();
    if (eqs.length !== vars.length) throw new Error(`Need ${vars.length} equations for ${vars.length} unknowns.`);
    const A: number[][] = [], b: number[] = [];
    for (const e of eqs) {
      const [l, r] = e.split("=");
      const row = vars.map(() => 0);
      let rhs = Number(evaluate(r.trim() || "0"));
      for (const m of l.replace(/\s/g, "").matchAll(/([+-]?[\d.]*)([a-z]?)/gi)) {
        if (!m[0]) continue;
        const k = m[1] === "" || m[1] === "+" ? 1 : m[1] === "-" ? -1 : Number(m[1]);
        if (m[2]) row[vars.indexOf(m[2].toLowerCase())] += k;
        else rhs -= k;
      }
      A.push(row);
      b.push(rhs);
    }
    return solve(A, b).map((x, i) => ({ label: vars[i], value: fmt(x) }));
  } }),
  textStats({ id: "matrix-calculator", name: "Matrix Calculator", category: "student", blurb: "Determinant, inverse, transpose and A×B for matrices up to 6×6.", keywords: ["matrix", "determinant", "inverse matrix", "transpose", "matrix multiplication"], sample: "2 1\n1 3\n===\n1 0\n4 2", placeholder: "Rows on lines; put === between A and B for A×B", fn: (t) => {
    const [a, b] = t.split(/^\s*={3,}\s*$/m).map(matrix);
    const pm = (m: number[][]) => m.map((r) => r.map((x) => fmt(+x.toFixed(6))).join("  ")).join("  |  ");
    const out: Stat[] = [{ label: "A", value: pm(a) }, { label: "Transpose", value: pm(a[0].map((_, j) => a.map((r) => r[j]))) }];
    if (a.length === a[0].length) {
      const d = det(a);
      out.push({ label: "Determinant", value: fmt(d) });
      if (Math.abs(d) > 1e-12) {
        const cols = a.map((_, i) => solve(a, a.map((__, k) => (k === i ? 1 : 0))));
        out.push({ label: "Inverse", value: pm(a.map((_, r) => cols.map((col) => col[r]))) });
      }
    }
    if (b) {
      if (a[0].length !== b.length) throw new Error("For A×B, A's columns must equal B's rows.");
      out.push({ label: "A × B", value: pm(a.map((r) => b[0].map((_, j) => r.reduce((s, x, k) => s + x * b[k][j], 0)))) });
    }
    return out;
  } }),
  textStats({ id: "fraction-calculator", name: "Fraction Calculator", category: "student", blurb: "Add, subtract, multiply and divide fractions like 3/4 + 5/6, simplified.", keywords: ["fractions", "simplify fraction", "add fractions", "mixed numbers"], sample: "3/4 + 5/6", placeholder: "e.g. 1 1/2 * 2/3", fn: (t) => {
    const m = t.match(/^\s*(-?[\d\s/]+?)\s*([-+*/×÷])\s*(-?[\d\s/]+)\s*$/);
    const parse = (s: string): [number, number] => {
      const p = s.trim().split(/\s+/);
      if (p.length === 2) {
        const [n, d] = p[1].split("/").map(Number);
        return [Number(p[0]) * d + Math.sign(Number(p[0]) || 1) * n, d];
      }
      const [n, d = 1] = p[0].split("/").map(Number);
      return [n, d];
    };
    const simp = ([n, d]: [number, number]): [number, number] => {
      const g = gcd(n, d) || 1, s = d < 0 ? -1 : 1;
      return [(s * n) / g, (s * d) / g];
    };
    let r: [number, number];
    if (m) {
      const [a, b] = [parse(m[1]), parse(m[3])];
      const op = m[2];
      r = op === "+" ? [a[0] * b[1] + b[0] * a[1], a[1] * b[1]] : op === "-" ? [a[0] * b[1] - b[0] * a[1], a[1] * b[1]] : op === "*" || op === "×" ? [a[0] * b[0], a[1] * b[1]] : [a[0] * b[1], a[1] * b[0]];
    } else r = parse(t);
    const [n, d] = simp(r);
    const whole = Math.trunc(n / d), rem = Math.abs(n % d);
    return [{ label: "Result", value: d === 1 ? String(n) : `${n}/${d}` }, { label: "Mixed number", value: whole && rem ? `${whole} ${rem}/${d}` : d === 1 ? String(n) : `${n}/${d}` }, { label: "Decimal", value: fmt(n / d) }, { label: "Percent", value: `${nf((n / d) * 100, 4)}%` }];
  } }),
  textStats({ id: "lcm-hcf-calculator", name: "LCM & HCF (GCD) Calculator", category: "student", blurb: "Least common multiple and highest common factor of any list of numbers.", keywords: ["lcm", "hcf", "gcd", "gcf", "common factor"], sample: "12, 18, 30", placeholder: "Numbers, separated by commas", fn: (t) => {
    const n = (t.match(/\d+/g) ?? []).map(Number).filter((x) => x > 0);
    if (n.length < 2) throw new Error("Enter at least two whole numbers.");
    const h = n.reduce(gcd), l = n.reduce((a, b) => (a / gcd(a, b)) * b);
    return [{ label: "HCF / GCD", value: String(h) }, { label: "LCM", value: l.toLocaleString("en-IN") }, { label: "Co-prime?", value: h === 1 ? "Yes" : "No" }];
  } }),
  textStats({ id: "prime-factorization", name: "Prime Checker & Factorisation", category: "student", blurb: "Is it prime? Prime factors, all divisors and the next prime.", keywords: ["prime number", "prime factors", "factorization", "divisors", "is prime"], sample: "360", placeholder: "A whole number", fn: (t) => {
    let n = Number(t.trim().replace(/,/g, ""));
    if (!Number.isInteger(n) || n < 2 || n > 1e15) throw new Error("Enter a whole number from 2 to 10¹⁵.");
    const orig = n, f: number[] = [];
    for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) while (n % p === 0) f.push(p), (n /= p);
    if (n > 1) f.push(n);
    const isP = (x: number) => { if (x < 2) return false; for (let p = 2; p * p <= x; p++) if (x % p === 0) return false; return true; };
    let nx = orig + 1;
    while (!isP(nx)) nx++;
    const grouped = [...new Set(f)].map((p) => `${p}${f.filter((x) => x === p).length > 1 ? "^" + f.filter((x) => x === p).length : ""}`);
    const divs: number[] = [];
    if (orig <= 1e8) for (let d = 1; d * d <= orig; d++) if (orig % d === 0) divs.push(d, orig / d);
    return [{ label: "Prime?", value: f.length === 1 ? "Yes ✓" : "No" }, { label: "Prime factors", value: grouped.join(" × ") }, { label: "Divisors", value: orig <= 1e8 ? `${[...new Set(divs)].sort((a, b) => a - b).slice(0, 60).join(", ")} (${new Set(divs).size})` : "too many to list" }, { label: "Next prime", value: String(nx) }];
  } }),
  S("permutation-combination", "Permutations & Combinations", "nPr, nCr, and with repetition, for probability homework.", ["permutation", "combination", "ncr", "npr", "factorial"], [["n", "n (total)", 10], ["r", "r (chosen)", 3]], ({ n, r }) => {
    const f = (k: number) => { let x = 1; for (let i = 2; i <= k; i++) x *= i; return x; };
    if (r > n) return "r can't be more than n.";
    return [{ label: "nPr (order matters)", value: fmt(f(n) / f(n - r)) }, { label: "nCr (order doesn't)", value: fmt(f(n) / (f(r) * f(n - r))) }, { label: "With repetition: n^r", value: fmt(Math.pow(n, r)) }, { label: "Multisets C(n+r−1, r)", value: fmt(f(n + r - 1) / (f(r) * f(n - 1))) }, { label: "n!", value: fmt(f(n)) }];
  }),
  S("probability-calculator", "Probability Calculator", "P(A and B), P(A or B), not A, and at-least-once over repeated trials.", ["probability", "independent events", "at least once", "odds"], [["a", "P(A)", 0.5, "", 0.01], ["b", "P(B)", 0.3, "", 0.01], ["n", "Repeat A this many times", 5]], ({ a, b, n }) => [{ label: "P(A and B)", value: fmt(a * b) }, { label: "P(A or B)", value: fmt(a + b - a * b) }, { label: "P(not A)", value: fmt(1 - a) }, { label: `A at least once in ${n}`, value: fmt(1 - Math.pow(1 - a, n)) }, { label: `A every time in ${n}`, value: fmt(Math.pow(a, n)) }, { label: "Odds of A", value: `${nf(a / (1 - a), 3)} : 1` }]),
  S("percentage-error", "Percentage Error Calculator", "Experimental vs true value: absolute, relative and percent error for lab reports.", ["percent error", "lab report", "experimental error", "accuracy"], [["exp", "Measured value", 9.6, "", 0.001], ["true", "True value", 9.81, "", 0.001]], ({ exp, true: tr }) => [{ label: "Percentage error", value: `${nf((Math.abs(exp - tr) / Math.abs(tr)) * 100, 3)}%` }, { label: "Absolute error", value: fmt(Math.abs(exp - tr)) }, { label: "Relative error", value: fmt(Math.abs(exp - tr) / Math.abs(tr)) }]),
  textStats({ id: "significant-figures", name: "Significant Figures & Scientific Notation", category: "student", blurb: "Count sig figs, round to N sig figs and write numbers in scientific notation.", keywords: ["significant figures", "sig figs", "scientific notation", "standard form", "rounding"], sample: "0.004560", placeholder: "A number", options: [{ key: "n", label: "Round to (sig figs)", type: "number", min: 1, max: 15, default: 2 }], fn: (t, o) => {
    const s = t.trim().replace(/,/g, "");
    const x = Number(s);
    if (isNaN(x)) throw new Error("Enter a number.");
    const digits = s.replace(/^[-+]?/, "").replace(/e.*$/i, "");
    const sf = digits.includes(".") ? digits.replace(".", "").replace(/^0+/, "").length : digits.replace(/^0+/, "").replace(/0+$/, "").length;
    return [{ label: "Significant figures", value: String(sf) }, { label: `Rounded to ${o.n} s.f.`, value: Number(x.toPrecision(Number(o.n))).toString() }, { label: "Scientific notation", value: x.toExponential(Math.max(0, sf - 1)).replace(/e\+?(-?)(\d+)/, " × 10^$1$2") }, { label: "E notation", value: x.toExponential() }];
  } }),
  S("triangle-calculator", "Triangle Calculator", "Area, perimeter, angles and type from three sides (Heron's formula).", ["triangle", "heron's formula", "area of triangle", "angles", "pythagoras"], [["a", "Side a", 3, "", 0.01], ["b", "Side b", 4, "", 0.01], ["c", "Side c", 5, "", 0.01]], ({ a, b, c }) => {
    if (a + b <= c || a + c <= b || b + c <= a) return "These sides can't make a triangle.";
    const s = (a + b + c) / 2, area = Math.sqrt(s * (s - a) * (s - b) * (s - c));
    const A = (Math.acos((b * b + c * c - a * a) / (2 * b * c)) * 180) / Math.PI, B = (Math.acos((a * a + c * c - b * b) / (2 * a * c)) * 180) / Math.PI, Cc = 180 - A - B;
    const right = [A, B, Cc].some((x) => Math.abs(x - 90) < 1e-6);
    return [{ label: "Area", value: fmt(area) }, { label: "Perimeter", value: fmt(2 * s) }, { label: "Angles", value: `${nf(A)}°, ${nf(B)}°, ${nf(Cc)}°` }, { label: "Type", value: `${a === b && b === c ? "Equilateral" : a === b || b === c || a === c ? "Isosceles" : "Scalene"}${right ? ", right-angled" : Math.max(A, B, Cc) > 90 ? ", obtuse" : ", acute"}` }, { label: "Circumradius / inradius", value: `${fmt((a * b * c) / (4 * area))} / ${fmt(area / s)}` }];
  }),
  S("area-calculator", "Area & Perimeter of Shapes", "Circle, rectangle, square, triangle, trapezium, parallelogram and ellipse.", ["area", "perimeter", "circumference", "geometry", "mensuration"], [sel("shape", "Shape", "circle", ["circle", "rectangle", "square", "triangle", "trapezium", "parallelogram", "ellipse", "rhombus"]), ["a", "a (radius / length / side / base)", 7, "", 0.01], ["b", "b (width / height / 2nd side)", 4, "", 0.01], ["c", "c (height, trapezium)", 3, "", 0.01]], ({ a, b, c, _o }) => {
    const r: Record<string, [number, number | string]> = { circle: [Math.PI * a * a, 2 * Math.PI * a], rectangle: [a * b, 2 * (a + b)], square: [a * a, 4 * a], triangle: [0.5 * a * b, "needs all sides"], trapezium: [0.5 * (a + b) * c, "needs slant sides"], parallelogram: [a * b, "needs side"], ellipse: [Math.PI * a * b, Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)))], rhombus: [(a * b) / 2, 2 * Math.sqrt(a * a + b * b)] };
    const [ar, pe] = r[String(_o.shape)];
    return [{ label: "Area", value: fmt(ar) }, { label: "Perimeter", value: typeof pe === "number" ? fmt(pe) : pe }];
  }),
  S("volume-calculator", "Volume & Surface Area", "Cube, cuboid, sphere, cylinder, cone, hemisphere and pyramid.", ["volume", "surface area", "mensuration", "cylinder", "sphere", "cone"], [sel("shape", "Solid", "cylinder", ["cube", "cuboid", "sphere", "hemisphere", "cylinder", "cone", "pyramid"]), ["a", "a (side / radius / length)", 3, "", 0.01], ["b", "b (height / width)", 7, "", 0.01], ["c", "c (height, cuboid)", 2, "", 0.01]], ({ a, b, c, _o }) => {
    const l = Math.sqrt(a * a + b * b);
    const r: Record<string, [number, number]> = { cube: [a ** 3, 6 * a * a], cuboid: [a * b * c, 2 * (a * b + b * c + a * c)], sphere: [(4 / 3) * Math.PI * a ** 3, 4 * Math.PI * a * a], hemisphere: [(2 / 3) * Math.PI * a ** 3, 3 * Math.PI * a * a], cylinder: [Math.PI * a * a * b, 2 * Math.PI * a * (a + b)], cone: [(1 / 3) * Math.PI * a * a * b, Math.PI * a * (a + l)], pyramid: [(1 / 3) * a * a * b, a * a + 2 * a * Math.sqrt((a / 2) ** 2 + b * b)] };
    const [v, s] = r[String(_o.shape)];
    return [{ label: "Volume", value: fmt(v) }, { label: "Total surface area", value: fmt(s) }, { label: "Volume in litres (if cm)", value: fmt(v / 1000) }];
  }),
  S("sequence-calculator", "AP & GP Series Calculator", "nth term and sum of arithmetic and geometric progressions.", ["arithmetic progression", "geometric progression", "ap", "gp", "nth term", "series sum"], [["a", "First term a", 2, "", 0.01], ["d", "Common difference d / ratio r", 3, "", 0.01], ["n", "n", 10]], ({ a, d, n }) => [{ label: "AP nth term", value: fmt(a + (n - 1) * d) }, { label: "AP sum of n", value: fmt((n / 2) * (2 * a + (n - 1) * d)) }, { label: "GP nth term", value: fmt(a * Math.pow(d, n - 1)) }, { label: "GP sum of n", value: fmt(d === 1 ? a * n : (a * (Math.pow(d, n) - 1)) / (d - 1)) }, { label: "GP sum to ∞", value: Math.abs(d) < 1 ? fmt(a / (1 - d)) : "diverges" }]),
  S("z-score-calculator", "Z-Score & Percentile", "Standard score of a value and the percentile it falls at (normal curve).", ["z score", "standard score", "percentile", "normal distribution", "bell curve"], [["x", "Value", 78, "", 0.01], ["mu", "Mean", 65, "", 0.01], ["sd", "Std deviation", 10, "", 0.01]], ({ x, mu, sd }) => {
    const z = (x - mu) / sd;
    const cdf = (q: number) => { const t = 1 / (1 + 0.2316419 * Math.abs(q)), d = 0.3989423 * Math.exp((-q * q) / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return q > 0 ? 1 - p : p; };
    return [{ label: "Z-score", value: nf(z, 3) }, { label: "Percentile", value: `${nf(cdf(z) * 100, 2)}th` }, { label: "Above this value", value: `${nf((1 - cdf(z)) * 100, 2)}%` }];
  }),
  S("ohms-law-calculator", "Ohm's Law Calculator", "V = IR and power P = VI. Enter any two values (0 = solve).", ["ohm's law", "voltage", "current", "resistance", "power", "electronics"], [["v", "Voltage V (0 = solve)", 12, "V", 0.01], ["i", "Current I (0 = solve)", 0, "A", 0.001], ["r", "Resistance R (0 = solve)", 220, "Ω", 0.01]], ({ v, i, r }) => {
    if (!v) v = i * r;
    else if (!i) i = v / r;
    else if (!r) r = v / i;
    return [{ label: "Voltage", value: `${fmt(v)} V` }, { label: "Current", value: `${fmt(i)} A (${fmt(i * 1000)} mA)` }, { label: "Resistance", value: `${fmt(r)} Ω` }, { label: "Power", value: `${fmt(v * i)} W` }];
  }),
  S("kinematics-calculator", "Kinematics (SUVAT) Solver", "Motion with constant acceleration: final velocity, distance and time.", ["suvat", "kinematics", "equations of motion", "physics", "acceleration"], [["u", "Initial velocity u", 0, "m/s", 0.01], ["a", "Acceleration a", 9.8, "m/s²", 0.01], ["t", "Time t", 3, "s", 0.01]], ({ u, a, t }) => [{ label: "Final velocity v = u + at", value: `${fmt(u + a * t)} m/s` }, { label: "Displacement s = ut + ½at²", value: `${fmt(u * t + 0.5 * a * t * t)} m` }, { label: "Average velocity", value: `${fmt(u + (a * t) / 2)} m/s` }, { label: "v² = u² + 2as check", value: fmt((u + a * t) ** 2) }]),
  textStats({ id: "periodic-table-lookup", name: "Periodic Table Lookup", category: "student", blurb: "Atomic number, symbol, name and mass of any element, by name, symbol or number.", keywords: ["periodic table", "element", "atomic mass", "atomic number", "chemistry"], sample: "Fe, oxygen, 79", placeholder: "Symbols, names or numbers", fn: (t) => t.split(/[,\n]+/).map((q) => q.trim()).filter(Boolean).map((q) => {
    const e = /^\d+$/.test(q) ? ELEMENTS[+q - 1] : EL[q[0].toUpperCase() + q.slice(1).toLowerCase()] ?? ELEMENTS.find((x) => x.name.toLowerCase() === q.toLowerCase());
    return e ? { label: `${e.sym} · ${e.n}`, value: `${e.name}, ${e.mass} u` } : { label: q, value: "Not found" };
  }) }),
  textStats({ id: "molar-mass-calculator", name: "Molar Mass Calculator", category: "student", blurb: "Molecular weight of formulas like H2SO4, Ca(OH)2 or C6H12O6.", keywords: ["molar mass", "molecular weight", "chemistry", "formula mass", "moles"], sample: "C6H12O6", placeholder: "Chemical formula", fn: (t) => {
    const parse = (s: string): Record<string, number> => {
      const stack: Record<string, number>[] = [{}];
      const re = /([A-Z][a-z]?)(\d*)|(\()|(\))(\d*)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(s))) {
        if (m[1]) {
          if (!EL[m[1]]) throw new Error(`Unknown element ${m[1]}`);
          stack.at(-1)![m[1]] = (stack.at(-1)![m[1]] ?? 0) + +(m[2] || 1);
        } else if (m[3]) stack.push({});
        else {
          const g = stack.pop()!, k = +(m[5] || 1);
          for (const [e, n] of Object.entries(g)) stack.at(-1)![e] = (stack.at(-1)![e] ?? 0) + n * k;
        }
      }
      return stack[0];
    };
    const comp = parse(t.trim());
    const total = Object.entries(comp).reduce((a, [e, n]) => a + EL[e].mass * n, 0);
    return [{ label: "Molar mass", value: `${nf(total, 3)} g/mol` }, ...Object.entries(comp).map(([e, n]) => ({ label: `${e} × ${n}`, value: `${nf(EL[e].mass * n, 3)} (${nf(((EL[e].mass * n) / total) * 100, 2)}%)` }))];
  } }),
];

export const CALC_GEN_TOOLS: Tool[] = [...money, ...units, ...everyday, ...student];
export { statsItem, txt };
