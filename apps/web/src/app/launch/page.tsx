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
    <div className="pad">
      <PadNav />
      <LaunchHero />
      <LaunchForm />
      <p className="pad-note pad-end">
        Pools run on Meteora’s Dynamic Bonding Curve. <Link href="/launch-lab">See every launch mechanic</Link>
      </p>
    </div>
  );
}
