'use client';

import { useId, useState } from 'react';
import { fmtQuote } from '@/components/pad/PadChrome';

/**
 * SVG price chart. No chart library — the repo does not ship one.
 * Points are real samples (trades and spot snapshots), never synthetic.
 */
export function PriceChart({ points, height = 260, label = 'Price' }: { points: number[]; height?: number; label?: string }) {
  const gid = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const data = points.filter((n) => Number.isFinite(n));

  if (data.length < 2) {
    return (
      <div className="pad-chart is-empty" style={{ minHeight: height }}>
        <span>{label}</span>
        {data.length === 1 ? <strong>{fmtQuote(data[0])}</strong> : null}
        <p>Price history starts after the first trade. A single print is not a chart yet.</p>
      </div>
    );
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || Math.abs(max) || 1;
  // drawn in a 100 x 100 box that is stretched to the space there is; the line keeps its thickness
  const x = (i: number) => (i / (data.length - 1)) * 100;
  const y = (v: number) => (max === min ? 50 : 94 - ((v - min) / range) * 88);
  const line = data.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  const moved = data[data.length - 1]! - data[0]!;
  const stroke = max === min ? 'var(--muted)' : moved >= 0 ? 'var(--spark-up)' : 'var(--spark-down)';
  const at = hover ?? data.length - 1;

  return (
    <div className="pad-chart">
      <p className="pad-chart-now">{label}{hover != null && <b>{fmtQuote(data[at])}</b>}</p>
      <div
        className="pad-chart-plot"
        style={{ height }}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const i = Math.round(((e.clientX - rect.left) / rect.width) * (data.length - 1));
          setHover(Math.max(0, Math.min(data.length - 1, i)));
        }}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`${label}: ${fmtQuote(data[data.length - 1])} now, between ${fmtQuote(min)} and ${fmtQuote(max)}`}>
          <defs>
            <linearGradient id={`pc-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.2" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[6, 50, 94].map((g) => <line key={g} x1="0" x2="100" y1={g} y2={g} className="pad-chart-grid" />)}
          <path d={`${line} L100,100 L0,100 Z`} fill={`url(#pc-${gid})`} />
          <path d={line} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {hover != null && <line x1={x(at)} x2={x(at)} y1="0" y2="100" className="pad-chart-cross" />}
        </svg>
        <i style={{ left: `${x(at)}%`, top: `${y(data[at]!)}%`, background: stroke }} />
        {max !== min && <><small style={{ top: 0 }}>{fmtQuote(max)}</small><small style={{ bottom: 0 }}>{fmtQuote(min)}</small></>}
      </div>
    </div>
  );
}
