// Security, files and validators. Crypto runs on the Web Crypto API, so nothing leaves the device.
import { baseName, canvasBlob, file, formatBytes, loadBitmap, makeCanvas, needFiles, needText, text, readText } from "@/lib/helpers";
import type { FileItem, Item, OptionField, Tool } from "@/lib/types";
import { calcTool, nf, sel, statsItem, textTool, tog, txt } from "./factory";

const enc = new TextEncoder(), dec = new TextDecoder();
const hex = (u: ArrayBuffer | Uint8Array) => [...new Uint8Array(u)].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64 = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0));
const b64url = (u: Uint8Array) => b64(u).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const rand = (n: number) => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] % n;
};
const range = (key: string, label: string, min: number, max: number, def: number, suffix?: string): OptionField => ({ key, label, type: "range", min, max, default: def, suffix });
const S = "security" as const, FL = "files" as const, U = "utilities" as const;

async function passKey(pass: string, salt: Uint8Array) {
  if (pass.length < 4) throw new Error("Enter a password of at least 4 characters.");
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt as BufferSource, iterations: 250000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const MAGIC = enc.encode("TVENC1");

/* ---------- base32 for TOTP ---------- */
function base32(s: string) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of s.toUpperCase().replace(/[\s=-]/g, "")) {
    const v = A.indexOf(c);
    if (v < 0) throw new Error("The secret must be Base32 (letters A–Z and digits 2–7).");
    bits += v.toString(2).padStart(5, "0");
  }
  return Uint8Array.from(bits.match(/.{8}/g) ?? [], (b) => parseInt(b, 2));
}
async function hmac(alg: string, key: Uint8Array, msg: Uint8Array) {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: alg }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, msg as BufferSource));
}

/* ---------- checksum validators ---------- */
const luhn = (n: string) => {
  const d = n.replace(/\D/g, "");
  let s = 0;
  for (let i = 0; i < d.length; i++) {
    let x = +d[d.length - 1 - i];
    if (i % 2) (x *= 2), x > 9 && (x -= 9);
    s += x;
  }
  return d.length > 11 && s % 10 === 0;
};
const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
const verhoeff = (n: string) => [...n].reverse().reduce((c, x, i) => VD[c][VP[i % 8][+x]], 0) === 0;
const cardBrand = (d: string) => (/^4/.test(d) ? "Visa" : /^(5[1-5]|2[2-7])/.test(d) ? "Mastercard" : /^3[47]/.test(d) ? "American Express" : /^(60|65|81|82|508)/.test(d) ? "RuPay / Discover" : /^35/.test(d) ? "JCB" : /^3[068]/.test(d) ? "Diners" : "Unknown");
function gstinOk(g: string) {
  const C = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = C.indexOf(g[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return C[(36 - (sum % 36)) % 36] === g[14];
}
function ibanOk(s: string) {
  const x = s.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(x)) return false;
  const r = (x.slice(4) + x.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let m = 0;
  for (const c of r) m = (m * 10 + +c) % 97;
  return m === 1;
}
const isbnOk = (s: string) => {
  const d = s.replace(/[-\s]/g, "").toUpperCase();
  if (/^\d{9}[\dX]$/.test(d)) return [...d].reduce((a, c, i) => a + (c === "X" ? 10 : +c) * (10 - i), 0) % 11 === 0;
  if (/^\d{13}$/.test(d)) return [...d].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0) % 10 === 0;
  return false;
};

/* ---------- tiny DER reader for certificates ---------- */
type Der = { tag: number; len: number; start: number; end: number; kids?: Der[] };
function der(b: Uint8Array, p = 0, end = b.length): Der[] {
  const out: Der[] = [];
  while (p < end) {
    const tag = b[p++];
    let len = b[p++];
    if (len & 0x80) {
      const n = len & 0x7f;
      len = 0;
      for (let i = 0; i < n; i++) len = len * 256 + b[p++];
    }
    const node: Der = { tag, len, start: p, end: p + len };
    if (tag & 0x20) node.kids = der(b, p, p + len);
    out.push(node);
    p += len;
  }
  return out;
}
const OIDS: Record<string, string> = { "2.5.4.3": "CN", "2.5.4.6": "C", "2.5.4.7": "L", "2.5.4.8": "ST", "2.5.4.10": "O", "2.5.4.11": "OU", "1.2.840.113549.1.9.1": "email", "1.2.840.113549.1.1.11": "sha256WithRSA", "1.2.840.113549.1.1.5": "sha1WithRSA", "1.2.840.10045.4.3.2": "ecdsa-with-SHA256", "1.2.840.10045.4.3.3": "ecdsa-with-SHA384", "1.2.840.113549.1.1.1": "RSA", "1.2.840.10045.2.1": "EC" };
const oid = (b: Uint8Array, n: Der) => {
  const v = b.subarray(n.start, n.end), out = [Math.floor(v[0] / 40), v[0] % 40];
  let x = 0;
  for (let i = 1; i < v.length; i++) (x = x * 128 + (v[i] & 0x7f)), v[i] & 0x80 || (out.push(x), (x = 0));
  return out.join(".");
};
const str = (b: Uint8Array, n: Der) => dec.decode(b.subarray(n.start, n.end));
const name = (b: Uint8Array, n: Der) => (n.kids ?? []).map((set) => { const [o, v] = set.kids![0].kids!; return `${OIDS[oid(b, o)] ?? oid(b, o)}=${str(b, v)}`; }).join(", ");
const time = (s: string) => { const y = s.length === 13 ? (+s.slice(0, 2) < 50 ? "20" : "19") + s.slice(0, 2) : s.slice(0, 4), r = s.length === 13 ? s.slice(2) : s.slice(4); return new Date(`${y}-${r.slice(0, 2)}-${r.slice(2, 4)}T${r.slice(4, 6)}:${r.slice(6, 8)}:${r.slice(8, 10)}Z`); };

/* ---------- file signatures ---------- */
const SIGS: [string, string, number[] | string, number?][] = [
  ["PNG image", "png", [0x89, 0x50, 0x4e, 0x47]], ["JPEG image", "jpg", [0xff, 0xd8, 0xff]], ["GIF image", "gif", "GIF8"], ["WebP image", "webp", "WEBP", 8], ["PDF document", "pdf", "%PDF"],
  ["ZIP archive (also DOCX/XLSX/PPTX/APK/JAR)", "zip", [0x50, 0x4b, 0x03, 0x04]], ["RAR archive", "rar", "Rar!"], ["7-Zip archive", "7z", [0x37, 0x7a, 0xbc, 0xaf]], ["GZIP archive", "gz", [0x1f, 0x8b]],
  ["MP3 audio (ID3)", "mp3", "ID3"], ["WAV audio", "wav", "WAVE", 8], ["FLAC audio", "flac", "fLaC"], ["OGG media", "ogg", "OggS"], ["MP4 / MOV / M4A video", "mp4", "ftyp", 4], ["Matroska / WebM", "mkv", [0x1a, 0x45, 0xdf, 0xa3]],
  ["Windows EXE/DLL", "exe", "MZ"], ["ELF executable", "elf", [0x7f, 0x45, 0x4c, 0x46]], ["SQLite database", "sqlite", "SQLite format"], ["BMP image", "bmp", "BM"], ["ICO icon", "ico", [0, 0, 1, 0]], ["TIFF image", "tif", [0x49, 0x49, 0x2a, 0]],
  ["MS Office legacy (DOC/XLS/PPT)", "doc", [0xd0, 0xcf, 0x11, 0xe0]], ["WOFF2 font", "woff2", "wOF2"], ["TTF font", "ttf", [0, 1, 0, 0]], ["AVIF/HEIC image", "heic", "ftypheic", 4], ["SVG / XML text", "svg", "<?xml"],
];
function sniff(u: Uint8Array) {
  for (const [label, ext, sig, off = 0] of SIGS) {
    const bytes = typeof sig === "string" ? [...enc.encode(sig)] : sig;
    if (bytes.every((b, i) => u[off + i] === b)) return { label, ext };
  }
  const sample = u.subarray(0, 512);
  const printable = sample.every((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127) || b >= 0xc2);
  return printable ? { label: "Plain text", ext: "txt" } : { label: "Unknown binary", ext: "bin" };
}

const WORDS = ("acid aged also area army away baby back bake ball band bank barn base bath bead beam bean bear beat bell belt bend best bike bird blue boat body bold bolt bond bone book boot born boss bowl brag brew brick bride brim brook brush bulb bull bump bunk burn bush busy cake calm camp cane cape card care cart case cash cast cave cell chai chef chip city clay clip club coal coat code coin cold comb cone cook cool cope copy cord core corn cost cozy crab crew crop crow cube cure curl cute dairy dance dart dash dawn deal deer desk dial dice dime dine dish dock dome door dove draw drum duck dune dust eagle earth easy echo edge elbow ember epic fable face fact fair fall fame farm fast fawn feast fern ferry field film fire fish fist flag flame flat flute foam fog folk font food fork fort fox frog fuel fund gala game gate gear gem gift glad glow glue goal goat gold golf good gown grab grain grape grass gravy green grid grin grip gulf guru hail hair half hall halo hand harp hawk hazel heap heart heat herb hero hill hint hive holy home honey hood hook hope horn hose host hug hymn icon idea inch iris iron isle ivory jade jam jar jazz jeep jelly jet jewel jog joke jolly judge juice jump jungle kale keen kelp kept kettle key kick kind king kite kiwi knee knot koala lace lady lake lamb lamp land lane lark lava lawn leaf lemon lens lily lime line lion list loaf loft logo loop lotus loud luck lunar lunch lush lyric mango maple marble march mask mast meal melon mesh mild milk mill mint mist moat mole monk moon moss moth mule music nail navy neat nest net news nice night noble noon north nose note nova nut oak oasis ocean olive omen onion opal open orbit otter oven owl pace pack page palm panda paper park path peach pearl pecan pen pepper petal piano pick pier pilot pine pink pixel plum poem polo pond pony pool poppy port pride prism puma quail quartz quest quiet quilt radar raft rain ramp raven reef rice ridge ring river road robin rock roof rope rose ruby rug sage sail salt sand scarf scout seal seed shell shine ship shore silk sky slate sleet snow soap sofa solar song soup spark spice spoon star steam stone storm sugar sun swan sweet table tango tea tent thyme tide tiger tile toast topaz tower toy trail tree tulip tuna twig umbra unit urban valley vapor vase velvet violin vivid wagon walnut wave wheat whale wind wing wolf wood wool yarn yoga zebra zest zinc zone").split(" ");

/* ======================= SECURITY ======================= */
const SECURITY: Tool[] = [
  {
    id: "encrypt-file", name: "Encrypt File", category: S, badge: "new", blurb: "Lock any file with a password (AES-256-GCM). Only that password opens it.",
    keywords: ["encrypt file", "password protect file", "lock file", "aes file", "secure file"],
    input: { kind: "files", accept: "*/*", multiple: true, label: "Any files" }, output: "files",
    options: [txt("pass", "Password", "", "Choose a strong password")],
    async run(items, o) {
      const out: Item[] = [];
      for (const f of needFiles(items, "files")) {
        const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
        const nameB = enc.encode(f.name), head = new Uint8Array(2);
        new DataView(head.buffer).setUint16(0, nameB.length);
        const plain = new Uint8Array([...head, ...nameB, ...new Uint8Array(await f.blob.arrayBuffer())]);
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await passKey(String(o.pass), salt), plain));
        out.push(file(new Blob([MAGIC, salt, iv, ct], { type: "application/octet-stream" }), `${f.name}.tvenc`));
      }
      return out;
    },
  },
  {
    id: "decrypt-file", name: "Decrypt File", category: S, badge: "new", blurb: "Open a .tvenc file made by Encrypt File, with its password.",
    keywords: ["decrypt file", "unlock file", "open encrypted", "tvenc"],
    input: { kind: "files", accept: ".tvenc,*/*", multiple: true, label: ".tvenc files" }, output: "files",
    options: [txt("pass", "Password", "", "The password used to lock it")],
    async run(items, o) {
      const out: Item[] = [];
      for (const f of needFiles(items, ".tvenc files")) {
        const u = new Uint8Array(await f.blob.arrayBuffer());
        if (dec.decode(u.subarray(0, 6)) !== "TVENC1") throw new Error(`${f.name} wasn't made by Kitnuvo Encrypt File.`);
        let plain: Uint8Array;
        try {
          plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(22, 34) }, await passKey(String(o.pass), u.subarray(6, 22)), u.subarray(34)));
        } catch {
          throw new Error("Wrong password, or the file was changed.");
        }
        const n = new DataView(plain.buffer).getUint16(0);
        out.push(file(new Blob([plain.subarray(2 + n) as BlobPart]), dec.decode(plain.subarray(2, 2 + n))));
      }
      return out;
    },
  },
  {
    id: "hmac-generator", name: "HMAC Generator", category: S, badge: "new", blurb: "HMAC-SHA256/384/512 signatures for webhooks and APIs.",
    keywords: ["hmac", "signature", "webhook signature", "hmac sha256", "api signing"],
    input: { kind: "text", placeholder: "Message to sign…", sample: '{"event":"payment.success","id":42}' }, output: "text",
    options: [txt("key", "Secret key", "my-secret"), sel("alg", "Algorithm", "SHA-256", ["SHA-1", "SHA-256", "SHA-384", "SHA-512"])],
    async run(items, o) {
      const sig = await hmac(String(o.alg), enc.encode(String(o.key)), enc.encode(needText(items)));
      return [text(`Hex:\n${hex(sig)}\n\nBase64:\n${b64(sig)}`, { format: "code" })];
    },
  },
  {
    id: "totp-generator", name: "2FA Code Generator (TOTP)", category: S, badge: "new", blurb: "Live 6-digit authenticator codes from a 2FA secret, like Google Authenticator.",
    keywords: ["2fa", "totp", "otp", "authenticator", "two factor", "google authenticator"],
    input: { kind: "text", placeholder: "Base32 secret, or an otpauth:// link", sample: "JBSWY3DPEHPK3PXP" }, output: "text",
    options: [sel("digits", "Digits", "6", ["6", "8"]), sel("period", "Period", "30", ["30", "60"])],
    async run(items, o) {
      let s = needText(items).trim();
      const m = /secret=([A-Z2-7=]+)/i.exec(s);
      if (m) s = m[1];
      const key = base32(s), period = Number(o.period), digits = Number(o.digits), now = Date.now() / 1000;
      const code = async (t: number) => {
        const c = new Uint8Array(8);
        new DataView(c.buffer).setUint32(4, Math.floor(t / period));
        const h = await hmac("SHA-1", key, c), off = h[19] & 15;
        const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
        return String(bin % 10 ** digits).padStart(digits, "0");
      };
      const left = Math.ceil(period - (now % period));
      return [statsItem([{ label: "Current code", value: await code(now) }, { label: "Valid for", value: `${left} s` }, { label: "Next code", value: await code(now + period) }, { label: "Previous", value: await code(now - period) }])];
    },
  },
  {
    id: "passphrase-generator", name: "Passphrase Generator", category: S, badge: "new", blurb: "Memorable multi-word passphrases with real entropy (diceware-style).",
    keywords: ["passphrase", "diceware", "memorable password", "word password"],
    input: { kind: "none" }, output: "text",
    options: [range("n", "Words", 3, 10, 5), sel("sep", "Separator", "-", [["-", "Hyphen"], [" ", "Space"], [".", "Dot"], ["_", "Underscore"]]), tog("cap", "Capitalise", true), tog("num", "Add a number", true), range("count", "How many", 1, 20, 5)],
    async run(_, o) {
      const list = Array.from({ length: Number(o.count) }, () => {
        const w = Array.from({ length: Number(o.n) }, () => { const x = WORDS[rand(WORDS.length)]; return o.cap ? x[0].toUpperCase() + x.slice(1) : x; });
        if (o.num) w.push(String(rand(100)));
        return w.join(String(o.sep));
      });
      const bits = Number(o.n) * Math.log2(WORDS.length) + (o.num ? 6.6 : 0);
      return [text(list.join("\n"), { view: { type: "stats", stats: [{ label: "Entropy", value: `${Math.round(bits)} bits` }, { label: "Word list", value: `${WORDS.length} words` }, { label: "Strength", value: bits > 70 ? "Strong" : bits > 50 ? "Fair" : "Weak" }] } })];
    },
  },
  {
    id: "pin-generator", name: "Random PIN Generator", category: S, badge: "new", blurb: "Secure random PINs that avoid easy patterns like 1234 or 1111.",
    keywords: ["pin", "random pin", "atm pin", "4 digit", "6 digit"],
    input: { kind: "none" }, output: "text",
    options: [sel("len", "Digits", "4", ["4", "6", "8"]), range("count", "How many", 1, 30, 10)],
    async run(_, o) {
      const bad = (p: string) => /^(\d)\1+$/.test(p) || "0123456789012".includes(p) || "9876543210987".includes(p) || /^(19|20)\d\d$/.test(p);
      const out: string[] = [];
      while (out.length < Number(o.count)) {
        const p = Array.from({ length: Number(o.len) }, () => rand(10)).join("");
        if (!bad(p)) out.push(p);
      }
      return [text(out.join("\n"))];
    },
  },
  {
    id: "api-key-generator", name: "API Key / Token Generator", category: S, badge: "new", blurb: "Random secrets in hex, Base64url or alphanumeric, with a prefix.",
    keywords: ["api key", "token", "secret key", "random string", "nonce", "session secret"],
    input: { kind: "none" }, output: "text",
    options: [range("bytes", "Strength", 16, 64, 32, "bytes"), sel("fmt", "Format", "b64", [["hex", "Hex"], ["b64", "Base64url"], ["alnum", "Letters + digits"]]), txt("prefix", "Prefix", "sk_live_"), range("count", "How many", 1, 10, 3)],
    async run(_, o) {
      const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
      const one = () => {
        const u = crypto.getRandomValues(new Uint8Array(Number(o.bytes)));
        return String(o.prefix) + (o.fmt === "hex" ? hex(u) : o.fmt === "b64" ? b64url(u) : [...u].map((b) => A[b % 62]).join(""));
      };
      return [text(Array.from({ length: Number(o.count) }, one).join("\n"), { format: "code" })];
    },
  },
  {
    id: "rsa-key-generator", name: "RSA / EC Key Pair Generator", category: S, badge: "new", blurb: "Generate public and private keys in PEM format, on your device.",
    keywords: ["rsa key", "key pair", "public key", "private key", "pem", "ecdsa", "generate keys"],
    input: { kind: "none" }, output: "text",
    options: [sel("alg", "Type", "RSA-2048", ["RSA-2048", "RSA-3072", "RSA-4096", "EC P-256", "EC P-384"])],
    async run(_, o) {
      const a = String(o.alg);
      const kp = (await (a.startsWith("RSA")
        ? crypto.subtle.generateKey({ name: "RSA-OAEP", modulusLength: +a.slice(4), publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["encrypt", "decrypt"])
        : crypto.subtle.generateKey({ name: "ECDSA", namedCurve: a.slice(3) }, true, ["sign", "verify"]))) as CryptoKeyPair;
      const pem = (label: string, buf: ArrayBuffer) => `-----BEGIN ${label}-----\n${b64(new Uint8Array(buf)).match(/.{1,64}/g)!.join("\n")}\n-----END ${label}-----`;
      return [text(`${pem("PUBLIC KEY", await crypto.subtle.exportKey("spki", kp.publicKey))}\n\n${pem("PRIVATE KEY", await crypto.subtle.exportKey("pkcs8", kp.privateKey))}`, { format: "code" })];
    },
  },
  {
    id: "jwt-generator", name: "JWT Generator / Verifier", category: S, badge: "new", blurb: "Sign a JSON payload as an HS256 JWT, or verify a token's signature.",
    keywords: ["jwt", "sign jwt", "create token", "hs256", "verify jwt", "json web token"],
    input: { kind: "text", placeholder: "JSON payload to sign, or a JWT to verify", sample: '{"sub":"123","name":"Khaleel","role":"admin"}' }, output: "text",
    options: [txt("key", "Secret", "your-256-bit-secret"), sel("alg", "Algorithm", "HS256", ["HS256", "HS384", "HS512"]), tog("iat", "Add iat & exp (1 hour)", true)],
    async run(items, o) {
      const t = needText(items).trim(), alg = String(o.alg), hash = `SHA-${alg.slice(2)}`, key = enc.encode(String(o.key));
      if (/^[\w-]+\.[\w-]+\.[\w-]*$/.test(t)) {
        const [h, p, s] = t.split(".");
        const good = b64url(await hmac(hash, key, enc.encode(`${h}.${p}`))) === s;
        const payload = JSON.parse(dec.decode(unb64(p.replace(/-/g, "+").replace(/_/g, "/") + "==".slice((p.length + 2) % 4 || 2))));
        const exp = payload.exp ? new Date(payload.exp * 1000) : null;
        return [statsItem([{ label: "Signature", value: good ? "Valid ✓" : "Invalid ✗" }, { label: "Expires", value: exp ? `${exp.toLocaleString()}${exp < new Date() ? " (expired)" : ""}` : "No exp" }], JSON.stringify(payload, null, 2))];
      }
      let payload: Record<string, unknown>;
      try { payload = JSON.parse(t); } catch { throw new Error("Paste a JSON object to sign, or a JWT to verify."); }
      if (o.iat) { const now = Math.floor(Date.now() / 1000); payload = { ...payload, iat: now, exp: now + 3600 }; }
      const h = b64url(enc.encode(JSON.stringify({ alg, typ: "JWT" }))), p = b64url(enc.encode(JSON.stringify(payload)));
      return [text(`${h}.${p}.${b64url(await hmac(hash, key, enc.encode(`${h}.${p}`)))}`, { format: "code" })];
    },
  },
  textTool({
    id: "hash-identifier", name: "Hash Identifier", category: S, badge: "new", blurb: "Guess what kind of hash a string is: MD5, SHA-1, bcrypt, SHA-256…",
    keywords: ["hash identifier", "what hash", "hash type", "identify hash", "md5 or sha"], sample: "5f4dcc3b5aa765d61d8327deb882cf99\n$2b$12$KIXQ5mM1o8zQmO1h1h9v9e5Gm8g0b8b6G1p1oT6Yy2H3l0VnZqJ7a",
    fn: (t) => t.split("\n").filter((l) => l.trim()).map((h) => {
      h = h.trim();
      const g = /^\$2[aby]\$/.test(h) ? "bcrypt" : /^\$argon2/.test(h) ? "Argon2" : /^\$6\$/.test(h) ? "SHA-512 crypt" : /^\$5\$/.test(h) ? "SHA-256 crypt" : /^\$1\$/.test(h) ? "MD5 crypt" : /^pbkdf2_/.test(h) ? "Django PBKDF2"
        : /^[a-f0-9]+$/i.test(h) ? ({ 8: "CRC32 / Adler32", 32: "MD5 (or NTLM, MD4)", 40: "SHA-1 (or RIPEMD-160)", 56: "SHA-224 / SHA3-224", 64: "SHA-256 (or SHA3-256, BLAKE2s)", 96: "SHA-384", 128: "SHA-512 (or SHA3-512, BLAKE2b, Whirlpool)" } as Record<number, string>)[h.length] ?? `Unknown hex (${h.length} chars)`
        : /^[A-Za-z0-9+/]+=*$/.test(h) ? `Base64 data (${unb64(h).length} bytes)` : "Unknown";
      return `${h.slice(0, 40)}${h.length > 40 ? "…" : ""}\n  → ${g}`;
    }).join("\n\n"),
  }),
  textTool({
    id: "caesar-cipher", name: "Caesar Cipher", category: S, badge: "new", blurb: "Shift letters to encode or decode, or brute-force every shift.",
    keywords: ["caesar cipher", "shift cipher", "encode letters", "decode cipher"], sample: "Meet me at the library",
    options: [range("shift", "Shift", 1, 25, 3), sel("mode", "Mode", "enc", [["enc", "Encode"], ["dec", "Decode"], ["all", "Show all 25 shifts"]])],
    fn: (t, o) => {
      const sh = (s: string, k: number) => s.replace(/[a-z]/gi, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + k + 26) % 26) + b); });
      return o.mode === "all" ? Array.from({ length: 25 }, (_, i) => `${String(i + 1).padStart(2)}: ${sh(t, -(i + 1))}`).join("\n") : sh(t, o.mode === "enc" ? Number(o.shift) : -Number(o.shift));
    },
  }),
  textTool({
    id: "vigenere-cipher", name: "Vigenère Cipher", category: S, badge: "new", blurb: "Classic keyword cipher to encode or decode messages.",
    keywords: ["vigenere", "keyword cipher", "polyalphabetic", "encode message"], sample: "Attack at dawn",
    options: [txt("key", "Keyword", "LEMON"), sel("mode", "Mode", "enc", [["enc", "Encode"], ["dec", "Decode"]])],
    fn: (t, o) => {
      const k = String(o.key).toUpperCase().replace(/[^A-Z]/g, "");
      if (!k) throw new Error("Enter a keyword with letters.");
      let i = 0;
      return t.replace(/[a-z]/gi, (c) => { const b = c <= "Z" ? 65 : 97, s = (k.charCodeAt(i++ % k.length) - 65) * (o.mode === "enc" ? 1 : -1); return String.fromCharCode(((c.charCodeAt(0) - b + s + 26) % 26) + b); });
    },
  }),
  textTool({
    id: "atbash-cipher", name: "Atbash & XOR Cipher", category: S, badge: "new", blurb: "Mirror-alphabet Atbash, or XOR with a key (shown as hex).",
    keywords: ["atbash", "xor cipher", "mirror alphabet", "xor encrypt"], sample: "Hello World",
    options: [sel("mode", "Cipher", "atbash", [["atbash", "Atbash"], ["xor", "XOR → hex"], ["unxor", "Hex → XOR decode"]]), txt("key", "XOR key", "key")],
    fn: (t, o) => {
      if (o.mode === "atbash") return t.replace(/[a-z]/gi, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode(25 - (c.charCodeAt(0) - b) + b); });
      const k = enc.encode(String(o.key) || "k");
      if (o.mode === "xor") return hex(enc.encode(t).map((b, i) => b ^ k[i % k.length]));
      const bytes = Uint8Array.from(t.replace(/\s/g, "").match(/../g) ?? [], (h) => parseInt(h, 16));
      return dec.decode(bytes.map((b, i) => b ^ k[i % k.length]));
    },
  }),
  {
    id: "steganography", name: "Hide Text in Image (Steganography)", category: S, badge: "new", blurb: "Hide a secret message invisibly inside a PNG, or reveal one.",
    keywords: ["steganography", "hide message in image", "secret image", "lsb", "hidden text"],
    input: { kind: "files", accept: "image/*", label: "Image" }, output: "image",
    options: [sel("mode", "Action", "hide", [["hide", "Hide a message"], ["reveal", "Reveal a message"]]), txt("msg", "Secret message", "Meet at 6 pm"), txt("pass", "Password (optional)", "")],
    async run(items, o) {
      const [f] = needFiles(items, "an image");
      const bmp = await loadBitmap(f.blob), { canvas, ctx } = makeCanvas(bmp.width, bmp.height);
      ctx.drawImage(bmp, 0, 0);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height), d = img.data, cap = Math.floor((d.length / 4) * 3 / 8) - 4;
      const key = enc.encode(String(o.pass));
      const x = (u: Uint8Array) => (key.length ? u.map((b, i) => b ^ key[i % key.length]) : u);
      const slot = (i: number) => Math.floor(i / 3) * 4 + (i % 3);
      if (o.mode === "hide") {
        const msg = x(enc.encode(String(o.msg)));
        if (msg.length > cap) throw new Error(`Message too long for this image (max ${cap} bytes).`);
        const all = new Uint8Array(4 + msg.length);
        new DataView(all.buffer).setUint32(0, msg.length);
        all.set(msg, 4);
        for (let i = 0; i < all.length * 8; i++) { const p = slot(i); d[p] = (d[p] & 0xfe) | ((all[i >> 3] >> (7 - (i & 7))) & 1); }
        ctx.putImageData(img, 0, 0);
        return [file(await canvasBlob(canvas), `${baseName(f.name)}-secret.png`)];
      }
      const read = (n: number, from: number) => { const u = new Uint8Array(n); for (let i = 0; i < n * 8; i++) u[i >> 3] |= (d[slot(from * 8 + i)] & 1) << (7 - (i & 7)); return u; };
      const len = new DataView(read(4, 0).buffer).getUint32(0);
      if (!len || len > cap) throw new Error("No hidden message found (it only survives in PNG, not JPG or resized images).");
      return [text(dec.decode(x(read(len, 4))))];
    },
  },
  textTool({
    id: "phishing-link-checker", name: "Suspicious Link Checker", category: S, badge: "new", blurb: "Spot red flags in a URL: look-alike domains, IP hosts, tricks. Offline heuristics.",
    keywords: ["phishing", "check link", "is this link safe", "scam url", "suspicious link"], sample: "http://paypa1-secure-login.com.verify-account.xyz/login?user=you",
    fn: (t) => t.split(/\s+/).filter(Boolean).map((raw) => {
      let u: URL;
      try { u = new URL(/^\w+:\/\//.test(raw) ? raw : `http://${raw}`); } catch { return `${raw}\n  ✗ Not a valid link`; }
      const h = u.hostname, flags: string[] = [];
      if (u.protocol === "http:") flags.push("No HTTPS");
      if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) flags.push("Uses a raw IP address instead of a name");
      if (h.startsWith("xn--") || h.includes(".xn--")) flags.push("Punycode (may imitate another site's letters)");
      if (h.split(".").length > 4) flags.push("Many subdomains (a real brand can be hidden on the left)");
      if (/(paypa1|g00gle|amaz0n|faceb00k|micros0ft|app1e|sbi-?online|hdfc-?bank|icici-?login)/i.test(h)) flags.push("Look-alike of a well-known brand");
      if (/(login|verify|secure|update|account|wallet|kyc|refund|reward|free)/i.test(h)) flags.push("Bait words in the domain");
      if (/\.(xyz|top|tk|ml|ga|cf|gq|click|zip|mov|country|work|rest)$/i.test(h)) flags.push("Cheap TLD often used in scams");
      if (raw.includes("@")) flags.push("Contains @ (the real host comes after it)");
      if (raw.length > 120) flags.push("Very long link");
      if (/bit\.ly|tinyurl|t\.co|cutt\.ly|is\.gd/.test(h)) flags.push("Shortened link hides the destination");
      const level = flags.length >= 3 ? "HIGH RISK" : flags.length ? "Be careful" : "No obvious red flags";
      return `${raw}\n  Host: ${h}\n  Verdict: ${level}\n${flags.map((f) => "  • " + f).join("\n")}`;
    }).join("\n\n"),
  }),
  textTool({
    id: "email-header-analyzer", name: "Email Header Analyzer", category: S, badge: "new", blurb: "Trace an email's route and check SPF, DKIM and DMARC results.",
    keywords: ["email header", "spf", "dkim", "dmarc", "trace email", "email spoofing"], placeholder: "Paste the full raw headers (Show original / View source)…",
    sample: "Received: from mail.example.com (mail.example.com [203.0.113.5]) by mx.google.com; Sat, 20 Dec 2026 10:00:02 +0530\nReceived: from laptop (unknown [10.0.0.4]) by mail.example.com; Sat, 20 Dec 2026 10:00:00 +0530\nAuthentication-Results: mx.google.com; spf=pass smtp.mailfrom=example.com; dkim=pass header.d=example.com; dmarc=pass\nFrom: Asha <asha@example.com>\nReturn-Path: <asha@example.com>\nSubject: Hello",
    fn: (t) => {
      const un = t.replace(/\r?\n[ \t]+/g, " ");
      const get = (k: string) => new RegExp(`^${k}:\\s*(.*)$`, "im").exec(un)?.[1] ?? "–";
      const hops = [...un.matchAll(/^Received:\s*(.*)$/gim)].map((m) => m[1]).reverse();
      const auth = get("Authentication-Results");
      const r = (k: string) => new RegExp(`${k}=(\\w+)`, "i").exec(auth)?.[1] ?? "not found";
      const from = get("From"), ret = get("Return-Path"), dom = (s: string) => /@([\w.-]+)/.exec(s)?.[1] ?? "";
      const warn = dom(from) && dom(ret) && dom(from) !== dom(ret) ? "\n⚠ From and Return-Path domains differ: possible spoofing." : "";
      return `From: ${from}\nReturn-Path: ${ret}\nSubject: ${get("Subject")}\n\nSPF: ${r("spf")}   DKIM: ${r("dkim")}   DMARC: ${r("dmarc")}${warn}\n\nRoute (${hops.length} hops, first to last):\n${hops.map((h, i) => `${i + 1}. ${h.slice(0, 160)}`).join("\n")}`;
    },
  }),
  textTool({
    id: "data-redactor", name: "Personal Data Redactor", category: S, badge: "new", blurb: "Mask emails, phones, cards, Aadhaar and PAN in text before you share it.",
    keywords: ["redact", "mask data", "pii", "hide phone number", "anonymize text", "privacy"],
    sample: "Call Ravi on +91 98765 43210 or mail ravi@example.com. Card 4111 1111 1111 1111, PAN ABCDE1234F, Aadhaar 2345 6789 0123.",
    options: [sel("style", "Replace with", "label", [["label", "[EMAIL], [PHONE]…"], ["stars", "••••"], ["partial", "Keep last 4"]])],
    fn: (t, o) => {
      const rep = (label: string) => (m: string) => (o.style === "label" ? `[${label}]` : o.style === "stars" ? "•".repeat(m.length) : m.slice(0, -4).replace(/[^\s-]/g, "•") + m.slice(-4));
      return t
        .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, rep("EMAIL"))
        .replace(/\b(?:\d[ -]?){15,16}\b/g, rep("CARD"))
        .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, rep("AADHAAR"))
        .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, rep("PAN"))
        .replace(/(?:\+?\d{1,3}[ -]?)?\b\d{5}[ -]?\d{5}\b/g, rep("PHONE"))
        .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, rep("IP"));
    },
  }),
  {
    id: "ssl-certificate-decoder", name: "SSL Certificate Decoder", category: S, badge: "new", blurb: "Read a PEM certificate: domain, issuer, expiry and fingerprint.",
    keywords: ["ssl certificate", "pem decoder", "x509", "certificate expiry", "tls cert"],
    input: { kind: "text", placeholder: "-----BEGIN CERTIFICATE-----…" }, output: "text",
    async run(items) {
      const pem = needText(items), m = /-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/.exec(pem);
      if (!m) throw new Error("Paste a PEM certificate (-----BEGIN CERTIFICATE-----).");
      const b = unb64(m[1]);
      try {
        const tbs = der(b)[0].kids![0].kids!;
        const i = tbs[0].tag === 0xa0 ? 1 : 0;
        const off = i;
        const nb = time(str(b, tbs[off + 3].kids![0])), na = time(str(b, tbs[off + 3].kids![1]));
        const days = Math.round((+na - Date.now()) / 864e5);
        const sans = [...dec.decode(b).matchAll(/[\w*-]+(?:\.[\w-]+)+/g)].map((x) => x[0]).filter((x, j, a) => a.indexOf(x) === j && /\.[a-z]{2,}$/i.test(x)).slice(0, 12);
        return [statsItem([
          { label: "Subject", value: name(b, tbs[off + 4]) },
          { label: "Issuer", value: name(b, tbs[off + 2]) },
          { label: "Valid from", value: nb.toDateString() },
          { label: "Expires", value: `${na.toDateString()} (${days >= 0 ? `${days} days left` : "EXPIRED"})` },
          { label: "Key", value: OIDS[oid(b, tbs[off + 5].kids![0].kids![0])] ?? "?" },
          { label: "Signature", value: OIDS[oid(b, tbs[off + 1].kids![0])] ?? "?" },
          { label: "SHA-256 fingerprint", value: hex(await crypto.subtle.digest("SHA-256", b)).toUpperCase().match(/../g)!.join(":") },
        ], sans.length ? `Names seen: ${sans.join(", ")}` : "")];
      } catch {
        throw new Error("Couldn't read this certificate.");
      }
    },
  },
  {
    id: "uuid-decoder", name: "UUID / ULID Inspector", category: S, badge: "new", blurb: "Validate a UUID and read its version, variant and timestamp (v1, v6, v7, ULID).",
    keywords: ["uuid validator", "uuid version", "ulid", "decode uuid", "uuid timestamp"],
    input: { kind: "text", sample: "018f3c1e-7b4a-7c3d-9e2f-1a2b3c4d5e6f" }, output: "text",
    async run(items) {
      const s = needText(items).trim();
      if (/^[0-9A-HJKMNP-TV-Z]{26}$/i.test(s)) {
        const A = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
        const ms = [...s.slice(0, 10).toUpperCase()].reduce((a, c) => a * 32 + A.indexOf(c), 0);
        return [statsItem([{ label: "Type", value: "ULID" }, { label: "Created", value: new Date(ms).toISOString() }])];
      }
      const m = /^([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})$/i.exec(s);
      if (!m) return [statsItem([{ label: "Valid", value: "No ✗" }])];
      const h = m.slice(1).join(""), v = parseInt(h[12], 16), varnt = parseInt(h[16], 16);
      let ts = "–";
      if (v === 7) ts = new Date(parseInt(h.slice(0, 12), 16)).toISOString();
      if (v === 1) ts = new Date(Number((BigInt("0x" + h.slice(13, 16) + h.slice(8, 12) + h.slice(0, 8)) - 122192928000000000n) / 10000n)).toISOString();
      if (v === 6) ts = new Date(Number((BigInt("0x" + h.slice(0, 12) + h.slice(13, 16)) - 122192928000000000n) / 10000n)).toISOString();
      return [statsItem([{ label: "Valid", value: "Yes ✓" }, { label: "Version", value: `v${v}${{ 1: " (time + MAC)", 4: " (random)", 5: " (name, SHA-1)", 3: " (name, MD5)", 6: " (sortable time)", 7: " (Unix-time sortable)" }[v] ?? ""}` }, { label: "Variant", value: varnt >= 8 && varnt < 12 ? "RFC 4122 / 9562" : "Other" }, { label: "Timestamp", value: ts }])];
    },
  },
  {
    id: "password-list-generator", name: "Bulk Password List", category: S, badge: "new", blurb: "Generate many passwords at once as CSV, e.g. for new class accounts.",
    keywords: ["bulk passwords", "password list", "many passwords", "csv passwords"],
    input: { kind: "none" }, output: "text",
    options: [range("count", "How many", 5, 500, 30), range("len", "Length", 8, 32, 12), txt("prefix", "Username prefix", "student")],
    async run(_, o) {
      const A = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%";
      const rows = Array.from({ length: Number(o.count) }, (_, i) => [`${o.prefix}${String(i + 1).padStart(3, "0")}`, Array.from({ length: Number(o.len) }, () => A[rand(A.length)]).join("")]);
      return [text("username,password\n" + rows.map((r) => r.join(",")).join("\n"), { name: "passwords.csv", view: { type: "table", head: ["Username", "Password"], rows } })];
    },
  },
];

/* ======================= VALIDATORS (utilities) ======================= */
const vTool = (id: string, name: string, blurb: string, keywords: string[], sample: string, check: (s: string) => string, badge: Tool["badge"] = "new") =>
  textTool({ id, name, category: U, badge, blurb, keywords, sample, placeholder: "One per line…", fn: (t) => t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => `${l}  →  ${check(l)}`).join("\n") });
const VALIDATORS: Tool[] = [
  vTool("credit-card-validator", "Card Number Validator", "Check card numbers with the Luhn checksum and detect the brand.", ["credit card validator", "luhn", "card check", "debit card"], "4111 1111 1111 1111\n4111 1111 1111 1112",
    (s) => (luhn(s) ? `Valid ✓ (${cardBrand(s.replace(/\D/g, ""))})` : "Invalid ✗")),
  vTool("aadhaar-validator", "Aadhaar Number Validator", "Check an Aadhaar number's format and Verhoeff checksum (offline).", ["aadhaar", "aadhar validator", "uidai", "verhoeff"], "2345 6789 0124",
    (s) => { const d = s.replace(/\s/g, ""); return /^[2-9]\d{11}$/.test(d) && verhoeff(d) ? "Valid format ✓" : "Invalid ✗"; }, "india"),
  vTool("pan-validator", "PAN Card Validator", "Check a PAN's format and see the holder type.", ["pan card", "pan validator", "income tax pan"], "ABCPE1234F",
    (s) => { const p = s.toUpperCase(); return /^[A-Z]{3}[PCHFATBLJG][A-Z]\d{4}[A-Z]$/.test(p) ? `Valid format ✓ (${({ P: "Individual", C: "Company", H: "HUF", F: "Firm", A: "AOP", T: "Trust", B: "BOI", L: "Local authority", J: "Artificial juridical person", G: "Government" } as Record<string, string>)[p[3]]})` : "Invalid ✗"; }, "india"),
  vTool("gstin-validator", "GSTIN Validator", "Check a GST number's format and checksum, with state.", ["gstin", "gst number", "gst validator"], "27AAPFU0939F1ZV",
    (s) => { const g = s.toUpperCase(); const st: Record<string, string> = { "07": "Delhi", "27": "Maharashtra", "29": "Karnataka", "33": "Tamil Nadu", "32": "Kerala", "36": "Telangana", "37": "Andhra Pradesh", "24": "Gujarat", "09": "Uttar Pradesh", "19": "West Bengal", "06": "Haryana", "08": "Rajasthan" }; return gstinOk(g) ? `Valid ✓ (${st[g.slice(0, 2)] ?? "state " + g.slice(0, 2)}, PAN ${g.slice(2, 12)})` : "Invalid ✗"; }, "india"),
  vTool("ifsc-validator", "IFSC Code Checker", "Check an IFSC code's format and read the bank and branch code.", ["ifsc", "bank code", "neft code"], "SBIN0001234\nHDFC0000123",
    (s) => { const i = s.toUpperCase(); const banks: Record<string, string> = { SBIN: "State Bank of India", HDFC: "HDFC Bank", ICIC: "ICICI Bank", UTIB: "Axis Bank", KKBK: "Kotak Mahindra", PUNB: "Punjab National Bank", BARB: "Bank of Baroda", CNRB: "Canara Bank", UBIN: "Union Bank", IOBA: "Indian Overseas Bank", IDIB: "Indian Bank", YESB: "Yes Bank" }; return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(i) ? `Valid format ✓ (${banks[i.slice(0, 4)] ?? i.slice(0, 4)}, branch ${i.slice(5)})` : "Invalid ✗"; }, "india"),
  vTool("iban-validator", "IBAN Validator", "Check an international bank account number (mod-97).", ["iban", "bank account", "swift"], "GB82 WEST 1234 5698 7654 32", (s) => (ibanOk(s) ? `Valid ✓ (${s.slice(0, 2).toUpperCase()})` : "Invalid ✗")),
  vTool("isbn-validator", "ISBN Validator", "Check ISBN-10 and ISBN-13 book numbers.", ["isbn", "book number", "isbn check"], "978-0-306-40615-7\n0-306-40615-2", (s) => (isbnOk(s) ? "Valid ✓" : "Invalid ✗")),
  vTool("email-validator", "Email Address Validator", "Check email syntax and flag typos and throwaway domains (offline).", ["email validator", "check email", "valid email", "email typo"], "asha@gmial.com\nravi@example.com\ntest@mailinator.com",
    (s) => {
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s)) return "Invalid ✗";
      const d = s.split("@")[1].toLowerCase(), typo: Record<string, string> = { "gmial.com": "gmail.com", "gamil.com": "gmail.com", "gmal.com": "gmail.com", "yaho.com": "yahoo.com", "hotmal.com": "hotmail.com", "outlok.com": "outlook.com" };
      return typo[d] ? `Valid syntax, but did you mean @${typo[d]}?` : /mailinator|10minutemail|guerrillamail|tempmail|yopmail/.test(d) ? "Valid, but a throwaway inbox ⚠" : "Valid ✓";
    }),
  vTool("vehicle-number-validator", "Vehicle Number Checker (India)", "Check an Indian number plate format and read the state.", ["vehicle number", "number plate", "rto", "car number"], "TN 09 AB 1234\nKA01MJ2023",
    (s) => { const v = s.toUpperCase().replace(/[\s-]/g, ""); const st: Record<string, string> = { TN: "Tamil Nadu", KA: "Karnataka", KL: "Kerala", MH: "Maharashtra", DL: "Delhi", AP: "Andhra Pradesh", TS: "Telangana", TG: "Telangana", GJ: "Gujarat", UP: "Uttar Pradesh", WB: "West Bengal", RJ: "Rajasthan", HR: "Haryana", PB: "Punjab", MP: "Madhya Pradesh" }; return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(v) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(v) ? `Valid format ✓ (${v.includes("BH") ? "Bharat series" : st[v.slice(0, 2)] ?? v.slice(0, 2)})` : "Invalid ✗"; }, "india"),
];

/* ======================= FILES ======================= */
const fileTool = (b: Omit<Tool, "input" | "output" | "category"> & { accept?: string; multiple?: boolean; output?: Tool["output"]; label?: string }): Tool => ({
  ...b, category: FL, badge: b.badge ?? "new", input: { kind: "files", accept: b.accept ?? "*/*", multiple: b.multiple ?? true, label: b.label ?? "Any files" }, output: b.output ?? "text",
});
const bytesOf = async (f: FileItem) => new Uint8Array(await f.blob.arrayBuffer());

const FILES: Tool[] = [
  fileTool({
    id: "file-to-base64", name: "File to Base64", blurb: "Encode any file as Base64 or a data: URL.", keywords: ["file to base64", "data url", "encode file", "base64 encoder file"],
    options: [tog("url", "As data: URL", true)],
    async run(items, o) {
      return needFiles(items, "a file").length ? await Promise.all(needFiles(items, "a file").map(async (f) => text((o.url ? `data:${f.blob.type || "application/octet-stream"};base64,` : "") + b64(await bytesOf(f)), { name: f.name, format: "code" }))) : [];
    },
  }),
  {
    id: "base64-to-file", name: "Base64 to File", category: FL, badge: "new", blurb: "Turn Base64 or a data: URL back into a downloadable file.",
    keywords: ["base64 to file", "decode base64", "data url to file"], input: { kind: "text", placeholder: "data:…;base64,… or raw Base64" }, output: "files",
    options: [txt("name", "File name", "decoded")],
    async run(items, o) {
      const t = needText(items).trim(), m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(t);
      const u = m ? (m[2] ? unb64(m[3]) : enc.encode(decodeURIComponent(m[3]))) : unb64(t);
      const s = sniff(u);
      return [file(new Blob([u as BlobPart], { type: m?.[1] ?? "" }), /\.\w+$/.test(String(o.name)) ? String(o.name) : `${o.name}.${s.ext}`)];
    },
  },
  fileTool({
    id: "hex-viewer", name: "Hex Viewer", blurb: "See the raw bytes of any file as a hex dump.", keywords: ["hex viewer", "hex dump", "binary viewer", "bytes"], multiple: false,
    options: [range("kb", "Show first", 1, 64, 4, "KB")],
    async run(items, o) {
      const [f] = needFiles(items, "a file"), u = (await bytesOf(f)).subarray(0, Number(o.kb) * 1024), lines: string[] = [];
      for (let i = 0; i < u.length; i += 16) {
        const row = u.subarray(i, i + 16);
        lines.push(`${i.toString(16).padStart(8, "0")}  ${[...row].map((b) => b.toString(16).padStart(2, "0")).join(" ").padEnd(47)}  ${[...row].map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : ".")).join("")}`);
      }
      return [text(lines.join("\n"), { format: "code" })];
    },
  }),
  fileTool({
    id: "file-type-detector", name: "True File Type Detector", blurb: "Find what a file really is from its bytes, even if renamed.", keywords: ["file type", "detect file type", "magic bytes", "what file is this", "wrong extension"],
    async run(items) {
      const rows: string[][] = [];
      for (const f of needFiles(items, "files")) {
        const s = sniff((await bytesOf(f)).subarray(0, 4096)), ext = f.name.split(".").pop()?.toLowerCase() ?? "";
        rows.push([f.name, s.label, `.${s.ext}`, ext === s.ext || (s.ext === "zip" && /docx|xlsx|pptx|apk|jar|epub/.test(ext)) || (s.ext === "jpg" && ext === "jpeg") ? "Matches" : s.ext === "txt" || s.ext === "bin" ? "–" : "⚠ Mismatch"]);
      }
      return [text(rows.map((r) => r.join(" · ")).join("\n"), { view: { type: "table", head: ["File", "Detected", "Real ext", "Extension check"], rows } })];
    },
  }),
  fileTool({
    id: "file-splitter", name: "File Splitter", blurb: "Cut a big file into smaller parts to send or upload.", keywords: ["split file", "file splitter", "chunks", "large file", "divide file"], multiple: false, output: "files",
    options: [range("mb", "Part size", 1, 100, 10, "MB")],
    async run(items, o) {
      const [f] = needFiles(items, "a file"), size = Number(o.mb) * 1e6, n = Math.ceil(f.blob.size / size);
      if (n > 200) throw new Error("That would make over 200 parts. Pick a bigger part size.");
      return Array.from({ length: n }, (_, i) => file(f.blob.slice(i * size, (i + 1) * size), `${f.name}.${String(i + 1).padStart(3, "0")}`));
    },
  }),
  fileTool({
    id: "file-joiner", name: "File Joiner", blurb: "Join parts (.001, .002…) back into the original file.", keywords: ["join files", "merge parts", "combine split file", "001"], output: "files", label: "All parts",
    async run(items) {
      const fs = needFiles(items, "file parts").slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      return [file(new Blob(fs.map((f) => f.blob)), fs[0].name.replace(/\.\d{3}$/, "") || "joined.bin")];
    },
  }),
  fileTool({
    id: "zip-inspector", name: "ZIP Contents Viewer", blurb: "List every file inside a ZIP with sizes, without extracting.", keywords: ["zip contents", "list zip", "view zip", "zip viewer"], accept: ".zip,application/zip", multiple: false,
    async run(items) {
      const [f] = needFiles(items, "a .zip"), { unzipSync } = await import("fflate");
      const e = unzipSync(await bytesOf(f));
      const rows = Object.entries(e).filter(([n]) => !n.endsWith("/")).map(([n, d]) => [n, formatBytes(d.length)]);
      const total = Object.values(e).reduce((a, d) => a + d.length, 0);
      return [text(`${rows.length} files, ${formatBytes(total)} unpacked (${formatBytes(f.blob.size)} zipped, ${nf(Math.max(0, 1 - f.blob.size / Math.max(1, total)) * 100, 0)}% saved)`, { view: { type: "table", head: ["Path", "Size"], rows } })];
    },
  }),
  fileTool({
    id: "gzip-compress", name: "GZIP Compress / Decompress", blurb: "Make .gz files, or open them.", keywords: ["gzip", "gz", "gunzip", "compress file", "tar.gz"], output: "files",
    options: [sel("mode", "Action", "auto", [["auto", "Auto (open .gz, else compress)"], ["gz", "Compress"], ["gunzip", "Decompress"]])],
    async run(items, o) {
      const { gzipSync, gunzipSync } = await import("fflate");
      return Promise.all(needFiles(items, "files").map(async (f) => {
        const u = await bytesOf(f), un = o.mode === "gunzip" || (o.mode === "auto" && u[0] === 0x1f && u[1] === 0x8b);
        return un ? file(new Blob([gunzipSync(u) as BlobPart]), f.name.replace(/\.gz$/i, "") || "file") : file(new Blob([gzipSync(u, { level: 9 }) as BlobPart], { type: "application/gzip" }), `${f.name}.gz`);
      }));
    },
  }),
  fileTool({
    id: "tar-extract", name: "TAR / TAR.GZ Extractor", blurb: "Open .tar and .tar.gz archives in the browser.", keywords: ["tar", "tar.gz", "tgz", "extract tar", "untar"], accept: ".tar,.gz,.tgz", multiple: false, output: "files",
    async run(items) {
      const [f] = needFiles(items, "a .tar or .tar.gz");
      let u = await bytesOf(f);
      if (u[0] === 0x1f && u[1] === 0x8b) u = (await import("fflate")).gunzipSync(u);
      const out: Item[] = [];
      for (let p = 0; p + 512 <= u.length; ) {
        const name = dec.decode(u.subarray(p, p + 100)).replace(/\0.*$/s, ""), size = parseInt(dec.decode(u.subarray(p + 124, p + 136)).replace(/\0.*$/s, "").trim() || "0", 8), type = u[p + 156];
        if (!name) break;
        if (type === 48 || type === 0) out.push(file(new Blob([u.slice(p + 512, p + 512 + size) as BlobPart]), name.split("/").pop()!));
        p += 512 + Math.ceil(size / 512) * 512;
      }
      if (!out.length) throw new Error("No files found in this TAR.");
      return out;
    },
  }),
  fileTool({
    id: "tar-create", name: "Create TAR Archive", blurb: "Bundle files into a .tar or .tar.gz.", keywords: ["create tar", "tar.gz maker", "tgz", "make tar"], output: "files",
    options: [tog("gz", "Compress (.tar.gz)", true)],
    async run(items, o) {
      const parts: Uint8Array[] = [];
      for (const f of needFiles(items, "files")) {
        const d = await bytesOf(f), h = new Uint8Array(512), put = (s: string, at: number) => h.set(enc.encode(s), at);
        put(f.name.slice(0, 99), 0); put("0000644\0", 100); put("0000000\0", 108); put("0000000\0", 116);
        put(d.length.toString(8).padStart(11, "0") + "\0", 124); put(Math.floor(Date.now() / 1000).toString(8).padStart(11, "0") + "\0", 136);
        put("        ", 148); h[156] = 48; put("ustar\x0000", 257);
        put(h.reduce((a, b) => a + b, 0).toString(8).padStart(6, "0") + "\0 ", 148);
        parts.push(h, d, new Uint8Array((512 - (d.length % 512)) % 512));
      }
      parts.push(new Uint8Array(1024));
      const tar = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
      let p = 0;
      for (const x of parts) (tar.set(x, p), (p += x.length));
      return [o.gz ? file(new Blob([(await import("fflate")).gzipSync(tar) as BlobPart], { type: "application/gzip" }), "archive.tar.gz") : file(new Blob([tar]), "archive.tar")];
    },
  }),
  fileTool({
    id: "text-encoding-converter", name: "Text File Encoding Converter", blurb: "Fix garbled text: convert UTF-16, Latin-1 or Windows-1252 files to UTF-8.", keywords: ["encoding", "utf-8", "utf-16", "garbled text", "windows-1252", "charset"], accept: ".txt,.csv,.srt,text/*", output: "files",
    options: [sel("from", "Source encoding", "auto", [["auto", "Auto-detect"], ["utf-16le", "UTF-16 LE"], ["utf-16be", "UTF-16 BE"], ["windows-1252", "Windows-1252"], ["iso-8859-1", "Latin-1"], ["shift_jis", "Shift-JIS"], ["gbk", "GBK"]]), tog("bom", "Add UTF-8 BOM (for Excel)", false)],
    async run(items, o) {
      return Promise.all(needFiles(items, "text files").map(async (f) => {
        const u = await bytesOf(f);
        let from = String(o.from);
        if (from === "auto") from = u[0] === 0xff && u[1] === 0xfe ? "utf-16le" : u[0] === 0xfe && u[1] === 0xff ? "utf-16be" : (() => { try { new TextDecoder("utf-8", { fatal: true }).decode(u); return "utf-8"; } catch { return "windows-1252"; } })();
        const t = new TextDecoder(from).decode(u);
        return file(new Blob([o.bom ? "\ufeff" : "", t], { type: "text/plain;charset=utf-8" }), `${baseName(f.name)}-utf8.${f.name.split(".").pop()}`);
      }));
    },
  }),
  fileTool({
    id: "compare-files", name: "Compare Two Files", blurb: "Are two files identical? Shows hashes and the first differing byte.", keywords: ["compare files", "identical files", "file diff", "same file"], label: "Two files",
    async run(items) {
      const fs = needFiles(items, "two files");
      if (fs.length < 2) throw new Error("Add two files.");
      const [a, b] = await Promise.all(fs.slice(0, 2).map(bytesOf));
      let first = -1;
      for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) { first = i; break; }
      const [ha, hb] = await Promise.all([a, b].map(async (u) => hex(await crypto.subtle.digest("SHA-256", u as BufferSource))));
      return [statsItem([{ label: "Result", value: first < 0 ? "Identical ✓" : "Different ✗" }, { label: "First difference", value: first < 0 ? "–" : `byte ${first.toLocaleString()}` }, { label: fs[0].name, value: `${formatBytes(a.length)} · ${ha.slice(0, 16)}…` }, { label: fs[1].name, value: `${formatBytes(b.length)} · ${hb.slice(0, 16)}…` }])];
    },
  }),
  fileTool({
    id: "duplicate-file-finder", name: "Duplicate File Finder", blurb: "Drop many files to find exact duplicates by content, even with different names.", keywords: ["duplicate files", "find duplicates", "same photos", "dedupe files"],
    async run(items) {
      const groups = new Map<string, string[]>();
      for (const f of needFiles(items, "files")) {
        const h = hex(await crypto.subtle.digest("SHA-256", await f.blob.arrayBuffer()));
        groups.set(h, [...(groups.get(h) ?? []), `${f.name} (${formatBytes(f.blob.size)})`]);
      }
      const dups = [...groups.values()].filter((g) => g.length > 1);
      return [text(dups.length ? dups.map((g, i) => `Group ${i + 1}:\n  ${g.join("\n  ")}`).join("\n\n") : "No duplicates found ✓", { view: { type: "stats", stats: [{ label: "Files checked", value: String([...groups.values()].flat().length) }, { label: "Duplicate groups", value: String(dups.length) }, { label: "Extra copies", value: String(dups.reduce((a, g) => a + g.length - 1, 0)) }] } })];
    },
  }),
  fileTool({
    id: "file-list-to-csv", name: "File List to CSV", blurb: "Make a spreadsheet of file names, types, sizes and dates.", keywords: ["file list", "list files", "file inventory", "directory listing", "file names to excel"],
    async run(items) {
      const rows = needFiles(items, "files").map((f) => [f.name, f.name.split(".").pop() ?? "", f.blob.type || "–", f.blob.size, formatBytes(f.blob.size), f.blob instanceof File ? new Date(f.blob.lastModified).toISOString().slice(0, 16).replace("T", " ") : "–"]);
      const head = ["Name", "Ext", "Type", "Bytes", "Size", "Modified"];
      return [text([head, ...rows].map((r) => r.map((c) => (/[,"]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\n"), { name: "files.csv", view: { type: "table", head, rows } })];
    },
  }),
  fileTool({
    id: "code-line-counter", name: "Code Line Counter", blurb: "Count code, comment and blank lines across source files.", keywords: ["lines of code", "loc", "cloc", "count lines", "sloc"], accept: ".js,.ts,.tsx,.jsx,.py,.java,.c,.cpp,.cs,.go,.rs,.php,.rb,.html,.css,.sql,.kt,.swift,.dart,text/*",
    async run(items) {
      const rows: (string | number)[][] = [];
      let T = [0, 0, 0];
      for (const f of needFiles(items, "source files")) {
        const lines = (await readText(f.blob)).split("\n");
        let blank = 0, com = 0, inBlock = false;
        for (const l of lines.map((x) => x.trim())) {
          if (!l) blank++;
          else if (inBlock || l.startsWith("/*") || l.startsWith("<!--")) { com++; if (l.includes("*/") || l.includes("-->")) inBlock = false; else if (!inBlock) inBlock = !(l.includes("*/") || l.includes("-->")); }
          else if (/^(\/\/|#|--|;)/.test(l)) com++;
        }
        const code = lines.length - blank - com;
        rows.push([f.name, code, com, blank, lines.length]);
        T = [T[0] + code, T[1] + com, T[2] + blank];
      }
      rows.push(["Total", T[0], T[1], T[2], T[0] + T[1] + T[2]]);
      return [text(`${T[0]} lines of code across ${rows.length - 1} files`, { view: { type: "table", head: ["File", "Code", "Comments", "Blank", "Total"], rows } })];
    },
  }),
  fileTool({
    id: "merge-text-files", name: "Merge Text Files", blurb: "Join many .txt/.csv/.md files into one, with optional headers.", keywords: ["merge text files", "combine txt", "join files", "concatenate"], accept: ".txt,.md,.csv,.log,.json,text/*", output: "files",
    options: [tog("head", "Add a file-name header before each", true)],
    async run(items, o) {
      const parts = await Promise.all(needFiles(items, "text files").map(async (f) => (o.head ? `===== ${f.name} =====\n` : "") + (await readText(f.blob)).trimEnd()));
      return [file(new Blob([parts.join("\n\n")], { type: "text/plain" }), "merged.txt")];
    },
  }),
  fileTool({
    id: "split-text-file", name: "Split Text File by Lines", blurb: "Break a big .txt, .csv or log into files of N lines (keeps CSV header).", keywords: ["split text file", "split log", "split by lines", "chunk csv"], accept: ".txt,.csv,.log,text/*", multiple: false, output: "files",
    options: [{ key: "n", label: "Lines per file", type: "number", default: 1000, min: 1 }, tog("header", "Repeat the first line (CSV header)", true)],
    async run(items, o) {
      const [f] = needFiles(items, "a text file"), lines = (await readText(f.blob)).split("\n"), head = o.header ? lines.shift()! : null, n = Number(o.n), out: Item[] = [];
      for (let i = 0; i < lines.length; i += n) out.push(file(new Blob([[...(head != null ? [head] : []), ...lines.slice(i, i + n)].join("\n")], { type: "text/plain" }), `${baseName(f.name)}-${out.length + 1}.${f.name.split(".").pop()}`));
      if (out.length > 300) throw new Error("Too many parts. Use more lines per file.");
      return out;
    },
  }),
  fileTool({
    id: "change-file-extension", name: "Change File Extension", blurb: "Rename the extension of many files at once (contents unchanged).", keywords: ["change extension", "rename extension", "file extension"], output: "files",
    options: [txt("ext", "New extension", "txt")],
    async run(items, o) {
      return needFiles(items, "files").map((f) => file(f.blob, `${baseName(f.name)}.${String(o.ext).replace(/^\./, "")}`));
    },
  }),
  calcTool({
    id: "file-size-converter", name: "File Size Converter", category: FL, badge: "new", blurb: "Bytes, KB, MB, GB, TB in both decimal and binary (KiB, MiB).", keywords: ["file size converter", "mb to gb", "kb to mb", "bytes", "mib"],
    fields: [["v", "Size", 1.5], sel("u", "Unit", "GB", ["B", "KB", "MB", "GB", "TB"])],
    fn: (v) => {
      const P = { B: 0, KB: 1, MB: 2, GB: 3, TB: 4 }[String(v._o.u)] ?? 0, bytes = v.v * 1000 ** P, bin = v.v * 1024 ** P;
      return [
        { label: "Bytes (decimal)", value: Math.round(bytes).toLocaleString("en-IN") },
        ...["KB", "MB", "GB", "TB"].map((u, i) => ({ label: u, value: nf(bytes / 1000 ** (i + 1), 4) })),
        ...["KiB", "MiB", "GiB"].map((u, i) => ({ label: `${u} (if your ${v._o.u} is binary)`, value: nf(bin / 1024 ** (i + 1), 4) })),
      ];
    },
  }),
  calcTool({
    id: "download-time-calculator", name: "Download Time Calculator", category: FL, badge: "new", blurb: "How long a file takes to download or upload at your speed.", keywords: ["download time", "upload time", "internet speed", "mbps"],
    fields: [["size", "File size", 4, "GB"], ["mbps", "Speed", 50, "Mbps"]],
    fn: (v) => {
      const s = (v.size * 8 * 1000) / v.mbps, h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
      return [{ label: "Time", value: `${h ? h + " h " : ""}${m} min ${Math.round(s % 60)} s` }, { label: "Speed in MB/s", value: nf(v.mbps / 8, 2) }];
    },
  }),
];

export const SECFILE_TOOLS: Tool[] = [...SECURITY, ...VALIDATORS, ...FILES];
