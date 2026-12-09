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
    const check = () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3_000);
      fetch('/api/health', { signal: ctrl.signal })
        .then((r) => r.json() as Promise<Health>)
        .then((h) => {
          if (!cancelled) setHealth(h);
        })
        .catch(() => {
          if (!cancelled) setHealth({ ok: false, postgres: false, redis: false });
        })
        .finally(() => clearTimeout(t));
    };
    check();
    const id = setInterval(check, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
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
