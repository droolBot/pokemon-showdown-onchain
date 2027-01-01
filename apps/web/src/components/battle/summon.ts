import { CARD_BACK, scan } from '@/lib/cardLook';
import { playSfx } from '@/lib/sfx';
import { add, LIGHT, mix, rnd, unit, type Ramp, type V } from './effects';
import type { Actor, Stage } from './stage';

/**
 * How a Pokémon comes out of its card and goes back into it. The card is thrown onto the platform, one of six ways.
 * The first time a Pokémon comes out, the camera goes into its picture. Then its type takes the card: fire burns it
 * away, water swallows it, a bolt strikes it, and the Pokémon is there.
 */

/** the card a Pokémon comes out of, if we have its picture, and its types */
export interface Who { card?: string; types: string[] }

const H = 1, W = (H * 63) / 88, FLOOR = 0.05, ART = 0.17; // a card in room units, where it stands, and how far above its middle its picture is
const { sin, cos, PI } = Math, out = (t: number) => 1 - (1 - t) ** 3, soft = (t: number) => t * t * (3 - 2 * t), hump = (t: number) => sin(PI * Math.min(1, Math.max(0, t))), part = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
/** always the same number from 0 to 1 for the same piece of a card */
const grain = (i: number) => { const x = sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** the cards whose picture is here, and the ones we have asked for */
const faces = new Map<string, HTMLCanvasElement>(), asked = new Map<string, Promise<void>>();
function blank(w = 480) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = w; c.height = Math.round((w * 88) / 63); g.beginPath(); g.roundRect(0, 0, c.width, c.height, w * 0.046); g.clip(); g.fillStyle = '#1b3a80'; g.fillRect(0, 0, c.width, c.height);
  return { c, g };
}
/** Get a card's scan ready to be drawn, with its corners cut; without one, the back they all share. Done when it is here or won't come. */
export function fetchCard(url = CARD_BACK): Promise<void> {
  if (asked.has(url)) return asked.get(url)!;
  const img = new Image(), w = window.innerWidth > 900 ? 720 : 480; img.src = scan(url, w);
  const here = img.decode().then(() => { const { c, g } = blank(w); g.drawImage(img, 0, 0, c.width, c.height); if (asked.has(url)) faces.set(url, c); }, () => { /* its back does */ });
  asked.set(url, here); return here;
}
/** a battle's cards go with it */
export function forget() { faces.clear(); asked.clear(); }
const face = (url = CARD_BACK) => faces.get(url) ?? faces.get(CARD_BACK) ?? (faces.set('', faces.get('') ?? blank().c), faces.get('')!);

/** turned about z, then x, then y */
const turned = ([x, y, z]: V, [a, b, c]: V): V => { const u = x * cos(c) - y * sin(c), v = x * sin(c) + y * cos(c), p = v * cos(a) - z * sin(a), q = v * sin(a) + z * cos(a); return [u * cos(b) + q * sin(b), p, q * cos(b) - u * sin(b)]; };

/** what one piece of the card does: where it has gone, how it has turned, its size, how much of it is left, a colour laid over it, and its shape */
interface Piece { at?: V; turn?: V; size?: number; alpha?: number; tint?: readonly [string, number]; cut?: Shape }
/** points from the top left corner of a piece, 0 to 1 */
type Shape = readonly (readonly [number, number])[];
interface Look { /** columns and rows */ n?: readonly [number, number]; /** broken: no piece has a straight edge */ broken?: boolean; of?: (u: number, v: number, i: number) => Piece | null; /** how much of it is under the floor */ under?: number; alpha?: number; tint?: readonly [string, number]; size?: number; /** of a card in one piece, only this */ cut?: Shape; /** draw on the card itself, `w` by `h`; `f` is its picture */ paint?: (g: CanvasRenderingContext2D, w: number, h: number, f: HTMLCanvasElement) => void }
let sheetOf: CanvasRenderingContext2D | undefined;
/** Its card, the middle at `c` and turned by `r`. Every piece is laid out flat first, its front or its back with its colour over it, and then put where it is in the room. */
function sheet(s: Stage, m: Actor, c: V, r: V, { n, broken, of, under = 0, alpha = 1, tint, size = 1, cut, paint }: Look = {}) {
  const f = face(m.who?.card), back = face(), high = 1 - under, g = (sheetOf ??= document.createElement('canvas').getContext('2d')!), flat = g.canvas, laid: (() => void)[] = [];
  const [cols, rows] = n ?? (s.near(c) ? [10, 14] : [8, 8]); // (close to the camera, a card needs more pieces to look flat)
  flat.width = f.width; flat.height = f.height; // (this also empties it)
  const off = (i: number, all: number, k: number) => (broken && i % all ? (grain(k) - 0.5) * 0.95 : 0), corner = (i: number, j: number) => [(i + off(i, cols, i * 31 + j * 7)) / cols, ((j + off(j, rows, i * 17 + j * 53)) / rows) * high] as const;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const four = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)], xs = four.map((q) => q[0]), ys = four.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const p = of ? of((x0 + x1) / 2 - 0.5, 0.5 - (y0 + y1) / 2, j * cols + i) : {};
    if (!p) continue;
    const q = p.turn ? add(r, p.turn) : r, k = size * (p.size ?? 1), mid = add(add(c, turned([((x0 + x1) / 2 - 0.5) * W * size, (0.5 - (y0 + y1) / 2) * H * size, 0], r)), p.at ?? [0, 0, 0]);
    const dx = turned([(k * W * (x1 - x0)) / 2, 0, 0], q), dy = turned([0, (k * H * (y1 - y0)) / 2, 0], q), look = add(mid, s.cam.p, -1), ahead = turned([0, 0, 1], q), away = ahead[0] * look[0] + ahead[1] * look[1] + ahead[2] * look[2] > 0;
    const x = Math.round(x0 * f.width), w = Math.max(1, Math.round(x1 * f.width) - x), y = Math.round(y0 * f.height), h = Math.max(1, Math.round(y1 * f.height) - y), over = p.tint ?? tint;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    if (away && !broken) { const by = back.width / f.width; g.drawImage(back, (f.width - x - w) * by, y * by, w * by, h * by, x, y, w, h); } else g.drawImage(f, x, y, w, h, x, y, w, h);
    if (over && over[1] > 0.01) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = Math.min(1, over[1]); g.fillStyle = over[0]; g.fillRect(x, y, w, h); }
    laid.push(() => s.fx.piece(flat, [x, y, w, h], add(add(mid, dx, away ? 1 : -1), dy), add(add(mid, dx, away ? -1 : 1), dy), add(add(mid, dx, away ? 1 : -1), dy, -1), alpha * (p.alpha ?? 1), p.at || p.turn ? 0 : 1, p.cut ?? cut ?? (broken ? four.map(([a, b]) => [(a - x0) / (x1 - x0), (b - y0) / (y1 - y0)] as const) : undefined)));
  }
  if (paint) { g.globalAlpha = 1; g.save(); paint(g, f.width, f.height, f); g.restore(); }
  for (const put of laid) put();
}

/* ---------- what is drawn on a card ---------- */
type Paint = CanvasRenderingContext2D;
/** an uneven line across it, `y` of the way down */
const across = (g: Paint, w: number, h: number, y: number, rough: number, seed: number) => { g.beginPath(); for (let i = -1; i <= 31; i++) g.lineTo((i / 30) * w, (y + rough * (0.5 * sin(i * 1.3 + seed) + sin(i * 0.47 + seed * 2.3) + 0.4 * sin(i * 2.9 + seed * 1.7))) * h); };
/** burning from below: what is left is charred along the edge, and the edge glows */
const burn = (t: number, ramp: Ramp) => (g: Paint, w: number, h: number) => {
  const line = () => across(g, w, h, 1.1 - 1.3 * t, 0.045, 3 + t * 2);
  g.globalCompositeOperation = 'source-atop'; g.lineJoin = 'round';
  for (const [wide, color, a] of [...Array.from({ length: 14 }, (_, i) => [0.38 - i * 0.022, '#200600', 0.13] as const), [0.05, ramp[3], 0.55], [0.036, ramp[2], 0.9], [0.022, ramp[1], 1], [0.01, ramp[0], 1]] as const) { line(); g.globalAlpha = a; g.strokeStyle = color; g.lineWidth = wide * h; g.stroke(); }
  g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; line(); g.lineTo(w * 1.1, h * 1.2); g.lineTo(-w * 0.1, h * 1.2); g.fill();
};
/** needles of ice, growing in from the edges */
const frost = (t: number) => (g: Paint, w: number, h: number) => {
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.62 * t ** 1.5; g.fillStyle = '#bfeaff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const q = grain(i) * 4, k = q % 1, [x, y, a] = q < 1 ? [k * w, 0, PI / 2] : q < 2 ? [w, k * h, PI] : q < 3 ? [k * w, h, -PI / 2] : [0, k * h, 0], on = part(t, grain(i + 50) * 0.35, 0.95), long = on * w * (0.2 + 0.5 * grain(i + 90)), to = a + (grain(i + 20) - 0.5) * 1.5, wide = long * 0.075;
    g.globalAlpha = 0.34 + 0.4 * grain(i + 7); g.fillStyle = i % 3 ? '#e9faff' : '#8fdcf5'; g.beginPath(); g.moveTo(x - sin(to) * wide, y + cos(to) * wide); g.lineTo(x + cos(to) * long, y + sin(to) * long); g.lineTo(x + sin(to) * wide, y - cos(to) * wide); g.fill();
  }
};
/** darkness, running over it like ink */
const ink = (t: number, color = '#020104') => (g: Paint, w: number, h: number) => { g.globalCompositeOperation = 'source-atop'; g.fillStyle = color; for (let i = 0; i < 60; i++) { const r = w * 0.34 * part(t, grain(i) * 0.55, 1) ** 1.2; for (const [by, a] of [[1.5, 0.16], [1.25, 0.3], [1, 0.9]] as const) { g.globalAlpha = a; g.beginPath(); g.ellipse(grain(i + 31) * w, grain(i + 62) * h, r * by, r * by * (0.6 + 0.8 * grain(i + 9)), grain(i + 5) * 3, 0, 7); g.fill(); } } g.globalAlpha = part(t, 0.7, 1); g.fillRect(0, 0, w, h); };
/** cracks, running out from one place */
const cracks = (t: number, x = 0.5, y = 0.34, seed = 0) => (g: Paint, w: number, h: number) => {
  g.globalCompositeOperation = 'source-atop'; g.lineJoin = 'round';
  for (const [color, wide] of [['#00000066', 0.012], ['#fff8e8', 0.0045]] as const) for (let i = 0; i < 9; i++) { let a = (i / 9) * 6.28 + grain(i + seed) * 0.6, px = x * w, py = y * h; g.strokeStyle = color; g.lineWidth = wide * w; g.beginPath(); g.moveTo(px, py); for (let j = 0; j < 7 * t; j++) { a += (grain(i * 9 + j + seed) - 0.5) * 1.3; px += cos(a) * w * 0.13; py += sin(a) * w * 0.13; g.lineTo(px, py); } g.stroke(); }
};
/** it runs down in strips, each in its own time */
const melt = (t: number, tint: string) => (g: Paint, w: number, h: number, f: HTMLCanvasElement) => {
  const n = 96, one = w / n; g.clearRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const late = 0.5 + 0.25 * sin(i * 0.17) + 0.25 * sin(i * 0.43 + 1), q = part(t, late * 0.42, 0.62 + late * 0.38), x = Math.round(i * one), on = Math.round((i + 1) * one) - x; g.drawImage(f, x, 0, on, h, x, h * 1.02 * q ** 2, on, h * (1 + 0.5 * q)); }
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.72 * soft(Math.min(1, t * 1.5)); g.fillStyle = tint; g.fillRect(0, 0, w, h);
};
/** a gleam, running across it from `t` 0 to 1 */
const gleam = (t: number) => (g: Paint, w: number, h: number) => { const x = (-0.5 + 2 * t) * w, c = g.createLinearGradient(x - w * 0.2, 0, x + w * 0.2, w * 0.14); for (const [at, a] of [[0, 0], [0.35, 0.28], [0.5, 0.95], [0.65, 0.28], [1, 0]] as const) c.addColorStop(at, `rgb(255 255 255 / ${a})`); g.globalCompositeOperation = 'source-atop'; g.fillStyle = c; g.fillRect(0, 0, w, h); };

/** how far to the side it comes into view: yours from beside the camera, theirs from beyond the edge of the picture */
const side = (d: number) => (d > 0 ? -0.12 : 1.2);
/** The ways a card is thrown: where it is and how it is turned at `t`, until it stands at `e`, turned by `y`. `d` is 1 from your side and -1 from theirs. */
const WAYS: ((t: number, e: V, y: number, d: number) => readonly [V, V])[] = [
  // spinning upright
  (t, e, y, d) => { const q = (1 - t) ** 1.15; return [add(e, [side(d) * q, 0.34 * q + 0.3 * hump(t), d > 0 ? 1.75 * q : -0.4 * q]), [-0.4 * q, y + d * 6.28 * q, 0.35 * q]]; },
  // dealt low over the floor, and up on its edge
  (t, e, y, d) => { const q = 1 - part(t, 0, 0.62), k = soft(part(t, 0.62, 1)), a = (-PI / 2) * (1 - k); return [[e[0] + side(d) * 1.1 * q, FLOOR + 0.015 + (d > 0 ? 0.75 : 0.3) * q + (cos(a) * H) / 2, e[2] + (d > 0 ? 1.3 : -0.3) * q + (sin(a) * H) / 2 + (H / 2) * (1 - k)], [a, y * k, d * 14 * q]]; },
  // down from high up, over and over
  (t, e, y, d) => { const q = 1 - t ** 1.5; return [add(e, [-d * 0.2 * q, 1.25 * q, 0.2 * q]), [-6.28 * q, y, 0.3 * d * q]]; },
  // like a leaf
  (t, e, y) => { const q = 1 - t, a = q ** 0.8; return [add(e, [0.5 * a * sin(7 * t + 0.6), 1.25 * q ** 1.2, 0.2 * a * cos(5 * t)]), [0.9 * a * sin(6 * t + 1), y + 0.9 * a * cos(5 * t), 0.9 * a * sin(7 * t + 2)]]; },
  // tossed up like a coin
  (t, e, y, d) => { const q = 1 - t; return [add(e, [side(d) * q, -0.3 * q + 0.62 * hump(t), d > 0 ? 1.3 * q : 0.2 * q]), [6.28 * q, y, 0.3 * q]]; },
  // it was there all along, edge on
  (t, e, y, d) => [add(e, [0, 0.22 * (1 - soft(t)), 0]), [0, y + d * 1.56 * (1 - soft(part(t, 0.3, 1))), 0]],
];

/** where its card stands on the platform, turned a little to the camera */
const stand = (s: Stage, m: Actor) => { const c: V = [m.home[0], FLOOR + H / 2, m.home[2]], d = add(s.seat, c, -1); return { c, yaw: Math.atan2(d[0], d[2]) * 0.8 }; };

/** Out of its card. Says in how many ms it stands there. */
export function summon(s: Stage, m: Actor): number {
  const e = s.fx, types = m.who?.types.length ? m.who.types : ['Normal'], type = types[Math.floor(Math.random() * types.length)]!, ramp = LIGHT[type] ?? LIGHT.Normal!, d = m === s.a ? 1 : -1;
  const key = `${m.side} ${m.mon}`, first = !s.met.has(key), way = WAYS[Math.floor(Math.random() * WAYS.length)]!, fly = first ? 540 : 400, still = first ? 300 : 110, dive = first ? 430 : 0, open = fly + still + dive, { c, yaw } = stand(s, m), art = add(c, [0, ART * H, 0]);
  const light = first ? 1 : 0.5; let opened = false; // (the short way has less time between one light and the next: at most three flashes in a second)
  s.met.add(key); m.gone = true;
  if (first) s.scene(open + 760);
  s.film(fly + still, { x: c[0] * 0.5, y: 0.16, z: c[2] * 0.3, far: first ? 0.84 : 0.9, turn: d * 0.05 });
  s.lights(d > 0 ? 1.5 : 0.5, d > 0 ? 0.5 : 1.5, 0.7);

  // thrown, and a light on it while it flies
  playSfx('throw');
  e.shape(fly, (t) => { const [p, r] = way(t, c, yaw, d); sheet(s, m, p, r); if (way === WAYS[5]) { const q = 1 - part(t, 0.3, 0.62); e.line([add(c, [0, 0.2 - (H / 2) * out(t), 0]), add(c, [0, 0.2 + (H / 2) * out(t), 0])], 0.012, ramp, q); } e.lamp(add(p, [0, 0, 0.3]), ramp[1], 0.5); }, true);
  // it stands: a ring runs out over the platform, sparks go up, and its picture begins to shine
  s.at(fly, () => {
    playSfx('land'); s.shake = 0.014; e.ground(m.home, ramp, 0.3, first ? 1.15 : 0.9, 420, 0.022);
    for (let i = 0; i < 16; i++) { const a = rnd(0, 6.3); e.put('light', add(m.home, [cos(a) * 0.3, 0.03, sin(a) * 0.14]), [cos(a) * rnd(0.4, 1.2), rnd(0.2, 0.9), sin(a) * 0.5], rnd(260, 520), rnd(0.03, 0.07), ramp, { fall: 2.6, rest: true }); }
    e.shape(still + dive, (t, ms) => {
      sheet(s, m, c, [-0.11 * Math.exp(-ms / 110) * sin(ms / 34), yaw, 0]);
      e.glow(add(art, [0, 0, 0.02]), 0.9 * W * (0.5 + t), ramp[1], 0.12 + 0.55 * light * t ** 3); e.lamp(add(art, [0, 0, 0.4]), ramp[1], 0.5 + 1.1 * light * t);
      for (let i = e.often(first ? 60 : 30); i > 0; i--) e.put('light', add(m.home, [rnd(-0.5, 0.5), 0.02, rnd(-0.1, 0.35)]), [rnd(-0.08, 0.08), rnd(0.5, 1.4), 0], rnd(500, 900), rnd(0.02, 0.055), ramp);
    }, true);
  });
  // into the picture
  if (first) {
    s.at(fly + still, () => s.film(dive, s.on(art, (0.85 + 0.4 * c[2]) / s.seat[2]), (t) => t ** 2.4));
    s.at(open - 190, () => e.shape(240, (_, ms) => { if (!opened) e.whole(ramp[1], 0.6 * Math.min(1, ms / 190) ** 1.6, s.W, s.H); })); // (it ends in light, so the cut is no flash)
  }
  s.at(open, () => {
    opened = true; playSfx('open', type);
    if (first) { s.cut({ x: c[0] * 0.55, y: 0.14, z: c[2] * 0.35, far: 0.74, turn: -d * 0.07 }); s.film(900, { x: c[0] * 0.4, y: 0.12, z: c[2] * 0.25, far: 0.8, turn: d * 0.05 }, (t) => t); }
    e.shape(first ? 300 : 170, (t) => { if (first) e.whole(ramp[1], 0.6 * (1 - t) ** 2, s.W, s.H); e.glow(art, 1.9 * (0.6 + t), ramp[1], 0.65 * light * (1 - t)); e.lamp(art, ramp[1], 2.6 * light * (1 - t)); });
    for (let i = 0; i < 30; i++) { const a = rnd(0, 6.3), v = rnd(0.9, 3); e.put('streak', art, [cos(a) * v, sin(a) * v, rnd(0, 0.8)], rnd(240, 480), rnd(0.03, 0.06), ramp, { drag: 3 }); }
    (TYPE[type] ?? TYPE.Normal!)({ s, m, c, yaw, art, d, ramp, e });
  });
  s.at(open + 760, () => { s.lights(1.1, 1.1); s.back(); });
  return open + 700;
}

/* ---------- how each type does it ---------- */
interface Scene { s: Stage; m: Actor; c: V; yaw: number; art: V; d: number; ramp: Ramp; e: Stage['fx'] }
/** the card for `life` ms, and what becomes of it */
const card = ({ s, m, c, yaw, e }: Scene, life: number, look: (t: number) => Look | null, place: (t: number) => readonly [V, V] = () => [c, [0, yaw, 0]]) => e.shape(life, (t) => { const q = look(t); if (q) sheet(s, m, ...place(t), q); }, true);
const around = (at: V, r: number): V => { const a = rnd(0, 6.3); return add(at, [cos(a) * r, 0, sin(a) * r]); };
/** somewhere on its platform */
const ground = (m: Actor, r = 0.5) => around(m.home, r * Math.sqrt(Math.random()));

const thud = ({ s, m, e, ramp }: Scene, power = 1) => { s.shake = Math.max(s.shake, 0.02 * power); e.dust(m.home, LIGHT.Steel!, 8 * power, 0.4); if (power > 1) e.ground(m.home, ramp, 0.25, 1 + power * 0.4, 460, 0.04); s.go(190, (t) => { m.now.sy -= 0.08 * power * hump(t); m.now.sx += 0.06 * power * hump(t); }); };
/** it is made of light first */
const white = (m: Actor, t: number, until = 0.5) => { m.now.pale = 1 - soft(part(t, until, 1)); };
const show = ({ s, m }: Scene, wait: number, life: number, f: (t: number) => void) => s.at(wait, () => { m.gone = false; s.go(life, f); });
/** out of the picture with a leap, and down in front of it */
const leap = (k: Scene, wait: number, life = 470, high = 0.3, power = 1) => { show(k, wait, life, (t) => { const q = out(Math.min(1, t * 1.5)), { now } = k.m; now.sx *= 0.1 + 0.9 * q; now.sy *= 0.1 + 0.9 * q; now.y += (H * 0.42 + high * hump(t * 1.15)) * (1 - t ** 1.6); white(k.m, t); }); k.s.at(wait + life, () => thud(k, power)); };
/** up out of the floor */
const rise = (k: Scene, wait: number, life = 460) => show(k, wait, life, (t) => { k.m.now.sink = (1 - out(t)) * 0.98; white(k.m, t, 0.35); });
/** down from above */
const fall = (k: Scene, wait: number, life: number, power: number, from = 2.5) => { show(k, wait, life, (t) => { k.m.now.y += from * (1 - t ** 1.7); k.m.now.sy += 0.14 * (1 - t); k.m.now.sx -= 0.06 * (1 - t); white(k.m, t, 0.8); }); k.s.at(wait + life, () => thud(k, power)); };
/** it takes shape where it stands */
const form = (k: Scene, wait: number, life = 380, from = 0.55) => show(k, wait, life, (t) => { const q = from + (1 - from) * (1 + 0.22 * sin(t * PI * 1.6) * (1 - t)) * out(Math.min(1, t * 1.8)); k.m.now.sx *= q; k.m.now.sy *= q; white(k.m, t, 0.4); });
/** sparks that fly from the whole of it */
const spray = ({ m, e, ramp }: Scene, n: number, v: number, kind: 'light' | 'chip' | 'streak' = 'light') => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.3), q = rnd(0.3, 1) * v; e.put(kind, add(m.home, [rnd(-0.25, 0.25), rnd(0.1, 0.8), 0.06]), [cos(a) * q, sin(a) * q + 0.5, rnd(-0.3, 0.6)], rnd(420, 900), kind === 'chip' ? rnd(0.04, 0.12) : rnd(0.04, 0.11), ramp, { fall: kind === 'streak' ? 0 : 3, drag: 1, rest: kind === 'chip' }); } };
/** a zigzag from a to b */
const zig = (a: V, b: V, n: number, w: number) => Array.from({ length: n + 1 }, (_, j): V => (j === 0 ? a : j === n ? b : add(mix(a, b, j / n), [rnd(-w, w), rnd(-w, w) * 0.6, 0])));

/** a square piece that has become a leaf, `q` of the way */
const leafed = (q: number): Shape => ([[0.5, 0, 0.5, 0], [1, 0, 0.8, 0.22], [1, 0.5, 0.86, 0.5], [1, 1, 0.8, 0.78], [0.5, 1, 0.5, 1], [0, 1, 0.2, 0.78], [0, 0.5, 0.14, 0.5], [0, 0, 0.2, 0.22]] as const).map(([a, b, x, y]) => [a + (x - a) * q, b + (y - b) * q]);
/** where it tears, down its middle */
const TEAR: Shape = [[0.53, 0], [0.44, 0.13], [0.58, 0.27], [0.46, 0.4], [0.57, 0.55], [0.43, 0.7], [0.55, 0.84], [0.47, 1]];

const TYPE: Record<string, (k: Scene) => void> = {
  // it burns from below, and the flames stay round the platform
  Fire: (k) => { const { s, m, e, ramp, c } = k;
    card(k, 620, (t) => ({ paint: burn(t, ramp) }));
    e.shape(620, (t) => { const y = FLOOR + H * (1.3 * t - 0.1); for (let i = e.often(130); i > 0; i--) e.put('light', [c[0] + rnd(-0.5, 0.5) * W, y + rnd(-0.1, 0.1), c[2] + 0.05], [rnd(-0.25, 0.25), rnd(0.7, 2), 0], rnd(300, 620), rnd(0.07, 0.17), ramp, { to: 0.02 }); });
    e.shape(1000, (t) => { const q = hump(t * 1.05); for (let i = e.often(520 * q); i > 0; i--) e.put(i % 3 ? 'streak' : 'light', around(m.home, rnd(0.46, 0.56)), [rnd(-0.1, 0.1), rnd(0.5, 1.9) * (0.4 + q), 0], rnd(200, 420), rnd(0.07, 0.15) * (0.5 + 0.5 * q), ramp, { to: 0.02 }); e.lamp(add(m.home, [0, 0.4, 0.3]), ramp[2], 1.9 * q + 0.15 * sin(s.then / 40)); });
    leap(k, 90, 500, 0.14, 1.3); },
  // it goes under, rings run over the floor, and the water comes up
  Water: (k) => { const { s, m, e, ramp, c } = k;
    card(k, 400, (t) => ({ n: [4, 8], under: soft(t), tint: [ramp[3], 0.5 * t] }), (t) => [add(c, [0, -H * soft(t), 0]), [0, k.yaw, 0]]);
    for (const w of [0, 110, 230, 430]) s.at(w, () => e.ground(m.home, ramp, 0.05, 0.75, 520, 0.02));
    s.at(330, () => { s.shake = 0.03; e.shape(430, (t) => { const q = (1 - t) ** 0.7, top = add(m.home, [0, 1.9 * out(Math.min(1, t * 1.6)), 0]); e.glow(m.home, 1.1, ramp[2], 0.9 * q, 3.6); for (let i = 0; i < 13; i++) { const x = (i / 12 - 0.5) * 0.62 * q, high = top[1] * (1 - 0.55 * Math.abs(i / 6 - 1) ** 1.6) * (0.9 + 0.1 * sin(i * 5 + s.then / 50)); e.line(Array.from({ length: 9 }, (_, k): V => add(m.home, [x * (1 + 0.16 * (k / 8) ** 2) + 0.014 * sin(k * 1.4 + i * 2 - s.then / 38), (high * k) / 8, 0.1 * sin(i * 2.1)])), 0.02 + 0.014 * (i % 3), ramp, 0.8 * q, i % 2 === 0); for (let j = e.often(34 * q); j > 0; j--) e.put(j % 2 ? 'streak' : 'light', add(m.home, [x * 1.16, high, 0]), [x * 3 + rnd(-0.5, 0.5), rnd(0.2, 1.7), rnd(-0.3, 0.5)], rnd(360, 640), rnd(0.03, 0.08), ramp, { fall: 6.5, rest: true }); } e.glow(add(m.home, [0, 0.5, 0]), 1.3 * q, ramp[2], 0.5); e.lamp(add(m.home, [0, 0.5, 0.2]), ramp[1], 2.2 * q); for (let i = e.often(300 * q); i > 0; i--) { const p = ground(m, 0.3); e.put('streak', p, [(p[0] - m.home[0]) * 2.2, rnd(2.6, 4.9), (p[2] - m.home[2]) * 2], rnd(520, 800), rnd(0.03, 0.07), ramp, { fall: 8, rest: true }); } }); });
    rise(k, 400, 330); s.at(720, () => thud(k, 0.8)); },
  // it comes apart into leaves, and grows out of them
  Grass: (k) => { const { s, m, e, ramp, c } = k;
    card(k, 620, (t) => ({ n: [7, 9], of: (u, v, i) => { const q = part(t, grain(i) * 0.4, 0.55 + grain(i) * 0.45), a = grain(i * 3) * 6.3 + q * 5, r = 0.1 + 0.75 * q; return q >= 1 ? null : q === 0 ? {} : { cut: leafed(Math.min(1, q * 4)), at: [cos(a) * r * q, (1.1 * q + 0.35 * sin(a * 1.5)) * q, sin(a) * r * q * 0.5], turn: [q * 7 * (grain(i + 9) - 0.5), q * 8, q * 6], size: 1 - 0.55 * q, alpha: 1 - q ** 3, tint: [ramp[2], Math.min(0.85, q * 2)] }; } }));
    e.shape(700, (t) => { for (let i = e.often(95); i > 0; i--) { const a = rnd(0, 6.3), r = rnd(0.35, 0.62); e.put('leaf', add(m.home, [cos(a) * r, rnd(0, 0.4), sin(a) * r * 0.6]), [-sin(a) * 1.9, rnd(0.7, 1.9), cos(a) * 1.1], rnd(600, 1000), rnd(0.07, 0.15), ramp, { fall: 1.2, drag: 0.9 }); } e.lamp(add(m.home, [0, 0.5, 0.3]), ramp[1], 1.2 * hump(t)); });
    show(k, 200, 520, (t) => { const q = 1 + 0.3 * sin(t * PI * 2.6) * (1 - t) ** 1.6 - (1 - out(t)) ** 2; m.now.sy *= Math.max(0.02, q); m.now.sx *= 0.45 + 0.55 * Math.min(1, q); white(m, t, 0.25); }); s.at(470, () => thud(k, 0.6)); },
  // struck from above: it stands in the flash
  Electric: (k) => { const { s, m, e, ramp, c, art } = k;
    card(k, 210, (t) => ({ tint: [ramp[0], 0.9 * t ** 2] }), (t) => [add(c, [rnd(-0.012, 0.012), 0, 0]), [0, k.yaw, rnd(-0.03, 0.03) * t]]);
    for (const w of [0, 70, 130]) s.at(w, () => { const a: V = add(c, [rnd(-0.5, 0.5) * W, H / 2, 0.02]), b: V = add(c, [rnd(-0.5, 0.5) * W, -H / 2, 0.02]), q = zig(a, b, 8, 0.1); e.shape(80, (t) => { e.line(q, 0.014, ramp, 1 - t); e.lamp(art, ramp[1], 1.2 * (1 - t)); }); });
    s.at(200, () => { s.shake = 0.05; for (const i of [0, 1, 2]) s.at(i * 55, () => { const top = add(m.home, [rnd(-0.7, 0.7), 3, -0.3]), q = zig(top, add(m.home, [rnd(-0.1, 0.1), 0, 0.05]), 13, 0.17), b = zig(q[5]!, add(m.home, [rnd(-0.9, 0.9), rnd(0, 0.4), 0]), 6, 0.1); const w = i ? 0.45 : 1; e.shape(170, (t) => { e.line(q, 0.05 * (1 - t) + 0.008, ramp, w * (1 - t * t)); e.line(b, 0.016, ramp, 0.8 * w * (1 - t)); }); }); // (the second and third are after-strokes: at full strength they flicker)
    e.shape(420, (t) => { e.glow(add(m.home, [0, 0.35, 0]), 1.5 * (1 - t), ramp[1]); e.lamp(add(m.home, [0, 0.4, 0.3]), ramp[1], 3 * (1 - t)); }); e.ground(m.home, ramp, 0.1, 1.5, 420, 0.04); spray(k, 30, 2.6, 'streak'); });
    form(k, 215, 300, 0.95);
    for (const w of [380, 470, 560, 660]) s.at(w, () => { const p = add(s.mid(m), [rnd(-0.35, 0.35) * m.w, rnd(-0.35, 0.35) * m.h, 0.08]), q = zig(add(p, [-0.28, 0, 0]), add(p, [0.28, rnd(-0.2, 0.2), 0]), 6, 0.1); e.shape(110, (t) => { e.line(q, 0.016, ramp, 1 - t); e.lamp(p, ramp[1], 0.3 * (1 - t)); }); }); },
  // it freezes over and bursts
  Ice: (k) => { const { s, m, e, ramp, c } = k, all = 300;
    card(k, all, (t) => ({ paint: frost(t) }));
    for (let i = 0; i < 22; i++) s.at(i * 12, () => e.put('chip', add(c, [rnd(-0.5, 0.5) * W, rnd(-0.5, 0.5) * H, 0.04]), [0, 0, 0], rnd(160, 300), rnd(0.05, 0.13), ramp, { to: 0.1 }));
    s.at(all, () => { s.shake = 0.035; spray(k, 26, 2.2, 'chip'); for (let i = 0; i < 16; i++) { const p = ground(m, 0.5); e.put('dust', p, [(p[0] - m.home[0]) * 1.6, rnd(0.1, 0.5), 0], rnd(600, 1000), rnd(0.25, 0.45), ramp, { to: 0.75, drag: 2 }); } });
    card(k, all + 520, (t) => { const q = (t * (all + 520) - all) / 520; return q < 0 ? null : { n: [5, 7], broken: true, paint: frost(1), of: (u, v, i) => ({ at: [u * 3 * out(q), v * 2 * out(q) + 0.35 * q - 1.5 * q * q, (0.2 + grain(i) * 0.8) * q], turn: [q * 6 * (grain(i) - 0.5), q * 7 * (grain(i + 5) - 0.5), q * 5 * (grain(i + 8) - 0.5)], size: 0.92, alpha: 1 - q ** 2 }) }; });
    form(k, all + 20, 360, 0.8); e.shape(1100, (t) => { for (let i = e.often(55); i > 0; i--) e.put('light', add(m.home, [rnd(-0.8, 0.8), rnd(0.9, 1.5), rnd(-0.3, 0.4)]), [rnd(-0.15, 0.1), rnd(-0.9, -0.5), 0], 1000, rnd(0.03, 0.06), ramp); e.lamp(add(m.home, [0, 0.6, 0.3]), ramp[1], 0.9 * hump(t)); }); },
  // straight through the middle of it
  Fighting: (k) => { const { s, m, e, ramp, c, art } = k;
    for (const w of [0, 130]) s.at(w, () => { s.shake = 0.03; const p = add(art, [rnd(-0.12, 0.12), rnd(-0.16, 0.06), 0.04]); e.shape(170, (t) => { for (let i = 0; i < 9; i++) { const a = i * 0.698 + w, r = 0.08 + 0.42 * out(t); e.line([add(p, [cos(a) * r * 0.5, sin(a) * r * 0.5, 0]), add(p, [cos(a) * r, sin(a) * r, 0])], 0.035 * (1 - t), ramp, 1 - t); } e.lamp(p, ramp[1], 1.8 * (1 - t)); }); });
    card(k, 250, (t) => ({ tint: [ramp[1], 0.3 * hump(t * 2)], paint: cracks(t * 1.6) }), (t) => [add(c, [0, 0, 0.07 * hump(t * 2)]), [-0.1 * hump(t * 2), k.yaw, 0]]);
    s.at(250, () => { spray(k, 18, 2.6, 'chip'); for (const h of [-1, 1]) card(k, 620, (t) => ({ n: [1, 1], paint: cracks(1), alpha: 1 - t ** 3, cut: h < 0 ? [[0, 0], ...TEAR, [0, 1]] : [[1, 0], ...TEAR, [1, 1]] }), (t) => [add(c, [h * 1.7 * out(t), 0.5 * hump(t * 0.9) - 0.5 * t * t, 0.25 * t]), [t * 1.5, k.yaw + h * t * 2.4, -h * t * 3.2]]); });
    leap(k, 250, 330, 0.16, 2.4); },
  // it runs down into a pool
  Poison: (k) => { const { s, m, e, ramp, c } = k;
    card(k, 560, (t) => ({ n: [4, 4], paint: melt(t, ramp[2]) }));
    e.shape(980, (t) => e.solid(() => { const q = hump(Math.min(1, t * 1.1)) ** 0.5; e.fill(e.circle(add(m.home, [0, 0.005, 0.02]), 0.55 * q, [0, 1, 0]), ramp[3], 0.75 * q); e.fill(e.circle(add(m.home, [0, 0.006, 0.02]), 0.47 * q, [0, 1, 0]), ramp[2], 0.55 * q); }), true);
    for (let i = 0; i < 16; i++) s.at(160 + i * 42, () => { const p = ground(m, 0.45), r = rnd(0.03, 0.09), up = rnd(0.15, 0.6); e.shape(rnd(260, 460), (t) => { const q = add(p, [0, up * t, 0.05]); e.line(e.circle(q, r * (0.5 + 0.5 * t), [0, 0, 1], 0, 1, 14), 0.01, ramp, 1 - t ** 3); e.glow(q, r * 2, ramp[1], 0.3 * (1 - t)); }); });
    e.shape(900, (t) => e.lamp(add(m.home, [0, 0.3, 0.3]), ramp[1], 1.3 * hump(t))); rise(k, 330, 440); },
  // the sand takes it, and throws the Pokémon up
  Ground: (k) => { const { s, m, e, ramp, c } = k;
    card(k, 400, (t) => ({ n: [5, 8], under: t ** 1.5, tint: [ramp[2], 0.45 * t] }), (t) => [add(c, [0, -H * t ** 1.5, 0]), [0, k.yaw + 6.5 * t * t, 0.06 * sin(t * 30)]]);
    e.shape(430, (t) => { for (let i = e.often(460); i > 0; i--) { const a = rnd(0, 6.3), r = rnd(0.3, 0.6), kind = i % 4 ? 'streak' : 'dust'; e.put(kind, add(m.home, [cos(a) * r, 0.02, sin(a) * r]), [-cos(a) * 0.7 - sin(a) * 2.3, rnd(0.1, 1.4) * (0.4 + t), -sin(a) * 0.7 + cos(a) * 2.3], rnd(260, 420), kind === 'dust' ? 0.14 : rnd(0.04, 0.085), ramp, { to: kind === 'dust' ? 0.42 : 0 }); } e.lamp(add(m.home, [0, 0.3, 0.3]), ramp[1], 1.1 * t); s.shake = Math.max(s.shake, 0.01 * t); });
    s.at(400, () => { s.shake = 0.05; for (let i = 0; i < 34; i++) { const p = ground(m, 0.45); e.put('chip', p, [(p[0] - m.home[0]) * 2.6, rnd(1.3, 3.4), (p[2] - m.home[2]) * 2], rnd(600, 1000), rnd(0.05, 0.17), ramp, { fall: 7, rest: true }); } e.dust(m.home, ramp, 20, 0.6); });
    show(k, 400, 340, (t) => { m.now.sink = Math.max(0, 1 - t * 2.6) * 0.98; m.now.y += 0.34 * hump(part(t, 0.25, 1)); white(m, t, 0.1); }); s.at(740, () => thud(k, 2)); },
  // stones close on it and crush it
  Rock: (k) => { const { s, m, e, ramp, c } = k;
    for (let i = 0; i < 18; i++) s.at(i * 9, () => { const a = rnd(0, 6.3), p = add(c, [cos(a) * 1.5, rnd(-0.3, 0.9), sin(a) * 0.9]); e.put('chip', p, add([0, 0, 0], add(c, p, -1), 1000 / 240), 240, rnd(0.1, 0.24), ramp, { to: 0.16 }); });
    card(k, 290, (t) => ({ tint: [ramp[2], 0.75 * t ** 2], paint: cracks(t * 1.2, 0.5, 0.45, 40) }), (t) => [add(c, [rnd(-0.01, 0.01) * (t > 0.5 ? 2 : 0), 0, 0]), [0, k.yaw, 0]]);
    s.at(290, () => { s.shake = 0.06; spray(k, 34, 2.3, 'chip'); e.dust(m.home, ramp, 18, 0.6); e.ground(m.home, ramp, 0.2, 1.5, 420, 0.04); card(k, 560, (t) => ({ n: [5, 7], broken: true, of: (u, v, i) => ({ at: [u * 2.4 * out(t), 0.5 * hump(t) + v * 1.2 * t - (1.2 + grain(i)) * t * t, 0.5 * grain(i) * t], turn: [t * 5 * (grain(i) - 0.5), t * 4, t * 7 * (grain(i + 3) - 0.5)], alpha: 1 - t ** 3, tint: [ramp[2], 0.7] }), paint: cracks(1, 0.5, 0.45, 40) })); });
    form(k, 300, 300, 0.85); s.at(330, () => thud(k, 1.6)); },
  // the wind takes the card up, and brings the Pokémon down
  Flying: (k) => { const { s, m, e, ramp, c } = k;
    e.shape(560, (t) => { for (let i = e.often(150); i > 0; i--) { const a = rnd(0, 6.3), r = rnd(0.35, 0.6); e.put('streak', add(m.home, [cos(a) * r, rnd(0, 0.9), sin(a) * r]), [-sin(a) * 3.4, rnd(1.2, 2.6), cos(a) * 3.4], 300, rnd(0.02, 0.045), ramp, { drag: 1 }); } e.lamp(add(c, [0, 0.4, 0.3]), ramp[1], 0.9 * hump(t)); });
    card(k, 400, () => ({}), (t) => [add(c, [0.12 * sin(t * 12) * t, 2.5 * t ** 2.4, 0]), [0.5 * t * sin(t * 9), k.yaw + 9.42 * t * t, 0.5 * t]]);
    for (let i = 0; i < 20; i++) s.at(330 + i * 24, () => e.put('leaf', add(m.home, [rnd(-0.6, 0.6), rnd(1, 1.7), rnd(-0.2, 0.3)]), [rnd(-0.5, 0.5), rnd(-0.7, -0.3), 0], rnd(800, 1300), rnd(0.07, 0.14), ['#ffffff', '#ffffff', '#dceaff', '#dceaff'], { drag: 0.5 }));
    show(k, 370, 420, (t) => { const q = (1 - t) ** 2; m.now.y += 2 * q; m.now.x += 0.14 * sin(t * 7) * (1 - t); m.now.tilt = 0.12 * sin(t * 7 + 1) * (1 - t); white(m, t, 0.3); }); s.at(770, () => thud(k, 0.6)); },
  // it turns faster and faster into a line of light, and two halves of the Pokémon become one
  Psychic: (k) => { const { s, m, e, ramp, c, art } = k;
    for (let i = 0; i < 5; i++) s.at(i * 75, () => e.shape(380, (t) => { e.line(e.circle(c, 0.95 * (1 - soft(t)) + 0.05, [0.3 * sin(i * 2), 0.5 * cos(i * 3), 1]), 0.02, ramp, hump(t)); e.lamp(art, ramp[1], 1.1 * hump(t)); }));
    card(k, 400, (t) => ({ size: 1 - 0.25 * t ** 3, tint: [ramp[1], 0.9 * t ** 3] }), (t) => [add(c, [0, 0.14 * soft(t), 0]), [0, k.yaw + 4.71 * t ** 1.8, 0]]);
    s.at(400, () => e.shape(220, (t) => { const h = (H / 2) * (1 - out(t)); e.line([add(c, [0, 0.14 - h, 0]), add(c, [0, 0.14 + h, 0])], 0.03 * (1 - t) + 0.006, ramp, 1 - t); }));
    s.at(390, () => { m.gone = false; for (const h of [-1, 1]) for (let i = 0; i < 6; i++) s.at(i * 45, () => s.ghost(m, [h * 0.62 * (1 - i / 5) ** 1.3, 0, 0], ramp[1], 150)); s.go(430, (t) => { m.now.show = part(t, 0.35, 0.8); white(m, t, 0.45); }); });
    s.at(660, () => { e.ground(m.home, ramp, 0.1, 0.9, 380, 0.025); spray(k, 14, 1.3); }); },
  // its shadow opens, swallows it, and lets the Pokémon out
  Ghost: (k) => { const { s, m, e, ramp, c } = k;
    e.shape(1000, (t) => e.solid(() => { const q = Math.min(1, t * 4, (1 - t) * 3); e.fill(e.circle(add(m.home, [0, 0.005, 0.02]), 0.58 * q, [0, 1, 0]), '#05030a', 0.95 * q); }), true);
    e.shape(1000, (t) => { const q = hump(t); for (let i = e.often(380 * q); i > 0; i--) e.put(i % 3 ? 'streak' : 'light', around(m.home, rnd(0.5, 0.58)), [rnd(-0.1, 0.1) + 0.25 * sin(s.then / 170), rnd(0.5, 1.7) * (0.3 + 0.7 * q), 0], rnd(260, 520), rnd(0.07, 0.14), ramp, { to: 0.02 }); e.lamp(add(m.home, [0, 0.35, 0.3]), ramp[1], 1.5 * q + 0.3 * sin(s.then / 45)); });
    card(k, 430, (t) => ({ n: [4, 8], under: part(t, 0.15, 1) ** 1.6, tint: ['#0a0614', 0.9 * part(t, 0, 0.7)] }), (t) => [add(c, [0.02 * sin(t * 25), -H * part(t, 0.15, 1) ** 1.6, 0]), [0, k.yaw, 0.04 * sin(t * 19)]]);
    show(k, 320, 460, (t) => { m.now.sink = (1 - soft(t)) * 0.98; m.now.x += 0.03 * sin(t * 22) * (1 - t); m.now.pale = 0.8 * (1 - t); m.now.show = t > 0.85 ? 1 : 0.45 + 0.4 * sin(t * 40) ** 2 + 0.15 * t; }); },
  // the lights go out
  Dark: (k) => { const { s, m, e, ramp, c } = k;
    s.lights(0.05, 0.05, 0.1); card(k, 300, (t) => ({ paint: ink(t) }));
    for (const [w, a] of [[250, -0.8], [360, 0.9], [450, -0.15]] as const) s.at(w, () => { s.shake = 0.02; e.shape(230, (t) => { e.crescent(add(c, [0, -0.05, 0.1]), 1.35, 0.045, a, ramp, out(Math.min(1, t * 2.2)), 1 - t); e.lamp(c, ramp[1], 1.3 * (1 - t)); }); });
    s.at(300, () => card(k, 420, (t) => ({ n: [3, 5], broken: true, of: (u, v, i) => ({ at: [u * 2.2 * t, v * 1.5 * t - 0.9 * t * t, 0.3 * t], turn: [0, t * 2 * (grain(i) - 0.5), t * 5 * (grain(i + 2) - 0.5)], alpha: 1 - t, tint: ['#020104', 0.9] }) })));
    show(k, 420, 330, (t) => { m.now.show = part(t, 0, 0.35); m.now.pale = 0.5 * (1 - t); }); s.at(520, () => { s.lights(1.2, 1.2); thud(k, 0.9); spray(k, 20, 1.6); }); },
  // up in a beam, and down like a meteor
  Dragon: (k) => { const { s, m, e, ramp, c } = k;
    e.shape(420, (t) => { const q = hump(Math.min(1, t * 1.2)); for (const [wide, color] of [[1.5, ramp[2]], [0.8, ramp[1]], [0.34, '#ffffff']] as const) e.glow(m.home, wide * (0.4 + 0.6 * q), color, q, 6.5 / wide); e.lamp(add(m.home, [0, 0.5, 0.3]), ramp[1], 2.2 * q); for (let i = e.often(240); i > 0; i--) e.put('streak', ground(m, 0.45), [0, rnd(2.5, 5), 0], 420, rnd(0.02, 0.05), ramp); });
    card(k, 330, (t) => ({ tint: [ramp[1], 0.85 * t] }), (t) => [add(c, [0, 3 * t ** 2.2, 0]), [0, k.yaw + 5 * t, 0]]);
    s.at(390, () => { e.shape(260, (t) => { const p = add(m.home, [0, 0.05 + 2.5 * (1 - t ** 1.7), 0.1]); e.glow(p, 1.3, ramp[2], 0.9); e.glow(p, 0.6, ramp[1]); e.glow(add(p, [0, 0.7, 0]), 0.5, ramp[2], 0.7, 4); e.lamp(p, ramp[1], 2); for (let i = e.often(260); i > 0; i--) e.put('light', add(p, [rnd(-0.2, 0.2), rnd(0, 0.3), 0]), [rnd(-0.2, 0.2), rnd(0.5, 1.6), 0], rnd(240, 480), rnd(0.12, 0.28), ramp, { to: 0.02 }); }); });
    fall(k, 390, 260, 3); s.at(650, () => { s.shake = 0.07; spray(k, 30, 2.8, 'streak'); e.ground(m.home, ramp, 0.2, 2.4, 620, 0.05); e.shape(260, (t) => e.lamp(add(m.home, [0, 0.4, 0.3]), ramp[1], 3.4 * (1 - t))); }); },
  // a gleam, a cut, and its halves slide apart
  Steel: (k) => { const { s, m, e, ramp, c } = k, a = 0.34, b = 0.66; // where the cut leaves its left and right edge, from the top
    card(k, 300, (t) => ({ n: [1, 1], paint: gleam(t * 1.25) }));
    s.at(210, () => { const p = add(c, [-1.1, H * (0.5 - a) + 0.17, 0.05]), q = add(c, [1.1, H * (0.5 - b) - 0.17, 0.05]); e.shape(190, (t) => { const u = out(Math.min(1, t * 2.5)); e.line([mix(p, q, part(t, 0.3, 1)), mix(p, q, u)], 0.02 * (1 - t) + 0.005, ramp); e.lamp(c, '#ffffff', 1.5 * (1 - t)); }); for (let i = 0; i < 26; i++) e.put('streak', mix(p, q, rnd(0.25, 0.75)), [rnd(0.5, 3), rnd(-1.6, 1.2), rnd(0, 0.6)], rnd(200, 420), rnd(0.02, 0.045), LIGHT.Electric!, { fall: 4 }); });
    s.at(300, () => { const w = unit([1, -(b - a) * (H / W), 0]); for (const h of [-1, 1]) card(k, 470, (t) => ({ n: [1, 1], alpha: 1 - t ** 3, cut: h < 0 ? [[0, 0], [1, 0], [1, b], [0, a]] : [[0, a], [1, b], [1, 1], [0, 1]] }), (t) => [add(add(c, w, h * -0.75 * soft(t)), [0, (h < 0 ? 0.14 : -0.3) * t * t, 0.1 * t]), [h * 0.3 * t, k.yaw, h * 0.35 * t]]); });
    form(k, 310, 220, 0.9); s.at(420, () => thud(k)); },
  // it winds itself into a star, and the star bursts
  Fairy: (k) => { const { s, m, e, ramp, art } = k;
    e.shape(430, (t, ms) => { for (const h of [0, PI]) { const a = ms / 62 + h, p = add(m.home, [cos(a) * 0.5 * (1 - t * 0.7), 0.05 + 1.15 * t, sin(a) * 0.3]); e.glow(p, 0.22, ramp[1]); e.put('light', p, [rnd(-0.1, 0.1), rnd(-0.3, 0.1), 0], rnd(420, 760), rnd(0.05, 0.13), ramp); } e.lamp(art, ramp[1], 1.4 * t); });
    card(k, 430, (t) => ({ n: [3, 4], size: Math.max(0.02, 1 - soft(t)), tint: [ramp[1], 0.95 * soft(t)] }), (t) => [mix(k.c, art, soft(t)), [0, k.yaw + 6.28 * soft(t), 2.5 * soft(t)]]);
    s.at(250, () => e.shape(360, (t) => { const q = hump(t) ** 0.6; for (let i = 0; i < 4; i++) { const a = (i * PI) / 4 + t * 0.9, r = (i % 2 ? 0.2 : 0.5) * q; e.line([add(art, [-cos(a) * r, -sin(a) * r, 0.05]), add(art, [cos(a) * r, sin(a) * r, 0.05])], 0.014, ramp, q); } e.glow(art, 0.8 * q, ramp[1]); }));
    s.at(440, () => { spray(k, 34, 1.7); e.ground(m.home, ramp, 0.1, 1.1, 460, 0.025); }); leap(k, 430, 400, 0.12, 0.7); },
  // it comes apart into a swarm, and the swarm becomes the Pokémon
  Bug: (k) => { const { s, m, e, ramp, c } = k;
    card(k, 430, (t) => ({ n: [8, 11], of: (u, v, i) => { const q = part(t, grain(i) * 0.6, 0.35 + grain(i) * 0.65), a = grain(i * 7) * 6.3 + q * 6; return q >= 1 ? null : q === 0 ? {} : { cut: leafed(Math.min(1, q * 5)), at: [cos(a) * 0.5 * q, sin(a * 1.3) * 0.35 * q, sin(a) * 0.3 * q], size: 1 - 0.75 * q, turn: [0, 0, q * 4], tint: [ramp[1], Math.min(1, q * 2.5)] }; } }));
    e.shape(560, (t, ms) => { for (let i = 0; i < 26; i++) { const g = grain(i) * 6.3, q = soft(part(t, 0.55, 1)), r = (0.28 + 0.34 * grain(i + 40)) * hump(0.15 + t * 0.35), p: V = add(c, [cos(g + ms / 150) * r * 1.3, sin(g * 2 + ms / 110) * r, sin(g + ms / 150) * r * 0.7]); e.glow(mix(p, s.mid(m), q), 0.1 + 0.05 * sin(ms / 20 + i), ramp[1], 0.95); } e.lamp(c, ramp[1], 1.1 * hump(t)); });
    form(k, 470, 340, 0.4); s.at(520, () => { spray(k, 16, 1.2); e.ground(m.home, ramp, 0.1, 0.9, 380, 0.02); }); },
  // light out of the picture, the Pokémon out of the light, and the card falls over behind it
  Normal: (k) => { const { s, e, ramp, c, art } = k;
    e.shape(460, (t) => { for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.3 * t, w = 0.05 + 0.05 * grain(i), r = (0.9 + 0.5 * grain(i + 4)) * out(t), q = add(art, [0, 0, 0.03]); e.fill([q, add(q, [cos(a - w) * r, sin(a - w) * r, 0.1]), add(q, [cos(a + w) * r, sin(a + w) * r, 0.1])], e.fade(q, r, ramp[1]), 0.6 * (1 - t)); } e.lamp(art, ramp[1], 2 * (1 - t)); });
    card(k, 780, (t) => ({ alpha: 1 - part(t, 0.8, 1) }), topple(c, k.yaw, 0.3, 0.68)); s.at(520, () => e.dust(add(c, [0, -H / 2, -0.4]), LIGHT.Steel!, 6, 0.4));
    leap(k, 60); },
};

/** it stands until `from`, and by `to` it has fallen over backwards */
const topple = (c: V, yaw: number, from: number, to: number) => (t: number): readonly [V, V] => { const a = (-PI / 2 + 0.02) * (part(t, from, to) ** 2.2 - 0.06 * hump(part(t, to, to + 0.1))); return [add([c[0], FLOOR + 0.012, c[2]], turned([0, H / 2, 0], [a, yaw, 0])), [a, yaw, 0]]; };

/** Back into its card, which flies home to whoever threw it. */
export function recall(s: Stage, m: Actor): number {
  const e = s.fx, { c, yaw } = stand(s, m), d = m === s.a ? 1 : -1, ramp = LIGHT[m.who?.types[0] ?? 'Normal'] ?? LIGHT.Normal!, art = add(c, [0, ART * H, 0]);
  s.focus(m, 620, 0.25, 0.93); playSfx('throw');
  e.shape(430, (t) => { sheet(s, m, c, [0, yaw + d * 1.56 * (1 - out(part(t, 0, 0.32))), 0], { tint: [ramp[0], 0.8 * hump(part(t, 0.45, 1))] }); e.lamp(add(art, [0, 0, 0.4]), ramp[1], 1.2 * hump(t)); }, true);
  s.go(300, (t) => { const q = 1 - soft(t); m.now.pale = Math.min(1, t * 4); m.now.sx *= q; m.now.sy *= q; m.now.y += H * 0.6 * soft(t); if (t === 1) { m.gone = true; m.now.show = 0; } }, 110);
  for (let i = 0; i < 20; i++) s.at(110 + i * 12, () => { const p = add(s.mid(m, rnd(0, 1)), [rnd(-0.5, 0.5) * m.w, 0, 0.1]); e.put('streak', p, add([0, 0, 0], add(art, p, -1), 4), 230, 0.035, ramp); });
  s.at(430, () => e.shape(300, (t) => { const q = t * t; sheet(s, m, add(c, [-d * 1.9 * q, 0.5 * hump(t) + 0.6 * q, d > 0 ? 2 * q : -0.6 * q]), [0.6 * q, yaw - d * 9.42 * q, -0.4 * q]); }, true));
  return 520;
}

/** Out of strength: it is its card again, and the card falls over. */
export function collapse(s: Stage, m: Actor): number {
  const e = s.fx, { c, yaw } = stand(s, m), fell = topple(c, yaw, 0.2, 0.42);
  s.go(240, (t, ms) => { m.now.x += sin(ms / 14) * 0.016 * (1 - t); m.now.pale = t; });
  s.go(200, (t) => { const q = soft(t); m.now.pale = 1; m.now.sx *= 1 + (W / m.w - 1) * q; m.now.sy *= 1 + (H / m.h - 1) * q; m.now.show = 1 - part(t, 0.6, 1); if (t === 1) { m.gone = true; m.now.show = 0; } }, 240);
  s.at(360, () => { e.shape(1500, (t) => sheet(s, m, ...fell(t), { tint: t < 0.2 ? ['#ffffff', (1 - t / 0.2) ** 2] : ['#08080a', 0.62 * part(t, 0.3, 0.6)], alpha: 1 - part(t, 0.72, 1) }), true); for (let i = 0; i < 26; i++) { const p = add(c, [rnd(-0.5, 0.5) * W, rnd(-0.5, 0.5) * H, 0.05]); e.put('light', p, [rnd(-0.5, 0.5), rnd(0.1, 0.8), 0.1], rnd(360, 720), rnd(0.03, 0.07), LIGHT.Steel!, { fall: 1 }); } });
  s.at(990, () => { playSfx('land'); e.dust(add(m.home, [0, 0, -0.3]), LIGHT.Steel!, 12, 0.5); });
  return 1000;
}
