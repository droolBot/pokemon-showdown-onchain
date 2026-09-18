'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { useNetwork } from '@/components/Providers';
import { LaunchHero } from '@/components/launch/LaunchHero';
import { BattleLoopPanel } from '@/components/launch/BattleLoopPanel';
import { PoolList } from '@/components/launch/PoolList';
import { MECHANIC_ROUTES, getMechanic, mechanicNumber } from '@/lib/launch/registry';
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
  const network = useNetwork();
  const cluster = network?.cluster ?? 'mainnet-beta';

  const rows = CATEGORY_ORDER.map((cat) => ({
    cat,
    routes: MECHANIC_ROUTES.map((r) => ({ ...r, mechanic: getMechanic(r.id)! })).filter((x) => x.mechanic.meta.category === cat),
  })).filter((r) => r.routes.length > 0);

  return (
    <div className="ow ow-launch">
      <div className="ow-bg" aria-hidden><span className="ow-burst" /></div>

      <div className="ow-wrap">
        <div className="ow-strip">
          <div className="ow-strip-side"><span>Launch manual</span><span>{MECHANIC_ROUTES.length} mechanics · equal weight</span></div>
          <div className="ow-strip-side"><span style={{ color: 'var(--ow-ink)' }}>SV151 QUOTE</span><span style={{ color: 'var(--ow-ink)' }}>{cluster.toUpperCase()}</span></div>
        </div>

        <LaunchHero variant="lab" />

        <section id="mechanics" className="ow-sec">
          <div className="ow-sec-head">
            <span className="ow-sec-kicker">■ MECHANICS</span>
            <h2 className="ow-h2">Every launch ↔ card mechanic</h2>
            <span className="ow-rule" />
          </div>
          <p className="ow-launch-lede">
            Each launch type is its own first-class page with a demo, treasury, and (where it launches a token) a DBC form. Pick any — no switching, no lock-in.
          </p>

          {rows.map((row) => (
            <div key={row.cat} className="ow-hub-group">
              <h3 className="ow-hub-cat">{CATEGORY_LABEL[row.cat] ?? row.cat}</h3>
              <div className="ow-hub-grid">
                {row.routes.map((r, i) => {
                  const n = mechanicNumber(r.slug);
                  return (
                    <motion.div
                      key={r.slug}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.02 }}
                    >
                      <Link href={`/launch-lab/${r.slug}`} className="ow-hub-card">
                        <span className="ow-hub-n">{String(n).padStart(2, '0')}</span>
                        <span className="ow-hub-name">{r.mechanic.meta.name}</span>
                        <span className="ow-hub-desc">{r.mechanic.meta.description}</span>
                        <span className="ow-hub-go">Open →</span>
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
          <span>© {new Date().getFullYear()} SV151 Launchpad · 16-bit edition</span>
          <span>Meteora DBC · Collector Crypt · Phygitals · Tensor · Magic Eden · Switchboard VRF</span>
        </footer>
      </div>
    </div>
  );
}
