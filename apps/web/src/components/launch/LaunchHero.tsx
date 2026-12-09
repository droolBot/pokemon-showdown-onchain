'use client';

import { motion } from 'framer-motion';
import { Icon } from '@/components/Icon';
import { useNetwork } from '@/components/Providers';
import { PAD_ON_DEVNET, QUOTE_SYMBOL } from '@/lib/launch/cluster';

/**
 * Overworld-styled hero for the /launch page. Same `.ow` language as the home
 * page: parchment, pixel display type, hard ink borders, offset shadows.
 * `variant="lab"` keeps the mechanic-hub copy on `/launch-lab`.
 */
export function LaunchHero({ variant = 'product' }: { variant?: 'product' | 'lab' }) {
  const network = useNetwork();
  const net = network?.mode === 'mainnet' ? 'MAINNET' : 'DEVNET';

  if (variant === 'lab') {
    return (
      <section className="ow-hero">
        <p className="ow-eyebrow">
          <span className="sq" /> SV151 LAUNCH LAB <span className="sep">//</span> METEORA DBC <span className="sep">//</span> <b>{net}</b> <span className="sep">//</span> REAL CARD NFT REWARDS
        </p>
        <h1 className="ow-title">
          LAUNCH<span className="dot" />LAB<span className="period">.</span>
        </h1>
        <p className="ow-lede">
          Spin up a memecoin paired against <strong>$SV151</strong> on Meteora’s Dynamic Bonding Curve. Every
          mechanic is its own page — card reserves, collateral, gacha, raffles, graduation prizes — all
          equal weight, all wired to <strong>real Pokémon card NFTs</strong> (Collector Crypt + Phygitals).
        </p>
        <motion.div
          className="ow-cta"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <a href="#mechanics" className="ow-btn ow-btn-red"><Icon name="bolt" size={16} /> Pick a mechanic</a>
          <a href="#arena-loop" className="ow-btn ow-btn-ghost"><Icon name="sword" size={16} /> Arena loop</a>
          <a href="#pools" className="ow-btn ow-btn-blue"><Icon name="swap" size={16} /> Live SV151 pools</a>
        </motion.div>
      </section>
    );
  }

  return (
    <section className="ow-hero">
      <p className="ow-eyebrow">
        <span className="sq" /> POKÉMON LAUNCHPAD <span className="sep">//</span> METEORA DBC <span className="sep">//</span> <b>{PAD_ON_DEVNET ? 'DEVNET' : net}</b> <span className="sep">//</span> PAIRED VS {QUOTE_SYMBOL}
      </p>
      <h1 className="ow-title">
        LAUNCH<span className="dot" />PAD<span className="period">.</span>
      </h1>
      <p className="ow-lede">
        {PAD_ON_DEVNET ? (
          <>
            Launch a Pokémon coin paired with <strong>test SOL</strong> on Meteora’s Dynamic Bonding Curve. Half
            of what it earns in fees buys real cards into its reserve — all on devnet, nothing real is spent.
          </>
        ) : (
          <>
            Connect a wallet and launch a memecoin paired against <strong>$SV151</strong> on Meteora’s Dynamic
            Bonding Curve. Quote mint is locked to SV151 — one form, one pool.
          </>
        )}
      </p>
      <motion.div
        className="ow-cta"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <a href="#form" className="ow-btn ow-btn-red"><Icon name="bolt" size={16} /> Launch vs {QUOTE_SYMBOL}</a>
      </motion.div>
    </section>
  );
}
