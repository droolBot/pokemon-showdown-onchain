'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { useTreasury } from '../launch/useTreasury.js';
import type { ManualPrize, MarketplaceListing } from '../launch/treasury.js';

/**
 * Mechanic 9 — NFT-paired memecoin (escrow collateral, NOT a pool leg).
 *
 * The launch's fees buy a real Pokémon card NFT that is escrowed in a PDA
 * backing the fungible token (a redemption claim); the token trades
 * fungible↔SV151 on DBC. The NFT is NEVER in the pool — DBC pairs
 * fungible↔fungible. Holders win the escrowed card on graduation or earn a
 * fee share. Value flows tokens → cards. UI: buy/escrow a card → pair it to
 * the launch → holders win it.
 */
const meta = {
  id: 'nft-paired-memecoin',
  name: 'NFT-paired memecoin',
  description: 'Escrow a real card backing the fungible token (not a pool leg); holders win it on graduation or earn a fee share.',
  category: 'paired' as const,
  requiresWallet: true,
};

type RewardMode = 'fee-share' | 'winner-takes-card';

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const t = useTreasury(cluster);
  const [rewardMode, setRewardMode] = useState<RewardMode>('fee-share');
  const [feeShareBps, setFeeShareBps] = useState(2000); // 20% of creator fee → buys the card
  const [paired, setPaired] = useState<ManualPrize | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const available = (t.state?.manualPrizes ?? []).slice(0, 6);

  const buyAndPair = async (listing?: MarketplaceListing) => {
    if (!publicKey) return setErr('Connect a wallet first');
    setBusy(true);
    setErr(null);
    try {
      if (listing) {
        const prize = await t.buyMarketplaceCard(listing);
        setPaired(prize);
      } else {
        setErr('Pick a card to escrow, or buy one into the treasury first.');
      }
    } catch (e) {
      setErr(e instanceof Error ? `${e.message} — fund the treasury first.` : 'pair failed');
    } finally {
      setBusy(false);
    }
  };

  const pairExisting = (p: ManualPrize) => setPaired(p);

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRED · ESCROW</span>
        <h3>NFT-paired memecoin</h3>
        <p>The launch’s fees buy a real card and escrow it in a PDA backing the fungible token (NOT a pool leg — DBC is fungible↔fungible). Holders win it on graduation or earn a fee share.</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet to escrow a card as collateral (not a DBC pool leg). Buy one into the treasury if none are listed.</p>
      )}

      <div className="ow-seg">
        <button className={rewardMode === 'fee-share' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setRewardMode('fee-share')}>Fee share to holders</button>
        <button className={rewardMode === 'winner-takes-card' ? 'ow-btn ow-btn-blue' : 'ow-btn ow-btn-ghost'} onClick={() => setRewardMode('winner-takes-card')}>Winner takes card</button>
      </div>

      {rewardMode === 'fee-share' && (
        <label className="ow-field">
          <span>Creator-fee share → buy & escrow the card</span>
          <input type="range" min={500} max={5000} step={100} value={feeShareBps} onChange={(e) => setFeeShareBps(Number(e.target.value))} />
          <small>{feeShareBps / 100}% of creator fee buys & escrows a real card</small>
        </label>
      )}

      {available.length === 0 && (
        <p className="ow-empty">No treasury manual prizes yet. Use the button below to buy a demo card into escrow, or fund the treasury first.</p>
      )}

      {available.length > 0 && (
        <div className="ow-cards">
          <span>Treasury manual prizes available to escrow:</span>
          {available.map((c) => (
            <button key={c.id} className="ow-card-pick" onClick={() => pairExisting(c)}>
              <span>{c.name}</span>
              <span className="ow-tier-std">{c.supplier}</span>
            </button>
          ))}
        </div>
      )}

      <div className="ow-mech-actions">
        <button
          className="ow-btn ow-btn-blue"
          onClick={() => buyAndPair({ supplier: 'magic-eden', mint: `CC-PAIR-${Date.now()}`, name: 'Paired card', priceUsd: 100 })}
          disabled={busy || !publicKey}
        >
          {busy ? 'Escrowing…' : paired ? 'Escrow another card' : 'Treasury buys a card & escrows it'}
        </button>
      </div>

      {paired && (
        <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <span className="ow-prize-tier">{paired.name} escrowed (collateral)</span>
          <span className="ow-mech-status">
            Card NFT {paired.mint} escrowed in a PDA backing the fungible token. The token trades fungible↔SV151 on DBC; the NFT is never a pool leg.
            {rewardMode === 'fee-share'
              ? ' Holders earn a fee share; the escrowed card stays locked.'
              : ' Top buyer at graduation wins the escrowed card.'}
          </span>
        </motion.div>
      )}
      {err && <p className="ow-mech-status">{err}</p>}
      <p className="ow-mech-net">cluster: {cluster} · manual prizes: {available.length}</p>
    </div>
  );
}

export const nftPairedMemecoin: MechanicModule = { meta, Demo };
