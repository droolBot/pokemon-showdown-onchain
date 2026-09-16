'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { PublicKey } from '@solana/web3.js';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import {
  type GachaPoolConfig,
  type GachaPrizeTier,
  validateGachaPool,
  drawGachaPrize,
  GACHA_POOL_LAUNCH_COST_LAMPORTS,
} from '../gacha/opengacha-model.js';
import type { SpinResult } from '../launch/treasury.js';

/**
 * Mechanic 4 — OpenGacha-style pool stocked with REAL treasury-purchased cards.
 *
 * The launch's trading fees buy real Pokémon card NFTs (Collector Crypt / Tensor
 * / Magic Eden) into the treasury escrow. Those cards stock this gacha pool:
 * buyers pay to pull, a Switchboard VRF picks a tier, and the won real card
 * is transferred from escrow to the buyer ("keep the card or take the
 * buyback"). Pool launch ≈ 0.2 SOL. Value flows tokens → cards.
 */
const meta = {
  id: 'opengacha-card-pool',
  name: 'OpenGacha card pool',
  description: 'Pool stocked with real cards the treasury bought with trading fees; VRF draws; keep or take the buyback.',
  category: 'gacha' as const,
  requiresWallet: true,
};

const DEFAULT_TIERS: GachaPrizeTier[] = [
  { label: 'Common', weight: 60, prizeAssetId: 'common', standard: 'collector-crypt', buybackUsdc: 25 },
  { label: 'Rare', weight: 28, prizeAssetId: 'rare', standard: 'collector-crypt', buybackUsdc: 75 },
  { label: 'Holo', weight: 10, prizeAssetId: 'holo', standard: 'phygitals', buybackUsdc: 200 },
  { label: 'Charizard', weight: 2, prizeAssetId: 'charizard', standard: 'phygitals', buybackUsdc: 1500 },
];

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [pullPrice, setPullPrice] = useState(0.2); // SOL
  const [tiers] = useState<GachaPrizeTier[]>(DEFAULT_TIERS);
  const [drawn, setDrawn] = useState<GachaPrizeTier | null>(null);
  const [won, setWon] = useState<SpinResult | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [keep, setKeep] = useState<boolean | null>(null);

  const config: GachaPoolConfig = {
    authority: publicKey ? new PublicKey(publicKey) : new PublicKey('11111111111111111111111111111111111'),
    pullPrice: Math.round(pullPrice * 1e9),
    tiers,
    feeSplit: { launcherBps: 4000, treasuryBps: 2000, buybackReserveBps: 4000 },
    minPulls: 10,
  };
  const validation = validateGachaPool(config);

  const draw = async () => {
    setSpinning(true);
    setKeep(null);
    setDrawn(null);
    setWon(null);
    setTimeout(async () => {
      // Demo randomness; production uses Switchboard commit/reveal.
      const random = new Uint8Array(32);
      crypto.getRandomValues(random);
      const res = drawGachaPrize(config, random);
      setDrawn(res.tier);
      try {
        // Credit a gacha spin (VRF delivers a random real card bought by the treasury's fees).
        const spin = await t.creditSpin(publicKey!);
        setWon(spin);
      } catch {
        setWon(null);
      }
      setSpinning(false);
    }, 900);
  };

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GACHA · POOL</span>
        <h3>OpenGacha pool — real card prizes</h3>
        <p>The treasury's fees buy real cards that stock this pool. VRF draws distribute them; winner keeps the card or takes the USDC buyback. Launch ≈ {GACHA_POOL_LAUNCH_COST_LAMPORTS / 1e9} SOL.</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet to pull. Empty treasury spins show a keep/buyback prompt only after a successful credit.</p>
      )}

      <label className="ow-field">
        <span>Pull price (SOL)</span>
        <input type="number" value={pullPrice} min={0.05} step={0.05} onChange={(e) => setPullPrice(Number(e.target.value))} />
      </label>

      <div className="ow-tiers">
        {tiers.map((tt) => (
          <div key={tt.label} className="ow-tier">
            <span className="ow-tier-name">{tt.label}</span>
            <span className="ow-tier-w">{tt.weight}%</span>
            <span className="ow-tier-std">{tt.standard}</span>
            {tt.buybackUsdc && <span className="ow-tier-bb">buyback ${tt.buybackUsdc}</span>}
          </div>
        ))}
      </div>

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-blue" onClick={draw} disabled={spinning || !publicKey || !!validation}>
          {spinning ? 'Drawing…' : 'Pull (VRF)'}
        </button>
      </div>

      {drawn && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">{drawn.label} · {drawn.standard}</span>
          {won ? (
            keep === null ? (
              <div className="ow-mech-actions">
                <button className="ow-btn ow-btn-blue" onClick={() => setKeep(true)}>Keep the card</button>
                <button className="ow-btn ow-btn-ghost" onClick={() => setKeep(false)}>
                  Take buyback{drawn.buybackUsdc ? ` ($${drawn.buybackUsdc})` : ''}
                </button>
              </div>
            ) : (
              <span className="ow-mech-status">
                {keep ? `Card kept — "${won.cardName}" (${won.tier}) stays with you.` : 'Sold back for USDC; funds recycle to the treasury.'}
              </span>
            )
          ) : (
            <span className="ow-mech-status">No gacha spins available — buy spins in the treasury first.</span>
          )}
        </motion.div>
      )}
      {validation && <p className="ow-mech-status">config invalid: {validation}</p>}
      <p className="ow-mech-net">cluster: {cluster} · spins available: {t.state?.spinCredits ?? 0}</p>
    </div>
  );
}

export const opengachaCardPool: MechanicModule = { meta, Demo };
