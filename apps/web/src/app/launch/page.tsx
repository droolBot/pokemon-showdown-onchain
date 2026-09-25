'use client';

import Link from 'next/link';
import { useNetwork } from '@/components/Providers';
import { LaunchHero } from '@/components/launch/LaunchHero';
import { LaunchForm } from '@/components/launch/LaunchForm';
import { PadNav } from '@/components/pad/PadChrome';
import './launch.css';

/**
 * /launch — product launch: connect wallet and spin up a memecoin paired
 * against SV151 on Meteora DBC. Mechanic demos live at `/launch-lab`.
 */
export default function LaunchPage() {
  const network = useNetwork();
  const cluster = network?.cluster ?? 'mainnet-beta';

  return (
    <div className="ow ow-launch">
      <div className="ow-bg" aria-hidden><span className="ow-burst" /></div>

      <div className="ow-wrap">
        <PadNav />
        <div className="ow-strip">
          <div className="ow-strip-side"><span>Launch pad</span><span>paired vs SV151</span></div>
          <div className="ow-strip-side"><span style={{ color: 'var(--ow-ink)' }}>SV151 QUOTE</span><span style={{ color: 'var(--ow-ink)' }}>{cluster.toUpperCase()}</span></div>
        </div>

        <LaunchHero />
        <LaunchForm />

        <footer className="ow-footer">
          <span>© {new Date().getFullYear()} SV151 Launchpad · 16-bit edition</span>
          <span>Meteora DBC · <Link href="/launch-lab">Lab</Link></span>
        </footer>
      </div>
    </div>
  );
}
