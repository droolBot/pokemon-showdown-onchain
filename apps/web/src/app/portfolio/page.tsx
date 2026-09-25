'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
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
    <PadFrame kicker="■ PORTFOLIO" title="Your coins" lede="Balances of SV151-pad coins in the connected wallet.">
      {!publicKey && (
        <p className="ow-empty">Connect a wallet to see coins you hold. Nothing is loaded until you do.</p>
      )}
      {err && <p className="ow-empty">{err}</p>}
      {publicKey && holdings == null && !err && <p className="ow-empty">Loading holdings…</p>}
      {holdings && holdings.length === 0 && (
        <p className="ow-empty">Nothing held yet. <Link href="/markets">Find a market</Link> or <Link href="/launch">launch one</Link>.</p>
      )}
      {holdings && holdings.length > 0 && (
        <div className="pad-table-scroll">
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
      <p className="pad-note">Trade history for a coin is on its page. This list is balances only.</p>
    </PadFrame>
  );
}
