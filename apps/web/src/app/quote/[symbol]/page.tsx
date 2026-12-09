'use client';

import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { PriceChart } from '@/components/pad/PriceChart';
import { PadFrame, fmtPct, fmtUsd, shortKey } from '@/components/pad/PadChrome';
import { PAD_ON_DEVNET } from '@/lib/launch/cluster';

type Quote = {
  symbol: string;
  mint: string;
  priceUsd: number | null;
  changePct: number | null;
  spark: number[];
  markets: number;
  status: string;
  note: string;
};

export default function QuoteDetailPage({ params }: { params: Promise<{ symbol: string }> }) {
  const { symbol: rawSymbol } = use(params);
  const symbol = rawSymbol.toLowerCase();
  const known = symbol === 'sv151';
  const [quote, setQuote] = useState<Quote | null>(null);
  useEffect(() => {
    if (!known) return;
    fetch('/api/launch/quote').then((r) => r.json()).then(setQuote).catch(() => setQuote(null));
  }, [known]);

  if (!known) {
    return (
      <PadFrame kicker="■ QUOTE" title="Quote not listed">
        <p className="ow-empty">
          {rawSymbol} is not a quote on this pad. Launches pair with SV151 only.{' '}
          <Link href="/quote">Back to the quote</Link>
        </p>
      </PadFrame>
    );
  }

  return (
    <PadFrame kicker="■ QUOTE" title="SV151" lede="The quote mint for every pool on the shared config.">
      {PAD_ON_DEVNET && (
        <p className="ow-empty">
          The pad is on devnet, so coins pair with free test SOL for now. SV151 below is the token every coin
          will pair with once the pad moves to mainnet.
        </p>
      )}
      {!quote && <p className="ow-empty">Loading SV151…</p>}
      {quote && (
        <div className="pad-coin">
          <div className="pad-coin-main">
            <PriceChart points={quote.spark} label="SV151 price in USD" />
            <p className="pad-note">{quote.note} Samples are stored as this page is opened, so the chart starts flat until the price moves.</p>
            <p><Link href="/markets">Markets paired with SV151</Link></p>
          </div>
          <aside className="pad-coin-side">
            <dl>
              <div><dt>Price</dt><dd>{fmtUsd(quote.priceUsd)}</dd></div>
              <div><dt>Session change</dt><dd>{fmtPct(quote.changePct)}</dd></div>
              <div><dt>Status</dt><dd>{quote.status}</dd></div>
              <div><dt>Markets</dt><dd>{quote.markets}</dd></div>
              <div><dt>Mint</dt><dd>{shortKey(quote.mint)}</dd></div>
            </dl>
            <p className="pad-links">
              <a href={`https://solscan.io/token/${quote.mint}`} target="_blank" rel="noreferrer">SV151 on Solscan</a>
            </p>
          </aside>
        </div>
      )}
    </PadFrame>
  );
}
