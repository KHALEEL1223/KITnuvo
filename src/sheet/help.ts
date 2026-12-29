// Short reminders for the formulas people use most. Every other function still works and is listed by name.
import { FN } from "./calc";

/** name | what goes inside | what it does */
const TEXT = `SUM|number1, number2…|Adds numbers up
AVERAGE|number1, number2…|The average
COUNT|value1, value2…|How many cells hold numbers
COUNTA|value1, value2…|How many cells are not empty
COUNTBLANK|range|How many cells are empty
MIN|number1, number2…|The smallest number
MAX|number1, number2…|The biggest number
MEDIAN|number1, number2…|The middle number
IF|test, value if true, value if false|Picks one of two answers
IFS|test1, value1, test2, value2…|The answer for the first test that is true
IFERROR|value, value if error|Shows something else instead of an error
AND|test1, test2…|TRUE when every test is true
OR|test1, test2…|TRUE when any test is true
NOT|test|Turns TRUE into FALSE and back
SUMIF|range, rule, sum range|Adds up the cells that fit a rule
SUMIFS|sum range, range1, rule1…|Adds up the cells that fit several rules
COUNTIF|range, rule|Counts the cells that fit a rule
COUNTIFS|range1, rule1…|Counts the rows that fit several rules
AVERAGEIF|range, rule, average range|The average of the cells that fit a rule
XLOOKUP|look for, look in, give back, if not found|Finds a value and gives back what is beside it
VLOOKUP|look for, table, column number, FALSE|Finds a value in the first column of a table
HLOOKUP|look for, table, row number, FALSE|Finds a value in the first row of a table
INDEX|range, row, column|The value at a place in a range
MATCH|look for, range, 0|The place of a value in a range
ROUND|number, decimal places|Rounds a number
ROUNDUP|number, decimal places|Rounds away from zero
ROUNDDOWN|number, decimal places|Rounds towards zero
INT|number|Drops the part after the decimal point
MOD|number, divide by|What is left after dividing
ABS|number|The number without its minus sign
SQRT|number|The square root
POWER|number, power|A number raised to a power
SUMPRODUCT|range1, range2…|Multiplies ranges together, then adds up
RANK|number, range|The place of a number in a list
LARGE|range, place|The 1st, 2nd or 3rd biggest number
SMALL|range, place|The 1st, 2nd or 3rd smallest number
PERCENTILE|range, 0 to 1|The number below which that share of the list falls
STDEV|number1, number2…|How spread out the numbers are
CONCATENATE|text1, text2…|Joins text together
TEXTJOIN|between, TRUE, text1…|Joins text with something in between
LEFT|text, letters|The first letters
RIGHT|text, letters|The last letters
MID|text, start, letters|Letters from the middle
LEN|text|How many letters
TRIM|text|Removes extra spaces
UPPER|text|CAPITAL LETTERS
LOWER|text|small letters
PROPER|text|A Capital For Each Word
SUBSTITUTE|text, old, new|Swaps some words for others
FIND|look for, text|Where some text begins
TEXT|value, "format"|A number or date written the way you want
VALUE|text|Turns text into a number
TODAY||Today's date
NOW||The date and time now
DATE|year, month, day|Makes a date
YEAR|date|The year of a date
MONTH|date|The month of a date
DAY|date|The day of a date
WEEKDAY|date, 2|The day of the week, with Monday as 1
DATEDIF|start, end, "Y"|Whole years, months or days between dates
EDATE|date, months|The same day some months later
EOMONTH|date, months|The last day of a month
NETWORKDAYS|start, end|Working days between two dates
PMT|rate, payments, loan|The payment for a loan each month
FV|rate, payments, payment|What regular savings grow to
UNIQUE|range|A list without repeats
SORT|range, column, 1 or -1|The range in order
FILTER|range, test|Only the rows that fit a test
SEQUENCE|rows, columns, start, step|A run of numbers
RANDBETWEEN|lowest, highest|A random whole number`;
export const HELP = new Map(TEXT.split("\n").map((l) => { const [n, a, d] = l.split("|"); return [n, { a, d }] as const; }));
const ALL = [...HELP.keys(), ...Object.keys(FN).filter((n) => !HELP.has(n)).sort()].filter((n) => FN[n]);
export const COUNT = ALL.length;
export const suggest = (w: string) => { const q = w.toUpperCase(); return q ? ALL.filter((n) => n.startsWith(q)).slice(0, 7) : []; };

const quoted = (s: string) => { let q = false; for (const ch of s) if (ch === '"') q = !q; return q; };
/** The function name being typed just before the caret. */
export function wordAt(text: string, caret: number): string {
  if (text[0] !== "=") return "";
  const s = text.slice(0, caret);
  if (quoted(s) || /^[\w.(!:$]/.test(text.slice(caret))) return "";
  const m = /(^|[^\w.$'!:])([A-Za-z][A-Za-z0-9.]*)$/.exec(s);
  return m ? m[2] : "";
}
/** The function whose brackets the caret is in, and which part of it. */
export function around(text: string, caret: number): { n: string; i: number } | null {
  if (text[0] !== "=") return null;
  const st: { n: string; i: number }[] = [];
  let q = "";
  for (let i = 1; i < caret; i++) {
    const ch = text[i];
    if (q) { if (ch === q) q = ""; continue; }
    if (ch === '"' || ch === "'") q = ch;
    else if (ch === "(") st.push({ n: /([A-Za-z][\w.]*)$/.exec(text.slice(0, i))?.[1].toUpperCase() ?? "", i: 0 });
    else if (ch === ")") st.pop();
    else if (ch === "," && st.length) st[st.length - 1].i++;
  }
  return st.pop() ?? null;
}
/** Whether a reference can go in at the caret. */
export const wants = (text: string, caret: number) => text[0] === "=" && !quoted(text.slice(0, caret)) && /[=(,+\-*/^&<>:;{]\s*$/.test(text.slice(0, caret)) && !/^[\w$"']/.test(text.slice(caret));
const REF = /(?:('(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!)?(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|\$?[A-Z]{1,3}:\$?[A-Z]{1,3})(?![\w(.])/giu;
export function refsIn(text: string): { at: number; end: number; sheet?: string; ref: string }[] {
  if (text[0] !== "=") return [];
  const out: ReturnType<typeof refsIn> = [];
  for (const m of text.matchAll(REF)) if (!quoted(text.slice(0, m.index)) && !/[\w.$]$/.test(text.slice(0, m.index))) out.push({ at: m.index, end: m.index + m[0].length, sheet: m[1]?.replace(/^'|'$/g, "").replace(/''/g, "'"), ref: m[2].replace(/\$/g, "").toUpperCase() });
  return out;
}
/** F4: A1, $A$1, A$1, $A1. */
export function pin(text: string, caret: number): { text: string; caret: number } | null {
  const m = refsIn(text).find((x) => caret >= x.at && caret <= x.end);
  if (!m) return null;
  const raw = text.slice(m.at, m.end), bang = raw.lastIndexOf("!") + 1, body = raw.slice(bang), one = /^(\$?)([A-Z]+)(\$?)(\d+)/i.exec(body);
  if (!one) return null;
  const k = (one[1] ? 2 : 0) + (one[3] ? 1 : 0), [c, r] = { 0: ["$", "$"], 3: ["", "$"], 1: ["$", ""], 2: ["", ""] }[k]!;
  const n = raw.slice(0, bang) + body.replace(/\$?([A-Z]+)\$?(\d+)/gi, `${c === "$" ? "$$" : ""}$1${r === "$" ? "$$" : ""}$2`);
  return { text: text.slice(0, m.at) + n + text.slice(m.end), caret: m.at + n.length };
}
