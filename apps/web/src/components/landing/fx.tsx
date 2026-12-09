/**
 * Small static art for the landing: a halftone dot field and a pixel pokéball.
 * Both render as ONE <path> per colour, so they cost a single DOM node each.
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
const BALL = [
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

/** 8-bit four-point sparkle. */
export function PixelStar({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden>
      <path d="M3 0h1v2h-1zM3 5h1v2h-1zM0 3h2v1h-2zM5 3h2v1h-2zM2 2h3v3h-3z" />
    </svg>
  );
}
