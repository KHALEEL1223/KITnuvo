// Photo adjustments on the graphics card, so sliders feel instant even on large photos.
export type Adj = {
  exposure: number; contrast: number; highlights: number; shadows: number; temp: number; tint: number;
  saturation: number; vibrance: number; hue: number; sharpen: number; blur: number; fade: number; grain: number; vignette: number;
  mono: number; sepia: number;
};
export const ADJ0: Adj = { exposure: 0, contrast: 0, highlights: 0, shadows: 0, temp: 0, tint: 0, saturation: 0, vibrance: 0, hue: 0, sharpen: 0, blur: 0, fade: 0, grain: 0, vignette: 0, mono: 0, sepia: 0 };
/** key, label, min, max */
export const SLIDERS: { group: string; items: [keyof Adj, string, number, number][] }[] = [
  { group: "Light", items: [["exposure", "Exposure", -100, 100], ["contrast", "Contrast", -100, 100], ["highlights", "Highlights", -100, 100], ["shadows", "Shadows", -100, 100], ["fade", "Fade", 0, 100]] },
  { group: "Colour", items: [["temp", "Warmth", -100, 100], ["tint", "Tint", -100, 100], ["vibrance", "Vibrance", -100, 100], ["saturation", "Saturation", -100, 100], ["hue", "Hue", -180, 180]] },
  { group: "Detail", items: [["sharpen", "Sharpen", 0, 100], ["blur", "Blur", 0, 100], ["grain", "Grain", 0, 100], ["vignette", "Vignette", -100, 100]] },
];
export const LOOKS: { name: string; a: Partial<Adj> }[] = [
  { name: "Original", a: {} },
  { name: "Fresh", a: { exposure: 8, contrast: 10, vibrance: 34, temp: -6, shadows: 14 } },
  { name: "Golden", a: { temp: 38, tint: 6, contrast: 8, vibrance: 14, highlights: -14, shadows: 10 } },
  { name: "Monsoon", a: { temp: -30, contrast: 14, saturation: -22, shadows: -10, fade: 10 } },
  { name: "Cinema", a: { contrast: 24, temp: 12, tint: -14, saturation: -10, vignette: 34, highlights: -20 } },
  { name: "Film", a: { fade: 26, grain: 34, contrast: 8, temp: 10, saturation: -12 } },
  { name: "Pop", a: { contrast: 28, saturation: 34, sharpen: 24, vibrance: 20 } },
  { name: "Soft", a: { exposure: 10, contrast: -16, fade: 12, shadows: 20, blur: 3 } },
  { name: "Mono", a: { mono: 100, contrast: 16 } },
  { name: "Noir", a: { mono: 100, contrast: 48, vignette: 44, grain: 22, shadows: -20 } },
  { name: "Silver", a: { mono: 100, contrast: -8, fade: 20, highlights: 14 } },
  { name: "Sepia", a: { sepia: 90, contrast: 6, vignette: 20 } },
  { name: "Dusk", a: { temp: -18, tint: 28, contrast: 12, vibrance: 22, fade: 10 } },
  { name: "Leaf", a: { tint: -30, temp: 8, vibrance: 26, contrast: 8 } },
  { name: "Faded", a: { fade: 46, saturation: -28, temp: 14, contrast: -10 } },
];

const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 px; uniform float a[16]; uniform float ar;
float L(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
float rnd(vec2 s){ vec3 q = fract(vec3(s.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec4 s = texture(t, v); vec3 c = s.a > 0. ? s.rgb/s.a : s.rgb;
  if (a[9] > 0.) {
    vec4 n = texture(t, v+vec2(px.x,0.)) + texture(t, v-vec2(px.x,0.)) + texture(t, v+vec2(0.,px.y)) + texture(t, v-vec2(0.,px.y));
    c += (c - n.rgb/max(n.a,.001)) * a[9] * 1.4;
  }
  c *= exp2(a[0]*1.6);
  float l = clamp(L(c),0.,1.);
  c += a[2]*.38*smoothstep(.35,1.,l)*(1.-.35*l);
  c += a[3]*.38*(1.-smoothstep(0.,.6,l))*(.18+l);
  c += vec3(.16,.02,-.18)*a[4]*(.35+l*.65);
  c += vec3(.07,-.1,.07)*a[5]*(.35+l*.65);
  float k = a[1] >= 0. ? 1.+a[1]*1.3 : 1.+a[1]*.75;
  c = (c-.5)*k+.5;
  if (a[8] != 0.) {
    float h = a[8]*3.14159265, co = cos(h), si = sin(h);
    mat3 m = mat3(.299+.701*co+.168*si, .299-.299*co-.328*si, .299-.3*co+1.25*si, .587-.587*co+.33*si, .587+.413*co+.035*si, .587-.588*co-1.05*si, .114-.114*co-.497*si, .114-.114*co+.292*si, .114+.886*co-.203*si);
    c = m*c;
  }
  l = L(c);
  float mx = max(c.r,max(c.g,c.b)), mn = min(c.r,min(c.g,c.b));
  c = mix(vec3(l), c, max(0., 1. + a[6] + a[7]*(1.-clamp(mx-mn,0.,1.))));
  l = L(c);
  c = mix(c, vec3(l), a[14]);
  c = mix(c, vec3(l*1.07+.03, l*.94, l*.76-.01), a[15]);
  c = mix(c, c*.72+.2, a[11]);
  vec2 q = (v-.5)*vec2(ar>1.?1.:mix(1.,ar,.3), ar>1.?mix(1.,1./ar,.3):1.);
  float vg = smoothstep(.28,.78,length(q));
  c = a[13] >= 0. ? c*(1.-vg*a[13]*.95) : c+vg*(-a[13])*.8;
  c += (rnd(floor(v/px*.8))-.5)*a[12]*.28;
  o = vec4(clamp(c,0.,1.)*s.a, s.a);
}`;
const ORDER: (keyof Adj)[] = ["exposure", "contrast", "highlights", "shadows", "temp", "tint", "saturation", "vibrance", "hue", "sharpen", "blur", "fade", "grain", "vignette", "mono", "sepia"];

let gl: WebGL2RenderingContext | null = null;
let prog: WebGLProgram;
let glc: HTMLCanvasElement;
function setup() {
  if (gl && !gl.isContextLost()) return gl;
  glc = document.createElement("canvas");
  gl = glc.getContext("webgl2", { premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) throw new Error("Photo adjustments need WebGL, which is switched off in this browser.");
  const sh = (t: number, s: string) => {
    const x = gl!.createShader(t)!;
    gl!.shaderSource(x, s);
    gl!.compileShader(x);
    if (!gl!.getShaderParameter(x, gl!.COMPILE_STATUS)) throw new Error("Shader: " + gl!.getShaderInfoLog(x));
    return x;
  };
  prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(prog, "p"));
  gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  return gl;
}
export const isPlain = (a: Adj) => ORDER.every((k) => !a[k]);

/** Smooth blur by shrinking and growing. `r` is a share of the longer side. */
export function softBlur(src: HTMLCanvasElement, r: number): HTMLCanvasElement {
  const f = Math.max(1, Math.max(src.width, src.height) * r);
  let c = src;
  const mk = (w: number, h: number, s: HTMLCanvasElement) => {
    const n = document.createElement("canvas");
    n.width = Math.max(1, Math.round(w));
    n.height = Math.max(1, Math.round(h));
    const x = n.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.drawImage(s, 0, 0, n.width, n.height);
    return n;
  };
  const tw = Math.max(2, src.width / f), th = Math.max(2, src.height / f);
  const sizes: [number, number][] = [];
  while (c.width / 2 >= tw && c.height / 2 >= th) (sizes.push([c.width, c.height]), (c = mk(c.width / 2, c.height / 2, c)));
  c = mk(tw, th, c);
  for (const [w, h] of sizes.reverse()) c = mk(w, h, c);
  return c.width === src.width && c.height === src.height ? c : mk(src.width, src.height, c);
}

/** Returns a new canvas with the adjustments applied. */
export function adjust(src: HTMLCanvasElement, a: Adj): HTMLCanvasElement {
  const from = a.blur ? softBlur(src, (a.blur / 100) ** 1.6 * 0.045) : src;
  if (ORDER.every((k) => k === "blur" || !a[k])) return from;
  const g = setup();
  const max = g.getParameter(g.MAX_TEXTURE_SIZE) as number;
  const s = Math.min(1, max / Math.max(from.width, from.height));
  glc.width = Math.max(1, Math.floor(from.width * s));
  glc.height = Math.max(1, Math.floor(from.height * s));
  let up = from;
  if (s < 1) {
    up = document.createElement("canvas");
    up.width = glc.width;
    up.height = glc.height;
    up.getContext("2d")!.drawImage(from, 0, 0, glc.width, glc.height);
  }
  g.viewport(0, 0, glc.width, glc.height);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, up);
  g.uniform2f(g.getUniformLocation(prog, "px"), 1 / glc.width, 1 / glc.height);
  g.uniform1f(g.getUniformLocation(prog, "ar"), from.width / from.height);
  g.uniform1fv(g.getUniformLocation(prog, "a"), ORDER.map((k) => (k === "hue" ? a.hue / 180 : a[k] / 100)));
  g.drawArrays(g.TRIANGLES, 0, 3);
  const out = document.createElement("canvas");
  out.width = from.width;
  out.height = from.height;
  out.getContext("2d")!.drawImage(glc, 0, 0, out.width, out.height);
  return out;
}
