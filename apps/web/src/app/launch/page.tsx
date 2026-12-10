'use client';

import Link from 'next/link';
import { LaunchHero } from '@/components/launch/LaunchHero';
import { LaunchForm } from '@/components/launch/LaunchForm';
import { PadNav } from '@/components/pad/PadChrome';
import './launch.css';

/**
 * /launch — product launch: connect wallet and spin up a memecoin paired
 * against the pad's quote (test SOL on devnet, SV151 on mainnet) on Meteora DBC. Mechanic demos live at `/launch-lab`.
 */
export default function LaunchPage() {
  return (
    <div className="ow ow-launch">
      <div className="ow-wrap">
        <PadNav />

        <LaunchHero />
        <LaunchForm />

        <footer className="ow-footer">
          <span>© {new Date().getFullYear()} Pokémon Showdown Onchain</span>
          <span>Pools run on Meteora’s Dynamic Bonding Curve. <Link href="/launch-lab">See every launch mechanic</Link></span>
        </footer>
      </div>
    </div>
  );
}
