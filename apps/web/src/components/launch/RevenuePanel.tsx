'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Icon } from '@/components/Icon';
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
    <section className="ow-sec">
      <div className="ow-sec-head">
        <span className="ow-sec-kicker">■ REVENUE</span>
        <h2 className="ow-h2">10 streams → real cards</h2>
        <span className="ow-rule" />
      </div>

      <div className="ow-revenue-total">
        <div className="ow-rev-stat">
          <span>Accrued (all streams)</span>
          <motion.b key={state?.totalAccruedUsd ?? 0} initial={{ scale: 1.3 }} animate={{ scale: 1 }}>
            ${state?.totalAccruedUsd.toFixed(2) ?? '0.00'}
          </motion.b>
        </div>
        <div className="ow-rev-stat">
          <span>Swept → treasury</span>
          <b>${state?.totalSweptUsd.toFixed(2) ?? '0.00'}</b>
        </div>
        <div className="ow-rev-stat">
          <span>SV151 backed</span>
          <b>${state?.sv151HeldUsd.toFixed(2) ?? '0.00'}</b>
        </div>
        <button className="ow-btn ow-btn-red" onClick={sweep} disabled={busy}>
          <Icon name="cards" size={14} /> Sweep → buy gacha spins
        </button>
      </div>

      <div className="ow-revenue-streams">
        <AnimatePresence initial={false}>
          {REVENUE_STREAMS.map((m) => {
            const s = state?.streams.find((x) => x.id === m.id);
            const cfg = state?.config[m.id];
            return (
              <motion.div
                key={m.id}
                className={`ow-rev-stream ${s?.enabled ? 'on' : 'off'}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                title={s?.recentCards.length ? `Recently bought: ${s.recentCards.map((c) => c.name).join(', ')}` : '→ buys real Pokémon cards'}
              >
                <div className="ow-rev-head">
                  <button className="ow-rev-toggle" onClick={() => toggle(m.id, !s?.enabled)} disabled={busy}>
                    {s?.enabled ? '●' : '○'}
                  </button>
                  <span className="ow-rev-name">{m.name}</span>
                  <span className="ow-rev-short">{m.short}</span>
                </div>
                <p className="ow-rev-desc">{m.description}</p>
                <div className="ow-rev-acc">
                  <span>accrued: ${s?.accruedUsd.toFixed(2) ?? '0.00'}</span>
                  <span>swept: ${s?.sweptUsd.toFixed(2) ?? '0.00'}</span>
                </div>
                <div className="ow-mech-actions">
                  <button className="ow-btn ow-btn-ghost" onClick={() => accrue(m.id, cfg?.flatUsdc ?? 10)} disabled={busy || !s?.enabled}>
                    + Accrue ${cfg?.flatUsdc ?? 10}
                  </button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      {err && <p className="ow-mech-status">{err}</p>}
    </section>
  );
}
