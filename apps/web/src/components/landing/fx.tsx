/**
 * Static art for the landing: halftone dots, a pixel pokéball, a sumi-ink ensō
 * ring and manga focus lines. Each renders as ONE <path> per colour, and all of
 * it is generated from fixed seeds so server and client markup match.
 */

type Falloff = (u: number, v: number) => number;

/** Halftone dots on a cols×rows grid (alternate rows offset, like a print screen); `f` gives 0..1 ink per cell. */
function halftonePath(cols: number, rows: number, f: Falloff): string {
  let d = '';
  for (let y = 0; y < rows; y++) {
    const shift = y % 2 ? 0.5 : 0;
    for (let x = 0; x < cols; x++) {
      const cx = x + 0.5 + shift;
      const cy = y + 0.5;
      const r = Math.min(1, Math.max(0, f(cx / cols, cy / rows))) * 0.56;
      if (r < 0.05) continue;
      const r2 = r.toFixed(2);
      d += `M${(cx - r).toFixed(2)} ${cy}a${r2} ${r2} 0 1 0 ${(2 * r).toFixed(2)} 0a${r2} ${r2} 0 1 0 ${(-2 * r).toFixed(2)} 0`;
    }
  }
  return d;
}

const SUN = halftonePath(34, 34, (u, v) => {
  const d = Math.hypot(u - 0.5, v - 0.5) * 2;
  return d > 1 ? 0 : Math.pow(1 - d, 0.55);
});
const SHADOW = halftonePath(40, 8, (u, v) => {
  const d = Math.hypot((u - 0.5) * 2, (v - 0.5) * 2);
  return d > 1 ? 0 : Math.pow(1 - d, 0.7);
});
const FADE = halftonePath(60, 12, (_u, v) => Math.pow(1 - v, 1.3));

const SHAPES = { sun: [34, 34, SUN], shadow: [40, 8, SHADOW], fade: [60, 12, FADE] } as const;

export function Halftone({ shape, className }: { shape: keyof typeof SHAPES; className?: string }) {
  const [w, h, d] = SHAPES[shape];
  return (
    <svg className={className} viewBox={`0 0 ${w + 0.5} ${h}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <path d={d} />
    </svg>
  );
}

// 16×16 pixel pokéball: # ink, r red, w cream.
export const BALL = [
  '.....######.....',
  '...##rrrrrr##...',
  '..#rrrrrrrrrr#..',
  '.#rrwwrrrrrrrr#.',
  '.#rwwrrrrrrrrr#.',
  '#rrrr######rrrr#',
  '#rrr#wwwwww#rrr#',
  '#####ww##ww#####',
  '#####ww##ww#####',
  '#www#wwwwww#www#',
  '#wwww######wwww#',
  '.#wwwwwwwwwwww#.',
  '.#wwwwwwwwwwww#.',
  '..#wwwwwwwwww#..',
  '...##wwwwww##...',
  '.....######.....',
];

function pixels(ch: string): string {
  let d = '';
  BALL.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === ch) d += `M${x} ${y}h1v1h-1z`;
  });
  return d;
}
const BALL_PATHS = { ink: pixels('#'), red: pixels('r'), cream: pixels('w') };

export function PixelBall({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden>
      <path d={BALL_PATHS.ink} fill="var(--ow-ink)" />
      <path d={BALL_PATHS.red} fill="var(--ow-red)" />
      <path d={BALL_PATHS.cream} fill="#f3eee0" />
    </svg>
  );
}

/** mulberry32: tiny seeded PRNG, so generated art is identical on server and client. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f1 = (n: number) => n.toFixed(1);

/**
 * A sumi-ink ensō seen at an angle (an ellipse in a 1000×400 box), built from
 * bristle ribbons: loaded at the start, thinning to a dry, streaky tail. Split
 * into the half that passes BEHIND the card (top) and the half IN FRONT
 * (bottom); `line` is the centreline, used as the reveal mask.
 */
function makeEnso(seed: number) {
  const R = rng(seed);
  const cx = 500, cy = 200, rx = 455, ry = 150;
  const a0 = -Math.PI * 0.64, sweep = Math.PI * 1.88;
  const BRISTLES = 11, W = 44, STEPS = 170;
  const out = { back: '', front: '' };
  const pt = (a: number, off: number): [number, number] => {
    const x = Math.cos(a), y = Math.sin(a);
    const nx = x * ry, ny = y * rx;
    const nl = Math.hypot(nx, ny) || 1;
    return [cx + rx * x + (nx / nl) * off, cy + ry * y + (ny / nl) * off];
  };
  for (let b = 0; b < BRISTLES; b++) {
    const lane = (b / (BRISTLES - 1) - 0.5) * W * 0.8;
    const end = 1 - R() * 0.18 * (Math.abs(lane) / (W * 0.4)) - R() * 0.04;
    const wob = R() * 6.28;
    let half: 'back' | 'front' | null = null;
    let L: [number, number][] = [];
    let Rt: [number, number][] = [];
    const flush = () => {
      if (half && L.length > 1) {
        out[half] += 'M' + L.map((p) => `${f1(p[0])} ${f1(p[1])}`).join('L') + 'L' +
          Rt.reverse().map((p) => `${f1(p[0])} ${f1(p[1])}`).join('L') + 'Z';
      }
    };
    for (let i = 0; i <= STEPS; i++) {
      const s = (i / STEPS) * end;
      const a = a0 + sweep * s;
      const press = Math.min(1, s / 0.03) * (1 - Math.pow(Math.max(0, (s - 0.55) / 0.45), 1.6) * 0.75);
      const dry = s > 0.6 && Math.sin(s * 90 + wob + b * 1.7) > 1.35 - (s - 0.6) * 2.2;
      const h = Math.sin(a) < 0 ? 'back' : 'front';
      const bw = (W / BRISTLES) * 1.25 * press + 0.4;
      const off = lane * (0.75 + 0.25 * press) + Math.sin(s * 40 + wob) * 1.2;
      const l = pt(a, off + bw / 2), r = pt(a, off - bw / 2);
      if (dry) { flush(); half = null; L = []; Rt = []; continue; }
      if (h !== half) {
        // close this half and start the other on the same point, so there is no seam
        const lastL = L[L.length - 1], lastR = Rt[Rt.length - 1];
        flush();
        half = h;
        L = lastL ? [lastL] : [];
        Rt = lastR ? [lastR] : [];
      }
      L.push(l);
      Rt.push(r);
    }
    flush();
  }
  let line = '';
  for (let i = 0; i <= 140; i++) {
    const [x, y] = pt(a0 + sweep * (i / 140), 0);
    line += `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`;
  }
  return { ...out, line };
}
export const ENSO = makeEnso(11);

/** Manga focus lines (集中線): thin wedges pointing at the centre of a 1000×1000 box. */
function makeFocusLines(seed: number, n: number) {
  const R = rng(seed);
  const p = (a: number, r: number) => `${f1(500 + Math.cos(a) * r)} ${f1(500 + Math.sin(a) * r)}`;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (R() - 0.5) * 0.03;
    const r0 = 300 + R() * 170;
    const w = 0.004 + R() * 0.012;
    d += `M${p(a, r0)}L${p(a - w, 760)}L${p(a + w, 760)}Z`;
  }
  return d;
}
export const FOCUS_LINES = makeFocusLines(5, 170);
