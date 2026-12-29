// Ready-made sheets for the start screen.
import { tr } from "@/lib/i18n";
import { Book, type Sheet, type Style } from "./book";
import { serial } from "./format";
import { boxOf } from "./xlsx";

const H: Style = { b: 1, g: "#dcebdd", c: "#173a24", bb: ["thin", "#7fa88a"] }, T: Style = { b: 1, z: 16 }, B: Style = { b: 1, bt: ["thin", "#7fa88a"] }, RS = "₹#,##,##0", RS2 = "₹#,##,##0.00", D = "dd/mm/yyyy";
type W = (at: string, rows: (string | number | null)[][], s?: Style | ((r: number, c: number) => Style)) => void;
const make = (f: (w: W, sh: Sheet, b: Book) => void) => () => {
  const b = new Book();
  b.edit(() => {
    const sh = b.own(b.sheet.id);
    f((at, rows, s) => { const o = boxOf(at)!; rows.forEach((l, i) => l.forEach((v, j) => { const r = o.r1 + i, c = o.c1 + j, st = typeof s === "function" ? s(i, j) : s; b.put(sh, r, c, { ...(typeof v === "string" && v[0] === "=" ? { f: b.read(v.slice(1), r, c), v: null } : { v: typeof v === "string" ? tr(v) : v }), ...(st && { s: b.intern(st) }) }); })); }, sh, b);
  }, { quiet: true });
  return b;
};
const day = (n: number) => { const d = new Date(); return serial(d.getFullYear(), d.getMonth() + 1, 1) + n; };
const list = (s: string, at: string) => ({ k: "rule" as const, at: boxOf(at)!, d: '{"type":"list","allowBlank":"1","showErrorMessage":"1"}', n: [{ t: "s" as const, v: s }] });
export const TEMPLATES: { id: string; name: string; blurb: string; make: () => Book }[] = [
  { id: "budget", name: "Monthly budget", blurb: "What you planned, what you spent and what is left", make: make((w, sh) => {
    w("A1", [["Monthly budget"]], T);
    w("A3", [["What for", "Planned", "Spent", "Left"]], H);
    w("A4", [["Rent", 12000, 12000], ["Food", 7000, 6450], ["Travel", 2500, 2900], ["Phone and internet", 800, 749], ["Books", 1500, 620], ["Fun", 2000, 1750], ["Savings", 4000, 4000]], (_, c) => (c ? { n: RS } : {}));
    w("D4", Array.from({ length: 7 }, (_, i) => [`=B${i + 4}-C${i + 4}`]), { n: RS });
    w("A11", [["Total", "=SUM(B4:B10)", "=SUM(C4:C10)", "=SUM(D4:D10)"]], (_, c) => ({ ...B, ...(c && { n: RS }) }));
    sh.w = { 0: 180, 1: 110, 2: 110, 3: 110 }; sh.fr = 3;
    sh.rules = [{ id: 1, k: "cell", op: "<", fa: { t: "n", v: 0 }, at: [boxOf("D4:D10")!], style: { c: "#b42318", g: "#fde4e1" } }];
    sh.charts = [{ id: 1, kind: "bar", data: boxOf("A3:C10")!, head: true, labels: true, title: tr("Planned and spent"), r: 2, c: 5, w: 460, h: 290 }];
  }) },
  { id: "marks", name: "Class marks", blurb: "Totals, percentages, grades and ranks worked out", make: make((w, sh) => {
    w("A1", [["Class marks"]], T);
    w("A3", [["Name", "Maths", "Science", "English", "Total", "Percent", "Grade", "Rank"]], H);
    w("A4", [["Asha", 91, 84, 78], ["Bala", 67, 72, 80], ["Charan", 45, 58, 61], ["Divya", 88, 93, 90], ["Ezhil", 76, 69, 74], ["Farah", 32, 41, 55]]);
    w("E4", Array.from({ length: 6 }, (_, i) => [`=SUM(B${i + 4}:D${i + 4})`, `=E${i + 4}/300`, `=IFS(F${i + 4}>=0.9,"A+",F${i + 4}>=0.75,"A",F${i + 4}>=0.6,"B",F${i + 4}>=0.4,"C",TRUE,"D")`, `=RANK(E${i + 4},$E$4:$E$9)`]), (_, c) => (c === 1 ? { n: "0.0%" } : c === 2 ? { h: "c" } : {}));
    w("A10", [["Average", "=AVERAGE(B4:B9)", "=AVERAGE(C4:C9)", "=AVERAGE(D4:D9)", "=AVERAGE(E4:E9)", "=AVERAGE(F4:F9)", null, null]], (_, c) => ({ ...B, ...(c && { n: c === 5 ? "0.0%" : "0.0" }) }));
    sh.w = { 0: 150 }; sh.fr = 3; sh.fc = 1;
    sh.rules = [{ id: 1, k: "scale", at: [boxOf("B4:D9")!], colors: ["#f8b4ab", "#fdf0b0", "#a7dcb5"] }];
  }) },
  { id: "invoice", name: "Invoice", blurb: "Items, GST and a total ready to save as a PDF", make: make((w, sh) => {
    w("A1", [["Invoice"]], { ...T, z: 22 });
    w("A3", [["From", "Your name"], ["To", "Customer name"], ["Date", "=TODAY()"], ["Number", "INV-001"]], (r, c) => (c ? { h: "l", ...(r === 2 && { n: D }) } : { b: 1 }));
    w("A8", [["Item", "Quantity", "Price", "Amount"]], H);
    w("A9", [["Design work", 1, 8000], ["Printing", 200, 12.5], [null, null, null], [null, null, null], [null, null, null]], (_, c) => (c === 2 ? { n: RS2 } : {}));
    w("D9", Array.from({ length: 5 }, (_, i) => [`=IF(B${i + 9}="","",B${i + 9}*C${i + 9})`]), { n: RS2 });
    w("C14", [["Before tax", "=SUM(D9:D13)"], ["GST rate", 0.18], ["GST", "=ROUND(D14*D15,2)"]], (r, c) => (c ? { n: r === 1 ? "0%" : RS2 } : {}));
    w("C17", [["Total", "=D14+D16"]], (_, c) => ({ ...B, z: 13, ...(c && { n: RS2 }) }));
    sh.w = { 0: 230, 1: 130, 2: 120, 3: 130 }; sh.grid = false;
  }) },
  { id: "spend", name: "Spending log", blurb: "Write each spend once and see the total for each kind", make: make((w, sh) => {
    w("A1", [["Date", "What", "Kind", "Amount", null, "Kind", "Total"]], (_, c) => (c === 4 ? {} : H));
    w("A2", [[day(0), "Bus pass", "Travel", 450], [day(1), "Groceries", "Food", 1240], [day(3), "Notebook", "Study", 180], [day(4), "Tea and snacks", "Food", 95], [day(6), "Film", "Fun", 320], [day(8), "Train", "Travel", 210]], (_, c) => (c === 0 ? { n: D } : c === 3 ? { n: RS } : {}));
    w("F2", [["Food"], ["Travel"], ["Study"], ["Fun"]]);
    w("G2", [2, 3, 4, 5].map((r) => [`=SUMIF(C:C,F${r},D:D)`]), { n: RS });
    w("F6", [["Total", "=SUM(G2:G5)"]], (_, c) => ({ ...B, ...(c && { n: RS }) }));
    sh.w = { 0: 110, 1: 170, 4: 30 }; sh.fr = 1; sh.extra = [list(["Food", "Travel", "Study", "Fun"].map((x) => tr(x)).join(","), "C2:C500")];
    sh.charts = [{ id: 1, kind: "donut", data: boxOf("F1:G5")!, head: true, labels: true, title: tr("Where the money went"), r: 7, c: 5, w: 380, h: 270 }];
  }) },
  { id: "loan", name: "Loan plan", blurb: "The monthly payment and how the loan goes down", make: make((w, sh) => {
    w("A1", [["Loan plan"]], T);
    w("A3", [["Loan amount", 500000], ["Interest a year", 0.1], ["Months", 24], ["Monthly payment", "=ROUND(PMT(B4/12,B5,-B3),2)"], ["Interest in all", "=SUM(C10:C33)"]], (r, c) => (c ? { n: [RS, "0.0%", "0", RS2, RS2][r], ...(r === 3 && { b: 1 }) } : {}));
    w("A9", [["Month", "Payment", "Interest", "Paid off", "Still owed"]], H);
    w("A10", Array.from({ length: 24 }, (_, i) => { const r = i + 10; return [`=IF(${i + 1}<=$B$5,${i + 1},"")`, `=IF(A${r}="","",IF(A${r}=$B$5,${i ? `E${r - 1}` : "$B$3"}+C${r},$B$6))`, `=IF(A${r}="","",ROUND(${i ? `E${r - 1}` : "$B$3"}*$B$4/12,2))`, `=IF(A${r}="","",B${r}-C${r})`, `=IF(A${r}="","",ROUND(${i ? `E${r - 1}` : "$B$3"}-D${r},2))`]; }), (_, c) => (c ? { n: RS2 } : { h: "l" }));
    sh.w = { 0: 150, 1: 130, 2: 120, 3: 130, 4: 130 }; sh.fr = 9;
    sh.charts = [{ id: 1, kind: "area", data: boxOf("E9:E33")!, head: true, labels: false, title: tr("Still owed"), r: 1, c: 6, w: 440, h: 260 }];
  }) },
  { id: "tasks", name: "To-do list", blurb: "Tasks with dates, a status to pick and days left", make: make((w, sh) => {
    w("A1", [["Task", "Due", "Status", "Days left"]], H);
    w("A2", [["Finish the report", "=TODAY()+3", "Doing"], ["Buy supplies", "=TODAY()+1", "To do"], ["Call the school", "=TODAY()-2", "To do"], ["Pay the bill", "=TODAY()-5", "Done"]], (_, c) => (c === 1 ? { n: D } : {}));
    w("D2", Array.from({ length: 40 }, (_, i) => [`=IF(OR(B${i + 2}="",C${i + 2}="${tr("Done")}"),"",B${i + 2}-TODAY())`]), { n: "0" });
    sh.w = { 0: 260, 1: 120, 2: 110 }; sh.fr = 1; sh.extra = [list(["To do", "Doing", "Done"].map((x) => tr(x)).join(","), "C2:C500")];
    const st = boxOf("C2:C500")!, eq = (v: string, style: Style, id: number) => ({ id, k: "cell" as const, op: "=", fa: { t: "s" as const, v: tr(v) }, at: [st], style });
    sh.rules = [eq("Done", { g: "#cdebd4", c: "#14532d" }, 1), eq("Doing", { g: "#fdeeb8", c: "#6b4e00" }, 2), { id: 3, k: "cell", op: "<", fa: { t: "n", v: 0 }, at: [boxOf("D2:D500")!], style: { c: "#b42318", b: 1 } }];
  }) },
];
