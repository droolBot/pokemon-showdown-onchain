'use client';

import Link from 'next/link';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Icon } from '@/components/Icon';
import { useNetwork } from '@/components/Providers';
import type { MechanicModule, MechanicDemoProps } from '@/lib/launch/registry';
import { TreasuryPanel } from './TreasuryPanel';
import { RevenuePanel } from './RevenuePanel';

/**
 * MechanicPage — the shared full-page layout for a single mechanic. Each
 * mechanic gets its own route (`/launch/<slug>`); this wraps that mechanic's
 * `Demo` in an overworld-styled page with a back-to-hub link, the shared
 * treasury + revenue context, and the wallet demo props the Demo needs.
 */
export function MechanicPage({ mechanic, slug }: { mechanic: MechanicModule; slug: string }) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const network = useNetwork();
  const cluster = network?.cluster ?? 'mainnet-beta';
  const Demo = mechanic.Demo;

  const demoProps: MechanicDemoProps = {
    publicKey: publicKey?.toBase58() ?? null,
    sendTransaction: (async (tx, conn) => {
      if (!sendTransaction) throw new Error('wallet cannot send transactions');
      return sendTransaction(tx as never, conn as never);
    }) as MechanicDemoProps['sendTransaction'],
    cluster,
  };

  void connection;

  return (
    <div className="ow ow-launch ow-mechanic-page">
      <div className="ow-bg" aria-hidden><span className="ow-burst" /></div>
      <div className="ow-wrap">
        <div className="ow-strip">
          <div className="ow-strip-side">
            <Link href="/launch" className="ow-back">← All mechanics</Link>
          </div>
          <div className="ow-strip-side">
            <span style={{ color: 'var(--ow-ink)' }}>SV151 LAUNCHPAD</span>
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

        <section className="ow-sec">
          <Demo {...demoProps} />
        </section>

        <TreasuryPanel cluster={cluster} />
        <RevenuePanel cluster={cluster} />

        <div className="ow-mech-actions ow-back-row">
          <Link href="/launch" className="ow-btn ow-btn-ghost"><Icon name="link" size={14} /> Back to all mechanics</Link>
        </div>

        <footer className="ow-footer">
          <span>© {new Date().getFullYear()} SV151 Launchpad · 16-bit edition</span>
          <span>Meteora DBC · Collector Crypt · Phygitals · Tensor · Magic Eden</span>
        </footer>
      </div>
    </div>
  );
}
