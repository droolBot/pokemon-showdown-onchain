import * as THREE from 'three';

/**
 * The hero's handheld: a real 3D model, drawn very small and blown up. Every surface picks from five
 * flat tones with a dither between them, every part gets an ink line, and the console throws one hard
 * shadow. The two screens are page elements laid on the model with matrix3d, so their text stays sharp;
 * what stands up out of the top one is drawn on a second canvas in front of it. Cards are the exception
 * to the small drawing: their scans go on top at full resolution, so a real card comes out of a pixel machine.
 * On a desktop it folds shut as the page scrolls on, and its lid grows until it fills the hero.
 * Sizes are in the console's own pixels; the page shows one of them as `--u` CSS pixels.
 */
export type Console3D = {
  /** the card the cards app opens with, an index into the hand behind the lid */
  first: number;
  /** plays app `k` from its start, calling `cue(n)` as its n-th cue goes by; resolves at the last one */
  show(k: number, cue: (n: number) => void): Promise<void>;
  /** pushes the pad, or the four buttons, down for a moment */
  press(key: 'pad' | 'buttons'): void;
  dispose(): void;
};

/** when things happen in each app, in seconds; the last cue is its end */
export const CUES = [
  [0.6, 3.6, 6.3, 9], // cards: a card is up
  [0.35, 2.1, 4.5, 7.2], // escrow: the stakes, locked, paid out
  [0.6, 1.3, 2, 2.7, 3.4, 6.4], // record: a block lands
  [0.5, 0.9, 1.3, 1.7, 2.1, 2.5, 2.9, 3.3, 3.7, 6.8], // coin: the fees fill up, and buy the card
] as const;
const HOLD = [2.4, 5.8, 4.6, 5]; // where each one stands still for people who asked for less motion

/** what .hh measures in landing.css */
export const SIZE = { w: 372, h: 424 };
const PAD = 60; // room around it for the shadow and the outer cards of the hand
const DIST = 900;
const GRAIN = 2; // console pixels per drawn pixel

const RED = [0x7d1712, 0xb0231a, 0xe2382c, 0xf25a48, 0xff9d8a];
const DEEP = [0x5c100c, 0x7d1712, 0xa01f17, 0xc92d21, 0xe2382c];
const DARK = [0x17110d, 0x2a2019, 0x3d3027, 0x5a483b, 0x806a58];
const CREAM = [0xa3967c, 0xd2c5a6, 0xfff3cc, 0xfffdf4, 0xffffff];
const BLUE = [0x173a75, 0x2a62b4, 0x4d86d6, 0x7fb0ee, 0xcfe3ff];
const GREEN = [0x17592a, 0x2a8443, 0x45b85e, 0x82dc92, 0xd4f7da];
const GOLD = [0x94650a, 0xd99c14, 0xffc930, 0xffe27a, 0xfff6cf];
const STEEL = [0x2c313b, 0x4a5362, 0x717d90, 0xa3afc0, 0xe4ebf3];
const VIOLET = [0x35177a, 0x5b28bd, 0x8b4bf2, 0xb58bff, 0xe8dbff];
const MINT = [0x0b5a46, 0x0f8f6c, 0x1fce98, 0x7becc4, 0xdafff0];
const flat = (c: number) => [c, c, c, c, c];
const LED = flat(0x4fe08a), LED_ON = flat(0xf6fff0);

const rgb = (h: number) => new THREE.Vector3((h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const ease = (t: number) => t * t * (3 - 2 * t);
const ramp = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const backOut = (t: number) => 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2;
const TAU = Math.PI * 2;

const VERT = /* glsl */ `
  out vec3 vN; out vec3 vP; out vec2 vUv; out float vD;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vec4 v = viewMatrix * w;
    vP = w.xyz; vN = mat3(modelMatrix) * normal; vUv = uv; vD = -v.z - ${DIST.toFixed(1)};
    gl_Position = projectionMatrix * v;
  }`;

const BAYER = 'const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);';

const FRAG = /* glsl */ `
  precision highp float;
  layout(location = 0) out vec4 oColor;
  layout(location = 1) out vec4 oPart;
  in vec3 vN; in vec3 vP; in float vD;
  uniform vec3 uTone[5]; uniform float uPart;
  ${BAYER}
  void main() {
    vec3 N = normalize(vN), L = normalize(vec3(-330., 400., 560.) - vP), V = normalize(vec3(0., 0., ${DIST.toFixed(1)}) - vP);
    float light = max(dot(N, L), 0.), shine = pow(max(dot(N, normalize(L + V)), 0.), 26.);
    ivec2 p = ivec2(gl_FragCoord.xy) & 3;
    float grain = (BAYER[p.y * 4 + p.x] + 0.5) / 16. - 0.5;
    int k = int(clamp(light * 2.75 + shine * 1.25 + grain * 0.6, 0., 4.99));
    oColor = vec4(uTone[k], 1.);
    oPart = vec4(uPart, vD, 0., 1.);
  }`;

/** a card's scan, at full resolution: cut away where a pixel part stands in front of it */
const PRINT = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap; uniform sampler2D tPart; uniform int uRes; uniform float uPart; uniform float uLoaded;
  in vec3 vN; in vec3 vP; in vec2 vUv; in float vD;
  out vec4 o;
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy) / uRes, size = textureSize(tPart, 0);
    ivec2 near[5] = ivec2[5](ivec2(0), ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
    for (int i = 0; i < 5; i++) {
      vec4 n = texelFetch(tPart, clamp(p + near[i], ivec2(0), size - 1), 0);
      if (n.a > 0.5 && n.r != uPart && n.g < vD - 1.2) discard;
    }
    vec2 q = abs(vUv - 0.5) * vec2(100., 140.) - vec2(45.4, 65.4); // rounded corners, on a card 100 wide
    float edge = length(max(q, 0.)) - 4.6, aa = fwidth(edge);
    vec3 N = normalize(vN), V = normalize(vec3(0., 0., ${DIST.toFixed(1)}) - vP);
    float turn = N.x * 1.9 + N.y * 1.3, across = vUv.x * 0.8 + vUv.y * 0.45;
    float band = smoothstep(0.17, 0., abs(across - 0.62 - turn)), thin = smoothstep(0.035, 0., abs(across - 0.93 - turn));
    vec3 foil = 0.5 + 0.5 * cos(6.2832 * (across * 1.6 + turn * 1.4 + vec3(0., 0.33, 0.67)));
    vec3 col = texture(uMap, vUv, -0.6).rgb * (0.8 + 0.24 * max(dot(N, V), 0.));
    col += (foil * 0.2 + 0.12) * band + thin * 0.2;
    o = vec4(col, smoothstep(aa, 0., edge) * uLoaded);
  }`;

const COMPOSE = /* glsl */ `
  precision highp float;
  uniform sampler2D tColor; uniform sampler2D tPart; uniform int uRes; uniform float uMelt; uniform vec2 uBall;
  out vec4 o;
  ${BAYER}
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy) / uRes, size = textureSize(tPart, 0);
    vec4 me = texelFetch(tPart, p, 0);
    // the shell comes away pixel by pixel, and the ball on it goes last
    bool ball = me.r >= uBall.x && me.r <= uBall.y;
    if (BAYER[(p.y & 3) * 4 + (p.x & 3)] + 0.5 < (ball ? uMelt * 3. - 2. : uMelt * 1.6) * 16.) { o = vec4(0.); return; }
    bool ink = false;
    ivec2 around[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
    for (int i = 0; i < 4; i++) {
      ivec2 q = clamp(p + around[i], ivec2(0), size - 1);
      vec4 n = texelFetch(tPart, q, 0);
      if (n.a < 0.5) continue;
      float nearer = me.g - n.g;
      if (me.a < 0.5 || (n.r != me.r ? nearer > 1.2 || (nearer > -1.2 && n.r > me.r) : nearer > 22.)) ink = true;
    }
    if (ink) o = vec4(0.165, 0.126, 0.098, 1.);
    else if (me.a > 0.5) o = vec4(texelFetch(tColor, p, 0).rgb, 1.);
    else { // the hard shadow it throws down and to the right
      vec4 s = texelFetch(tPart, clamp(p + ivec2(-4, 7), ivec2(0), size - 1), 0);
      o = s.a > 0.5 ? vec4(0.29, 0.18, 0.04, 1.) * 0.26 : vec4(0.);
    }
  }`;

/** a rounded plate with a cut edge: its face at z = 0, its back at z = -d */
function plate(w: number, h: number, d: number, r: number, cut: number) {
  const x = w / 2 - cut, y = h / 2 - cut, s = new THREE.Shape();
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return new THREE.ExtrudeGeometry(s, { depth: d - cut * 2, bevelThickness: cut, bevelSize: cut, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, cut - d);
}
/** a round button: its face at z = 0 */
const puck = (r: number, h: number, from = 0, sweep = TAU) => new THREE.CylinderGeometry(r - 1, r, h, 24, 1, false, from, sweep).rotateX(Math.PI / 2).translate(0, 0, -h / 2);
const barrel = (r: number, len: number) => new THREE.CylinderGeometry(r, r, len, 20).rotateZ(Math.PI / 2);

/** Throws when the browser has no WebGL: the page then falls back to a drawn console. */
export function mountConsole(
  { root, canvas, pop, top, low }: { root: HTMLElement; canvas: HTMLCanvasElement; pop: HTMLCanvasElement; top: HTMLElement; low: HTMLElement },
  prints: string[],
  still: boolean,
  onKey: (step: -1 | 1) => void,
  onCard: (i: number) => void,
): Console3D {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0, 0);
  const target = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const uRes = { value: 1 }; // canvas pixels per drawn pixel

  let parts = 0;
  const paint = (tones: number[], id: number) => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uTone: { value: tones.map(rgb) }, uPart: { value: id } },
  });
  /** `id` ties a part to another one, so no ink runs between them */
  const add = (to: THREE.Object3D, geo: THREE.BufferGeometry, tones: number[], x = 0, y = 0, z = 0, id = ++parts) => {
    const m = new THREE.Mesh(geo, paint(tones, id));
    m.position.set(x, y, z);
    to.add(m);
    return m;
  };

  const group = (to: THREE.Object3D, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); to.add(g); return g; };
  /** a Poké Ball lying on a face; returns its button */
  const emblem = (to: THREE.Object3D, r: number, x = 0, y = 0, z = 0) => {
    const g = group(to, x, y, z);
    g.scale.setScalar(r / 52);
    add(g, puck(52, 2), DARK, 0, 0, 1);
    add(g, puck(46, 2, Math.PI / 2, Math.PI), RED, 0, 0, 2.6);
    add(g, puck(46, 2, -Math.PI / 2, Math.PI), CREAM, 0, 0, 2.6);
    add(g, new THREE.BoxGeometry(94, 11, 2), DARK, 0, 0, 3.2);
    add(g, puck(17, 3), DARK, 0, 0, 5);
    return add(g, puck(11, 3), CREAM, 0, 0, 7);
  };

  /* ---- the model: both halves turn on the hinge at (0, 0) ---- */
  const scene = new THREE.Scene(), body = new THREE.Group(), lid = new THREE.Group(), base = new THREE.Group();
  scene.add(body);
  body.add(lid, base);
  body.scale.setScalar(0.83); // leaves room above it for the hand

  const shell = add(lid, plate(352, 202, 20, 16, 4), RED, 0, 110, 1);
  const lidId = shell.material.uniforms.uPart!.value as number;
  add(lid, plate(260, 180, 6, 8, 2), DARK, 0, 112, 5);
  const topGlass = add(lid, new THREE.PlaneGeometry(240, 160), flat(0x10161f), 0, 112, 5.4);
  for (const side of [-1, 1]) for (let i = 0; i < 15; i++) add(lid, new THREE.BoxGeometry(3.6, 3.6, 1), flat(0x7d1712), side * 153 + ((i % 3) - 1) * 8, 112 + (Math.floor(i / 3) - 2) * 8, 1.2, lidId);
  const led = add(lid, new THREE.BoxGeometry(9, 5, 3), LED, 153, 188, 2);
  // the ball on the lid's back, the right way up once the lid is shut
  const back = group(lid, 0, 110, -19.4), ball = new THREE.Vector2(parts + 1);
  back.rotation.set(0, Math.PI, Math.PI);
  emblem(back, 52);
  ball.y = parts;

  add(base, plate(352, 174, 14, 16, 3), RED, 0, -96, 1);
  add(base, plate(346, 168, 5, 14, 0.5), DARK, 0, -96, -12);
  add(base, plate(352, 174, 18, 16, 5), DEEP, 0, -96, -15);
  add(base, plate(260, 136, 6, 8, 2), DARK, 0, -98, 5);
  const lowGlass = add(base, new THREE.PlaneGeometry(240, 116), flat(0x10161f), 0, -98, 5.4);
  const cross = new THREE.Shape();
  ([[-8, -23], [8, -23], [8, -8], [23, -8], [23, 8], [8, 8], [8, 23], [-8, 23], [-8, 8], [-23, 8], [-23, -8], [-8, -8]] as const).forEach(([x, y], i) => (i ? cross.lineTo(x, y) : cross.moveTo(x, y)));
  const pad = add(base, new THREE.ExtrudeGeometry(cross, { depth: 7, bevelThickness: 1.5, bevelSize: 1, bevelSegments: 1 }), DARK, -153, -72, 1);
  add(base, puck(16, 5), DARK, -153, -132, 5);
  add(base, puck(11, 4), DARK, -153, -132, 8);
  const buttons: THREE.Object3D[] = ([[0, 18, BLUE], [18, 0, GOLD], [0, -18, CREAM], [-18, 0, GREEN]] as const).map(([x, y, tones]) => add(base, puck(10.5, 9), tones, 153 + x, -72 + y, 9));
  for (const y of [-126, -143]) add(base, plate(30, 10, 6, 3.5, 1.4), DARK, 153, y, 5);

  for (const side of [-1, 1]) add(base, barrel(13, 66), RED, side * 142, 0, 0);
  add(lid, barrel(11, 214), DEEP);

  /* ---- cards: a pixel plate with a Poké Ball on its back, and the scan laid on its front ---- */
  const ready = prints.map(() => 0);
  const photo = prints.map((src, i) => new THREE.TextureLoader().load(src, (t) => {
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    ready[i] = 1;
    if (still && !gone) draw();
  }));
  const card = (to: THREE.Object3D, w: number) => {
    const g = group(to), h = w * 1.4, id = ++parts, rear = group(g, 0, 0, -1.4);
    add(g, plate(w, h, 2.4, w * 0.055, 0.4), CREAM, 0, 0, 1.2, id);
    const uniforms = { uMap: { value: photo[0] }, uLoaded: { value: 0 }, uPart: { value: id }, tPart: { value: target.textures[1] }, uRes };
    const scan = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.2, h - 1.2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: PRINT, transparent: true, uniforms }));
    scan.position.z = 1.3;
    scan.userData.scan = true;
    scan.layers.set(2);
    g.add(scan);
    rear.rotation.y = Math.PI;
    add(rear, new THREE.PlaneGeometry(w * 0.93, h * 0.95), BLUE);
    emblem(rear, w * 0.3);
    return Object.assign(g, { print: (i: number) => { uniforms.uMap.value = photo[i]; uniforms.uLoaded.value = ready[i]!; } });
  };
  /* the hand, fanned out behind the lid. The card in play is down in the console */
  const hand = prints.map((_, i) => ({ g: card(lid, 104), lean: (i - (prints.length - 1) / 2) * 0.125, down: 1, lift: 0 }));

  /* ---- the apps: each one stands up out of the top screen ---- */
  const stage = group(lid, 13, 112, 6), apps = [group(stage), group(stage), group(stage), group(stage)] as const;

  const shown = card(apps[0], 130);

  const safe = group(apps[1], 0, -12, 0), door = group(safe, -52, 0, 47);
  add(safe, plate(146, 130, 40, 12, 5), STEEL, 0, 0, 42);
  add(safe, puck(57, 5), DARK, 0, 0, 46);
  add(safe, puck(50, 1), flat(0x120d0a), 0, 0, 46.8);
  for (const y of [-34, 34]) add(safe, new THREE.BoxGeometry(12, 20, 14), DARK, -64, y, 44);
  add(door, puck(55, 9), STEEL, 52, 0, 8);
  const lock = emblem(door, 50, 52, 0, 8);
  const yours = card(apps[1], 36), theirs = card(apps[1], 36);

  const tick = new THREE.Shape();
  ([[-13, 0], [-4, -10], [13, 7], [7.5, 13], [-4, 1.5], [-8, 5.5]] as const).forEach(([x, y], i) => (i ? tick.lineTo(x, y) : tick.moveTo(x, y)));
  const rest = (i: number) => (i % 2 ? -50 : -26); // the chain zigzags
  const blocks = [0, 1, 2, 3, 4].map((i) => {
    const g = group(apps[2], -88 + i * 43, 0, 26);
    if (i) { const link = add(g, new THREE.BoxGeometry(24, 8, 8), DARK, -23, i % 2 ? 14 : -10, -16); link.rotation.z = i % 2 ? -0.5 : 0.5; }
    const cube = group(g);
    cube.rotation.x = 0.38;
    add(cube, plate(40, 40, 40, 4, 3), i % 2 ? MINT : VIOLET, 0, 0, 20);
    add(cube, new THREE.ExtrudeGeometry(tick, { depth: 1.5, bevelEnabled: false }), CREAM, 0, 0, 20);
    return { g, cube };
  });

  const candles = ([[0, 26], [26, 48], [48, 32], [32, 66], [66, 50], [50, 104]] as const).map(([from, to], i) => {
    const g = group(apps[3], -106 + i * 25, -70, 20), tones = to > from ? GREEN : RED, id = ++parts, high = Math.abs(to - from), mid = (from + to) / 2;
    add(g, new THREE.BoxGeometry(18, high, 14), tones, 0, mid, 0, id);
    add(g, new THREE.BoxGeometry(5, high + 24, 5), tones, 0, mid, 0, id);
    return g;
  });
  const coin = group(apps[3], 80, 0, 44), bolt = new THREE.Shape(), bought = card(apps[3], 92);
  ([[2, 16], [-10, -2], [-2, -2], [-4, -16], [10, 3], [2, 3]] as const).forEach(([x, y], i) => (i ? bolt.lineTo(x, y) : bolt.moveTo(x, y)));
  add(coin, puck(28, 7), GOLD, 0, 0, 3.5);
  for (const face of [0, Math.PI]) { const side = group(coin); side.rotation.y = face; add(side, new THREE.ExtrudeGeometry(bolt, { depth: 1.5, bevelEnabled: false }), RED, 0, 0, 3.5); }
  stage.traverse((o) => o.layers.set(o.userData.scan ? 3 : 1));

  let first = Math.floor(prints.length / 2);
  const nth = (n: number) => (first + n) % prints.length;
  /** app `k` as it stands `t` seconds in; returns the cards that are missing from the hand */
  const pose = (k: number, t: number): number[] => {
    apps.forEach((g, i) => { g.visible = i === k; });
    const up = backOut(ramp(t, 0, 0.45)), grow = Math.max(up, 0.001);
    if (k === 0) {
      const [, second, third] = CUES[0], out = backOut(ramp(t, 0.5, 1.15)), n = t < second ? 0 : t < third ? 1 : 2;
      const spin = (at: number) => ease(ramp(t, at - 0.36, at + 0.36)); // the next card is on it by the time it comes round
      apps[0].visible = t > 0.5;
      shown.print(nth(n));
      shown.scale.setScalar(Math.max(out, 0.001));
      shown.position.set(-2, mix(-30, 4, out), mix(-30, 62, out));
      shown.rotation.set(Math.sin(t * 1.1) * 0.05 + look.y * 0.26, (1 - out) * -5 + 0.1 + Math.sin(t * 1.5) * 0.14 + look.x * 0.42 + TAU * (spin(second) + spin(third)), 0);
      return [nth(n), ...(t > second - 0.5 && n < 1 ? [nth(1)] : t > third - 0.5 && n < 2 ? [nth(2)] : [])];
    } else if (k === 1) {
      const paid = ramp(t, 4.35, 4.95), shut = ease(ramp(t, 1.5, 1.95)) - ease(ramp(t, 4, 4.4)), turn = ease(ramp(t, 1.95, 2.2));
      safe.visible = t < 4.8;
      safe.scale.setScalar(Math.max(grow * (1 - ease(ramp(t, 4.4, 4.8))), 0.001) * 0.88);
      door.rotation.y = -2.15 * (1 - shut);
      lock.rotation.z = turn * Math.PI;
      lock.material.uniforms.uTone!.value = (t > 2.1 && t < 4 ? GREEN : CREAM).map(rgb);
      for (const [c, side] of [[yours, -1], [theirs, 1]] as const) {
        const fly = ease(ramp(t, 0.5, 1.2)), into = ramp(t, 1.15, 1.4), out = backOut(paid);
        c.print(nth(side < 0 ? 0 : 4));
        c.visible = t > 0.3 && (t < 1.95 || t > 4);
        c.position.set(side * mix(mix(140, 18, fly), 49, out), mix(mix(34, 0, fly) + Math.sin(fly * Math.PI) * 26, -6, out) - 11 * (1 - out), mix(mix(84, 45, into), 56, out));
        c.scale.setScalar(mix(mix(1.9, 0.92, into), 2.5, out));
        c.rotation.set(0, side * mix(mix(-2.2, 0, fly), -0.22 + Math.sin(t * 1.6) * 0.1, out), side * mix((1 - fly) * 0.4, -0.07, out));
      }
      return t < 6.9 ? [nth(0), nth(4)] : []; // the winner's hand gets both
    } else if (k === 2) {
      blocks.forEach(({ g, cube }, i) => {
        const at = CUES[2][i]!, fallen = ramp(t, at - 0.32, at) ** 2, hop = t > at ? Math.abs(Math.sin(ramp(t, at, at + 0.4) * Math.PI)) * 7 * (1 - ramp(t, at, at + 0.4)) : 0;
        g.visible = t > at - 0.32;
        g.position.y = mix(180, rest(i), fallen) + hop + Math.sin(ramp(t, 3.9 + i * 0.12, 4.4 + i * 0.12) * Math.PI) * 14;
        cube.rotation.y = -0.36 + ease(ramp(t, 3.9 + i * 0.12, 4.6 + i * 0.12)) * TAU;
      });
    } else {
      candles.forEach((g, i) => {
        const at = i * 0.52 + 0.2;
        g.visible = t > at;
        g.scale.y = Math.max(backOut(ramp(t, at, at + 0.42)) * (1 + Math.sin(t * 3 + i * 2) * 0.03), 0.02);
      });
      const got = backOut(ramp(t, 3.7, 4.3)), spent = ease(ramp(t, 3.5, 3.75));
      coin.visible = t < 3.75;
      coin.scale.setScalar(Math.max(grow * (1 - spent), 0.001));
      coin.position.y = 2 + Math.abs(Math.sin(t * 3.9)) * 12;
      coin.rotation.y = t * 4.2 + spent * 6;
      bought.visible = t > 3.7;
      bought.print(nth(5));
      bought.scale.setScalar(Math.max(got, 0.001));
      bought.position.set(62, -2, 56);
      bought.rotation.set(0, (1 - got) * 5 - 0.1 + Math.sin(t * 1.5) * 0.16, 0);
      return t < 6.5 ? [nth(5)] : []; // not in the hand until the fees have bought it
    }
    return [];
  };

  /* ---- drawing ---- */
  const camera = new THREE.PerspectiveCamera(30, 1, 100, 2000);
  camera.position.z = DIST;
  const compose = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: COMPOSE,
    uniforms: { tColor: { value: target.textures[0] }, tPart: { value: target.textures[1] }, uRes, uMelt: { value: 0 }, uBall: { value: ball } },
  }));
  compose.frustumCulled = false;
  compose.layers.enableAll();
  const front = pop.getContext('2d')!;

  let u = 1;
  const view = new THREE.Matrix4(), local = new THREE.Matrix4(), m = new THREE.Matrix4();
  const fit = () => {
    if (!root.clientWidth) return; // hidden for now: keep the last size, an empty canvas can't be drawn
    u = root.clientWidth / SIZE.w;
    const dpr = window.devicePixelRatio || 1, dots = Math.max(1, Math.round(GRAIN * u * dpr)), px = dots / dpr; // whole device pixels, so every drawn pixel is the same size
    const res = uRes.value = Math.max(1, Math.round(dots * Math.min(1, 2 / dpr))); // the scans don't need more than two dots per CSS pixel
    const w = Math.ceil(((SIZE.w + PAD * 2) * u) / px), h = Math.ceil(((SIZE.h + PAD * 2) * u) / px), cw = w * px, ch = h * px;
    renderer.setSize(w * res, h * res, false);
    target.setSize(w, h);
    const left = (root.clientWidth - cw) / 2, up = (root.clientHeight - ch) / 2;
    pop.width = w * res; pop.height = h * res;
    for (const c of [canvas, pop]) Object.assign(c.style, { width: `${cw}px`, height: `${ch}px`, left: `${left}px`, top: `${up}px` });
    camera.aspect = w / h;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(ch / u / 2 / DIST));
    camera.updateProjectionMatrix();
    view.set(cw / 2, 0, 0, cw / 2 + left, 0, -ch / 2, 0, ch / 2 + up, 0, 0, 1, 0, 0, 0, 0, 1);
  };
  /** lays a page element on one of the glasses; false when that one faces away */
  const lay = (el: HTMLElement, glass: THREE.Mesh, w: number, h: number, on: boolean) => {
    m.copy(glass.matrixWorld);
    const e0 = m.elements, facing = e0[8]! * -e0[12]! + e0[9]! * -e0[13]! + e0[10]! * (DIST - e0[14]!) > 0;
    el.style.visibility = on && facing ? 'visible' : 'hidden';
    if (!on || !facing) return false;
    local.set(1 / u, 0, 0, -w / 2, 0, -1 / u, 0, h / 2, 0, 0, 1, 0, 0, 0, 0, 1);
    const e = m.multiply(local).premultiply(camera.matrixWorldInverse).premultiply(camera.projectionMatrix).premultiply(view).elements;
    el.style.transform = `matrix3d(${[e[0], e[1], 0, e[3], e[4], e[5], 0, e[7], 0, 0, 1, 0, e[12], e[13], 0, e[15]].join()})`;
    return true;
  };
  /** draws one layer of the scene: 0 is the console and the hand, 1 what stands up out of the screen */
  const shoot = (layer: number) => {
    camera.layers.set(layer);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(compose, camera);
    camera.layers.set(layer + 2);
    renderer.autoClear = false;
    renderer.render(scene, camera); // the scans of its cards
    renderer.autoClear = true;
  };

  /* ---- moving ---- */
  let gone = false;
  let clock = still ? 60 : 0, thud = 0, seen = true, last = performance.now(), raf = 0;
  let act: { k: number; t: number; n: number; cue: (n: number) => void; done: () => void } | null = null;
  const dip = { pad: 0, buttons: 0 }, look = { x: 0, y: 0, tx: 0, ty: 0 };
  let hot = -1, dt = 0;

  /* ---- scrolling on (desktop): the hero stays put while the console folds shut and its lid grows over it.
     The stage below is in place by then, and its own ball takes over from the one on the lid ---- */
  const track = root.closest<HTMLElement>('.hx-track')!, hero = track.firstElementChild as HTMLElement, spotted = new THREE.Vector3();
  let fold = 0, melt = 0;
  const follow = () => {
    const at = hero.getBoundingClientRect().top - track.getBoundingClientRect().top, shuts = (track.nextElementSibling as HTMLElement).offsetTop - track.offsetTop;
    const was = fold;
    fold = at > 0 ? clamp(at / shuts) : 0;
    melt = at > shuts ? clamp((at - shuts) / (track.offsetHeight - hero.offsetHeight - shuts)) : 0;
    if (fold !== was) hero.style.setProperty('--fold', fold.toFixed(3));
    hero.classList.toggle('is-full', fold >= 1);
    hero.style.visibility = melt < 1 ? '' : 'hidden';
  };
  const grow = () => {
    if (!fold) { root.style.transform = ''; return; }
    const w = hero.clientWidth, h = hero.clientHeight, x = root.offsetLeft, y = root.offsetTop;
    const full = Math.max(w / (292 * u) * 1.06, h / (168 * u) * 1.06, Math.min(Math.min(innerWidth, innerHeight) * 0.74, 720) / (88 * u)); // the lid covers the hero, and its ball is as big as the stage's
    const k = full ** ease(ramp(fold, 0.3, 1)), to = ease(ramp(fold, 0.12, 0.85)), c = spotted.setFromMatrixPosition(back.matrixWorld).project(camera).applyMatrix4(view);
    root.style.transform = `translate(${mix(x + c.x, w / 2, to) - x - k * c.x}px, ${mix(y + c.y, h / 2, to) - y - k * c.y}px) scale(${k})`;
  };

  const draw = () => {
    const open = clamp((clock - 0.5) / 0.75), arrive = easeOut(clamp(clock / 0.95)), tuck = ramp(fold, 0, 0.1), shut = ease(ramp(fold, 0.1, 0.6));
    lid.rotation.x = mix(mix(2.36, -0.17, easeOut(open)), Math.PI, shut);
    base.rotation.x = mix(-0.52, 0, shut);
    body.rotation.set(mix(0.1, 0, shut), mix(-0.3, 0, shut), 0);
    body.position.y = -48 + mix(-440, 0, arrive) - thud * 5;
    compose.material.uniforms.uMelt!.value = melt;
    const on = open >= 1 && tuck < 1;
    pad.position.z = 1 - dip.pad * 3;
    buttons.forEach((b) => { b.position.z = 9 - dip.buttons * 4; });
    stage.visible = on && !!act;
    stage.scale.setScalar(Math.max(1 - tuck, 0.001));
    const held = on && act ? pose(act.k, act.t) : [], quick = still ? 1 : 1 - Math.exp(-dt * 11);
    hand.forEach((c, i) => {
      const rise = still ? 1 : backOut(ramp(clock, 1.2 + Math.abs(c.lean) * 0.6, 1.75 + Math.abs(c.lean) * 0.6));
      c.down += ((held.includes(i) ? 1 : 0) - c.down) * quick;
      c.lift += ((hot === i ? 1 : 0) - c.lift) * quick;
      const r = 340 - 150 * Math.max(c.down, 1 - rise, tuck) + 14 * c.lift;
      c.g.visible = on;
      c.g.position.set(Math.sin(c.lean) * r, Math.cos(c.lean) * r - 98, -46 + i * 3);
      c.g.rotation.z = -c.lean;
      c.g.print(i);
    });
    led.material.uniforms.uTone!.value = (thud > 0.05 ? LED_ON : LED).map(rgb);
    scene.updateMatrixWorld();
    root.classList.toggle('is-on', on);
    grow();
    lay(low, lowGlass, 240, 116, on);
    front.clearRect(0, 0, pop.width, pop.height);
    if (lay(top, topGlass, 240, 160, on)) { shoot(1); front.drawImage(canvas, 0, 0); }
    shoot(0);
  };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!seen || document.hidden) return;
    follow();
    if (melt >= 1) return;
    clock += dt;
    thud *= Math.exp(-dt * 9);
    dip.pad *= Math.exp(-dt * 7);
    dip.buttons *= Math.exp(-dt * 7);
    look.x += (look.tx - look.x) * (1 - Math.exp(-dt * 6));
    look.y += (look.ty - look.y) * (1 - Math.exp(-dt * 6));
    if (act && clock > 1.3 && !fold) {
      act.t += dt;
      const cues = CUES[act.k]!;
      while (act && act.n < cues.length && act.t >= cues[act.n]!) {
        thud = act.k === 3 ? 0.2 : 0.8;
        act.cue(++act.n);
        if (act.n === cues.length) act.done();
      }
    }
    draw();
  };

  const ray = new THREE.Raycaster(), spot = new THREE.Vector2();
  const under = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(spot.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    return ray.intersectObject(body)[0];
  };
  const inHand = (hit?: THREE.Intersection) => hand.findIndex((c) => c.g === hit?.object.parent);
  const onMove = (e: PointerEvent) => { // the card on the screen leans to the pointer; the hand answers it. The console stays still
    if (e.pointerType !== 'mouse' || !seen) return;
    const r = root.getBoundingClientRect();
    look.tx = Math.max(-1, Math.min(1, ((e.clientX - r.left - r.width / 2) / innerWidth) * 2));
    look.ty = Math.max(-1, Math.min(1, ((e.clientY - r.top - r.height / 2) / innerHeight) * 2));
    hot = root.contains(e.target as Node) ? inHand(under(e)) : -1;
    root.style.cursor = hot < 0 ? '' : 'pointer';
  };
  const onClick = (e: MouseEvent) => { // the cards, the pad and the four buttons of the model work
    if ((e.target as Element).closest('button')) return;
    const hit = under(e), picked = inHand(hit);
    if (picked >= 0) onCard(picked);
    else if (hit?.object === pad) { dip.pad = 1; onKey(pad.worldToLocal(hit.point).x < 0 ? -1 : 1); }
    else if (hit && buttons.includes(hit.object)) { dip.buttons = 1; onKey(1); }
  };
  const size = new ResizeObserver(() => requestAnimationFrame(() => { if (!gone) { fit(); draw(); } }));
  const sight = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; });

  fit();
  size.observe(root);
  root.addEventListener('click', onClick);
  if (still) draw();
  else {
    window.addEventListener('pointermove', onMove, { passive: true });
    sight.observe(root);
    raf = requestAnimationFrame(frame);
  }

  return {
    get first() { return first; },
    set first(i) { first = i; },
    show: (k, cue) => new Promise((done) => {
      act = { k, t: still ? HOLD[k]! : 0, n: 0, cue, done };
      if (still) { cue(CUES[k]!.filter((at) => at <= HOLD[k]!).length); draw(); } // and it stays there
    }),
    press(key) { dip[key] = 1; },
    dispose() {
      gone = true;
      cancelAnimationFrame(raf);
      size.disconnect();
      sight.disconnect();
      root.removeEventListener('click', onClick);
      window.removeEventListener('pointermove', onMove);
      scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      photo.forEach((t) => t.dispose());
      compose.geometry.dispose();
      compose.material.dispose();
      target.dispose();
      renderer.dispose();
    },
  };
}
