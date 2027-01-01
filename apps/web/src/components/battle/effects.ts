/**
 * The light, rock, water and leaves of an attack. Everything happens at a place in the room (x to the right,
 * y up, z towards you) and is drawn on a flat canvas through the stage's camera, so it moves with the picture.
 * There are two canvases: what lies on the floor goes behind the Pokémon, everything else in front of them.
 */
export type V = readonly [x: number, y: number, z: number];
export const add = (a: V, b: V, s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const mix = (a: V, b: V, t: number): V => add(a, add(b, a, -1), t);
export const long = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V): V => { const l = long(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** each type's light, from its core outwards */
export type Ramp = readonly [string, string, string, string];
export const LIGHT: Record<string, Ramp> = {
  Fire: ['#fff3b0', '#ffc02e', '#ff7a1a', '#e03c14'], Water: ['#e8f8ff', '#8fd4ff', '#3f94f0', '#2460c4'], Grass: ['#eaffb0', '#a6e85a', '#4fb83c', '#227034'],
  Electric: ['#ffffff', '#fff27a', '#ffd21e', '#e8a000'], Ice: ['#ffffff', '#d0f4ff', '#86dcf4', '#4ab0e0'], Rock: ['#e2d8c4', '#b3a489', '#83745c', '#584c3a'],
  Ground: ['#f0dcb4', '#c89f66', '#946c40', '#644628'], Psychic: ['#ffe0f4', '#ff9ad0', '#f05ca4', '#b83c8c'], Ghost: ['#e4d6ff', '#a884f0', '#7a5cd0', '#4a3490'],
  Dark: ['#e2d0ec', '#9a7cb4', '#6a4a86', '#3c2850'], Fairy: ['#ffffff', '#ffd0ec', '#ff96d0', '#e862b0'], Dragon: ['#e4dcff', '#a294ff', '#6458e8', '#3c30a8'],
  Poison: ['#f4d0ff', '#c878e8', '#9440b8', '#5c2478'], Flying: ['#ffffff', '#dceaff', '#a8c4f0', '#7898d0'], Bug: ['#f0ffb0', '#c4e050', '#90b028', '#5c7814'],
  Steel: ['#ffffff', '#dce4ec', '#a4b4c4', '#6c7c90'], Fighting: ['#ffffff', '#ffd890', '#f08848', '#b84828'], Normal: ['#ffffff', '#fff4c8', '#f4d870', '#c89c3c'],
};
export const HEAL: Ramp = ['#ffffff', '#ccffdc', '#7fe8a0', '#3cb46a'];

/** soft round light in one colour, and soft dust: each drawn once, then stamped many times */
const stamps = new Map<string, HTMLCanvasElement>();
function stamp(color: string, dust = false): HTMLCanvasElement {
  const key = color + dust, had = stamps.get(key);
  if (had) return had;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (dust) { r.addColorStop(0, `${color}aa`); r.addColorStop(0.5, `${color}55`); r.addColorStop(1, `${color}00`); } else { r.addColorStop(0, '#fff'); r.addColorStop(0.2, color); r.addColorStop(0.45, `${color}66`); r.addColorStop(1, `${color}00`); }
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  stamps.set(key, c);
  return c;
}

/** light: a soft point. streak: drawn out along its way. dust: soft and dark. chip: a piece of stone or ice. leaf: a leaf or petal. */
export type Kind = 'light' | 'streak' | 'dust' | 'chip' | 'leaf';
interface Dot { p: V; v: V; age: number; life: number; size: number; to: number; ramp: Ramp; kind: Kind; fall: number; drag: number; turn: number; spin: number; rest: boolean }
export interface Lamp { at: V; color: string; power: number }
/** where a place in the room is on the canvas, and how many pixels a unit is there */
export type Eye = (p: V) => readonly [x: number, y: number, k: number];

export class Effects {
  private dots: Dot[] = [];
  private shapes: { age: number; life: number; low: boolean; draw: (t: number, age: number) => void; /** its first frame is its beginning */ fresh: boolean }[] = [];
  lamps: Lamp[] = [];
  private dt = 16;
  private g: CanvasRenderingContext2D;
  constructor(private front: CanvasRenderingContext2D, private floor: CanvasRenderingContext2D, private eye: Eye) { this.g = front; }

  put(kind: Kind, p: V, v: V, life: number, size: number, ramp: Ramp, o: Partial<Pick<Dot, 'to' | 'fall' | 'drag' | 'rest'>> = {}) {
    if (this.dots.length < 700) this.dots.push({ p: add(p, v, rnd(0, this.dt / 1000)), v, // set off at any moment since the last frame, so a stream is not a string of beads
      age: 0, life, size, to: 0, ramp, kind, fall: 0, drag: 0, turn: rnd(0, 6.3), spin: rnd(-7, 7), rest: false, ...o });
  }
  /** how many of something that comes `rate` times a second are due in this frame */
  often(rate: number) { const n = (rate * this.dt) / 1000; return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); }
  /** something drawn afresh on every frame of its life (in ms); `low`: on the floor, behind the Pokémon */
  shape(life: number, draw: (t: number, age: number) => void, low = false) { this.shapes.push({ age: 0, life, low, draw, fresh: true }); }
  lamp(at: V, color: string, power: number) { this.lamps.push({ at, color, power }); }

  frame(dt: number, W: number, H: number) {
    const s = dt / 1000;
    this.dt = dt;
    for (const g of [this.floor, this.front]) { g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); }
    const g = this.g = this.front;
    this.lamps = [];
    this.dots = this.dots.filter((d) => {
      if ((d.age += dt) >= d.life) return false;
      const slow = Math.exp(-d.drag * s);
      d.v = [d.v[0] * slow, d.v[1] * slow - d.fall * s, d.v[2] * slow]; d.p = add(d.p, d.v, s); d.turn += d.spin * s;
      if (d.rest && d.p[1] < 0.05) { d.p = [d.p[0], 0.05, d.p[2]]; d.v = [d.v[0] * 0.5, Math.abs(d.v[1]) * 0.32, d.v[2] * 0.5]; d.spin *= 0.4; }
      return true;
    });
    for (const d of this.dots) if (d.kind === 'dust') this.dot(d);
    for (const d of this.dots) if (d.kind === 'chip' || d.kind === 'leaf') this.dot(d);
    this.shapes = this.shapes.filter((q) => { if (q.fresh) q.fresh = false; else q.age += dt; return q.age < q.life; });
    for (const c of [this.floor, g]) { c.globalCompositeOperation = 'lighter'; c.lineCap = c.lineJoin = 'round'; }
    for (const d of this.dots) if (d.kind === 'light' || d.kind === 'streak') this.dot(d);
    for (const q of this.shapes) { this.g = q.low ? this.floor : g; this.g.save(); q.draw(q.age / q.life, q.age); this.g.restore(); }
    this.g = g;
  }
  private dot(d: Dot) {
    const g = this.g, t = d.age / d.life, [x, y, k] = this.eye(d.p), size = Math.max(0.5, (d.size + (d.to - d.size) * t) * k);
    const shade = d.ramp[Math.min(3, (t * 4) | 0)]!;
    g.globalAlpha = Math.min(1, (1 - t) * (d.kind === 'chip' ? 6 : 1.7)) * (d.kind === 'dust' ? 0.42 : 1);
    if (d.kind === 'light') { g.drawImage(stamp(shade), x - size / 2, y - size / 2, size, size); return; }
    if (d.kind === 'dust') { g.drawImage(stamp(d.ramp[2], true), x - size / 2, y - size / 2, size, size); return; }
    g.save(); g.translate(x, y);
    if (d.kind === 'streak') {
      const [u, v] = this.eye(add(d.p, d.v, -Math.min(0.045, d.age / 1000))), l = Math.hypot(u - x, v - y);
      g.rotate(Math.atan2(v - y, u - x)); g.drawImage(stamp(shade), -size / 2, -size / 2, l + size, size);
    } else if (d.kind === 'leaf') {
      g.rotate(d.turn); g.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(d.turn * 1.3))); // it tumbles, so it is seen from the side now and then
      g.fillStyle = d.ramp[Math.sin(d.turn * 1.3) > 0 ? 1 : 2]; g.beginPath(); g.moveTo(-size / 2, 0); g.quadraticCurveTo(0, -size * 0.42, size / 2, 0); g.quadraticCurveTo(0, size * 0.42, -size / 2, 0); g.fill();
    } else {
      g.rotate(d.turn); const r = size / 2;
      g.fillStyle = d.ramp[2]; g.beginPath(); g.moveTo(-r, r * 0.2); g.lineTo(-r * 0.45, -r * 0.8); g.lineTo(r * 0.5, -r * 0.9); g.lineTo(r, r * 0.05); g.lineTo(r * 0.3, r * 0.9); g.lineTo(-r * 0.6, r * 0.8); g.fill();
      g.fillStyle = d.ramp[1]; g.beginPath(); g.moveTo(-r * 0.45, -r * 0.8); g.lineTo(r * 0.5, -r * 0.9); g.lineTo(r * 0.12, -r * 0.05); g.lineTo(-r, r * 0.2); g.fill();
    }
    g.restore();
  }

  /** a line through places in the room, as light: a white core and a glow that fades out around it */
  line(pts: V[], width: number, ramp: Ramp, alpha = 1, core = true) {
    const g = this.g, q = pts.map(this.eye), k = q.reduce((a, b) => a + b[2], 0) / q.length;
    const draw = (w: number, color: string, a: number) => { g.globalAlpha = a * alpha; g.strokeStyle = color; g.lineWidth = Math.max(0.6, w * width * k); g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    const n = width * k > 9 ? 18 : 4; // a wide one needs more steps, or you see them
    for (let i = 0; i < n; i++) draw(4.4 - (3.1 * i) / n, ramp[i < n * 0.6 ? 2 : 1], (0.3 / n) * (1 + (2 * i) / n));
    draw(1.2, ramp[1], 0.4); if (core) draw(0.6, ramp[0], 0.95);
  }
  /** soft light around a place; `tall` times as high as it is wide, it is a shaft of light */
  glow(at: V, size: number, color: string, alpha = 1, tall = 1) { const [x, y, k] = this.eye(at), s = size * k; this.g.globalAlpha = Math.max(0, Math.min(1, alpha)); this.g.drawImage(stamp(color), x - s / 2, y - (s * tall) / 2, s, s * tall); }
  /** points of a circle around `at`, lying in the plane that `facing` looks out of */
  circle(at: V, r: number, facing: V, from = 0, to = 1, n = 36): V[] {
    const f = unit(facing), side = unit(cross(Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], f)), up = cross(f, side);
    return Array.from({ length: n + 1 }, (_, i) => { const a = (from + ((to - from) * i) / n) * Math.PI * 2; return add(add(at, side, Math.cos(a) * r), up, Math.sin(a) * r); });
  }
  /** a colour for `fill` that is gone `r` away from a place */
  fade(at: V, r: number, color: string) { const [x, y, k] = this.eye(at), c = this.g.createRadialGradient(x, y, 0, x, y, Math.max(1, r * k)); for (const [q, a] of [[0, 'ff'], [0.35, 'b8'], [0.65, '48'], [1, '00']] as const) c.addColorStop(q, color + a); return c; }
  fill(pts: V[], color: string | CanvasGradient, alpha: number) { const g = this.g; g.globalAlpha = alpha; g.fillStyle = color; g.beginPath(); pts.forEach((p, i) => { const [x, y] = this.eye(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.fill(); }
  /** solid things are not made of light: they cover what is behind them */
  solid(draw: () => void) { this.g.globalCompositeOperation = 'source-over'; draw(); this.g.globalCompositeOperation = 'lighter'; }
  /** One piece of a flat picture standing in the room. `box` is the piece in the picture (x, y, wide, high); `a`, `b` and `d` are where its top left, top right and bottom left corners are. It reaches `more` pixels under its neighbours, so no gap shows between them. `cut`: only what is inside this shape, from its top left corner, 0 to 1. */
  piece(pic: HTMLCanvasElement, [x, y, w, h]: readonly [number, number, number, number], a: V, b: V, d: V, alpha: number, more: number, cut?: readonly (readonly [number, number])[]) {
    const g = this.g, [ax, ay] = this.eye(a), [bx, by] = this.eye(b), [dx, dy] = this.eye(d), wide = Math.hypot(bx - ax, by - ay), high = Math.hypot(dx - ax, dy - ay);
    if (alpha <= 0 || wide < 0.3 || high < 0.3) return;
    g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = Math.min(1, alpha); g.imageSmoothingQuality = 'high';
    g.transform((bx - ax) / w, (by - ay) / w, (dx - ax) / h, (dy - ay) / h, ax, ay);
    if (cut) { g.beginPath(); for (const [u, v] of cut) g.lineTo(u * w, v * h); g.clip(); }
    g.drawImage(pic, x, y, w, h, 0, 0, w + (more * w) / wide, h + (more * h) / high);
    g.restore();
  }
  whole(color: string, alpha: number, W: number, H: number) { this.g.globalAlpha = alpha; this.g.fillStyle = color; this.g.fillRect(0, 0, W, H); }

  /* ---------- pieces that several attacks share ---------- */
  /** where a blow lands */
  burst(at: V, ramp: Ramp, power = 1) {
    this.put('light', at, [0, 0, 0], 150, 0.8 * power, [ramp[0], ramp[0], ramp[1], ramp[2]], { to: 1.35 * power });
    for (let i = 0; i < 20 * power; i++) { const a = rnd(0, 6.3), u = rnd(-0.6, 1), v = rnd(1.6, 3.6) * power; this.put('streak', at, [Math.cos(a) * v, u * v, Math.sin(a) * v * 0.5], rnd(170, 330), rnd(0.04, 0.09), ramp, { drag: 4 }); }
    for (let i = 0; i < 9 * power; i++) this.put('light', at, [rnd(-1, 1), rnd(0.4, 1.9), rnd(-0.6, 0.6)], rnd(380, 700), rnd(0.05, 0.12), ramp, { fall: 3.4, drag: 0.8, rest: true });
    this.shape(190, (t) => { this.line(this.circle(at, 0.12 + 0.44 * power * (1 - (1 - t) ** 3), [0, 0, 1]), 0.05 * (1 - t) + 0.003, ramp, (1 - t) ** 1.5, false); this.lamp(at, ramp[1], 1.5 * power * (1 - t)); });
  }
  /** dust thrown up from the ground around a place */
  dust(at: V, ramp: Ramp, n = 12, wide = 0.45) { for (let i = 0; i < n * 1.6; i++) { const a = rnd(0, 6.3); this.put('dust', [at[0] + Math.cos(a) * wide * 0.6, 0.1, at[2] + Math.sin(a) * wide * 0.6], [Math.cos(a) * wide * 1.6, rnd(0.15, 0.7), Math.sin(a) * wide * 1.2], rnd(400, 760), rnd(0.1, 0.2), ramp, { to: rnd(0.28, 0.5), drag: 2.4 }); } }
  /** a ring of light running out over the ground */
  ground(at: V, ramp: Ramp, from: number, to: number, life: number, width = 0.03) { this.shape(life, (t) => { const r = from + (to - from) * (1 - (1 - t) ** 2); this.line(this.circle([at[0], 0.06, at[2]], r, [0, 1, 0]), width, ramp, (1 - t) * 0.9, false); this.lamp([at[0], 0.25, at[2]], ramp[1], 0.8 * (1 - t)); }, true); }
  /** light drawn together into one point, before it is let go */
  gather(at: () => V, ramp: Ramp, life: number, size = 0.34) {
    this.shape(life, (t) => {
      this.glow(at(), size * (0.25 + 0.75 * t) * rnd(0.92, 1.08), ramp[1], 0.95); this.glow(at(), size * 0.5 * t, '#ffffff', 0.9); this.lamp(at(), ramp[1], 1.1 * t);
      for (let i = this.often(45); i > 0; i--) { const a = rnd(0, 6.3), r = rnd(0.3, 0.6), p = add(at(), [Math.cos(a) * r, Math.sin(a) * r, 0]); this.put('streak', p, add([0, 0, 0], add(at(), p, -1), 4.4), 200, 0.045, ramp); }
    });
  }
  /** where a sprite was a moment ago: its outline in one colour, standing at `at`, `wide` by `high` pixels */
  ghost(img: HTMLImageElement, at: V, wide: number, high: number, color: string, life: number) {
    const key = img.src + color, had = stamps.get(key), c = had ?? document.createElement('canvas');
    if (!had) { // (a sprite from another site may be drawn on a canvas; the canvas then can't be read, and nothing here reads it)
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const q = c.getContext('2d')!; q.drawImage(img, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, c.width, c.height); stamps.set(key, c);
    }
    this.shape(life, (t) => { const [x, y] = this.eye(at); this.g.imageSmoothingEnabled = false; this.g.globalAlpha = 0.34 * (1 - t); this.g.drawImage(c, x - wide / 2, y - high, wide, high); });
  }
  /** a crescent of light, `t` 0 to 1 how much of it has been drawn */
  crescent(at: V, len: number, wide: number, tilt: number, ramp: Ramp, t: number, alpha: number) {
    const [x, y, k] = this.eye(at), g = this.g, L = len * k, w = wide * k; g.save(); g.translate(x, y); g.rotate(tilt);
    for (const [q, color, a] of [[2.1, ramp[2], 0.3], [1.2, ramp[1], 0.6], [0.55, '#ffffff', 1]] as const) {
      g.globalAlpha = a * alpha; g.fillStyle = color; g.beginPath();
      for (let i = 0; i <= 16; i++) { const u = (i / 16) * t, X = (u - 0.5) * L, Y = -Math.sin(u * Math.PI) * L * 0.16 - Math.sin(u * Math.PI) * w * q; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }
      for (let i = 16; i >= 0; i--) { const u = (i / 16) * t; g.lineTo((u - 0.5) * L, -Math.sin(u * Math.PI) * L * 0.16 + Math.sin(u * Math.PI) * w * q * 0.4); }
      g.fill();
    }
    g.restore();
  }
}
