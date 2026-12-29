// Developer family.
import { file, text } from "@/lib/helpers";
import type { Tool } from "@/lib/types";
import { sel, statsItem, textStats, textTool, tog, txt } from "./factory";

type X = Partial<Parameters<typeof textTool>[0]>;
const D = (id: string, name: string, blurb: string, keywords: string[], fn: (t: string, o: Record<string, unknown>) => string | ReturnType<typeof text>, extra: X = {}) =>
  textTool({ id, name, category: "developer", blurb, keywords, fn: fn as never, format: "code", ...extra });

const parseJson = (t: string) => {
  try {
    return JSON.parse(t);
  } catch (e) {
    const m = String((e as Error).message).match(/position (\d+)/);
    if (m) {
      const pos = +m[1];
      const line = t.slice(0, pos).split("\n").length, col = pos - t.lastIndexOf("\n", pos - 1);
      throw new Error(`Invalid JSON at line ${line}, column ${col}: ${(e as Error).message}`);
    }
    throw new Error(`Invalid JSON: ${(e as Error).message}`);
  }
};

/* ---------- YAML (block style subset: maps, lists, scalars, comments) ---------- */
export function toYaml(v: unknown, ind = 0): string {
  const pad = "  ".repeat(ind);
  const scalar = (x: unknown) => {
    if (x === null) return "null";
    if (typeof x === "string") return /^[\w./-][\w ./@-]*$/.test(x) && !/^(true|false|null|yes|no|~|-?\d+(\.\d+)?)$/i.test(x) ? x : JSON.stringify(x);
    return String(x);
  };
  if (Array.isArray(v)) return v.length ? v.map((x) => (x && typeof x === "object" ? `${pad}-\n${toYaml(x, ind + 1)}` : `${pad}- ${scalar(x)}`)).join("\n") : `${pad}[]`;
  if (v && typeof v === "object") {
    const e = Object.entries(v as object);
    return e.length ? e.map(([k, x]) => (x && typeof x === "object" && Object.keys(x).length ? `${pad}${scalar(k)}:\n${toYaml(x, ind + 1)}` : `${pad}${scalar(k)}: ${x && typeof x === "object" ? (Array.isArray(x) ? "[]" : "{}") : scalar(x)}`)).join("\n") : `${pad}{}`;
  }
  return pad + scalar(v);
}
export function fromYaml(src: string): unknown {
  const ls = src.split(/\r?\n/).map((l) => l.replace(/\s+#.*$/, "")).filter((l) => l.trim() && !l.trim().startsWith("#") && l.trim() !== "---");
  let i = 0;
  const ind = (l: string) => l.match(/^ */)![0].length;
  const sc = (s: string): unknown => {
    s = s.trim();
    if (/^".*"$/.test(s)) return JSON.parse(s);
    if (/^'.*'$/.test(s)) return s.slice(1, -1).replace(/''/g, "'");
    if (/^(null|~)$/i.test(s) || s === "") return null;
    if (/^(true|yes)$/i.test(s)) return true;
    if (/^(false|no)$/i.test(s)) return false;
    if (/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s)) return Number(s);
    if (/^\[.*\]$/.test(s)) return s.slice(1, -1).split(",").map((x) => x.trim()).filter(Boolean).map(sc);
    if (/^\{.*\}$/.test(s)) return Object.fromEntries(s.slice(1, -1).split(",").filter((x) => x.trim()).map((kv) => { const [k, ...r] = kv.split(":"); return [String(sc(k)), sc(r.join(":"))]; }));
    return s;
  };
  const block = (level: number): unknown => {
    if (i >= ls.length) return null;
    if (ls[i].trim().startsWith("- ") || ls[i].trim() === "-") {
      const arr: unknown[] = [];
      while (i < ls.length && ind(ls[i]) === level && /^-( |$)/.test(ls[i].trim())) {
        const rest = ls[i].trim().slice(1).trim();
        i++;
        if (!rest) arr.push(block(i < ls.length ? ind(ls[i]) : level + 2));
        else if (/^[^"'{[][^:]*:( |$)/.test(rest)) {
          // "- key: value" starts an inline map
          const inner = " ".repeat(level + 2) + rest;
          ls.splice(--i, 1, inner);
          arr.push(block(level + 2));
        } else arr.push(sc(rest));
      }
      return arr;
    }
    const obj: Record<string, unknown> = {};
    while (i < ls.length && ind(ls[i]) === level) {
      const m = ls[i].trim().match(/^("[^"]*"|'[^']*'|[^:]+):\s*(.*)$/);
      if (!m) throw new Error(`Can't read line: ${ls[i].trim()}`);
      const key = String(sc(m[1]));
      i++;
      if (m[2] === "|" || m[2] === ">") {
        const out: string[] = [];
        const lvl = i < ls.length ? ind(ls[i]) : 0;
        while (i < ls.length && ind(ls[i]) >= lvl && lvl > level) out.push(ls[i++].slice(lvl));
        obj[key] = out.join(m[2] === "|" ? "\n" : " ");
      } else if (m[2] === "") obj[key] = i < ls.length && ind(ls[i]) > level ? block(ind(ls[i])) : i < ls.length && ind(ls[i]) === level && ls[i].trim().startsWith("-") ? block(level) : null;
      else obj[key] = sc(m[2]);
    }
    return obj;
  };
  return block(ls.length ? ind(ls[0]) : 0);
}

/* ---------- XML ---------- */
function xmlToObj(n: Element): unknown {
  const o: Record<string, unknown> = {};
  for (const a of n.attributes) o[`@${a.name}`] = a.value;
  const kids = [...n.children];
  if (!kids.length) {
    const t = n.textContent?.trim() ?? "";
    return Object.keys(o).length ? (t ? { ...o, "#text": t } : o) : t;
  }
  for (const k of kids) {
    const v = xmlToObj(k);
    o[k.tagName] = k.tagName in o ? ([] as unknown[]).concat(o[k.tagName], v) : v;
  }
  return o;
}
const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function objToXml(v: unknown, tag: string, ind = 0): string {
  const pad = "  ".repeat(ind);
  const safe = tag.replace(/[^\w.-]/g, "_").replace(/^(\d)/, "_$1") || "item";
  if (Array.isArray(v)) return v.map((x) => objToXml(x, tag, ind)).join("\n");
  if (v && typeof v === "object") {
    const e = Object.entries(v as object);
    const attrs = e.filter(([k]) => k.startsWith("@")).map(([k, x]) => ` ${k.slice(1)}="${xmlEsc(String(x))}"`).join("");
    const kids = e.filter(([k]) => !k.startsWith("@") && k !== "#text");
    const t = (v as Record<string, unknown>)["#text"];
    if (!kids.length) return `${pad}<${safe}${attrs}>${t !== undefined ? xmlEsc(String(t)) : ""}</${safe}>`;
    return `${pad}<${safe}${attrs}>\n${kids.map(([k, x]) => objToXml(x, k, ind + 1)).join("\n")}\n${pad}</${safe}>`;
  }
  return `${pad}<${safe}>${xmlEsc(String(v ?? ""))}</${safe}>`;
}
function prettyMarkup(src: string, html = false) {
  const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
  const toks = src.replace(/>\s+</g, "><").trim().split(/(<[^>]+>)/).filter((s) => s.trim());
  let d = 0;
  return toks
    .map((t) => {
      if (t.startsWith("</")) d = Math.max(0, d - 1);
      const line = "  ".repeat(d) + t.trim();
      const name = t.match(/^<([\w:-]+)/)?.[1] ?? "";
      if (t.startsWith("<") && !t.startsWith("</") && !t.endsWith("/>") && !t.startsWith("<?") && !t.startsWith("<!") && !(html && VOID.test(name))) d++;
      return line;
    })
    .join("\n")
    .replace(/(<([\w:-]+)[^>]*>)\n\s*([^<\n]+)\n\s*(<\/\2>)/g, "$1$3$4");
}

/* ---------- JSON → types ---------- */
export function jsonToTs(v: unknown, name: string, out: string[]): string {
  const cap = (s: string) => s.replace(/(^|[^a-zA-Z0-9])([a-z])/g, (_, __, c) => c.toUpperCase()).replace(/[^A-Za-z0-9]/g, "") || "Item";
  if (v === null) return "null";
  if (Array.isArray(v)) {
    if (!v.length) return "unknown[]";
    const merged = v.every((x) => x && typeof x === "object" && !Array.isArray(x)) ? Object.assign({}, ...v) : v[0];
    const t = jsonToTs(merged, name.replace(/s$/, ""), out);
    return t.includes("|") ? `(${t})[]` : `${t}[]`;
  }
  if (typeof v === "object") {
    const n = cap(name);
    const body = Object.entries(v as object).map(([k, x]) => `  ${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${jsonToTs(x, k, out)};`).join("\n");
    out.push(`export interface ${n} {\n${body}\n}`);
    return n;
  }
  return typeof v;
}

/* ---------- small encoders ---------- */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base32(bytes: Uint8Array) {
  let bits = 0, val = 0, out = "";
  for (const b of bytes) {
    val = (val << 8) | b;
    bits += 8;
    while (bits >= 5) (out += B32[(val >>> (bits - 5)) & 31]), (bits -= 5);
  }
  if (bits) out += B32[(val << (5 - bits)) & 31];
  return out + "=".repeat((8 - (out.length % 8)) % 8);
}
function unbase32(s: string) {
  let bits = 0, val = 0;
  const out: number[] = [];
  for (const c of s.toUpperCase().replace(/=+$/, "")) {
    const i = B32.indexOf(c);
    if (i < 0) throw new Error("Not valid Base32.");
    val = (val << 5) | i;
    bits += 5;
    if (bits >= 8) out.push((val >>> (bits - 8)) & 255), (bits -= 8);
  }
  return new Uint8Array(out);
}
function base58(bytes: Uint8Array) {
  let n = BigInt("0x" + ([...bytes].map((b) => b.toString(16).padStart(2, "0")).join("") || "0"));
  let out = "";
  while (n > 0n) (out = B58[Number(n % 58n)] + out), (n /= 58n);
  for (const b of bytes) if (b === 0) out = "1" + out; else break;
  return out;
}
function unbase58(s: string) {
  let n = 0n;
  for (const c of s) {
    const i = B58.indexOf(c);
    if (i < 0) throw new Error("Not valid Base58.");
    n = n * 58n + BigInt(i);
  }
  let h = n.toString(16);
  if (h.length % 2) h = "0" + h;
  const body = n ? h.match(/../g)!.map((x) => parseInt(x, 16)) : [];
  return new Uint8Array([...Array(s.match(/^1*/)![0].length).fill(0), ...body]);
}
const enc = (t: string) => new TextEncoder().encode(t);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);

const HTTP: Record<number, string> = { 100: "Continue", 101: "Switching Protocols", 200: "OK", 201: "Created", 202: "Accepted", 204: "No Content", 206: "Partial Content", 301: "Moved Permanently", 302: "Found (temporary redirect)", 303: "See Other", 304: "Not Modified", 307: "Temporary Redirect", 308: "Permanent Redirect", 400: "Bad Request – the server couldn't understand the request", 401: "Unauthorized – log in or send a valid token", 403: "Forbidden – you're logged in but not allowed", 404: "Not Found", 405: "Method Not Allowed", 408: "Request Timeout", 409: "Conflict", 410: "Gone", 413: "Payload Too Large", 415: "Unsupported Media Type", 418: "I'm a teapot", 422: "Unprocessable Entity – validation failed", 429: "Too Many Requests – rate limited", 500: "Internal Server Error", 501: "Not Implemented", 502: "Bad Gateway", 503: "Service Unavailable", 504: "Gateway Timeout" };
const MIME: Record<string, string> = { html: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", json: "application/json", xml: "application/xml", txt: "text/plain", csv: "text/csv", md: "text/markdown", pdf: "application/pdf", zip: "application/zip", gz: "application/gzip", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon", avif: "image/avif", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", wasm: "application/wasm", apk: "application/vnd.android.package-archive", exe: "application/vnd.microsoft.portable-executable", sql: "application/sql", ics: "text/calendar", vcf: "text/vcard", epub: "application/epub+zip" };
const GITIGNORE: Record<string, string> = {
  node: "node_modules/\n.next/\ndist/\nbuild/\n.env*\n!.env.example\nnpm-debug.log*\n.vercel\ncoverage/",
  python: "__pycache__/\n*.py[cod]\n.venv/\nvenv/\n.env\n*.egg-info/\ndist/\nbuild/\n.ipynb_checkpoints/\n.pytest_cache/",
  java: "*.class\ntarget/\nbuild/\n.gradle/\n*.jar\nout/",
  android: "*.apk\n*.aab\n.gradle/\nlocal.properties\n/build\ncaptures/",
  flutter: ".dart_tool/\nbuild/\n.flutter-plugins*\n.packages\n.pub-cache/",
  os: ".DS_Store\nThumbs.db\ndesktop.ini\n*.swp\n.idea/\n.vscode/*\n!.vscode/settings.json",
};

export const DEV_GEN_TOOLS: Tool[] = [
  D("json-minify", "JSON Minifier", "Squash JSON onto one line and see the bytes saved.", ["minify json", "compact json", "compress json"], (t) => JSON.stringify(parseJson(t))),
  textStats({ id: "json-validator", name: "JSON Validator", category: "developer", blurb: "Check JSON and get the exact line and column of any error.", keywords: ["validate json", "json lint", "json error", "check json"], fn: (t) => {
    const v = parseJson(t);
    let depth = 0, keys = 0;
    const walk = (x: unknown, d: number) => {
      depth = Math.max(depth, d);
      if (x && typeof x === "object") for (const [, y] of Object.entries(x)) keys++, walk(y, d + 1);
    };
    walk(v, 0);
    return [{ label: "Valid", value: "✓ Yes" }, { label: "Root type", value: Array.isArray(v) ? `array (${v.length} items)` : typeof v }, { label: "Total keys / items", value: String(keys) }, { label: "Max depth", value: String(depth) }, { label: "Size", value: `${t.length.toLocaleString()} chars` }];
  } }),
  D("json-to-yaml", "JSON to YAML", "Convert JSON into clean, readable YAML.", ["yaml", "json yaml", "config"], (t) => toYaml(parseJson(t)), { sample: '{"name":"kitnuvo","version":1,"tags":["offline","fast"],"build":{"node":20}}' }),
  D("yaml-to-json", "YAML to JSON", "Turn YAML config files into formatted JSON.", ["yaml to json", "yml", "convert yaml", "docker compose"], (t) => JSON.stringify(fromYaml(t), null, 2), { sample: "name: kitnuvo\nversion: 1\ntags:\n  - offline\n  - fast\nbuild:\n  node: 20" }),
  D("json-to-xml", "JSON to XML", "Convert JSON objects into well-formed XML.", ["json xml", "xml converter"], (t, o) => `<?xml version="1.0" encoding="UTF-8"?>\n${objToXml(parseJson(t), String(o.root) || "root")}`, { options: [txt("root", "Root element", "root")] }),
  D("xml-to-json", "XML to JSON", "Turn XML (RSS, config, SOAP) into JSON. Attributes become @keys.", ["xml json", "rss to json", "parse xml"], (t) => {
    const doc = new DOMParser().parseFromString(t, "application/xml");
    const err = doc.querySelector("parsererror");
    if (err) throw new Error("Invalid XML: " + (err.textContent ?? "").split("\n")[0]);
    return JSON.stringify({ [doc.documentElement.tagName]: xmlToObj(doc.documentElement) }, null, 2);
  }, { sample: '<note id="7"><to>Asha</to><from>Ravi</from><body>Exam at 10</body></note>' }),
  D("xml-formatter", "XML Formatter", "Pretty-print or minify XML with proper indentation.", ["format xml", "beautify xml", "xml pretty"], (t, o) => {
    if (new DOMParser().parseFromString(t, "application/xml").querySelector("parsererror")) throw new Error("That isn't valid XML.");
    return o.min ? t.replace(/>\s+</g, "><").trim() : prettyMarkup(t);
  }, { options: [tog("min", "Minify instead")] }),
  D("html-formatter", "HTML Beautifier", "Indent messy HTML so it is readable again.", ["format html", "beautify html", "html pretty", "indent html"], (t) => prettyMarkup(t, true), { sample: "<div><h1>Hi</h1><ul><li>One</li><li>Two</li></ul><img src=a.png></div>" }),
  D("html-minifier", "HTML Minifier", "Strip comments and whitespace from HTML.", ["minify html", "compress html"], (t) => t.replace(/<!--(?!\[if)[\s\S]*?-->/g, "").replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim()),
  D("js-minifier", "JavaScript Minifier (light)", "Remove comments and extra whitespace from JS safely (no renaming).", ["minify js", "compress javascript", "uglify"], (t) => {
    // Tokenise strings/regex-ish/template literals so we never touch their contents.
    let out = "", i = 0;
    while (i < t.length) {
      const c = t[i], n = t[i + 1];
      if (c === '"' || c === "'" || c === "`") {
        let j = i + 1;
        while (j < t.length && t[j] !== c) j += t[j] === "\\" ? 2 : 1;
        out += t.slice(i, j + 1);
        i = j + 1;
      } else if (c === "/" && n === "/") while (i < t.length && t[i] !== "\n") i++;
      else if (c === "/" && n === "*") (i = t.indexOf("*/", i + 2)), (i = i < 0 ? t.length : i + 2);
      else if (/\s/.test(c)) {
        let j = i;
        let nl = false;
        while (j < t.length && /\s/.test(t[j])) (nl ||= t[j] === "\n"), j++;
        const a = out.slice(-1), b = t[j] ?? "";
        if (/[\w$]/.test(a) && /[\w$]/.test(b)) out += nl ? "\n" : " ";
        else if (nl && !/[{}(\[,;:=+\-*/&|!?<>]/.test(a) && !/[})\],;:.=+*/&|?<>]/.test(b)) out += "\n";
        i = j;
      } else (out += c), i++;
    }
    return out.trim();
  }),
  D("css-beautifier", "CSS Beautifier", "Re-indent minified CSS into one rule per line.", ["format css", "beautify css", "unminify css"], (t) => t.replace(/\s*\{\s*/g, " {\n  ").replace(/;\s*/g, ";\n  ").replace(/\s*\}\s*/g, "\n}\n\n").replace(/\n  \n\}/g, "\n}").replace(/,(?=[^\n{]*\{)/g, ",\n").trim()),
  D("json-to-typescript", "JSON to TypeScript", "Generate TypeScript interfaces from a JSON sample.", ["typescript interface", "json to ts", "types from json"], (t, o) => {
    const out: string[] = [];
    const root = jsonToTs(parseJson(t), String(o.name) || "Root", out);
    return out.length ? out.join("\n\n") : `export type ${o.name || "Root"} = ${root};`;
  }, { options: [txt("name", "Root name", "Root")], sample: '{"id":1,"name":"Asha","marks":[{"subject":"Maths","score":92}],"active":true}' }),
  D("json-sort-keys", "Sort JSON Keys", "Alphabetise object keys at every level, for clean diffs.", ["sort json", "order keys", "alphabetical json"], (t) => {
    const s = (v: unknown): unknown => (Array.isArray(v) ? v.map(s) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, s((v as Record<string, unknown>)[k])])) : v);
    return JSON.stringify(s(parseJson(t)), null, 2);
  }),
  D("json-path", "JSON Path Query", "Pull values out of JSON with a path like data.items[0].name or items[*].id.", ["json path", "jq", "query json", "extract json"], (t, o) => {
    let cur: unknown[] = [parseJson(t)];
    for (const part of String(o.path).replace(/^\$\.?/, "").match(/[^.[\]]+|\[\*\]|\[\d+\]/g) ?? []) {
      cur = cur.flatMap((v) => {
        if (part === "[*]" || part === "*") return Array.isArray(v) ? v : v && typeof v === "object" ? Object.values(v) : [];
        const k = part.replace(/^\[|\]$/g, "");
        return v && typeof v === "object" && k in (v as object) ? [(v as Record<string, unknown>)[k]] : [];
      });
    }
    if (!cur.length) throw new Error("Nothing at that path.");
    return JSON.stringify(cur.length === 1 ? cur[0] : cur, null, 2);
  }, { options: [txt("path", "Path", "items[*].name")], sample: '{"items":[{"name":"Pen","price":10},{"name":"Book","price":120}]}' }),
  D("string-escaper", "String Escape / Unescape", "Escape text for JSON, JavaScript, SQL, CSV or regex, or unescape JSON strings.", ["escape string", "unescape", "json string", "sql quotes", "escape quotes"], (t, o) => {
    switch (o.mode) {
      case "json": return JSON.stringify(t);
      case "unjson": return JSON.parse(t.trim().startsWith('"') ? t : `"${t}"`);
      case "sql": return `'${t.replace(/'/g, "''")}'`;
      case "csv": return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
      case "regex": return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      default: return t;
    }
  }, { options: [sel("mode", "Mode", "json", [["json", "Escape for JSON / JS"], ["unjson", "Unescape JSON string"], ["sql", "Escape for SQL"], ["csv", "Escape for CSV"], ["regex", "Escape for regex"]])] }),
  D("base32", "Base32 Encode / Decode", "RFC 4648 Base32, used by 2FA secrets and more.", ["base32", "totp secret", "encode"], (t, o) => (o.mode === "decode" ? dec(unbase32(t.trim())) : base32(enc(t))), { options: [sel("mode", "Mode", "encode", [["encode", "Encode"], ["decode", "Decode"]])] }),
  D("base58", "Base58 Encode / Decode", "Bitcoin-style Base58 with no confusing 0/O/I/l characters.", ["base58", "bitcoin", "short id"], (t, o) => (o.mode === "decode" ? dec(unbase58(t.trim())) : base58(enc(t))), { options: [sel("mode", "Mode", "encode", [["encode", "Encode"], ["decode", "Decode"]])] }),
  textStats({ id: "url-parser", name: "URL Parser", category: "developer", blurb: "Break a URL into protocol, host, path, query parameters and hash.", keywords: ["parse url", "query params", "url parts", "decode url"], sample: "https://shop.example.com:8080/products/shoes?color=red&size=9#reviews", fn: (t) => {
    const u = new URL(t.trim());
    return [
      { label: "Protocol", value: u.protocol },
      { label: "Host", value: u.hostname },
      { label: "Port", value: u.port || "(default)" },
      { label: "Path", value: decodeURIComponent(u.pathname) },
      ...[...u.searchParams].map(([k, v]) => ({ label: `?${k}`, value: v })),
      { label: "Hash", value: u.hash || "–" },
      { label: "Origin", value: u.origin },
    ];
  } }),
  D("query-string-json", "Query String ↔ JSON", "a=1&b=two ↔ {\"a\":\"1\",\"b\":\"two\"}, both ways.", ["query string", "url params", "form data", "querystring"], (t) => {
    const s = t.trim();
    if (s.startsWith("{")) return new URLSearchParams(Object.entries(parseJson(s)).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, String(x)]) : [[k, String(v)]]))).toString();
    const o: Record<string, string | string[]> = {};
    for (const [k, v] of new URLSearchParams(s.replace(/^.*\?/, ""))) o[k] = k in o ? ([] as string[]).concat(o[k], v) : v;
    return JSON.stringify(o, null, 2);
  }, { sample: "name=Asha&dept=CSE&skills=python&skills=sql" }),
  textStats({ id: "user-agent-parser", name: "User-Agent Parser", category: "developer", blurb: "Browser, version, OS and device from any user-agent string (yours by default).", keywords: ["user agent", "browser detect", "ua string", "what browser"], fn: (t) => {
    const ua = t.trim() || navigator.userAgent;
    const b = /Edg\/([\d.]+)/.exec(ua) ? ["Edge", RegExp.$1] : /OPR\/([\d.]+)/.exec(ua) ? ["Opera", RegExp.$1] : /SamsungBrowser\/([\d.]+)/.exec(ua) ? ["Samsung Internet", RegExp.$1] : /Firefox\/([\d.]+)/.exec(ua) ? ["Firefox", RegExp.$1] : /Chrome\/([\d.]+)/.exec(ua) ? ["Chrome", RegExp.$1] : /Version\/([\d.]+).*Safari/.exec(ua) ? ["Safari", RegExp.$1] : ["Unknown", ""];
    const os = /Windows NT 10/.test(ua) ? "Windows 10/11" : /Windows/.test(ua) ? "Windows" : /Android ([\d.]+)/.exec(ua) ? `Android ${RegExp.$1}` : /iPhone OS ([\d_]+)/.exec(ua) ? `iOS ${RegExp.$1.replace(/_/g, ".")}` : /iPad/.test(ua) ? "iPadOS" : /Mac OS X ([\d_]+)/.exec(ua) ? `macOS ${RegExp.$1.replace(/_/g, ".")}` : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "Unknown";
    return [{ label: "Browser", value: `${b[0]} ${b[1]}` }, { label: "OS", value: os }, { label: "Device", value: /Mobi|iPhone|Android(?!.*Tablet)/.test(ua) ? "Mobile" : /iPad|Tablet/.test(ua) ? "Tablet" : "Desktop" }, { label: "Engine", value: /Gecko\/\d/.test(ua) && /Firefox/.test(ua) ? "Gecko" : /AppleWebKit/.test(ua) ? (/Chrome/.test(ua) ? "Blink" : "WebKit") : "Unknown" }, { label: "Bot?", value: /bot|crawl|spider|slurp/i.test(ua) ? "Yes" : "No" }];
  }, placeholder: "Leave empty to use your browser" }),
  D("curl-to-fetch", "cURL to fetch()", "Convert a curl command into JavaScript fetch code.", ["curl", "fetch", "convert curl", "api code"], (t) => {
    const args = (t.replace(/\\\n/g, " ").match(/'[^']*'|"(?:\\.|[^"])*"|\S+/g) ?? []).map((a) => a.replace(/^['"]|['"]$/g, ""));
    let url = "", method = "", body: string | null = null;
    const headers: Record<string, string> = {};
    for (let i = 1; i < args.length; i++) {
      const a = args[i];
      if (a === "-X" || a === "--request") method = args[++i];
      else if (a === "-H" || a === "--header") {
        const [k, ...v] = args[++i].split(":");
        headers[k.trim()] = v.join(":").trim();
      } else if (/^(-d|--data|--data-raw|--data-binary)$/.test(a)) body = args[++i];
      else if (a === "-u" || a === "--user") headers.Authorization = `Basic ${btoa(args[++i])}`;
      else if (!a.startsWith("-") && !url) url = a;
    }
    if (!url) throw new Error("No URL found in that curl command.");
    method ||= body ? "POST" : "GET";
    const opts = [`  method: "${method}"`, Object.keys(headers).length ? `  headers: ${JSON.stringify(headers, null, 2).replace(/\n/g, "\n  ")}` : "", body ? `  body: ${/^[{[]/.test(body) ? `JSON.stringify(${body})` : JSON.stringify(body)}` : ""].filter(Boolean);
    return `const res = await fetch("${url}", {\n${opts.join(",\n")},\n});\nconst data = await res.json();\nconsole.log(data);`;
  }, { sample: `curl -X POST https://api.example.com/users -H "Content-Type: application/json" -d '{"name":"Asha"}'` }),
  textStats({ id: "http-status-codes", name: "HTTP Status Code Lookup", category: "developer", blurb: "What does 403 or 502 mean? Plain-English meaning of any status code.", keywords: ["http status", "404", "500", "status code", "error code"], sample: "403", fn: (t) => {
    const codes = (t.match(/\d{3}/g) ?? Object.keys(HTTP)).map(Number);
    return codes.map((c) => ({ label: String(c), value: HTTP[c] ?? (c < 200 ? "Informational" : c < 300 ? "Success" : c < 400 ? "Redirect" : c < 500 ? "Client error" : "Server error") }));
  } }),
  textStats({ id: "mime-type-lookup", name: "MIME Type Lookup", category: "developer", blurb: "File extension ↔ Content-Type, e.g. .webp → image/webp.", keywords: ["mime type", "content type", "file extension", "media type"], sample: "pdf docx webp", fn: (t) => {
    const qs = t.toLowerCase().split(/[\s,]+/).filter(Boolean);
    return qs.map((q) => {
      const ext = q.replace(/^.*\./, "");
      if (MIME[ext]) return { label: `.${ext}`, value: MIME[ext] };
      const hit = Object.entries(MIME).filter(([, m]) => m === q).map(([e]) => "." + e);
      return { label: q, value: hit.length ? hit.join(", ") : "Unknown" };
    });
  } }),
  textStats({ id: "chmod-calculator", name: "Chmod Calculator", category: "developer", blurb: "755 ↔ rwxr-xr-x, with who can read, write and run.", keywords: ["chmod", "permissions", "linux", "755", "rwx"], sample: "755", fn: (t) => {
    let s = t.trim();
    if (/^[rwx-]{9}$/.test(s)) s = [0, 3, 6].map((i) => [...s.slice(i, i + 3)].reduce((a, c, j) => a + (c !== "-" ? [4, 2, 1][j] : 0), 0)).join("");
    if (!/^[0-7]{3}$/.test(s)) throw new Error("Enter 3 digits like 755 or rwxr-xr-x.");
    const sym = [...s].map((d) => ["r", "w", "x"].map((c, j) => (+d & [4, 2, 1][j] ? c : "-")).join("")).join("");
    const who = ["Owner", "Group", "Others"];
    return [{ label: "Numeric", value: s }, { label: "Symbolic", value: sym }, ...[...s].map((d, i) => ({ label: who[i], value: [+d & 4 && "read", +d & 2 && "write", +d & 1 && "execute"].filter(Boolean).join(", ") || "nothing" })), { label: "Command", value: `chmod ${s} file` }];
  } }),
  D("line-endings", "Line Ending Converter", "Convert between Windows (CRLF) and Unix/Mac (LF) line endings.", ["crlf", "lf", "line endings", "dos2unix", "newline"], (t, o) => (o.to === "crlf" ? t.replace(/\r?\n/g, "\r\n") : t.replace(/\r\n?/g, "\n")), { options: [sel("to", "Convert to", "lf", [["lf", "LF (Linux / Mac)"], ["crlf", "CRLF (Windows)"]])], format: "plain" }),
  D("html-to-markdown", "HTML to Markdown", "Convert HTML (headings, links, lists, bold) into Markdown.", ["html markdown", "html to md", "convert html"], (t) => {
    const doc = new DOMParser().parseFromString(t, "text/html");
    const walk = (n: Node, ctx = ""): string => {
      if (n.nodeType === 3) return (n.textContent ?? "").replace(/\s+/g, " ");
      if (n.nodeType !== 1) return "";
      const e = n as Element, k = () => [...e.childNodes].map((c) => walk(c, ctx)).join("");
      const tag = e.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) return `\n\n${"#".repeat(+tag[1])} ${k().trim()}\n\n`;
      if (tag === "p" || tag === "div") return `\n\n${k().trim()}\n\n`;
      if (tag === "br") return "  \n";
      if (tag === "strong" || tag === "b") return `**${k()}**`;
      if (tag === "em" || tag === "i") return `*${k()}*`;
      if (tag === "code" && e.parentElement?.tagName !== "PRE") return `\`${k()}\``;
      if (tag === "pre") return `\n\n\`\`\`\n${e.textContent}\n\`\`\`\n\n`;
      if (tag === "a") return `[${k()}](${e.getAttribute("href") ?? ""})`;
      if (tag === "img") return `![${e.getAttribute("alt") ?? ""}](${e.getAttribute("src") ?? ""})`;
      if (tag === "ul" || tag === "ol") return `\n${[...e.children].map((li, i) => `${ctx}${tag === "ol" ? `${i + 1}.` : "-"} ${[...li.childNodes].map((c) => walk(c, ctx + "  ")).join("").trim()}`).join("\n")}\n`;
      if (tag === "blockquote") return `\n\n> ${k().trim().replace(/\n/g, "\n> ")}\n\n`;
      if (tag === "hr") return "\n\n---\n\n";
      if (tag === "script" || tag === "style") return "";
      return k();
    };
    return walk(doc.body).replace(/\n{3,}/g, "\n\n").trim();
  }, { sample: "<h1>Notes</h1><p>This is <b>bold</b> and a <a href='https://x.com'>link</a>.</p><ul><li>One</li><li>Two</li></ul>", format: "markdown" }),
  D("sql-minify", "SQL Minifier", "Strip comments and whitespace from SQL queries.", ["minify sql", "compact sql", "one line sql"], (t) => t.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").replace(/\s*([(),;=<>])\s*/g, "$1").trim()),
  textTool({ id: "gitignore-generator", name: ".gitignore Generator", category: "developer", blurb: "A ready .gitignore for Node, Python, Java, Android, Flutter and OS junk.", keywords: ["gitignore", "git", "ignore files"], fn: (_t, o) => Object.keys(GITIGNORE).filter((k) => o[k]).map((k) => `# ${k}\n${GITIGNORE[k]}`).join("\n\n"), options: Object.keys(GITIGNORE).map((k) => tog(k, k === "os" ? "OS & editor files" : k[0].toUpperCase() + k.slice(1), k === "node" || k === "os")), placeholder: "(nothing to type, just pick and run)" }),
  D("env-to-json", ".env ↔ JSON", "Convert KEY=value .env files to JSON and back.", ["env", "dotenv", "environment variables", "config"], (t) => {
    if (t.trim().startsWith("{")) return Object.entries(parseJson(t)).map(([k, v]) => `${k}=${/[\s#"']/.test(String(v)) ? JSON.stringify(String(v)) : v}`).join("\n");
    const o: Record<string, string> = {};
    for (const l of t.split("\n")) {
      const m = l.match(/^\s*(?:export\s+)?([\w.]+)\s*=\s*(.*)?\s*$/);
      if (m) o[m[1]] = (m[2] ?? "").replace(/\s+#.*$/, "").replace(/^(['"])(.*)\1$/, "$2");
    }
    return JSON.stringify(o, null, 2);
  }, { sample: "DATABASE_URL=postgres://localhost/db\nDEBUG=true\n# comment\nAPP_NAME=\"Kit nuvo\"" }),
  textTool({ id: "meta-tag-generator", name: "Meta & Open Graph Tags", category: "developer", blurb: "SEO title, description and social share tags for any page, ready to paste.", keywords: ["meta tags", "open graph", "og tags", "seo", "twitter card"], format: "code", fn: (t, o) => {
    const e = (s: unknown) => String(s).replace(/"/g, "&quot;");
    return `<title>${e(o.title)}</title>\n<meta name="description" content="${e(t.trim())}">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<link rel="canonical" href="${e(o.url)}">\n\n<!-- Open Graph -->\n<meta property="og:type" content="website">\n<meta property="og:title" content="${e(o.title)}">\n<meta property="og:description" content="${e(t.trim())}">\n<meta property="og:url" content="${e(o.url)}">\n<meta property="og:image" content="${e(o.image)}">\n\n<!-- Twitter / X -->\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="${e(o.title)}">\n<meta name="twitter:description" content="${e(t.trim())}">\n<meta name="twitter:image" content="${e(o.image)}">`;
  }, options: [txt("title", "Page title", "Kitnuvo – every tool, zero uploads"), txt("url", "Page URL", "https://example.com/"), txt("image", "Share image URL", "https://example.com/og.png")], placeholder: "Page description (about 150 characters)", sample: "800+ free tools that run entirely in your browser." }),
  textTool({ id: "robots-txt-generator", name: "robots.txt Generator", category: "developer", blurb: "Allow or block crawlers and AI bots, and point to your sitemap.", keywords: ["robots.txt", "crawler", "seo", "block ai bots", "sitemap"], format: "code", fn: (t, o) => {
    const dis = t.split("\n").map((s) => s.trim()).filter(Boolean);
    let out = `User-agent: *\n${dis.length ? dis.map((d) => `Disallow: ${d.startsWith("/") ? d : "/" + d}`).join("\n") : "Allow: /"}\n`;
    if (o.ai) out += `\n# Block AI training crawlers\n${["GPTBot", "CCBot", "Google-Extended", "anthropic-ai", "ClaudeBot", "PerplexityBot", "Bytespider"].map((b) => `User-agent: ${b}\nDisallow: /`).join("\n\n")}\n`;
    if (String(o.sitemap).trim()) out += `\nSitemap: ${o.sitemap}\n`;
    return out;
  }, options: [txt("sitemap", "Sitemap URL", "https://example.com/sitemap.xml"), tog("ai", "Block AI training bots")], placeholder: "Paths to block, one per line (e.g. /admin)", sample: "/admin\n/private" }),
  D("sitemap-generator", "Sitemap.xml Generator", "Paste your page URLs and get a valid sitemap.xml file.", ["sitemap", "xml sitemap", "seo", "google search console"], (t, o) => {
    const urls = t.split("\n").map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s));
    if (!urls.length) throw new Error("Paste full URLs, one per line.");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u, i) => `  <url>\n    <loc>${xmlEsc(u)}</loc>\n    <lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>\n    <changefreq>${o.freq}</changefreq>\n    <priority>${i === 0 ? "1.0" : "0.8"}</priority>\n  </url>`).join("\n")}\n</urlset>`;
    return xml;
  }, { options: [sel("freq", "Change frequency", "weekly", ["daily", "weekly", "monthly", "yearly"])], sample: "https://example.com/\nhttps://example.com/about\nhttps://example.com/tools" }),
  D("json-diff", "JSON Compare", "Find added, removed and changed keys between two JSON documents (separate with ===).", ["json diff", "compare json", "json changes"], (t) => {
    const [a, b] = t.split(/^\s*={3,}\s*$/m).map((s) => parseJson(s));
    if (b === undefined) throw new Error("Separate the two JSON documents with a line of ===");
    const out: string[] = [];
    const walk = (x: unknown, y: unknown, p: string) => {
      if (JSON.stringify(x) === JSON.stringify(y)) return;
      if (x && y && typeof x === "object" && typeof y === "object" && Array.isArray(x) === Array.isArray(y)) {
        for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
          const kp = Array.isArray(x) ? `${p}[${k}]` : p ? `${p}.${k}` : k;
          if (!(k in (y as object))) out.push(`- ${kp}: ${JSON.stringify((x as Record<string, unknown>)[k])}`);
          else if (!(k in (x as object))) out.push(`+ ${kp}: ${JSON.stringify((y as Record<string, unknown>)[k])}`);
          else walk((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k], kp);
        }
      } else out.push(`~ ${p || "(root)"}: ${JSON.stringify(x)} → ${JSON.stringify(y)}`);
    };
    walk(a, b, "");
    return out.length ? `${out.length} difference(s)\n\n${out.join("\n")}` : "Identical ✓";
  }, { sample: '{"name":"Asha","cgpa":8.1,"skills":["py"]}\n===\n{"name":"Asha","cgpa":8.4,"skills":["py","sql"],"city":"Chennai"}' }),
  textStats({ id: "semver-compare", name: "Semver Compare", category: "developer", blurb: "Compare two versions (e.g. 1.10.0 vs 1.9.3) and see which is newer.", keywords: ["semver", "version compare", "npm version", "semantic versioning"], sample: "1.10.0\n1.9.3", fn: (t) => {
    const [a, b] = t.split(/[\n,\s]+/).filter(Boolean);
    if (!b) throw new Error("Enter two versions.");
    const p = (v: string) => v.replace(/^v/, "").split(/[-+]/)[0].split(".").map(Number);
    const [x, y] = [p(a), p(b)];
    let c = 0;
    for (let i = 0; i < 3 && !c; i++) c = Math.sign((x[i] ?? 0) - (y[i] ?? 0));
    const kind = x[0] !== y[0] ? "major" : x[1] !== y[1] ? "minor" : x[2] !== y[2] ? "patch" : "none";
    return [{ label: "Result", value: c === 0 ? "Equal" : c > 0 ? `${a} is newer` : `${b} is newer` }, { label: "Difference", value: kind }, { label: "^" + b + " allows " + a + "?", value: x[0] === y[0] && c >= 0 ? "Yes" : "No" }, { label: "~" + b + " allows " + a + "?", value: x[0] === y[0] && x[1] === y[1] && c >= 0 ? "Yes" : "No" }];
  } }),
  textStats({ id: "subnet-calculator", name: "IP Subnet Calculator", category: "developer", blurb: "CIDR to network, broadcast, mask, host range and host count.", keywords: ["subnet", "cidr", "ip calculator", "netmask", "ipv4"], sample: "192.168.1.10/24", fn: (t) => {
    const m = t.trim().match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)(?:\/(\d+))?$/);
    if (!m) throw new Error("Use the form 192.168.1.10/24");
    const ip = ((+m[1] << 24) | (+m[2] << 16) | (+m[3] << 8) | +m[4]) >>> 0, bits = m[5] ? +m[5] : 24;
    const mask = bits ? (0xffffffff << (32 - bits)) >>> 0 : 0, net = (ip & mask) >>> 0, bc = (net | ~mask) >>> 0;
    const q = (n: number) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");
    const hosts = bits >= 31 ? 2 ** (32 - bits) : 2 ** (32 - bits) - 2;
    const cls = +m[1] < 128 ? "A" : +m[1] < 192 ? "B" : +m[1] < 224 ? "C" : "D/E";
    const priv = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(t) ? "Private" : "Public";
    return [{ label: "Network", value: `${q(net)}/${bits}` }, { label: "Subnet mask", value: q(mask) }, { label: "Wildcard", value: q(~mask >>> 0) }, { label: "Broadcast", value: q(bc) }, { label: "Usable range", value: bits >= 31 ? `${q(net)} – ${q(bc)}` : `${q(net + 1)} – ${q(bc - 1)}` }, { label: "Usable hosts", value: hosts.toLocaleString() }, { label: "Class / type", value: `${cls}, ${priv}` }];
  } }),
  D("regex-escape", "Regex Escape", "Escape special characters so text matches literally in a regex.", ["escape regex", "regexp", "literal"], (t) => t.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")),
  textTool({ id: "fake-api-json", name: "Mock JSON Data Generator", category: "developer", blurb: "Realistic sample users, products or orders as JSON for testing APIs and UIs.", keywords: ["mock data", "fake json", "dummy data", "sample api", "test data"], format: "json", fn: (_t, o) => JSON.stringify(mockRows(String(o.kind), Number(o.n)), null, 2), options: [sel("kind", "Data", "users", ["users", "products", "orders", "students"]), { key: "n", label: "Rows", type: "number", min: 1, max: 1000, default: 10 }], placeholder: "(nothing to type)" }),
];
DEV_GEN_TOOLS.forEach((t) => {
  if (t.id !== "gitignore-generator" && t.id !== "fake-api-json") return;
  t.input = { kind: "none" };
  const run = t.run!;
  t.run = (_items, o, ctx) => run([{ kind: "text", text: "-" }], o, ctx);
});
// meta / robots use the text box as the description / paths — keep text input.

/* ---------- Mock data (shared with Data tools) ---------- */
const FIRST = "Aarav Aditi Arjun Ananya Diya Ishaan Kavya Krishna Meera Mohammed Neha Priya Rahul Riya Rohan Sai Saanvi Siddharth Tanvi Vihaan Zoya Fatima Karthik Lakshmi Nikhil Pooja Rajesh Sneha Varun Yash".split(" ");
const LAST = "Sharma Patel Iyer Reddy Khan Nair Gupta Singh Das Menon Joshi Kumar Rao Pillai Shaikh Verma Bose Chatterjee Mehta Naidu".split(" ");
const CITY = "Chennai Mumbai Delhi Bengaluru Hyderabad Pune Kolkata Kochi Coimbatore Jaipur Lucknow Ahmedabad Madurai Mysuru Indore".split(" ");
const PROD = "Notebook Pen Backpack Headphones Water Bottle Desk Lamp Keyboard Mouse Charger Calculator Planner Sticky Notes Highlighter Phone Stand Earbuds".split(" ");
export function mockRows(kind: string, n: number): Record<string, unknown>[] {
  let seed = 42;
  const r = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  return Array.from({ length: Math.min(1000, Math.max(1, n)) }, (_, i) => {
    const fn = pick(FIRST), ln = pick(LAST);
    if (kind === "products") return { id: i + 1, name: pick(PROD), price: Math.round(r() * 2000 + 49), stock: Math.floor(r() * 200), rating: +(3 + r() * 2).toFixed(1) };
    if (kind === "orders") return { order_id: `ORD-${1000 + i}`, customer: `${fn} ${ln}`, amount: Math.round(r() * 5000 + 99), status: pick(["paid", "shipped", "delivered", "cancelled"]), date: new Date(Date.UTC(2026, Math.floor(r() * 12), 1 + Math.floor(r() * 28))).toISOString().slice(0, 10) };
    if (kind === "students") return { roll_no: `21AD${String(i + 1).padStart(3, "0")}`, name: `${fn} ${ln}`, dept: pick(["CSE", "AI&DS", "ECE", "EEE", "MECH", "IT"]), cgpa: +(6 + r() * 4).toFixed(2), attendance: Math.round(65 + r() * 35) };
    return { id: i + 1, name: `${fn} ${ln}`, email: `${fn}.${ln}${i}@example.com`.toLowerCase(), phone: `+91 ${Math.floor(6 + r() * 4)}${String(Math.floor(r() * 1e9)).padStart(9, "0")}`, city: pick(CITY), age: 18 + Math.floor(r() * 40) };
  });
}
export { file, statsItem };
