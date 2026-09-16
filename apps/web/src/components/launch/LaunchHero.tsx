'use client';

import { motion } from 'framer-motion';
import { Icon } from '@/components/Icon';
import { useNetwork } from '@/components/Providers';

/**
 * Overworld-styled hero for the /launch page. Same `.ow` language as the home
 * page: parchment, pixel display type, hard ink borders, offset shadows.
 */
export function LaunchHero() {
  const network = useNetwork();
  const net = network?.mode === 'mainnet' ? 'MAINNET' : 'DEVNET';

  return (
    <section className="ow-hero">
      <p className="ow-eyebrow">
        <span className="sq" /> SV151 LAUNCHPAD <span className="sep">//</span> METEORA DBC <span className="sep">//</span> <b>{net}</b> <span className="sep">//</span> REAL CARD NFT REWARDS
      </p>
      <h1 className="ow-title">
        LAUNCH<span className="dot" />PAD<span className="period">.</span>
      </h1>
      <p className="ow-lede">
        Spin up a memecoin paired against <strong>$SV151</strong> on Meteora’s Dynamic Bonding Curve. Every
        mechanic is its own page — collateral, gacha, raffles, fractionalization, graduation prizes — all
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
