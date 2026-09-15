'use client';

import { useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { LaunchHero } from '@/components/launch/LaunchHero';
import { LaunchForm } from '@/components/launch/LaunchForm';
import { MechanicSelector } from '@/components/launch/MechanicSelector';
import { PoolList } from '@/components/launch/PoolList';
import { useNetwork } from '@/components/Providers';
import { DEFAULT_MECHANIC_ID, type MechanicDemoProps } from '@/lib/launch/registry';
import './launch.css';

/**
 * /launch — the SV151 launchpad. Overworld (`.ow`) styled. Lets any connected
 * wallet launch a memecoin paired against SV151 on Meteora DBC, and demos all
 * 10 card-NFT mechanics.
 */
export default function LaunchPage() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const network = useNetwork();
  const cluster = network?.cluster ?? 'mainnet-beta';
  const [mechanicId, setMechanicId] = useState(DEFAULT_MECHANIC_ID);

  const demoProps: MechanicDemoProps = {
    publicKey: publicKey?.toBase58() ?? null,
    sendTransaction: (async (tx, conn) => {
      if (!sendTransaction) throw new Error('wallet cannot send transactions');
      return sendTransaction(tx as never, conn as never);
    }) as MechanicDemoProps['sendTransaction'],
    cluster,
  };

  // Keep `connection` referenced so the hook ordering is stable per wallet.
  void connection;

  return (
    <div className="ow ow-launch">
      <div className="ow-bg" aria-hidden><span className="ow-burst" /></div>

      <div className="ow-wrap">
        <div className="ow-strip">
          <div className="ow-strip-side"><span>Launch manual</span><span>Sector two</span></div>
          <div className="ow-strip-side"><span style={{ color: 'var(--ow-ink)' }}>SV151 QUOTE</span><span style={{ color: 'var(--ow-ink)' }}>DBC → DAMM v2</span></div>
        </div>

        <LaunchHero />

        <LaunchForm />

        <MechanicSelector
          selectedId={mechanicId}
          onSelect={setMechanicId}
          demoProps={demoProps}
        />

        <PoolList />

        <footer className="ow-footer">
          <span>© {new Date().getFullYear()} SV151 Launchpad · 16-bit edition</span>
          <span>Meteora DBC · Collector Crypt · Phygitals · Switchboard VRF</span>
        </footer>
      </div>
    </div>
  );
}
