'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PadFrame, shortKey } from '@/components/pad/PadChrome';
import { solscanUrl } from '@/lib/launch/cluster';

type Status = {
  configSet: boolean;
  config: string | null;
  quoteMint: string;
  treasury: string;
  dbcProgram: string;
  cluster: string;
};

export default function SecurityPage() {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    fetch('/api/launch/status').then((r) => r.json()).then(setStatus).catch(() => setStatus(null));
  }, []);
  return (
    <PadFrame title="What signs what" lede="How to check the pad before you sign a launch.">
      <div className="pad-prose">
        <h2>Launch transaction</h2>
        <p>Your wallet is the payer and the pool creator. The server creates the base mint, partial-signs that mint, and returns the transaction. You never receive a mint private key, and the form does not send one. The server broadcasts the transaction only after you sign.</p>
        <h2>Config</h2>
        <p>One PoolConfig is shared by every coin. <code>createConfig</code> is an admin action (<code>POST /api/launch/config</code> with <code>LAUNCHPAD_ADMIN_SECRET</code>, signed by <code>LAUNCHPAD_AUTHORITY</code>). The launch form cannot create a config. If the pubkey is unset, launch is refused.</p>
        {!status && <p className="muted">Loading addresses…</p>}
        {status && (
          <dl className="pad-addrs">
            <div><dt>Cluster</dt><dd>{status.cluster}</dd></div>
            <div><dt>DBC program</dt><dd><a href={solscanUrl('account', status.dbcProgram)} target="_blank" rel="noreferrer">{status.dbcProgram}</a></dd></div>
            <div><dt>Quote mint</dt><dd><a href={solscanUrl('token', status.quoteMint)} target="_blank" rel="noreferrer">{status.quoteMint}</a></dd></div>
            <div><dt>Treasury / fee claimer</dt><dd><a href={solscanUrl('account', status.treasury)} target="_blank" rel="noreferrer">{status.treasury}</a></dd></div>
            <div><dt>PoolConfig</dt><dd>{status.config ? <a href={solscanUrl('account', status.config)} target="_blank" rel="noreferrer">{status.config}</a> : 'Not set — launch will not send a transaction'}</dd></div>
          </dl>
        )}
        <h2>Check it yourself</h2>
        <ul>
          <li>On Solscan, the PoolConfig account should be owned by the DBC program. {status?.config ? `It is ${shortKey(status.config)}.` : 'It does not exist in this build yet.'}</li>
          <li>Before you approve a launch, the wallet simulation should show a pool create, not a new config account you do not expect.</li>
          <li>Fee claimer and leftover receiver are the treasury above.</li>
        </ul>
        <p>See also <Link href="/docs/launchpad/overview">how it works</Link>.</p>
      </div>
    </PadFrame>
  );
}
