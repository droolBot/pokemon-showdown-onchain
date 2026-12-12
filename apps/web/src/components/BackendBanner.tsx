'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Health {
  ok: boolean;
  postgres: boolean;
  redis: boolean;
  redisMode?: string;
}

export function BackendBanner() {
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    let cancelled = false;
    let strikes = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    // Only the server saying "down" twice in a row shows the banner. A slow or dropped request
    // (a far-away server, a flaky connection) says nothing about the database, so it is ignored.
    const check = () => {
      fetch('/api/health', { signal: AbortSignal.timeout(15_000) })
        .then((r) => r.json() as Promise<Health>)
        .then((h) => {
          if (cancelled) return;
          if (h.ok) { strikes = 0; setHealth(h); }
          else if (++strikes >= 2) setHealth(h);
          else retry = setTimeout(check, 10_000);
        })
        .catch(() => {});
    };
    check();
    const id = setInterval(check, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
      clearTimeout(retry);
    };
  }, []);

  if (!health || health.ok) return null;

  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const message = !health.postgres
    ? isLocal
      ? 'Postgres is offline. Run pnpm dev:postgres, then refresh.'
      : 'The database is unreachable right now. Sign-in and battles are paused — please try again shortly.'
    : !health.redis && health.redisMode !== 'memory'
      ? isLocal
        ? 'Redis is offline. Run pnpm dev:redis (optional), then refresh.'
        : 'Session store is degraded — you may be signed out between visits.'
      : null;

  if (!message) return null;

  return (
    <div className="shine-banner warning" role="status">
      <div className="shine-banner-body">
        <span className="new-pulse" aria-hidden />
        <span>{message}</span>
      </div>
      <Link href="/settings" className="btn sm secondary">Settings</Link>
    </div>
  );
}
