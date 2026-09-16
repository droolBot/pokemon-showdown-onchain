'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import type { SpinResult } from '../launch/treasury.js';

/**
 * Mechanic 5 — Graduation prize (real card from the treasury).
 *
 * On DBC→DAMM v2 graduation, the launch's accumulated trading fees buy a real
 * Pokémon card NFT (Collector Crypt / Tensor / Magic Eden) into the treasury
 * escrow, then award it to the launcher OR raffle it among early buyers via
 * Switchboard VRF. Value flows tokens → cards. UI: graduation progress + prize reveal.
 */
const meta = {
  id: 'graduation-prize',
  name: 'Graduation prize',
  description: 'On graduation, the treasury buys a real card with fees and awards it to the launcher or raffles it to early buyers via VRF.',
  category: 'graduation' as const,
  requiresWallet: true,
};

type AwardMode = 'launcher' | 'raffle';

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [mode, setMode] = useState<AwardMode>('launcher');
  const [progress, setProgress] = useState(35); // % to graduation
  const [won, setWon] = useState<SpinResult | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const graduated = progress >= 100;
  const advance = () => setProgress((p) => Math.min(100, p + 15));

  const reveal = async () => {
    if (!publicKey) return setRevealed('Connect a wallet first');
    if (!graduated) return setRevealed('Pool has not graduated yet');
    setBusy(true);
    setRevealed(null);
    setWon(null);
    try {
      // The treasury's fees buy gacha spins — credit one to the winner (VRF delivers a random real card).
      const spin = await t.creditSpin(publicKey!);
      setWon(spin);
      setRevealed(
        mode === 'launcher'
          ? `Launcher awarded "${spin.cardName}" (${spin.tier}) — a gacha spin bought by the launch's fees.`
          : `Early-buyer raffle (Switchboard VRF) → a buyer won "${spin.cardName}" (${spin.tier}).`,
      );
    } catch (e) {
      setRevealed(e instanceof Error ? `${e.message} — fund the treasury first.` : 'reveal failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GRADUATION · PRIZE</span>
        <h3>Graduation → real card</h3>
        <p>When the DBC pool graduates to DAMM v2, the launch's fees buy a real Pokémon card and drop it on the launcher — or raffle it to early buyers via Switchboard VRF.</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet. Advance the curve to 100%, then reveal. DAMM v2 migration is not available on localnet.</p>
      )}

      <div className="ow-seg">
        <button className={mode === 'launcher' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setMode('launcher')}>To launcher</button>
        <button className={mode === 'raffle' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setMode('raffle')}>Raffle to early buyers</button>
      </div>

      <div className="ow-grad">
        <div className="ow-grad-bar">
          <motion.div className="ow-grad-fill" animate={{ width: `${progress}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        </div>
        <div className="ow-grad-meta">
          <span>Graduation progress: {progress}%</span>
          {graduated && <span className="ow-acc-ready">★ GRADUATED</span>}
        </div>
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-ghost" onClick={advance} disabled={graduated}>Advance curve (+15%)</button>
        <button className="ow-btn ow-btn-blue" onClick={reveal} disabled={busy || !graduated || !publicKey}>
          {busy ? 'Revealing…' : 'Reveal prize'}
        </button>
      </div>

      {won && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">✓ {won.cardName}</span>
          <span className="ow-prize-mint">{won.tier} · from {won.supplier}{won.nftMint ? ` · ${won.nftMint}` : ''}</span>
        </motion.div>
      )}
      {revealed && <p className="ow-mech-status">{revealed}</p>}
      <p className="ow-mech-net">cluster: {cluster} · spins available: {t.state?.spinCredits ?? 0}</p>
    </div>
  );
}

export const graduationPrize: MechanicModule = { meta, Demo };
