import type { Lamp, V } from './effects';
import type { View } from './stage';

/** where the camera stands, its three directions, and half the width it sees at a distance of 1 */
export interface Cam { p: V; f: V; r: V; u: V; half: number }

/**
 * The arena, drawn from wherever the camera is. Blender rendered it once for each light (public/art/fight-*):
 * every pixel here asks which piece of the room it looks at (the floor, the back wall, a platform), where that
 * piece is in the rendered picture, and adds up the lights that are on. So it moves like a room, for one
 * triangle on the graphics card. Returns null where there is no WebGL 2: the still picture under it stays.
 */
const SHADER = `#version 300 es
precision highp float;
uniform sampler2D left, right, pot;
uniform vec3 at, fwd, side, up, at0, fwd0, side0, up0, light, stand[2], lampAt[5], lampOf[5];
uniform vec4 lens, feet[2]; // lens: half-width and shape of the view, then of the picture
uniform float R, open;
in vec2 s; out vec4 o;
void main() {
  vec3 d = normalize(fwd + side * s.x * lens.x + up * s.y * lens.x / lens.y), n = vec3(0, 1, 0);
  float t = d.y < 0. ? -at.y / d.y : 1e3, matt = .012, shine = .34, w = (-4. - at.z) / d.z;
  if (w > 0. && w < t) { t = w; n = vec3(0, 0, 1); matt = .035; shine = 0.; }
  for (int i = 0; i < 2; i++) {
    vec2 c = at.xz - stand[i].xz; float q = (stand[i].y - at.y) / d.y; vec2 e = c + d.xz * q;
    if (q > 0. && q < t && dot(e, e) < R * R) { t = q; n = vec3(0, 1, 0); matt = .16; shine = .12; continue; }
    float a = dot(d.xz, d.xz), b = dot(c, d.xz), k = b * b - a * (dot(c, c) - R * R); // its rim
    if (k > 0.) { q = (-b - sqrt(k)) / a; float y = at.y + d.y * q; if (q > 0. && q < t && y > 0. && y < stand[i].y) { t = q; n = vec3((c + d.xz * q) / R, 0).xzy; matt = .06; shine = .3; } }
  }
  vec3 h = at + d * t, v = h - at0; float z = dot(v, fwd0);
  vec2 uv = vec2(dot(v, side0), dot(v, up0) * lens.w) / (z * lens.z) * .5 + .5;
  vec3 c = texture(left, uv).rgb * light.x + texture(right, uv).rgb * light.y + texture(pot, uv).rgb * light.z;
  if (shine == 0.) c *= mix(.12, 1., smoothstep(0., .8, h.y)); else if (matt < .02) c *= smoothstep(-4.2, -2.6, h.z); // it goes dark where the wall meets the floor
  if (n.y > .5) for (int i = 0; i < 2; i++) { vec2 e = (h.xz - feet[i].xz) * vec2(1, 1.25); float r = abs(feet[i].w) * .62 + .001; c *= 1. - .82 * min(1., feet[i].w * 4.) * exp(-dot(e, e) / (r * r)) / (1. + 3. * max(0., feet[i].y)); }
  for (int i = 0; i < 5; i++) {
    vec3 l = lampAt[i] - h; float q = dot(l, l); l /= sqrt(q);
    c += lampOf[i] * (matt * max(dot(n, l), 0.) / (q + .08) + shine * pow(max(dot(reflect(d, n), l), 0.), 70.) / (1. + q * .5));
  }
  c = mix(c, .72 + .28 * (1. - exp(-(c - .72) / .28)), step(.72, c));
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c));
  vec2 e = s * .5 + .5; // into the page at the edges
  float m = smoothstep(0., .05, e.x * open + (1. - open)) * smoothstep(0., .05, (1. - e.x) * open + (1. - open)) * smoothstep(0., .2, 1. - e.y) * smoothstep(0., .08, e.y) * smoothstep(0., .03, uv.x) * smoothstep(0., .03, 1. - uv.x) * smoothstep(0., .07, uv.y); // and where the picture ends
  vec3 page = vec3(10, 10, 11) / 255.;
  c = mix(page, max(c, page), m) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 200.; // a grain finer than the screen's own steps, so the dark walls don't band
  o = vec4(c, 1);
}`;

export function drawRoom(canvas: HTMLCanvasElement, view: View) {
  const g = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!g) return null;
  const { at, aim, half, aspect, art, a, b, R } = view, d = [aim[0] - at[0], aim[1] - at[1], aim[2] - at[2]], l = Math.hypot(d[1]!, d[2]!), f: V = [0, d[1]! / l, d[2]! / l]; // the picture was taken from straight ahead
  let program: WebGLProgram, where: Record<string, WebGLUniformLocation | null>, sheets: WebGLTexture[] = [], ready = false, gone = false;
  const make = () => {
    program = g.createProgram()!;
    for (const [type, code] of [[g.VERTEX_SHADER, '#version 300 es\nout vec2 s; void main() { s = vec2(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1); gl_Position = vec4(s, 0, 1); }'], [g.FRAGMENT_SHADER, SHADER]] as const) { const q = g.createShader(type)!; g.shaderSource(q, code); g.compileShader(q); g.attachShader(program, q); }
    g.linkProgram(program); g.useProgram(program);
    if (!g.getProgramParameter(program, g.LINK_STATUS)) { gone = true; return; }
    where = Object.fromEntries(['left', 'right', 'pot', 'at', 'fwd', 'side', 'up', 'at0', 'fwd0', 'side0', 'up0', 'light', 'stand', 'lampAt', 'lampOf', 'lens', 'feet', 'R', 'open'].map((k) => [k, g.getUniformLocation(program, k)]));
    g.uniform3fv(where.at0!, at); g.uniform3fv(where.fwd0!, f); g.uniform3f(where.side0!, 1, 0, 0); g.uniform3f(where.up0!, 0, -f[2], f[1]);
    g.uniform3fv(where.stand!, [...a, ...b]); g.uniform1f(where.R!, R); g.uniform1f(where.open!, canvas.clientWidth < innerWidth ? 1 : 0);
    sheets = ['a', 'b', 'pot'].map((_, i) => { const t = g.createTexture()!; g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(where[['left', 'right', 'pot'][i]!]!, i); return t; });
  };
  const load = () => Promise.all(['a', 'b', 'pot'].map(async (n, i) => {
    const im = new Image(); im.src = `/art/${art}-${n}.avif`; await im.decode();
    if (gone) return;
    g.activeTexture(g.TEXTURE0 + i); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, im); g.generateMipmap(g.TEXTURE_2D);
    for (const w of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, w, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  })).then(() => { ready = !gone; }, () => undefined); // no pictures, no room: the still one stays
  make(); void load();
  // the browser may take the graphics card away (a phone switching apps): show the still picture until it is back
  const lost = (e: Event) => { e.preventDefault(); ready = false; canvas.classList.remove('is-on'); }, back = () => { make(); void load(); };
  canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back);
  return {
    /** `light`: how far the left, the right and the pot's light are turned up. `feet`: where shadows fall, as x, height, z and size. */
    draw(cam: Cam, light: number[], lamps: Lamp[], feet: (readonly [number, number, number, number])[]) {
      if (!ready || !canvas.width) return;
      g.viewport(0, 0, canvas.width, canvas.height);
      for (const [k, v] of [['at', cam.p], ['fwd', cam.f], ['side', cam.r], ['up', cam.u], ['light', light]] as const) g.uniform3fv(where[k]!, v);
      g.uniform4f(where.lens!, cam.half, canvas.width / canvas.height, half * 1.2, aspect);
      g.uniform4fv(where.feet!, feet.flat());
      const on = [...lamps].sort((p, q) => q.power - p.power).slice(0, 5), none = Array.from({ length: 5 - on.length }, () => [0, -9, 0]);
      g.uniform3fv(where.lampAt!, [...on.map((q) => q.at), ...none].flat());
      g.uniform3fv(where.lampOf!, [...on.map((q) => rgb(q.color).map((c) => c * q.power)), ...none.map(() => [0, 0, 0])].flat());
      g.drawArrays(g.TRIANGLES, 0, 3);
      canvas.classList.add('is-on');
    },
    stop() { gone = true; ready = false; canvas.classList.remove('is-on'); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back); sheets.forEach((t) => g.deleteTexture(t)); g.deleteProgram(program); },
  };
}
/** #rrggbb as light */
const rgb = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
