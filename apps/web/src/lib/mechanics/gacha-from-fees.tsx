'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import type { SpinResult } from '../launch/treasury.js';

/**
 * Mechanic 1 — Gacha-from-fees → real card from the treasury.
 *
 * A % of the DBC creator-side trading fee is accrued in the launchpad treasury.
 * The treasury auto-swaps that SV151 → USDC/SOL and buys real Pokémon card NFTs
 * (Collector Crypt packs / Tensor / Magic Eden) into escrow. When the accrued
 * fees cross a pack price, a real card is drawn from the escrow and credited
 * to the launcher / a random holder. Value flows tokens → cards.
 *
 * UI: fee-accumulator bar + "pull ready" badge; the prize is a treasury-purchased
 * real card.
 */
const meta = {
  id: 'gacha-from-fees',
  name: 'Gacha from fees',
  description: '% of DBC creator fee accrues to the treasury, which buys real cards; pull one when ready.',
  category: 'gacha' as const,
  requiresWallet: true,
};

const PACK_PRICE_USDC = 50;

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [feeBps, setFeeBps] = useState(1000); // 10% of creator fee → treasury
  const [accrued, setAccrued] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const [won, setWon] = useState<SpinResult | null>(null);

  const ready = accrued >= PACK_PRICE_USDC;
  const pct = Math.min(100, (accrued / PACK_PRICE_USDC) * 100);

  // Simulate fees accruing from swap volume (demo). In production the treasury
  // reads the on-chain creator-fee accumulator for each launched pool.
  const accrue = () => setAccrued((a) => a + 12.5);

  const pull = async () => {
    if (!publicKey) return setStatus('Connect a wallet first');
    if (!ready) return setStatus('Not enough accrued fees yet');
    setPulling(true);
    setStatus(null);
    try {
      // The treasury's fees already bought gacha spins — credit one to the user.
      // Collector Crypt fulfills it: openPack (VRF) → a random real card to the user.
      const spin = await t.creditSpin(publicKey!);
      setWon(spin);
      setStatus(`Gacha spin credited → Collector Crypt delivered "${spin.cardName}" (${spin.tier}) to your wallet.`);
      setAccrued((a) => a - PACK_PRICE_USDC);
    } catch (e) {
      setStatus(e instanceof Error ? `${e.message} — buy spins in the treasury first.` : 'pull failed');
    } finally {
      setPulling(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GACHA · FEES</span>
        <h3>Fee accumulator → real card</h3>
        <p>
          Route <b>{feeBps / 100}%</b> of the DBC creator-side fee into the treasury. The treasury swaps it to
          USDC/SOL and <b>buys real Pokémon cards</b>; when fees cross a pack price, draw one from the escrow.
        </p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet to accrue simulated fees and pull. Pulls spend treasury gacha spins — buy spins below if this fails.</p>
      )}

      <label className="ow-field">
        <span>Creator-fee share → treasury</span>
        <input type="range" min={100} max={5000} step={100} value={feeBps} onChange={(e) => setFeeBps(Number(e.target.value))} />
        <small>{feeBps / 100}% of creator fee → treasury → real cards</small>
      </label>

      <div className="ow-acc">
        <div className="ow-acc-bar">
          <motion.div className="ow-acc-fill" animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        </div>
        <div className="ow-acc-meta">
          <span>Accrued: ${accrued.toFixed(2)} / ${PACK_PRICE_USDC}</span>
          {ready && <span className="ow-acc-ready">▲ PULL READY</span>}
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={accrue} disabled={ready}>Simulate swap fees (+$12.50)</button>
        <button className="ow-btn ow-btn-blue" onClick={pull} disabled={!ready || pulling || !publicKey}>
          {pulling ? 'Pulling…' : 'Pull a real card'}
        </button>
      </div>
      {won && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">✓ {won.cardName}</span>
          <span className="ow-prize-mint">{won.tier} · from {won.supplier}{won.nftMint ? ` · ${won.nftMint}` : ''}</span>
        </motion.div>
      )}
      {status && <p className="ow-mech-status">{status}</p>}
      <p className="ow-mech-net">cluster: {cluster} · spins available: {t.state?.spinCredits ?? 0}</p>
    </div>
  );
}

export const gachaFromFees: MechanicModule = { meta, Demo };
