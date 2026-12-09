'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PriceChart } from '@/components/pad/PriceChart';
import { PadFrame, fmtPct, fmtUsd } from '@/components/pad/PadChrome';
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
    <PadFrame kicker="■ QUOTE" title="Paired asset" lede="This pad quotes every coin in one asset.">
      {PAD_ON_DEVNET && (
        <p className="ow-empty">
          The pad is on devnet, so coins pair with free test SOL for now. SV151 below is the token every coin
          will pair with once the pad moves to mainnet.
        </p>
      )}
      {err && <p className="ow-empty">{err}</p>}
      {!quote && !err && <p className="ow-empty">Loading quote…</p>}
      {quote && (
        <Link href="/quote/sv151" className="pad-quote-card">
          <div>
            <b>{quote.symbol}</b>
            {quote.name !== quote.symbol && <small> {quote.name}</small>}
          </div>
          <PriceChart points={quote.spark} height={120} label="SV151 USD" />
          <dl>
            <div><dt>Price</dt><dd>{fmtUsd(quote.priceUsd)}</dd></div>
            <div><dt>Change</dt><dd className={(quote.changePct ?? 0) >= 0 ? 'pad-up' : 'pad-down'}>{fmtPct(quote.changePct)}</dd></div>
            <div><dt>Markets</dt><dd>{quote.markets}</dd></div>
            <div><dt>Status</dt><dd>{quote.status}</dd></div>
          </dl>
          <p>{quote.note}</p>
        </Link>
      )}
    </PadFrame>
  );
}
