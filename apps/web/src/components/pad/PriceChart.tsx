'use client';

import { useId, useState } from 'react';

/**
 * SVG price chart. No chart library — the repo does not ship one.
 * Points are real samples (trades and spot snapshots), never synthetic.
 */
export function PriceChart({
  points,
  height = 220,
  label = 'Price',
}: {
  points: number[];
  height?: number;
  label?: string;
}) {
  const gid = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const width = 640;
  const data = points.filter((n) => Number.isFinite(n));

  if (data.length < 2) {
    return (
      <div className="pad-chart pad-chart-empty" style={{ minHeight: height }}>
        <span>{label}</span>
        <p>Price history starts after the first trade. A single print is not a chart yet.</p>
        {data.length === 1 ? <strong>{Number(data[0]!.toPrecision(6))}</strong> : null}
      </div>
    );
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || Math.abs(max) || 1;
  const pad = 16;
  const x = (i: number) => pad + (i / (data.length - 1)) * (width - pad * 2);
  const y = (v: number) => height - pad - ((v - min) / range) * (height - pad * 2);
  const line = data.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(data.length - 1).toFixed(1)},${height} L${x(0).toFixed(1)},${height} Z`;
  const up = data[data.length - 1]! >= data[0]!;
  const stroke = up ? 'var(--spark-up, #16a34a)' : 'var(--spark-down, #dc2626)';
  const hi = hover != null ? data[hover] : data[data.length - 1];

  return (
    <div className="pad-chart">
      <div className="pad-chart-meta">
        <span>{label}</span>
        <strong>{hi != null ? hi.toPrecision(6) : '—'}</strong>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="pad-chart-svg"
        role="img"
        aria-label={label}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rel = (e.clientX - rect.left) / rect.width;
          const i = Math.round(rel * (data.length - 1));
          setHover(Math.max(0, Math.min(data.length - 1, i)));
        }}
      >
        <defs>
          <linearGradient id={`pc-${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((g) => (
          <line
            key={g}
            x1={pad}
            x2={width - pad}
            y1={pad + g * (height - pad * 2)}
            y2={pad + g * (height - pad * 2)}
            className="pad-chart-grid"
          />
        ))}
        <path d={area} fill={`url(#pc-${gid})`} />
        <path d={line} fill="none" stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {hover != null && (
          <line x1={x(hover)} x2={x(hover)} y1={pad} y2={height - pad} className="pad-chart-cross" />
        )}
        <circle
          cx={x(hover ?? data.length - 1)}
          cy={y(data[hover ?? data.length - 1]!)}
          r="4"
          fill={stroke}
        />
      </svg>
    </div>
  );
}
