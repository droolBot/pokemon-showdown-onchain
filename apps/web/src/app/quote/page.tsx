'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PriceChart } from '@/components/pad/PriceChart';
import { PadFrame, Stat, fmtPct, fmtUsd } from '@/components/pad/PadChrome';
import { PAD_ON_DEVNET } from '@/lib/launch/cluster';

type Quote = {
  symbol: string;
  name: string;
  mint: string;
  priceUsd: number | null;
  changePct: number | null;
  spark: number[];
  markets: number;
  status: string;
  note: string;
  configSet: boolean;
};

export default function QuotePage() {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/launch/quote')
      .then((r) => r.json())
      .then((body: Quote) => setQuote(body))
      .catch(() => setErr('Quote overview is unavailable.'));
  }, []);
  return (
    <PadFrame title="Paired asset" lede="This pad quotes every coin in one asset.">
      {PAD_ON_DEVNET && (
        <p className="alert">
          The pad is on devnet, so coins pair with free test SOL for now. SV151 below is the token every coin
          will pair with once the pad moves to mainnet.
        </p>
      )}
      {err && <p className="alert danger" role="alert">{err}</p>}
      {!quote && !err && <div className="pad-wait" role="status" aria-label="Loading quote"><i className="skeleton is-tall" /></div>}
      {quote && (
        <section className="pad-quote">
          <div className="pad-quote-say">
            <h2>{quote.symbol}</h2>
            {quote.name !== quote.symbol && <p className="muted">{quote.name}</p>}
            <p>{quote.note}</p>
            <Link href="/quote/sv151" className="btn">Open {quote.symbol}</Link>
          </div>
          <div className="pad-figs">
            <Stat label="Price" value={fmtUsd(quote.priceUsd)} />
            <Stat label="Change" value={quote.changePct == null ? '—' : <span className={quote.changePct >= 0 ? 'up' : 'down'}>{fmtPct(quote.changePct)}</span>} />
            <Stat label="Markets" value={quote.markets} />
            <Stat label="Status" value={<span className="pad-cap">{quote.status}</span>} />
          </div>
          <PriceChart points={quote.spark} height={160} label="SV151 USD" />
        </section>
      )}
    </PadFrame>
  );
}
