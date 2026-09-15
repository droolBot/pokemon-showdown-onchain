'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Icon } from '@/components/Icon';
import { useTreasury } from '@/lib/launch/useTreasury';
import type { GachaPackType, MarketplaceListing } from '@/lib/launch/treasury';

/**
 * TreasuryPanel — the live fee→gacha-spin engine UI.
 *
 * Shows the flow "revenue → buys N gacha spins → each spin = 1 random real
 * card (VRF)", a live spin-credit balance, a "buy gacha spins" action (the only
 * "what to buy" decision is the pack TIER), and a feed of recent spins / winners.
 * An optional manual marketplace prize (Tensor / Magic Eden) is kept as a
 * non-default path. Tangible proof that token trading fees → real cards.
 */
const PACK_TYPES: { id: GachaPackType; label: string; price: number }[] = [
  { id: 'pokemon_50', label: '$50 pack', price: 50 },
  { id: 'pokemon_100', label: '$100 pack', price: 100 },
  { id: 'pokemon_250', label: '$250 pack', price: 250 },
];

export function TreasuryPanel({ cluster }: { cluster: 'mainnet-beta' | 'devnet' }) {
  const t = useTreasury(cluster);
  const [packType, setPackType] = useState<GachaPackType>('pokemon_50');
  const [count, setCount] = useState(1);
  const [manualOpen, setManualOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const buySpins = async () => {
    setStatus(null);
    try {
      await t.buySpins(packType, count);
      setStatus(`Bought ${count} gacha spin${count > 1 ? 's' : ''} (${packType}) → each spin = 1 random real card via VRF.`);
    } catch (e) {
      setStatus(e instanceof Error ? `${e.message} — accrue revenue + swap first.` : 'buy failed');
    }
  };

  const buyManual = async () => {
    setStatus(null);
    try {
      await t.buyMarketplaceCard({ supplier: 'magic-eden', mint: `CC-MANUAL-${Date.now()}`, name: 'Manual prize card', priceUsd: 100 });
      setStatus('Bought a manual marketplace prize into the treasury (optional path).');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'manual buy failed');
    }
  };

  return (
    <section id="treasury" className="ow-sec">
      <div className="ow-sec-head">
        <span className="ow-sec-kicker">■ TREASURY</span>
        <h2 className="ow-h2">Fees → gacha spins → real cards</h2>
        <span className="ow-rule" />
      </div>

      <div className="ow-treasury-flow">
        <div className="ow-flow-step"><span className="ow-flow-n">01</span><strong>Revenue</strong><small>10 streams (fees, launch fee, tax, yield…) accrue.</small></div>
        <span className="ow-flow-arrow">→</span>
        <div className="ow-flow-step"><span className="ow-flow-n">02</span><strong>Swap</strong><small>Accrued SV151 → USDC/SOL (Jupiter).</small></div>
        <span className="ow-flow-arrow">→</span>
        <div className="ow-flow-step"><span className="ow-flow-n">03</span><strong>Buy spins</strong><small>Treasury buys gacha packs (the only choice = pack tier).</small></div>
        <span className="ow-flow-arrow">→</span>
        <div className="ow-flow-step"><span className="ow-flow-n">04</span><strong>VRF</strong><small>Each spin = 1 random real graded card (Collector Crypt).</small></div>
        <span className="ow-flow-arrow">→</span>
        <div className="ow-flow-step"><span className="ow-flow-n">05</span><strong>You win</strong><small>Gacha/raffle/fragments/graduation credit spins → real cards.</small></div>
      </div>

      <div className="ow-treasury">
        <div className="ow-treasury-balance">
          <div className="ow-tbal-row"><span>Accrued SV151 (fee)</span><motion.b key={t.state?.accruedQuote ?? '0'} initial={{ scale: 1.3 }} animate={{ scale: 1 }}>{Number(t.state?.accruedQuote ?? '0') / 1_000_000}</motion.b></div>
          <div className="ow-tbal-row"><span>Buying power (USDC)</span><b>${t.state?.balanceUsd.toFixed(2) ?? '0.00'}</b></div>
          <div className="ow-tbal-row"><span>Buying power (SOL)</span><b>◎ {t.state?.balanceSol.toFixed(3) ?? '0.000'}</b></div>
          <div className="ow-tbal-row"><span>Gacha spins available</span><b>{t.state?.spinCredits ?? 0}</b></div>
          <div className="ow-mech-actions">
            <button className="ow-btn ow-btn-ghost" onClick={() => t.accrue('25000000')} disabled={t.busy}>+ Simulate fee accrual</button>
            <button className="ow-btn ow-btn-ghost" onClick={() => t.swap()} disabled={t.busy}><Icon name="swap" size={14} /> Swap to {t.state?.swapTarget ?? 'USDC'}</button>
          </div>
        </div>

        <div className="ow-treasury-buy">
          <h3>Buy gacha spins</h3>
          <label className="ow-field">
            <span>Pack tier (the only “what to buy”)</span>
            <select value={packType} onChange={(e) => setPackType(e.target.value as GachaPackType)}>
              {PACK_TYPES.map((p) => <option key={p.id} value={p.id}>{p.label} (${p.price})</option>)}
            </select>
          </label>
          <label className="ow-field">
            <span>Count</span>
            <input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value))))} />
          </label>
          <div className="ow-mech-actions">
            <button className="ow-btn ow-btn-red" onClick={buySpins} disabled={t.busy}>
              {t.busy ? 'Buying…' : <><Icon name="cards" size={14} /> Buy {count} spin{count > 1 ? 's' : ''}</>}
            </button>
          </div>

          <button className="ow-btn ow-btn-ghost ow-mini" onClick={() => setManualOpen((o) => !o)}>
            {manualOpen ? 'Hide' : 'Optional: manual marketplace prize (Tensor / Magic Eden)'}
          </button>
          {manualOpen && (
            <div className="ow-mech-actions">
              <button className="ow-btn ow-btn-ghost" onClick={buyManual} disabled={t.busy}>Buy a manual prize (non-default)</button>
            </div>
          )}

          {status && <p className="ow-mech-status">{status}</p>}
          {t.error && <p className="ow-mech-status">{t.error}</p>}
        </div>
      </div>

      <div className="ow-treasury-feed">
        <h3>Recent spins / winners</h3>
        <AnimatePresence initial={false}>
          {(t.state?.recentSpins ?? []).slice(0, 8).map((s) => (
            <motion.div key={s.id} className="ow-feed-card" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
              <span className="ow-feed-supplier">{s.supplier}</span>
              <span className="ow-feed-name">{s.cardName} · {s.tier}</span>
              <span className="ow-feed-price">{s.user.slice(0, 4)}…{s.user.slice(-4)}</span>
            </motion.div>
          ))}
        </AnimatePresence>
        {(t.state?.recentSpins.length ?? 0) === 0 && (
          <p className="ow-mech-status">No spins yet — accrue revenue, swap, then buy spins above.</p>
        )}
      </div>
    </section>
  );
}
