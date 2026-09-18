'use client';

import Link from 'next/link';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Icon } from '@/components/Icon';
import { useNetwork } from '@/components/Providers';
import type { MechanicDemoProps } from '@/lib/launch/registry';
import {
  adjacentMechanicRoutes,
  getMechanic,
  getMechanicBySlug,
  mechanicNumber,
  MECHANIC_ROUTES,
} from '@/lib/launch/registry';
import { TreasuryPanel } from './TreasuryPanel';
import { RevenuePanel } from './RevenuePanel';
import { LaunchForm } from './LaunchForm';

/**
 * MechanicPage — shared full-page layout for a single mechanic. Looks up the
 * module by slug on the client so the server route never serializes Demo fns.
 */
export function MechanicPage({ slug }: { slug: string }) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const network = useNetwork();
  const mechanic = getMechanicBySlug(slug);
  const cluster = network?.cluster ?? 'mainnet-beta';
  const n = mechanicNumber(slug);
  const { prev, next } = adjacentMechanicRoutes(slug);
  const prevMeta = prev ? getMechanic(prev.id)?.meta : undefined;
  const nextMeta = next ? getMechanic(next.id)?.meta : undefined;

  const demoProps: MechanicDemoProps = {
    publicKey: publicKey?.toBase58() ?? null,
    sendTransaction: (async (tx, conn) => {
      if (!sendTransaction) throw new Error('wallet cannot send transactions');
      return sendTransaction(tx as never, conn as never);
    }) as MechanicDemoProps['sendTransaction'],
    cluster,
  };

  void connection;

  if (!mechanic) {
    return (
      <div className="ow ow-launch">
        <p className="ow-empty">Unknown mechanic slug.</p>
      </div>
    );
  }

  const Demo = mechanic.Demo;
  const showLaunchForm = mechanic.meta.category === 'pairing' && slug !== 'fractionalize';

  return (
    <div className="ow ow-launch ow-mechanic-page">
      <div className="ow-bg" aria-hidden><span className="ow-burst" /></div>
      <div className="ow-wrap">
        <div className="ow-strip">
          <div className="ow-strip-side">
            <Link href="/launch-lab" className="ow-back">← All mechanics</Link>
          </div>
          <div className="ow-strip-side">
            <span style={{ color: 'var(--ow-ink)' }}>
              {String(n).padStart(2, '0')} / {String(MECHANIC_ROUTES.length).padStart(2, '0')}
            </span>
            <span style={{ color: 'var(--ow-ink)' }}>/{slug}</span>
          </div>
        </div>

        <section className="ow-sec ow-mechanic-hero">
          <p className="ow-eyebrow">
            <span className="sq" /> {mechanic.meta.category.toUpperCase()} <span className="sep">//</span> <b>{mechanic.meta.name}</b>
          </p>
          <h1 className="ow-title ow-title-sm">{mechanic.meta.name}<span className="period">.</span></h1>
          <p className="ow-lede">{mechanic.meta.description}</p>
        </section>

        <nav className="ow-sib" aria-label="Other mechanics">
          {prev && prevMeta ? (
            <Link href={`/launch-lab/${prev.slug}`} className="ow-sib-link">
              ← {prevMeta.name}
            </Link>
          ) : <span />}
          {next && nextMeta ? (
            <Link href={`/launch-lab/${next.slug}`} className="ow-sib-link">
              {nextMeta.name} →
            </Link>
          ) : <span />}
        </nav>

        {mechanic.meta.requiresWallet && !publicKey && (
          <p className="ow-empty">
            Connect a Solana wallet from the nav to run this demo. You can still read the flow below.
            {' '}<Link href="/login">Sign in →</Link>
          </p>
        )}

        <section className="ow-sec">
          <div className="ow-mech-stage">
            <Demo {...demoProps} />
          </div>
        </section>

        {showLaunchForm && <LaunchForm embedded />}

        <TreasuryPanel cluster={cluster} />
        <RevenuePanel cluster={cluster} />

        <div className="ow-mech-actions ow-back-row">
          <Link href="/launch-lab" className="ow-btn ow-btn-ghost"><Icon name="link" size={14} /> Back to all mechanics</Link>
        </div>

        <footer className="ow-footer">
          <span>© {new Date().getFullYear()} SV151 Launchpad · 16-bit edition</span>
          <span>Meteora DBC · Collector Crypt · Phygitals · Tensor · Magic Eden</span>
        </footer>
      </div>
    </div>
  );
}
