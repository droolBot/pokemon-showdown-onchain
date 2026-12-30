'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { Stat } from '@/components/pad/PadChrome';
import {
  revenueBrowser,
  REVENUE_STREAMS,
  type RevenueState,
  type RevenueStreamId,
  type RevenueStreamConfig,
} from '@/lib/launch/revenue';

/**
 * RevenuePanel — the multi-source revenue engine UI.
 *
 * Shows each revenue stream's live accrual + the total treasury balance + a
 * breakdown of how much came from each source, all pointing at "→ buys real
 * Pokémon cards" (gacha spins). Every stream's tooltip surfaces the real
 * cards it recently bought. Tangible proof that revenue → real cards.
 */
export function RevenuePanel({ cluster }: { cluster: 'mainnet-beta' | 'devnet' }) {
  const [state, setState] = useState<RevenueState | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setState(await revenueBrowser.getState(cluster));
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'revenue unavailable');
    }
  };
  useEffect(() => {
    void refresh();
    const id = setInterval(refresh, 15_000);
    return () => clearInterval(id);
  }, [cluster]);

  const accrue = async (id: RevenueStreamId, usd: number) => {
    setBusy(true);
    try {
      setState(await revenueBrowser.accrue(id, usd, cluster));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'accrue failed');
    } finally {
      setBusy(false);
    }
  };
  const sweep = async () => {
    setBusy(true);
    try {
      setState(await revenueBrowser.sweep(cluster));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'sweep failed');
    } finally {
      setBusy(false);
    }
  };
  const toggle = async (id: RevenueStreamId, enabled: boolean) => {
    setBusy(true);
    try {
      setState(await revenueBrowser.setConfig({ [id]: { enabled } } as Partial<Record<RevenueStreamId, RevenueStreamConfig>>, cluster));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'toggle failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="lab-sec">
      <h2>10 streams that buy real cards</h2>

      <div className="pad-figs is-3">
        <Stat label="Accrued (all streams)" value={`$${state?.totalAccruedUsd.toFixed(2) ?? '0.00'}`} />
        <Stat label="Swept to the treasury" value={`$${state?.totalSweptUsd.toFixed(2) ?? '0.00'}`} />
        <Stat label="SV151 backed" value={`$${state?.sv151HeldUsd.toFixed(2) ?? '0.00'}`} />
      </div>
      <Button onClick={sweep} disabled={busy}>Sweep and buy gacha spins</Button>

      <ul className="lab-streams">
        {REVENUE_STREAMS.map((m) => {
          const s = state?.streams.find((x) => x.id === m.id);
          const cfg = state?.config[m.id];
          return (
            <li key={m.id} title={s?.recentCards.length ? `Recently bought: ${s.recentCards.map((c) => c.name).join(', ')}` : 'Buys real Pokémon cards'}>
              <label className="pref-row">
                <b>{m.name}</b>
                <input type="checkbox" checked={!!s?.enabled} onChange={() => toggle(m.id, !s?.enabled)} disabled={busy} />
              </label>
              <p>{m.description}</p>
              <div className="lab-stream-foot">
                <span>{m.short}</span>
                <span>Accrued ${s?.accruedUsd.toFixed(2) ?? '0.00'}</span>
                <span>Swept ${s?.sweptUsd.toFixed(2) ?? '0.00'}</span>
                <Button size="sm" variant="secondary" onClick={() => accrue(m.id, cfg?.flatUsdc ?? 10)} disabled={busy || !s?.enabled}>Accrue ${cfg?.flatUsdc ?? 10}</Button>
              </div>
            </li>
          );
        })}
      </ul>
      {err && <p className="alert danger" role="alert">{err}</p>}
    </section>
  );
}
