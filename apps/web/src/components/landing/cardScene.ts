import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ShowCard } from './cards';
import { BALL } from './fx';

/**
 * The landing's WebGL card: the Blender-built model (public/models/card.glb, built by
 * apps/web/scripts/blender/make-card.py) with our own shaders on its three parts.
 * - Front: the real card scan, a Bayer-dither dissolve into the next card (its
 *   moving edge printed as a 4-ink riso dither), a dot-matrix intro, holo foil in
 *   the art window, gloss + a softbox reflection that sweeps as it turns.
 * - Back: our own card back (indigo seigaiha waves, pixel ball, hanko), drawn on a canvas.
 * - Edge: paper with the dark core line real cards have.
 * Everything the page animates lives in `state`; GSAP tweens it, the loop reads it.
 */

export type CardState = {
  rotX: number;
  rotY: number;
  rotZ: number;
  /** 0 = whole card in view, 1 = close on the last card's art window */
  zoom: number;
  /** 0 = aim at the card centre, 1 = aim at the last card's art (focus point) */
  focus: number;
  /** 0..cards-1; the fraction is how far the dither dissolve into the next card has got */
  morph: number;
  /** 0..1 dot-matrix intro */
  reveal: number;
  /** idle float, 0..1 */
  lift: number;
};

export type CardScene = { pointer(x: number, y: number): void; dispose(): void };

// flat front face of card.glb (card 2.5 x 3.5, rim bevel 0.013) and its thickness
const FACE_W = 2.474;
const FACE_H = 3.474;
const THICK = 0.036;
const FOV = 24;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

// sRGB palette, kept in step with --sumi / --kami / --shu / --ai (washi.css)
const INK = new THREE.Color(0x131a33);
const PAPER = new THREE.Color(0xffffff);
const SHU = new THREE.Color(0xe5402b);
const AI = new THREE.Color(0x2553b9);

const VERT = /* glsl */ `
  uniform float uMirror;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vP;
  varying float vZ;
  void main() {
    vUv = vec2(0.5 + uMirror * position.x / ${FACE_W.toFixed(3)}, 0.5 - position.y / ${FACE_H.toFixed(3)});
    vZ = position.z;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vP = mv.xyz;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const SHADE = /* glsl */ `
  uniform vec3 uLight;
  vec3 shade(vec3 col, vec3 N, vec3 P, float gloss) {
    vec3 V = normalize(-P);
    vec3 L = normalize(uLight - P);
    vec3 H = normalize(L + V);
    float diff = max(dot(N, L), 0.0);
    float spec = pow(max(dot(N, H), 0.0), 110.0);
    vec3 R = reflect(-V, N);
    float strip = smoothstep(0.075, 0.0, abs(R.x * 0.85 + R.y * 0.5 - 0.05));
    return col * (0.82 + 0.22 * diff) + (spec * 0.45 + strip * 0.1) * gloss;
  }
`;

const FRONT = /* glsl */ `
  precision highp float;
  uniform sampler2D uA;
  uniform sampler2D uB;
  uniform float uMix;
  uniform float uReveal;
  uniform float uTime;
  uniform vec4 uArtA;
  uniform vec4 uArtB;
  uniform float uHoloA;
  uniform float uHoloB;
  uniform vec3 uInk;
  uniform vec3 uPaper;
  uniform vec3 uShu;
  uniform vec3 uAi;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vP;
  ${SHADE}

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
  float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
  float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  float rect(vec2 uv, vec4 r) {
    vec2 a = smoothstep(r.xy, r.xy + 0.006, uv);
    vec2 b = 1.0 - smoothstep(r.zw - 0.006, r.zw, uv);
    return a.x * a.y * b.x * b.y;
  }

  void main() {
    vec2 uv = vUv;
    vec2 cell = floor(uv * vec2(170.0, 238.0));   // ~4px print cells on a 720px scan
    float th = bayer8(cell);

    // dither dissolve A -> B: a ragged band sweeping down from the top
    float sweep = clamp(uv.y * 0.85 + abs(uv.x - 0.5) * 0.3 + (hash(floor(uv * 9.0)) - 0.5) * 0.12, 0.0, 1.0);
    float f = clamp(uMix * 1.9 - sweep * 0.9, 0.0, 1.0);
    bool useB = f > th;
    vec3 col = useB ? texture2D(uB, uv).rgb : texture2D(uA, uv).rgb;
    vec4 art = useB ? uArtB : uArtA;
    float holo = useB ? uHoloB : uHoloA;

    // the moving edge prints as a 4-ink riso dither (exactly 0 when not dissolving)
    float band = f * (1.0 - f) * 4.0;
    if (band * 1.15 > bayer8(cell + 17.0)) {
      float l = luma(col) + (th - 0.5) * 0.55;
      vec3 tint = col.r > col.b ? uShu : uAi;
      col = l < 0.3 ? uInk : (l < 0.62 ? tint : uPaper);
    }

    // dot-matrix intro: blank paper -> dots pop in -> halftone -> full colour
    if (uReveal < 0.999) {
      float n = 44.0;
      vec2 g = vec2(uv.x * n, uv.y * n * 1.4);
      vec2 id = floor(g);
      vec2 fr = fract(g) - 0.5;
      vec3 cc = texture2D(uA, (id + 0.5) / vec2(n, n * 1.4)).rgb;
      float h = hash(id + 3.1);
      float appear = smoothstep(h * 0.5, h * 0.5 + 0.18, uReveal);
      float grow = smoothstep(0.5, 0.95, uReveal);
      float r = mix(0.1 + (1.0 - luma(cc)) * 0.36, 0.75, grow) * appear;
      float dm = 1.0 - smoothstep(r - 0.06, r + 0.02, length(fr));
      vec3 dc = mix(uInk, cc, smoothstep(0.3, 0.75, uReveal));
      col = mix(mix(uPaper, dc, dm), col, smoothstep(0.88, 1.0, uReveal));
    }

    // holo foil inside the art window: angle-driven rainbow + glitter
    vec3 N = normalize(vN);
    float ndv = clamp(dot(N, normalize(-vP)), 0.0, 1.0);
    float inArt = rect(uv, art) * holo * uReveal;
    float ang = N.x * 2.6 - N.y * 1.7 + (uv.x + uv.y) * 1.1;
    vec3 rainbow = 0.5 + 0.5 * cos(6.28318 * (ang + vec3(0.0, 0.33, 0.67)));
    col = mix(col, col + rainbow * 0.45 - 0.08, inArt * (0.25 + 0.75 * pow(1.0 - ndv, 1.2)) * 0.55);
    vec2 gp = floor(uv * vec2(300.0, 420.0));
    float glit = step(0.988, hash(gp)) * (0.5 + 0.5 * sin(uTime * 3.0 + hash(gp + 7.0) * 40.0 + ang * 8.0));
    col += glit * inArt * 0.6;

    gl_FragColor = vec4(shade(col, N, vP, uReveal), 1.0);
  }
`;

const BACK = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vP;
  ${SHADE}
  void main() { gl_FragColor = vec4(shade(texture2D(uTex, vUv).rgb, normalize(vN), vP, 0.8), 1.0); }
`;

const EDGE = /* glsl */ `
  precision highp float;
  varying vec3 vN;
  varying vec3 vP;
  varying float vZ;
  ${SHADE}
  void main() {
    float t = vZ / ${THICK.toFixed(3)} + 0.5;
    float core = smoothstep(0.38, 0.45, t) * (1.0 - smoothstep(0.55, 0.62, t));
    vec3 col = mix(vec3(0.95, 0.93, 0.88), vec3(0.16, 0.16, 0.19), core * 0.9);
    gl_FragColor = vec4(shade(col, normalize(vN), vP, 1.0), 1.0);
  }
`;

/** Our own card back: indigo seigaiha waves, a paper sun with the pixel ball, the brand. */
function drawBack(canvas: HTMLCanvasElement) {
  const W = canvas.width;
  const H = canvas.height;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#1b3f8f';
  g.fillRect(0, 0, W, H);

  const r = 30;
  g.lineWidth = 2.2;
  for (let row = 0, y = -r; y < H + r; row++, y += r / 2) {
    for (let x = (row % 2 ? r : 0) - r; x < W + r; x += r * 2) {
      g.fillStyle = '#1b3f8f';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#2f5cc4';
      for (let k = 1; k <= 4; k++) {
        g.beginPath();
        g.arc(x, y, r * (1.06 - k * 0.22), 0, Math.PI * 2);
        g.stroke();
      }
    }
  }

  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.strokeRect(22, 22, W - 44, H - 44);
  g.lineWidth = 1.5;
  g.strokeRect(32, 32, W - 64, H - 64);

  const cx = W / 2;
  const cy = H * 0.43;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(cx, cy, 132, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = '#131a33';
  g.stroke();

  const px = 11;
  const colors: Record<string, string> = { '#': '#131a33', r: '#e5402b', w: '#ffffff' };
  BALL.forEach((rowStr, y) => {
    for (let x = 0; x < rowStr.length; x++) {
      const c = colors[rowStr[x]!];
      if (!c) continue;
      g.fillStyle = c;
      g.fillRect(cx - 8 * px + x * px, cy - 8 * px + y * px, px + 0.5, px + 0.5);
    }
  });

  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.font = '22px "DotGothic16", monospace';
  g.fillText('P O K É M O N', cx, H * 0.135);
  g.font = '54px "Dela Gothic One", "Arial Black", sans-serif';
  g.fillText('SHOWDOWN', cx, H * 0.74);
  g.font = '24px "DotGothic16", monospace';
  g.fillText('O N C H A I N', cx, H * 0.79);
  g.fillStyle = '#f7c53a';
  g.font = '17px "DotGothic16", monospace';
  g.fillText('REAL CARDS · REAL BATTLES', cx, H * 0.885);
}

function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  grad.addColorStop(0, 'rgba(19,26,51,0.9)');
  grad.addColorStop(0.55, 'rgba(19,26,51,0.35)');
  grad.addColorStop(1, 'rgba(19,26,51,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Throws if WebGL is unavailable; the caller shows a still image instead. */
export function mountCardScene(
  host: HTMLElement,
  state: CardState, // owned by the caller (its timelines animate it); read every frame
  cards: readonly ShowCard[],
  src: (c: ShowCard) => string,
  on: { face?(i: number): void; ready?(): void } = {},
): CardScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  const card = new THREE.Group();
  scene.add(card);


  // ---- textures ----
  const blank = new THREE.DataTexture(new Uint8Array([234, 232, 227, 255]), 1, 1);
  blank.needsUpdate = true;
  const tex: THREE.Texture[] = cards.map(() => blank);
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const loader = new THREE.TextureLoader();
  let modelIn = false;
  let firstIn = false;
  const maybeReady = () => { if (modelIn && firstIn) on.ready?.(); };
  const load = (i: number) =>
    new Promise<void>((done) => {
      loader.load(src(cards[i]!), (t) => {
        t.flipY = false; // UVs are y-down (image space)
        t.anisotropy = aniso;
        t.needsUpdate = true;
        tex[i] = t;
        done();
      }, undefined, () => done());
    });
  void load(0).then(() => {
    firstIn = true;
    maybeReady();
    return Promise.all(cards.slice(1).map((_, k) => load(k + 1)));
  });

  const backCanvas = document.createElement('canvas');
  backCanvas.width = 512;
  backCanvas.height = Math.round((512 * FACE_H) / FACE_W);
  drawBack(backCanvas);
  const backTex = new THREE.CanvasTexture(backCanvas);
  backTex.flipY = false;
  backTex.anisotropy = aniso;
  // redraw once the display fonts the back uses have arrived
  void Promise.all([
    document.fonts.load('54px "Dela Gothic One"', 'SHOWDOWN'),
    document.fonts.load('24px "DotGothic16"', 'ONCHAIN POKÉMON'),
  ]).then(() => { drawBack(backCanvas); backTex.needsUpdate = true; }).catch(() => {});

  // ---- materials ----
  const light = { value: new THREE.Vector3(-3, 4, 2) };
  const frontU = {
    uMirror: { value: 1 },
    uA: { value: tex[0] as THREE.Texture },
    uB: { value: tex[0] as THREE.Texture },
    uMix: { value: 0 },
    uReveal: { value: 0 },
    uTime: { value: 0 },
    uArtA: { value: new THREE.Vector4() },
    uArtB: { value: new THREE.Vector4() },
    uHoloA: { value: 0 },
    uHoloB: { value: 0 },
    uInk: { value: INK },
    uPaper: { value: PAPER },
    uShu: { value: SHU },
    uAi: { value: AI },
    uLight: light,
  };
  const front = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRONT, uniforms: frontU });
  const back = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: BACK,
    uniforms: { uMirror: { value: -1 }, uTex: { value: backTex }, uLight: light },
  });
  const edge = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: EDGE, uniforms: { uMirror: { value: 1 }, uLight: light } });

  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.34 });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
  scene.add(shadow);

  let model: THREE.Object3D | null = null;
  new GLTFLoader().load('/models/card.glb', (gltf) => {
    model = gltf.scene;
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const name = (m.material as THREE.Material).name;
      (m.material as THREE.Material).dispose();
      m.material = name === 'Front' ? front : name === 'Back' ? back : edge;
    });
    card.add(model);
    modelIn = true;
    maybeReady();
  });

  // ---- size ----
  let w = 1;
  let h = 1;
  const size = () => {
    w = Math.max(1, host.clientWidth);
    h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  size();
  const ro = new ResizeObserver(size);
  ro.observe(host);

  let visible = true;
  const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; });
  io.observe(host);

  // ---- loop ----
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  const last = cards[cards.length - 1]!;
  const art = last.art;
  const focus = last.focus ?? [(art[0] + art[2]) / 2, (art[1] + art[3]) / 2];
  const focusLocal = new THREE.Vector3((focus[0] - 0.5) * FACE_W, (0.5 - focus[1]) * FACE_H, THICK / 2);
  const target = new THREE.Vector3();
  let shown = -1;
  let raf = 0;
  const t0 = performance.now();

  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (!visible) return;
    const t = (performance.now() - t0) / 1000;
    ptr.x += (ptr.tx - ptr.x) * 0.06;
    ptr.y += (ptr.ty - ptr.y) * 0.06;

    const s = state;
    card.rotation.set(
      s.rotX - ptr.y * 0.1 + Math.sin(t * 0.8) * 0.015 * s.lift,
      s.rotY + ptr.x * 0.16,
      s.rotZ + Math.sin(t * 0.6) * 0.012 * s.lift,
      'YXZ',
    );
    card.position.y = Math.sin(t * 1.25) * 0.04 * s.lift;
    card.updateMatrixWorld();

    // faces: which two cards are on screen and how far the dissolve has got
    const n = cards.length;
    const m = Math.min(n - 1, Math.max(0, s.morph));
    const i = Math.min(Math.floor(m), Math.max(0, n - 2));
    const k = Math.min(n - 1, i + 1);
    const mix = n > 1 ? smooth(0.3, 0.92, m - i) : 0;
    const a = cards[i]!;
    const b = cards[k]!;
    frontU.uA.value = tex[i]!;
    frontU.uB.value = tex[k]!;
    frontU.uMix.value = mix;
    frontU.uArtA.value.set(...a.art);
    frontU.uArtB.value.set(...b.art);
    frontU.uHoloA.value = a.holo;
    frontU.uHoloB.value = b.holo;
    frontU.uReveal.value = s.reveal;
    frontU.uTime.value = t;
    const now = mix > 0.5 ? k : i;
    if (now !== shown) { shown = now; on.face?.(now); }

    // camera: whole card -> close on the last card's art (log-space zoom reads as constant speed)
    const aspect = w / h;
    const fit = (bw: number, bh: number) => Math.max(bh / (2 * TAN), bw / (2 * TAN * aspect));
    const d0 = fit(2.5 / 0.6, 3.5 / 0.7);
    const d1 = fit(((art[2] - art[0]) * FACE_W) / 0.8, ((art[3] - art[1]) * FACE_H) / 0.62);
    const d = d0 * Math.pow(d1 / d0, Math.min(1, Math.max(0, s.zoom)));
    const fz = smooth(0, 1, s.focus);
    target.copy(focusLocal).applyMatrix4(card.matrixWorld).multiplyScalar(fz);
    target.y -= fz * 0.16 * d * TAN; // art sits above centre, leaving room for the brand under it
    camera.position.set(target.x, target.y, target.z + d);
    camera.lookAt(target);
    camera.updateMatrixWorld();

    // light rides with the camera: up-left, a third of the way to the card
    light.value.set(-0.3 * d, 0.42 * d, -0.62 * d);

    // soft contact shadow behind, narrowing as the card turns edge-on
    const facing = Math.abs(Math.cos(card.rotation.y));
    shadow.position.set(0.22, -0.3 + card.position.y * 0.5, -0.9);
    shadow.scale.set(2.5 * (0.25 + 0.75 * facing) * 1.5 + 0.4, 3.5 * 1.32, 1);
    shadowMat.opacity = 0.34 * s.reveal * (1 - fz * 0.6);

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  return {
    pointer(x, y) { ptr.tx = x; ptr.ty = y; },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      model?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
      [front, back, edge, shadowMat].forEach((m) => m.dispose());
      shadow.geometry.dispose();
      shadowMat.map?.dispose();
      new Set(tex).forEach((t) => t.dispose());
      backTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
