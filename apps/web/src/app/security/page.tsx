'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PadFrame, shortKey } from '@/components/pad/PadChrome';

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
    <PadFrame kicker="■ SECURITY" title="What signs what" lede="How to check the pad before you sign a launch.">
      <div className="pad-prose">
        <h2>Launch transaction</h2>
        <p>Your wallet is the payer and the pool creator. The server creates the base mint, partial-signs that mint, and returns the transaction. You never receive a mint private key, and the form does not send one. The server broadcasts the transaction only after you sign.</p>
        <h2>Config</h2>
        <p>One PoolConfig is shared by every coin. <code>createConfig</code> is an admin action (<code>POST /api/launch/config</code> with <code>LAUNCHPAD_ADMIN_SECRET</code>, signed by <code>LAUNCHPAD_AUTHORITY</code>). The launch form cannot create a config. If the pubkey is unset, launch is refused.</p>
        {!status && <p className="ow-empty">Loading addresses…</p>}
        {status && (
          <table className="pad-table">
            <tbody>
              <tr><th>Cluster</th><td>{status.cluster}</td></tr>
              <tr><th>DBC program</th><td><a href={`https://solscan.io/account/${status.dbcProgram}`} target="_blank" rel="noreferrer">{status.dbcProgram}</a></td></tr>
              <tr><th>Quote mint</th><td><a href={`https://solscan.io/token/${status.quoteMint}`} target="_blank" rel="noreferrer">{status.quoteMint}</a></td></tr>
              <tr><th>Treasury / fee claimer</th><td><a href={`https://solscan.io/account/${status.treasury}`} target="_blank" rel="noreferrer">{status.treasury}</a></td></tr>
              <tr><th>PoolConfig</th><td>{status.config ? <a href={`https://solscan.io/account/${status.config}`} target="_blank" rel="noreferrer">{status.config}</a> : 'Not set — launch will not send a transaction'}</td></tr>
            </tbody>
          </table>
        )}
        <h2>Check it yourself</h2>
        <ul>
          <li>On Solscan, the PoolConfig account should be owned by the DBC program. {status?.config ? `It is ${shortKey(status.config)}.` : 'It does not exist in this build yet.'}</li>
          <li>Before you approve a launch, the wallet simulation should show a pool create, not a new config account you do not expect.</li>
          <li>Fee claimer and leftover receiver are the treasury above.</li>
        </ul>
        <p>See also <Link href="/docs">how it works</Link>.</p>
      </div>
    </PadFrame>
  );
}
