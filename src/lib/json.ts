// JSON helpers: forgiving repair and schema detection.

/** Reads almost-JSON: comments, single quotes, missing commas, trailing commas, bare keys, Python words. */
export function repairJson(src: string): unknown {
  try {
    return JSON.parse(src);
  } catch {}
  const s = src.trim().replace(/^```\w*\n?|```$/g, "").replace(/^[\w$.]+\s*=\s*(?=[[{])/, "").replace(/;\s*$/, "");
  let i = 0;
  const ws = () => {
    for (;;) {
      while (i < s.length && /[\s,]/.test(s[i])) i++;
      if (s.startsWith("//", i) || s[i] === "#") while (i < s.length && s[i] !== "\n") i++;
      else if (s.startsWith("/*", i)) i = (s.indexOf("*/", i) + 1 || s.length) + 1;
      else return;
    }
  };
  const str = (): string => {
    const q = s[i++], end = { "“": "”", "‘": "’" }[q] ?? q;
    let o = "";
    while (i < s.length && s[i] !== end) {
      if (s[i] === "\\") {
        const c = s[++i];
        if (c === "u") (o += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16))), (i += 5);
        else (o += ({ n: "\n", t: "\t", r: "\r", b: "\b", f: "\f" } as Record<string, string>)[c] ?? c), i++;
      } else o += s[i++];
    }
    i++;
    return o;
  };
  const isQ = () => /["'“‘`]/.test(s[i] ?? "");
  const val = (): unknown => {
    ws();
    if (s[i] === "{") {
      i++;
      const o: Record<string, unknown> = {};
      for (ws(); i < s.length && s[i] !== "}"; ws()) {
        const at = i;
        const k = isQ() ? str() : (/^[^\s:,{}[\]]+/.exec(s.slice(i))?.[0] ?? "");
        if (at === i) i += k.length || 1;
        ws();
        if (s[i] === ":" || s[i] === "=") i++;
        o[k] = val();
      }
      i++;
      return o;
    }
    if (s[i] === "[") {
      i++;
      const a: unknown[] = [];
      for (ws(); i < s.length && s[i] !== "]"; ws()) a.push(val());
      i++;
      return a;
    }
    if (isQ()) return str();
    const w = /^[^,}\]\n]+/.exec(s.slice(i))?.[0] ?? "";
    if (!w) throw new Error("Unexpected end");
    i += w.length;
    const t = w.replace(/\s*(\/\/|#).*$/, "").trim(), l = t.toLowerCase();
    if (l === "true" || l === "false") return l === "true";
    if (["null", "none", "undefined", "nan"].includes(l)) return null;
    return t !== "" && !Number.isNaN(Number(t)) ? Number(t) : t;
  };
  ws();
  if (!/[[{]/.test(s[i] ?? "")) throw new Error("No JSON found");
  const v = val();
  ws();
  if (i < s.length && /[[{]/.test(s[i])) {
    const list = [v]; // several objects one after another (JSON Lines)
    for (; i < s.length; ws()) list.push(val());
    return list;
  }
  return v;
}

type S = Record<string, unknown>;
const fmt = (v: string) => (/^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/.test(v) ? "date-time" : /^\d{4}-\d{2}-\d{2}$/.test(v) ? "date" : /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? "email" : /^https?:\/\/\S+$/.test(v) ? "uri" : /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(v) ? "uuid" : undefined);
function one(v: unknown): S {
  if (v === null) return { type: "null" };
  if (Array.isArray(v)) return { type: "array", ...(v.length ? { items: v.map(one).reduce(merge) } : {}) };
  if (typeof v === "object") return { type: "object", properties: Object.fromEntries(Object.entries(v as S).map(([k, x]) => [k, one(x)])), required: Object.keys(v as S) };
  if (typeof v === "string") return { type: "string", ...(fmt(v) ? { format: fmt(v) } : {}) };
  return { type: typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : "boolean" };
}
function merge(a: S, b: S): S {
  const ta = [a.type].flat() as string[], tb = [b.type].flat() as string[];
  let types = [...new Set([...ta, ...tb])];
  if (types.includes("number")) types = types.filter((t) => t !== "integer");
  const o: S = { type: types.length === 1 ? types[0] : types };
  if (a.format && (a.format === b.format || !tb.includes("string"))) o.format = a.format;
  else if (b.format && !ta.includes("string")) o.format = b.format;
  if (a.properties || b.properties) {
    const p = (a.properties ?? {}) as Record<string, S>, q = (b.properties ?? {}) as Record<string, S>;
    o.properties = Object.fromEntries([...new Set([...Object.keys(p), ...Object.keys(q)])].map((k) => [k, p[k] && q[k] ? merge(p[k], q[k]) : (p[k] ?? q[k])]));
    o.required = !a.properties ? b.required : !b.properties ? a.required : (a.required as string[]).filter((k) => (b.required as string[]).includes(k));
  }
  if (a.items || b.items) o.items = a.items && b.items ? merge(a.items as S, b.items as S) : (a.items ?? b.items);
  return o;
}
export const schemaOf = (v: unknown): S => ({ $schema: "https://json-schema.org/draft/2020-12/schema", ...one(v) });
