import type { Fx } from '@/lib/battlePlayer';

/**
 * Attack effects on the battle's 240x112 canvas, in the scene's own fat pixels: sparks for physical
 * moves, a stream, bolt, rain or rings for special ones, arrows for stat changes.
 */
type Mode = 'stream' | 'bolt' | 'fall' | 'rings' | 'burst';
const LOOK: Record<string, [Mode, ...string[]]> = {
  Fire: ['stream', '#fff3b0', '#ffc02e', '#ff7a1a', '#e03c14'],
  Water: ['stream', '#e8f8ff', '#8fd4ff', '#3f94f0', '#2460c4'],
  Grass: ['stream', '#d8f59a', '#86d64a', '#3fa03c', '#227034'],
  Electric: ['bolt', '#ffffff', '#fff27a', '#ffd21e', '#e8a000'],
  Ice: ['fall', '#ffffff', '#d0f4ff', '#86dcf4', '#4ab0e0'],
  Rock: ['fall', '#e6d29a', '#c2a45c', '#94743c', '#664c28'],
  Ground: ['fall', '#f0d898', '#d0a458', '#a07434', '#70501f'],
  Psychic: ['rings', '#ffe0f4', '#ff9ad0', '#f05ca4', '#b83c8c'],
  Ghost: ['rings', '#d8c4ff', '#9a78e0', '#5f44a8', '#38246c'],
  Dark: ['rings', '#b8a8b8', '#6c5870', '#403048', '#201828'],
  Fairy: ['rings', '#ffffff', '#ffd0ec', '#ff96d0', '#e862b0'],
  Dragon: ['stream', '#e4dcff', '#a294ff', '#6458e8', '#3c30a8'],
  Poison: ['stream', '#f0c8ff', '#c878e8', '#9440b8', '#5c2478'],
  Flying: ['stream', '#ffffff', '#dceaff', '#a8c4f0', '#7898d0'],
  Bug: ['stream', '#f0ffb0', '#c4e050', '#90b028', '#5c7814'],
  Steel: ['burst', '#ffffff', '#dce4ec', '#a4b4c4', '#6c7c90'],
  Fighting: ['burst', '#ffffff', '#ffd890', '#f08848', '#b84828'],
  Normal: ['burst', '#ffffff', '#fff4c8', '#f4d870', '#c89c3c'],
};
/** where each side's Pokémon stands on the scene */
const SPOT = { mine: [64, 82], foe: [176, 42] } as const;

export function playFx(canvas: HTMLCanvasElement, fx: Fx, mine: boolean): () => void {
  const g = canvas.getContext('2d');
  if (!g) return () => {};
  const { width: W, height: H } = canvas;
  const [mode, ...ramp] = LOOK[fx.type ?? 'Normal'] ?? LOOK.Normal!;
  const from = SPOT[mine ? 'mine' : 'foe'], to = SPOT[mine ? 'foe' : 'mine'];
  const stat = fx.kind === 'up' || fx.kind === 'down';
  const kind: Mode | 'arrows' | 'self' = stat ? 'arrows' : fx.cat === 'z' ? 'self' : fx.cat === 'p' ? 'burst' : mode;
  const life = kind === 'burst' ? 460 : 800, N = kind === 'stream' ? 120 : 46;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const dots = Array.from({ length: N }, (_, i) => ({ d: i / N, a: rnd(0, Math.PI * 2), r: rnd(0.4, 1), j: rnd(-9, 9), s: 2 + Math.floor(rnd(0, 3)) }));
  const dot = (x: number, y: number, s: number, t: number) => {
    g.fillStyle = ramp[Math.min(ramp.length - 1, Math.max(0, Math.floor(t * ramp.length)))]!;
    g.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), Math.round(s), Math.round(s));
  };
  const t0 = performance.now();
  let raf = 0, last = -1;
  const frame = (now: number) => {
    const p = (now - t0) / life;
    raf = p < 1 ? requestAnimationFrame(frame) : 0;
    const f = Math.floor((now - t0) / 40); // about 25 frames a second, like the hardware
    if (f === last && p < 1) return;
    last = f;
    g.clearRect(0, 0, W, H);
    if (p >= 1) return;
    if (kind === 'stream') {
      for (const o of dots) {
        const q = (p * 1.7 - o.d * 0.7);
        if (q < 0) continue;
        const u = Math.min(1, q), after = Math.max(0, q - 1);
        // a cone that widens on the way, then licks up around whoever it hits
        const x = from[0] + (to[0] - from[0]) * u + o.j * u * 0.8 + Math.cos(o.a) * after * 46 * o.r;
        const y = from[1] - 8 + (to[1] - from[1] + 8) * u + Math.sin(u * 9 + o.a) * o.j * (0.3 + u * 1.3) - after * 40 * o.r;
        if (after < 0.62) dot(x, y, o.s + u * 2.4 - after * 4, after ? 0.25 + after : 0.95 - u * 0.75);
      }
    } else if (kind === 'bolt') {
      if (f % 3 !== 2) for (let b = 0; b < 3; b++) {
        let x = to[0] + (b - 1) * 13 + rnd(-3, 3), y = 0;
        while (y < to[1] + 18) { const nx = x + rnd(-6, 6); for (let k = 0; k < 6; k++) dot(x + ((nx - x) * k) / 6, y + k, b === 1 ? 3 : 2, b === 1 ? 0 : 0.45); x = nx; y += 6; }
      }
    } else if (kind === 'fall') {
      for (const o of dots) {
        const q = p * 1.9 - o.d;
        if (q < 0 || q > 1) continue;
        const x = to[0] + Math.cos(o.a) * 26 + (1 - q) * (mine ? -14 : 14), y = -6 + (to[1] + 20) * Math.min(1, q * 1.25);
        dot(x, y, o.s + 1, o.r * 0.9);
      }
    } else if (kind === 'rings') {
      for (let k = 0; k < 4; k++) {
        const q = p * 1.5 - k * 0.16;
        if (q < 0 || q > 1) continue;
        for (let a = 0; a < 28; a++) { const w = (a / 28) * Math.PI * 2; dot(to[0] + Math.cos(w) * q * 38, to[1] + Math.sin(w) * q * 30, 3, k / 4); }
      }
    } else if (kind === 'self') {
      for (const o of dots.slice(0, 18)) { const q = (p + o.d) % 1; dot(from[0] + Math.cos(o.a) * 26, from[1] + 22 - q * 50, o.s, o.r * 0.5); }
    } else if (kind === 'arrows') {
      const up = fx.kind === 'up';
      for (let k = 0; k < 9; k++) {
        const q = (p * 1.6 + k * 0.37) % 1, x = from[0] - 26 + (k % 5) * 13, y = up ? from[1] + 24 - q * 58 : from[1] - 34 + q * 58;
        g.fillStyle = up ? (k % 2 ? '#ffb43c' : '#f0603c') : (k % 2 ? '#7cb8ff' : '#3c78e0');
        for (let r = 0; r < 4; r++) g.fillRect(Math.round(x - r), Math.round(y + (up ? r : -r)), r * 2 + 1, 1);
        g.fillRect(Math.round(x - 1), Math.round(y + (up ? 4 : -7)), 3, 4);
      }
    } else { // burst: a star of sparks where the blow lands
      const q = Math.max(0, p * 1.35 - 0.35);
      if (q > 0) for (const o of dots.slice(0, 26)) dot(to[0] + Math.cos(o.a) * q * 34 * o.r, to[1] + Math.sin(o.a) * q * 28 * o.r, 5 - q * 4, q);
      if (q > 0 && q < 0.35) { g.fillStyle = ramp[0]!; for (let r = 0; r < 12; r++) { g.fillRect(to[0] - r, to[1] - 1, r * 2, 2); g.fillRect(to[0] - 1, to[1] - r, 2, r * 2); } }
    }
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); g.clearRect(0, 0, W, H); };
}
