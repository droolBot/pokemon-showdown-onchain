'use client';

import { Icon } from '@/components/Icon';
import { PAD_ON_DEVNET, QUOTE_SYMBOL } from '@/lib/launch/cluster';

/** Page header for /launch (`product`) and the mechanic hub on /launch-lab (`lab`). */
export function LaunchHero({ variant = 'product' }: { variant?: 'product' | 'lab' }) {
  if (variant === 'lab') {
    return (
      <section className="ow-hero">
        <h1 className="ow-title">Launch lab</h1>
        <p className="ow-lede">
          Every way a coin can be tied to real Pokémon cards, one page each: card reserves, collateral, gacha,
          raffles and graduation prizes. Coins pair against <strong>$SV151</strong> on Meteora’s Dynamic Bonding
          Curve.
        </p>
        <div className="ow-cta">
          <a href="#mechanics" className="ow-btn ow-btn-red"><Icon name="bolt" size={16} /> Browse mechanics</a>
          <a href="#arena-loop" className="ow-btn">Arena loop</a>
          <a href="#pools" className="ow-btn">Live pools</a>
        </div>
      </section>
    );
  }

  return (
    <section className="ow-hero">
      <h1 className="ow-title">Launch a Pokémon coin</h1>
      <p className="ow-lede">
        {PAD_ON_DEVNET ? (
          <>
            Pair a coin with <strong>test SOL</strong> on Meteora’s Dynamic Bonding Curve. Half of what it earns in
            trading fees buys real cards into its reserve. Everything runs on devnet, so nothing real is spent.
          </>
        ) : (
          <>
            Launch a coin paired against <strong>$SV151</strong> on Meteora’s Dynamic Bonding Curve. One form, one
            pool, signed by your wallet.
          </>
        )}
      </p>
      <div className="ow-cta">
        <a href="#form" className="ow-btn ow-btn-red"><Icon name="bolt" size={16} /> Launch against {QUOTE_SYMBOL}</a>
      </div>
    </section>
  );
}
