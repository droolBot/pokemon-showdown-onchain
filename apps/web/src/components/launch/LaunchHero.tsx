import { PageHero } from '@/components/ui';
import { PAD_ON_DEVNET } from '@/lib/launch/cluster';

/** Page header for /launch (`product`) and the mechanic hub on /launch-lab (`lab`). */
export function LaunchHero({ variant = 'product' }: { variant?: 'product' | 'lab' }) {
  if (variant === 'lab') {
    return (
      <PageHero
        title="Launch lab"
        subtitle={
          <>
            Every way a coin can be tied to real Pokémon cards, one page each: card reserves, collateral, gacha,
            raffles and graduation prizes. Coins pair against <strong>$SV151</strong> on Meteora’s Dynamic Bonding
            Curve.
          </>
        }
        actions={
          <>
            <a href="#mechanics" className="btn">Browse mechanics</a>
            <a href="#arena-loop" className="btn">Arena loop</a>
            <a href="#pools" className="btn">Live pools</a>
          </>
        }
      />
    );
  }

  return (
    <PageHero
      title="Launch a Pokémon coin"
      subtitle={
        PAD_ON_DEVNET ? (
          <>
            Pair a coin with <strong>test SOL</strong> on Meteora’s Dynamic Bonding Curve. Half of what it earns in
            trading fees buys cards into its reserve. Everything runs on devnet, so nothing real is spent.
          </>
        ) : (
          <>
            Launch a coin paired against <strong>$SV151</strong> on Meteora’s Dynamic Bonding Curve. One form, one
            pool, signed by your wallet.
          </>
        )
      }
    />
  );
}
