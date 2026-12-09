'use client';

import Link from 'next/link';
import { LaunchHero } from '@/components/launch/LaunchHero';
import { LaunchForm } from '@/components/launch/LaunchForm';
import { PadNav } from '@/components/pad/PadChrome';
import { LAUNCH_CLUSTER, QUOTE_SYMBOL } from '@/lib/launch/cluster';
import './launch.css';

/**
 * /launch — product launch: connect wallet and spin up a memecoin paired
 * against the pad's quote (test SOL on devnet, SV151 on mainnet) on Meteora DBC. Mechanic demos live at `/launch-lab`.
 */
export default function LaunchPage() {
  return (
    <div className="ow ow-launch">
      <div className="ow-bg" aria-hidden><span className="ow-burst" /></div>

      <div className="ow-wrap">
        <PadNav />
        <div className="ow-strip">
          <div className="ow-strip-side"><span>Launch pad</span><span>paired vs {QUOTE_SYMBOL}</span></div>
          <div className="ow-strip-side"><span style={{ color: 'var(--ow-ink)' }}>{QUOTE_SYMBOL} QUOTE</span><span style={{ color: 'var(--ow-ink)' }}>{LAUNCH_CLUSTER === 'devnet' ? 'DEVNET' : 'MAINNET'}</span></div>
        </div>

        <LaunchHero />
        <LaunchForm />

        <footer className="ow-footer">
          <span>© {new Date().getFullYear()} Pokémon Launchpad · 16-bit edition</span>
          <span>Meteora DBC · <Link href="/launch-lab">Lab</Link></span>
        </footer>
      </div>
    </div>
  );
}
