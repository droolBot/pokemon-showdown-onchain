'use client';

import { useState } from 'react';
import { Button } from '@/components/ui';
import { shortKey } from '@/components/pad/PadChrome';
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
    <section id="treasury" className="lab-sec">
      <h2>Fees buy gacha spins, spins win real cards</h2>

      <ol className="lab-steps">
        <li><b>Revenue</b><span>10 streams (fees, launch fee, tax, yield…) accrue.</span></li>
        <li><b>Swap</b><span>Accrued SV151 → USDC/SOL (Jupiter).</span></li>
        <li><b>Buy spins</b><span>Treasury buys gacha packs (the only choice = pack tier).</span></li>
        <li><b>VRF</b><span>Each spin = 1 random real graded card (Collector Crypt).</span></li>
        <li><b>You win</b><span>Gacha/raffle/fragments/graduation credit spins → real cards.</span></li>
      </ol>

      <div className="page-cols">
        <div className="panel lab-box">
          <dl className="facts">
            <div><dt>Accrued SV151 (fee)</dt><dd>{Number(t.state?.accruedQuote ?? '0') / 1_000_000}</dd></div>
            <div><dt>Buying power (USDC)</dt><dd>${t.state?.balanceUsd.toFixed(2) ?? '0.00'}</dd></div>
            <div><dt>Buying power (SOL)</dt><dd>{t.state?.balanceSol.toFixed(3) ?? '0.000'}</dd></div>
            <div><dt>Gacha spins available</dt><dd>{t.state?.spinCredits ?? 0}</dd></div>
          </dl>
          <div className="row">
            <Button variant="secondary" onClick={() => t.accrue('25000000')} disabled={t.busy}>Simulate fee accrual</Button>
            <Button variant="secondary" onClick={() => t.swap()} disabled={t.busy}>Swap to {t.state?.swapTarget ?? 'USDC'}</Button>
          </div>
        </div>

        <div className="panel lab-box">
          <h3>Buy gacha spins</h3>
          <div className="lab-buy">
            <label className="pad-field">
              <span>Pack tier (the only “what to buy”)</span>
              <select className="select" value={packType} onChange={(e) => setPackType(e.target.value as GachaPackType)}>
                {PACK_TYPES.map((p) => <option key={p.id} value={p.id}>{p.label} (${p.price})</option>)}
              </select>
            </label>
            <label className="pad-field">
              <span>Count</span>
              <input className="input" type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value))))} />
            </label>
          </div>
          <Button onClick={buySpins} disabled={t.busy}>{t.busy ? 'Buying…' : `Buy ${count} spin${count > 1 ? 's' : ''}`}</Button>

          <button type="button" className="link-btn" aria-expanded={manualOpen} onClick={() => setManualOpen((o) => !o)}>
            {manualOpen ? 'Hide' : 'Optional: manual marketplace prize (Tensor / Magic Eden)'}
          </button>
          {manualOpen && <Button variant="secondary" onClick={buyManual} disabled={t.busy}>Buy a manual prize (non-default)</Button>}

          {status && <p className="alert" role="status">{status}</p>}
          {t.error && <p className="alert danger" role="alert">{t.error}</p>}
        </div>
      </div>

      <h3 className="lab-sub">Recent spins / winners</h3>
      {(t.state?.recentSpins.length ?? 0) === 0
        ? <p className="muted">No spins yet — accrue revenue, swap, then buy spins above.</p>
        : (
          <div className="rows">
            {(t.state?.recentSpins ?? []).slice(0, 8).map((s) => (
              <div key={s.id}>
                <b>{s.cardName}</b>
                <span className="muted">{s.tier}, {s.supplier}</span>
                <span className="mono spacer lab-who">{shortKey(s.user)}</span>
              </div>
            ))}
          </div>
        )}
    </section>
  );
}
