'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import { listPhygitalsCards, type PhygitalsCard } from '../gacha/phygitals.js';

/**
 * Mechanic 7 — Card-NFT holder perks.
 *
 * Holding a specific Pokémon card NFT (e.g. a Charizard Phygitals cNFT) grants
 * whitelist / bonus allocation / reduced fees on SV151 launches. The gate is
 * REAL card-NFT ownership read via DAS — not SV151 token balance. UI: card-NFT
 * eligibility badge.
 */
const meta = {
  id: 'card-nft-holder-perks',
  name: 'Card-NFT holder perks',
  description: 'Holding a specific Pokémon card NFT grants whitelist / bonus allocation / reduced fees (DAS gate, not token).',
  category: 'gate' as const,
  requiresWallet: true,
};

const PERK_TIERS = [
  { collection: 'charizard', label: 'Charizard holder', perk: 'Whitelist + 2x bonus allocation', feeBps: 50 },
  { collection: 'blastoise', label: 'Blastoise holder', perk: 'Whitelist + 1.5x bonus allocation', feeBps: 100 },
  { collection: 'phygitals', label: 'Any Phygitals card', perk: 'Reduced launch fee (−50 bps)', feeBps: 150 },
];

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [cards, setCards] = useState<PhygitalsCard[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const check = async () => {
    if (!publicKey) return setErr('Connect a wallet first');
    setLoading(true);
    setErr(null);
    try {
      setCards(await listPhygitalsCards(publicKey));
    } catch (e) {
      setCards([]);
      setErr(e instanceof Error ? e.message : 'check failed');
    } finally {
      setLoading(false);
    }
  };

  const matched = (cards ?? []).filter((c) =>
    PERK_TIERS.some((t) => (c.name ?? '').toLowerCase().includes(t.collection)),
  );
  const best = matched.length > 0
    ? PERK_TIERS.find((t) => matched.some((c) => (c.name ?? '').toLowerCase().includes(t.collection)))!
    : null;

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">GATE · CARD-NFT</span>
        <h3>Card-NFT holder perks</h3>
        <p>Gate launches by REAL card-NFT ownership (DAS read), not SV151 token balance. Holders get whitelist, bonus allocation, or reduced fees.</p>
      </header>

      {!publicKey && (
        <p className="ow-empty">Connect a wallet to check DAS eligibility. No matching Charizard/Blastoise/Phygitals card → base fees apply.</p>
      )}

      <div className="ow-mech-actions">
        <button className="ow-btn ow-btn-blue" onClick={check} disabled={loading || !publicKey}>
          {loading ? 'Reading DAS…' : 'Check my card-NFT eligibility'}
        </button>
      </div>

      {cards && (
        <div className="ow-cards">
          <span>Phygitals cards found: {cards.length}</span>
          {matched.length === 0 ? (
            <p className="ow-empty">No perk-granting card NFTs in this wallet — base fees apply.</p>
          ) : (
            best && (
              <motion.div className="ow-prize" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                <span className="ow-prize-tier">✓ {best.label}</span>
                <span className="ow-mech-status">{best.perk} · launch fee {best.feeBps / 100}%</span>
              </motion.div>
            )
          )}
        </div>
      )}
      {err && <p className="ow-mech-status">{err}</p>}
      <p className="ow-mech-net">cluster: {cluster}</p>
    </div>
  );
}

export const cardNftHolderPerks: MechanicModule = { meta, Demo };
