'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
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
  pairing: 'Launch ↔ card',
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
    <div className="ow ow-launch">
      <div className="ow-wrap">
        <LaunchHero variant="lab" />

        <section id="mechanics" className="ow-sec">
          <div className="ow-sec-head">
            <h2 className="ow-h2">Mechanics</h2>
          </div>
          <p className="ow-launch-lede">
            Each mechanic has its own page with a working demo, its treasury and, where it launches a token, the launch form.
          </p>

          {rows.map((row) => (
            <div key={row.cat} className="ow-hub-group">
              <h3 className="ow-hub-cat">{CATEGORY_LABEL[row.cat] ?? row.cat}</h3>
              <div className="ow-hub-grid">
                {row.routes.map((r, i) => {
                  return (
                    <motion.div
                      key={r.slug}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.02 }}
                    >
                      <Link href={`/launch-lab/${r.slug}`} className="ow-hub-card">
                        <span className="ow-hub-name">{r.mechanic.meta.name}</span>
                        <span className="ow-hub-desc">{r.mechanic.meta.description}</span>
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        <BattleLoopPanel />
        <PoolList />

        <footer className="ow-footer">
          <span>© {new Date().getFullYear()} Pokémon Showdown Onchain</span>
          <span>Built with Meteora, Collector Crypt, Phygitals, Tensor, Magic Eden and Switchboard</span>
        </footer>
      </div>
    </div>
  );
}
