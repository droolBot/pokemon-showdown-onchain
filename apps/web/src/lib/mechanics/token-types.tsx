'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { MechanicModule, MechanicDemoProps } from '../launch/types.js';
import {
  TOKEN_GACHA_POOLS,
  gachaPoolForSymbol,
  type TokenType,
} from '../launch/tokenType.js';

/**
 * CORE — Token types as a gacha-pool selector (launch↔card bridge).
 *
 * A token's Pokémon type chooses which card-type gacha pool the treasury buys
 * spins from for that launch's rewards: Fire token → Fire Pokémon cards,
 * Water → Water cards, etc. So picking a token type = picking the TYPE of real
 * card you can win. In the arena, only the CARD's own type matters — token
 * type is purely a launchpad/gacha mechanic.
 */
const meta = {
  id: 'token-types',
  name: 'Token types = gacha pool',
  description: 'A token’s type selects which card-type gacha pool its rewards draw from (Fire token → Fire cards). Launch↔card bridge.',
  category: 'pairing' as const,
  requiresWallet: true,
};

function Demo({ publicKey, cluster }: MechanicDemoProps) {
  const [symbol, setSymbol] = useState('FOX');
  const [type, setType] = useState<TokenType>('Fire');
  const pool = TOKEN_GACHA_POOLS.find((p) => p.type === type)!;

  return (
    <div className="ow-mech">
      <header className="ow-mech-head">
        <span className="ow-mech-tag">PAIRING · TYPE POOL</span>
        <h3>Token type = gacha pool</h3>
        <p>
          A token’s Pokémon type chooses which card-type gacha pool the treasury buys spins from. Fire token → Fire cards, Water → Water cards.
          Picking a token type = picking the TYPE of real card you can win. (In the arena, only the card’s own type matters.)
        </p>
      </header>

      <label className="ow-field">
        <span>Token symbol</span>
        <input value={symbol} onChange={(e) => { setSymbol(e.target.value.toUpperCase()); setType(gachaPoolForSymbol(e.target.value.toUpperCase()).type); }} maxLength={10} />
        <small>Deterministic type per launch — drives the gacha pool.</small>
      </label>

      <div className="ow-type-pools">
        {TOKEN_GACHA_POOLS.map((p) => (
          <button
            key={p.type}
            className={`ow-type-pool ${type === p.type ? 'sel' : ''}`}
            style={{ borderColor: type === p.type ? p.color : undefined }}
            onClick={() => setType(p.type)}
          >
            <span className="ow-type-chip" style={{ background: p.color }}>{p.type}</span>
            <span className="ow-type-label">{p.label}</span>
            <span className="ow-type-filter">TCG filter: {p.cardFilter}</span>
          </button>
        ))}
      </div>

      <motion.div className="ow-prize" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        <span className="ow-prize-tier">{symbol || 'FOX'} → {pool.label}</span>
        <span className="ow-mech-status">
          This launch’s gacha pulls from the <b style={{ color: pool.color }}>{pool.label}</b> pool. The treasury buys spins that draw {pool.cardFilter} from Collector Crypt.
        </span>
      </motion.div>

      <p className="ow-mech-net">cluster: {cluster} · wallet: {publicKey ? 'connected' : 'none'}</p>
    </div>
  );
}

export const tokenTypes: MechanicModule = { meta, Demo };
