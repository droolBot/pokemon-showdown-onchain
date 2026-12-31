/**
 * The landing's first screen, live: two real cards on a dark polished floor, framed the way the games frame a
 * battle, yours close and warm, theirs further off and cool. As you scroll, their light goes out and their card
 * comes over to your side. One triangle on the graphics card: every pixel follows its own ray to a card or to the
 * floor, and from the floor on to what is mirrored there, so the scans stay sharp and the reflections are true.
 */
type V = [number, number, number];
/** Where a card is on the screen: its middle in pixels, how high it stands, how it is turned (degrees), and its light. */
interface Place { x: number; y: number; h: number; yaw: number; roll: number; lit: number; cool: number }
/** `down`: how far the camera looks down (radians); run: how far each side's line has got; room: each side's light on the floor. */
export interface Pose { a: Place; b: Place; down: number; run: [number, number]; room: [number, number] }

const TAN = 0.23, RAD = Math.PI / 180, FOOT = 1.80; // the lens: half its height at a distance of 1; the middle of a card that stands on the floor
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (p: number, a: number, b: number) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
const out = (p: number, a: number, b: number) => 1 - (1 - clamp((p - a) / (b - a))) ** 3;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D tA, tB;
uniform vec3 eye, fwd, side, up, at[2], cr[2], cu[2], cn[2], mouse;
uniform vec2 lens, lit[2], room, run; // lit: how much light a card gets, and whose (0 yours, 1 theirs); room: each side's light on the floor; run: how far each line has got
uniform float time, px;
in vec2 s; out vec4 o;
const vec3 WARM = vec3(1., .44, .15), COOL = vec3(.18, .52, 1.);
const vec2 HALF = vec2(1.25, 1.75); const float CORNER = .115, THICK = .02;

float lum(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float edge(vec2 p) { vec2 q = abs(p) - HALF + CORNER; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - CORNER; }

/* one card as a ray meets it: its colour, and how much of the pixel it covers. soft = how blurred it is in the floor's mirror */
vec4 card(int i, sampler2D tex, vec3 ro, vec3 rd, bool mirror, float soft, out float t) {
  vec3 q = ro - at[i], n = cn[i]; float dn = min(dot(rd, n), -.004);
  t = (THICK - dot(q, n)) / dn; float t2 = (-THICK - dot(q, n)) / dn;
  vec3 h = q + rd * t, k = q + rd * t2; vec2 p = vec2(dot(h, cr[i]), dot(h, cu[i])), p2 = vec2(dot(k, cr[i]), dot(k, cu[i])), v = p2 - p;
  float d = edge(p), all = min(min(d, edge(p2)), edge(p + v * clamp(-dot(p, v) / max(dot(v, v), 1e-6), 0., 1.)));
  if (t < 0. || dot(rd, n) > 0.) return vec4(0);
  float w = t * px / max(-dn, .12) + soft * t, cover = smoothstep(w, -w, all);
  if (cover <= 0.) return vec4(0);
  vec2 uv = vec2(p.x, -p.y) / (HALF * 2.) + .5; vec3 base = mirror ? textureLod(tex, uv, log2(max(1., soft * t * 300.))).rgb : texture(tex, uv, -.6).rgb;
  vec3 tint = mix(WARM, COOL, lit[i].y), white = mix(vec3(1.05, 1., .94), vec3(.95, .99, 1.05), lit[i].y), V = -rd, N = n; float on = lit[i].x;
  // foil: the picture's own lines are pressed into it, so the light breaks along them as the card turns
  if (!mirror) {
    vec2 e = vec2(3.2 / 720., 0); float m = lum(textureLod(tex, uv, 1.6).rgb);
    N = normalize(N + (cr[i] * (m - lum(textureLod(tex, uv + e.xy, 1.6).rgb)) + cu[i] * (lum(textureLod(tex, uv + e.yx, 1.6).rgb) - m)) * 1.5);
  }
  vec3 L = normalize(n * 6. + cr[i] * (mouse.x * 5. + (i == 0 ? 1.6 : -1.6)) + cu[i] * (3.4 + mouse.y * 3.) - h), H = normalize(L + V);
  float nh = max(dot(N, H), 0.), flash = pow(nh, 90.) * .8 + pow(nh, 14.) * .18, turn = dot(H, cr[i]) * 5.5 + dot(H, cu[i]) * 4. + (uv.x * .9 + uv.y * 1.3);
  vec3 bow = .5 + .5 * cos(6.2832 * (turn + vec3(0., .33, .67)));
  float fall = mix(.66, 1.12, smoothstep(-1.75, 1.6, p.y)); // the light comes from above
  vec3 c = base * white * (.006 + on * 1.02 * fall * max(dot(n, L), .15)) + flash * on * fall * mix(vec3(.55), bow, .8) * (base * 1.1 + .05);
  float outer = smoothstep(-.3, 1.3, (i == 0 ? -1. : 1.) * p.x);
  c += base * tint * on * .55 * outer * outer;
  c = mix(c, (vec3(.10) + tint * (.35 + 1.9 * outer)) * on + .004, smoothstep(-w, w, d)); // its edge, bright on the side the light stands
  return vec4(c, cover);
}
void over(inout vec3 c, vec4 a) { c = mix(c, a.rgb, a.a); }

/* the line of light let into the floor: each side's runs from its card to the middle, and they burn white where they meet */
vec3 wire(vec2 p, float w) {
  vec2 q = at[0].xz, v = at[1].xz - q; float len = length(v), k = clamp(dot(p - q, v) / (len * len), 0., 1.), d = length(p - q - v * k);
  float a = step(.001, run.x) * smoothstep(0., .03, run.x * .5 - k + .015), b = step(.001, run.y) * smoothstep(0., .03, run.y * .5 - 1. + k + .015), beat = fract(time * .16) * 1.5;
  float core = smoothstep(.011 + w, .011 - w * .5, d), air = .014 / (.014 + d * d * 7.) * exp(-d * 1.7), both = run.x * run.y * exp(-pow((k - .5) * len * .8, 2.));
  vec3 mid = vec3(1., .96, .92) * both, c = WARM * a * (1. + 2.6 * exp(-pow((k * 2. - beat) * 7., 2.))) + COOL * b * (1. + 2.6 * exp(-pow(((1. - k) * 2. - beat) * 7., 2.)));
  return core * (c * 1.25 + mid * 2.2) + air * (c * .055 + mid * .15);
}

void main() {
  vec3 rd = normalize(fwd + side * s.x * lens.x + up * s.y * lens.y), c = vec3(.0030);
  float tf = -eye.y / min(rd.y, -.03), t0, t1, w = tf * px * 1.7;
  vec3 h = eye + rd * tf, r2 = vec3(rd.x, -rd.y, rd.z), m = vec3(0);
  float wear = noise(h.xz * .55) * .62 + noise(h.xz * 2.7 + 9.) * .38, soft = .010 + .042 * wear + (hash(floor(h.xz * 170.)) - .5) * .010; // how worn the polish is here
  vec4 A = card(0, tA, h, r2, true, soft, t0), B = card(1, tB, h, r2, true, soft, t1);
  A.a *= exp(-max(t0, 0.) * .85); B.a *= exp(-max(t1, 0.) * .85);
  if (t0 > t1) { over(m, A); over(m, B); } else { over(m, B); over(m, A); }
  c += m * (.52 - .26 * wear);
  float shade = 1.;
  for (int i = 0; i < 2; i++) { // the light that reaches the floor around each card, and the shade right under it
    vec2 g = h.xz - at[i].xz, e = g - cr[i].xz * clamp(dot(g, cr[i].xz), -1.2, 1.2); float d2 = dot(g, g);
    c += (i == 0 ? WARM * room.x : COOL * room.y) * (.030 * exp(-d2 * .30) + .0075 * exp(-d2 * .045)) * (.7 + .6 * wear);
    shade *= 1. - .8 * exp(-dot(e, e) * 9.) * smoothstep(1.2, 0., at[i].y - 1.8);
  }
  c = c * shade + wire(h.xz, w);
  c = mix(vec3(.0030), c, smoothstep(60., 24., tf));
  A = card(0, tA, eye, rd, false, 0., t0); B = card(1, tB, eye, rd, false, 0., t1);
  if (t0 > t1) { over(c, A); over(c, B); } else { over(c, B); over(c, A); }
  c = mix(c, .74 + .26 * (1. - exp(-(c - .74) / .26)), step(.74, c)); // bright spots roll off instead of clipping
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c = mix(vec3(10. / 255.), max(c, 10. / 255.), smoothstep(-1., -.84, s.y)); // the floor runs out into the page
  o = vec4(c + (hash(gl_FragCoord.xy + fract(time)) - .5) / 190., 1); // a grain finer than the screen's steps: no bands in the dark
}`;

/**
 * Both cards, `p` (0 to 1) of the way through the match, in a window of w by h; `on` (0 to 1) brings the lights up at
 * the start. The columns are the page's own (landing.css): your card stands on the headline's edge, theirs on the
 * edge of the words at the right.
 */
export function pose(p: number, w: number, h: number, on = 1): Pose {
  const la = out(on, 0, 0.5), lb = out(on, 0.28, 0.78), back = seg(p, 0, 0.55), dim = seg(p, 0.05, 0.28), fly = seg(p, 0.18, 0.86), arc = Math.sin(fly * Math.PI);
  const left = Math.max(clamp(w * 0.034, 16, 40), (w - 1520) / 2), right = w - left - Math.min(430, w * 0.34);
  const under = 62 + h * 0.079 + Math.min(clamp(w * 0.073, 44, 150), h * 0.124) * 1.8; // below the menu and the two lines of the headline
  const ha = Math.min(h * 0.79, w * 0.5), hb = Math.min(h * 0.5, w * 0.31, 590), he = Math.min((h - under) / 1.06, w * 0.34);
  const ax = left + ha * 0.413, ay = under + ha / 2, ex = left + he * 0.412, ey = h - he * 0.56, bx = right + hb * 0.385, by = Math.max(98 + hb / 2, h * 0.345);
  return {
    a: { x: mix(ax, ex, back), y: mix(ay, ey, back), h: mix(ha, he, back), yaw: mix(25, 13, back) + (1 - la) * 26, roll: mix(-3, -1.5, back), lit: la, cool: 0 },
    b: {
      x: mix(bx, ex + he * 0.735, fly), y: mix(by, ey, fly) - arc * h * 0.03, h: mix(hb, he, fly), yaw: mix(-24, -11, fly) - (1 - lb) * 26 - arc * 40, roll: mix(3.5, 1.5, fly) - arc * 12,
      lit: lb * mix(1 - 0.92 * dim, 1, seg(p, 0.46, 0.8)), cool: 1 - seg(p, 0.42, 0.62),
    },
    down: mix(level(h, ay, ha, by, hb), 0.2, seg(p, 0, 0.8)), run: [la * (1 - seg(p, 0.3, 0.7)), lb * (1 - dim)], room: [la, lb * (1 - dim)],
  };
}
/** How far the camera must look down for two cards, at these heights on the screen and of these sizes, to stand on one floor. */
export function level(h: number, ay: number, ah: number, by: number, bh: number) {
  const da = 1 / ah, db = 1 / bh;
  return Math.atan((TAN * (da * (1 - (ay / h) * 2) - db * (1 - (by / h) * 2))) / (da - db));
}

export interface MatchScene { to(p: number): void; pointer(x: number, y: number): void; dispose(): void }

/** Null where there is no WebGL 2; the caller shows the still picture. `still`: draw this once, lit, and leave it. */
export function mountMatch(canvas: HTMLCanvasElement, src: { a: string; b: string }, on: { ready?(): void; fail?(): void }, still?: (p: number, w: number, h: number) => Pose): MatchScene | null {
  const g = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!g) return null;
  const u: Record<string, WebGLUniformLocation | null> = {};
  const aniso = g.getExtension('EXT_texture_filter_anisotropic');
  let ready = false, gone = false, seen = true, raf = 0, began = 0, scale = 1, p = 0, to = 0, last = 0, bad = 0;
  const slow: number[] = [], m = { x: 0, y: 0, tx: 0, ty: 0 };

  const make = async () => {
    const program = g.createProgram()!, aside = g.getExtension('KHR_parallel_shader_compile');
    for (const [type, code] of [[g.VERTEX_SHADER, '#version 300 es\nout vec2 s; void main() { s = vec2(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1); gl_Position = vec4(s, 0, 1); }'], [g.FRAGMENT_SHADER, FRAG]] as const) {
      const sh = g.createShader(type)!; g.shaderSource(sh, code); g.compileShader(sh); g.attachShader(program, sh);
    }
    g.linkProgram(program);
    // the graphics driver gets it ready beside the page; asked for the result any sooner, the page would freeze until then
    while (aside && !gone && !g.getProgramParameter(program, aside.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 16));
    if (gone) return; // whoever has the canvas now has its own
    if (!g.getProgramParameter(program, g.LINK_STATUS)) throw new Error('no shader');
    g.useProgram(program);
    for (let i = 0, n = g.getProgramParameter(program, g.ACTIVE_UNIFORMS) as number; i < n; i++) { const name = g.getActiveUniform(program, i)!.name.replace('[0]', ''); u[name] = g.getUniformLocation(program, name); }
  };
  const load = async (file: string) => { const im = new Image(); im.src = file; await im.decode(); return im; };
  const upload = (im: HTMLImageElement, i: number) => {
    g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.uniform1i(u[i ? 'tB' : 'tA']!, i);
    g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, im); g.generateMipmap(g.TEXTURE_2D);
    for (const w of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, w, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    if (aniso) g.texParameterf(g.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, g.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number));
  };

  // as sharp as the screen, up to about five million pixels
  const size = () => { const cw = canvas.clientWidth, ch = canvas.clientHeight, k = Math.min(window.devicePixelRatio || 1, still ? 4 : Math.sqrt(5e6 / Math.max(1, cw * ch))) * scale; canvas.width = Math.max(1, Math.round(cw * k)); canvas.height = Math.max(1, Math.round(ch * k)); };
  const draw = (now: number) => {
    const t = still ? 0 : (now - began) / 1000, w = canvas.clientWidth, h = canvas.clientHeight, A = w / h, s = still?.(0, w, h) ?? pose(p, w, h, clamp(t / 2.2)), calm = 1 - clamp(p * 3);
    const cd = Math.cos(s.down), sd = Math.sin(s.down), far = (c: Place) => 3.5 / (2 * TAN * (c.h / h)), tall = FOOT + far(s.a) * (sd - (1 - (s.a.y / h) * 2) * TAN * cd); // as high as it must be for your card to stand
    const eye: V = [m.x * 0.3, tall - m.y * 0.14, 12], f: V = [-m.x * 0.028, -sd + m.y * 0.012, -cd], fl = Math.hypot(...f); f.forEach((q, i) => { f[i] = q / fl; });
    const rl = Math.hypot(f[0], f[2]), r: V = [-f[2] / rl, 0, f[0] / rl], up: V = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const cards = [s.a, s.b].map((c, i) => {
      // from its place on the screen to its place in the room, for a camera that isn't leaning
      const d = far(c), x = ((c.x / w) * 2 - 1) * TAN * A, y = (1 - (c.y / h) * 2) * TAN, lift = still ? 0 : Math.sin(t * 0.8 + i * 2.1) * 0.03;
      const yaw = (c.yaw + m.x * 5 + (still ? 0 : Math.sin(t * 0.5 + i) * 0.8)) * RAD, pitch = -s.down * 0.66 - m.y * 3 * RAD, roll = c.roll * RAD;
      const [sy, cy, sp, cp, sr, cr] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch), Math.sin(roll), Math.cos(roll)];
      return { // turned about the upright axis, then tipped back, then rolled
        lit: [c.lit, c.cool], at: [x * d, tall + (y * cd - sd) * d + lift, 12 - (cd + y * sd) * d] as V,
        r: [cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr], u: [-cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr], n: [sy * cp, -sp, cy * cp],
      };
    }), [a, b] = cards as [(typeof cards)[0], (typeof cards)[0]], v3 = (k: string, v: number[]) => g.uniform3fv(u[k]!, v);
    g.viewport(0, 0, canvas.width, canvas.height);
    v3('eye', eye); v3('fwd', f); v3('side', r); v3('up', up); v3('at', [...a.at, ...b.at]); v3('cr', [...a.r, ...b.r]); v3('cu', [...a.u, ...b.u]); v3('cn', [...a.n, ...b.n]);
    v3('mouse', [m.x * 0.8 + Math.sin(t * 0.37) * 0.22 * calm, -m.y * 0.8 + Math.sin(t * 0.29) * 0.16, 0]);
    g.uniform2fv(u.lit!, [...a.lit, ...b.lit]); g.uniform2fv(u.room!, s.room); g.uniform2fv(u.run!, s.run);
    g.uniform2f(u.lens!, TAN * A, TAN); g.uniform1f(u.time!, still ? 0.6 : t); g.uniform1f(u.px!, (TAN * 2) / canvas.height);
    g.drawArrays(g.TRIANGLES, 0, 3);
  };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!ready || !seen) { last = 0; return; }
    m.x += (m.tx - m.x) * 0.06; m.y += (m.ty - m.y) * 0.06; p += (to - p) * 0.35; if (Math.abs(to - p) < 1e-4) p = to;
    draw(now);
    // a graphics card that is still too slow after a second or two: fewer pixels before fewer frames, but never a blurred card
    if (last && now - began > 2500 && slow.push(now - last) === 30) { bad = slow.sort((x, y) => x - y)[15]! > 24 ? bad + 1 : 0; slow.length = 0; if (bad === 3 && scale > 0.7) { bad = 0; scale -= 0.15; size(); } }
    last = now;
  };
  const start = () => {
    Promise.all([load(src.a), load(src.b), make()]).then(([a, b]) => {
      if (gone) return;
      [a, b].forEach(upload); size(); ready = true; began = performance.now(); draw(began); canvas.classList.add('is-on'); on.ready?.();
    }).catch(() => { if (!gone) on.fail?.(); });
  };
  const lost = (e: Event) => { e.preventDefault(); ready = false; };
  const ro = new ResizeObserver(() => { size(); if (ready) draw(performance.now()); }), io = new IntersectionObserver((es) => { seen = es.at(-1)!.isIntersecting; });
  canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', start);
  start(); ro.observe(canvas); io.observe(canvas);
  if (!still) raf = requestAnimationFrame(frame);
  return {
    to(q) { to = q; }, pointer(x, y) { m.tx = x; m.ty = y; },
    dispose() { gone = true; ready = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', start); canvas.classList.remove('is-on'); },
  };
}
