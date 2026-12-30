'use client';

import Link from 'next/link';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PageHero } from '@/components/ui';
import { useNetwork, useSession } from '@/components/Providers';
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
  const { signedIn } = useSession();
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
      <div className="pad">
        <p className="muted">Unknown mechanic slug.</p>
      </div>
    );
  }

  const Demo = mechanic.Demo;
  const showLaunchForm = mechanic.meta.category === 'pairing';

  return (
    <div className="pad">
      <nav className="lab-nav" aria-label="Mechanics">
        <Link href="/launch-lab">All mechanics</Link>
        <span>{n} of {MECHANIC_ROUTES.length}</span>
        {prev && prevMeta && <Link href={`/launch-lab/${prev.slug}`} rel="prev"><ChevronLeft size={18} aria-hidden /><i>{prevMeta.name}</i></Link>}
        {next && nextMeta && <Link href={`/launch-lab/${next.slug}`} rel="next"><i>{nextMeta.name}</i><ChevronRight size={18} aria-hidden /></Link>}
      </nav>
      <PageHero title={mechanic.meta.name} subtitle={mechanic.meta.description} />

      {mechanic.meta.requiresWallet && !publicKey && (
        <p className="alert">
          Connect a Solana wallet from the nav to run this demo. You can still read the flow below.{' '}
          {!signedIn && <Link href={`/login?next=${encodeURIComponent(`/launch-lab/${slug}`)}`}>Sign in</Link>}
        </p>
      )}

      <section className="panel lab-stage">
        <Demo {...demoProps} />
      </section>

      {showLaunchForm && <LaunchForm embedded />}

      <TreasuryPanel cluster={cluster} />
      <RevenuePanel cluster={cluster} />

      <p className="pad-end"><Link href="/launch-lab" className="btn">Back to all mechanics</Link></p>
      <p className="pad-note">Built with Meteora, Collector Crypt, Phygitals, Tensor and Magic Eden</p>
    </div>
  );
}
