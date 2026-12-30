'use client';

import Link from 'next/link';
import { PadNav } from '@/components/pad/PadChrome';
import { LaunchHero } from '@/components/launch/LaunchHero';
import { BattleLoopPanel } from '@/components/launch/BattleLoopPanel';
import { PoolList } from '@/components/launch/PoolList';
import { MECHANIC_ROUTES, getMechanic } from '@/lib/launch/registry';
import '../launch/launch.css';

/**
 * /launch-lab — shadow mechanic HUB. Lists every launch↔card mechanic as an
 * equal-weight card linking to `/launch-lab/<slug>`. No form switching, no
 * selector, no headline mechanic. Numbering is globally unique across MECHANIC_ROUTES.
 */
const CATEGORY_ORDER = ['pairing', 'gacha', 'graduation', 'paired', 'raffle', 'gate'] as const;
const CATEGORY_LABEL: Record<string, string> = {
  pairing: 'Launch and card',
  gacha: 'Gacha rewards',
  graduation: 'Graduation',
  paired: 'Paired',
  raffle: 'Raffle',
  gate: 'Gating',
};

export default function LaunchHubPage() {
  const rows = CATEGORY_ORDER.map((cat) => ({
    cat,
    routes: MECHANIC_ROUTES.map((r) => ({ ...r, mechanic: getMechanic(r.id)! })).filter((x) => x.mechanic.meta.category === cat),
  })).filter((r) => r.routes.length > 0);

  return (
    <div className="pad">
      <PadNav />
      <LaunchHero variant="lab" />

      <section id="mechanics" className="lab-sec">
        <h2>Mechanics</h2>
        <p className="muted">
          Each mechanic has its own page with a working demo, its treasury and, where it launches a token, the launch form.
        </p>
        {rows.map((row) => (
          <div key={row.cat} className="lab-group">
            <h3>{CATEGORY_LABEL[row.cat] ?? row.cat}</h3>
            <ul>
              {row.routes.map((r) => (
                <li key={r.slug}>
                  <Link href={`/launch-lab/${r.slug}`} className="lab-link">
                    <b>{r.mechanic.meta.name}</b>
                    <span>{r.mechanic.meta.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <BattleLoopPanel />
      <PoolList />

      <p className="pad-note pad-end">Built with Meteora, Collector Crypt, Phygitals, Tensor, Magic Eden and Switchboard</p>
    </div>
  );
}
