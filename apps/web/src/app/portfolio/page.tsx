'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useSession } from '@/components/Providers';
import { Button, EmptyState } from '@/components/ui';
import { PadFrame, fmtQuote, fmtUsd } from '@/components/pad/PadChrome';

type Holding = {
  mint: string;
  symbol: string;
  name: string;
  uiAmount: number;
  priceUsd: number | null;
  marketCapUsd: number | null;
};

export default function PortfolioPage() {
  const { publicKey } = useWallet();
  const { signedIn } = useSession();
  const [holdings, setHoldings] = useState<Holding[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!publicKey) {
      setHoldings(null);
      return;
    }
    setErr(null);
    fetch(`/api/launch/portfolio?owner=${publicKey.toBase58()}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'portfolio unavailable');
        setHoldings(body.holdings ?? []);
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'portfolio unavailable'));
  }, [publicKey]);

  return (
    <PadFrame title="Your coins" lede="Balances of pad coins in the connected wallet.">
      {!publicKey && (
        <EmptyState
          title="Connect a wallet to see coins you hold"
          description="Nothing is loaded until you do."
          actions={!signedIn && <Button href="/login?next=/portfolio">Sign in</Button>}
        />
      )}
      {err && <p className="alert danger" role="alert">{err}</p>}
      {publicKey && holdings == null && !err && <div className="pad-wait" role="status" aria-label="Loading holdings">{[0, 1, 2].map((i) => <i key={i} className="skeleton" />)}</div>}
      {holdings && holdings.length === 0 && (
        <EmptyState
          title="Nothing held yet"
          actions={<><Button href="/markets">Find a market</Button><Button href="/launch" variant="secondary">Launch one</Button></>}
        />
      )}
      {holdings && holdings.length > 0 && (
        <div className="pad-scroll">
          <table className="pad-table">
            <thead><tr><th>Coin</th><th>Balance</th><th>Price</th><th>Value</th></tr></thead>
            <tbody>
              {holdings.map((h) => (
                <tr key={h.mint}>
                  <td><Link href={`/token/${h.mint}`}><b>{h.symbol}</b> <small>{h.name}</small></Link></td>
                  <td>{fmtQuote(h.uiAmount)}</td>
                  <td>{fmtUsd(h.priceUsd)}</td>
                  <td>{fmtUsd(h.priceUsd != null ? h.priceUsd * h.uiAmount : null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="pad-note pad-end">Trade history for a coin is on its page. This list is balances only.</p>
    </PadFrame>
  );
}
