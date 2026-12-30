'use client';

import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { PriceChart } from '@/components/pad/PriceChart';
import { CopyAddress } from '@/components/CopyAddress';
import { Button, EmptyState } from '@/components/ui';
import { PadFrame, Stat, fmtPct, fmtUsd } from '@/components/pad/PadChrome';
import { PAD_ON_DEVNET, solscanUrl } from '@/lib/launch/cluster';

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
      <PadFrame
        title="Quote not listed"
        head={<EmptyState title="Quote not listed" description={`${rawSymbol} is not a quote on this pad. Launches pair with SV151 only.`} actions={<Button href="/quote" variant="secondary">Back to the quote</Button>} />}
      >{null}</PadFrame>
    );
  }

  return (
    <PadFrame title="SV151" lede="The quote mint for every pool on the shared config.">
      {PAD_ON_DEVNET && (
        <p className="alert">
          The pad is on devnet, so coins pair with free test SOL for now. SV151 below is the token every coin
          will pair with once the pad moves to mainnet.
        </p>
      )}
      {!quote && <div className="pad-wait" role="status" aria-label="Loading SV151"><i className="skeleton is-tall" /></div>}
      {quote && (
        <>
          <div className="pad-figs">
            <Stat label="Price" value={fmtUsd(quote.priceUsd)} />
            <Stat label="Session change" value={fmtPct(quote.changePct)} />
            <Stat label="Markets" value={quote.markets} />
            <Stat label="Status" value={<span className="pad-cap">{quote.status}</span>} />
          </div>
          <div className="pad-coin">
            <div className="pad-coin-main">
              <PriceChart points={quote.spark} label="SV151 price in USD" />
              <p className="pad-note">{quote.note} Samples are stored as this page is opened, so the chart starts flat until the price moves.</p>
            </div>
            <aside className="pad-coin-side">
              <dl className="facts">
                <div><dt>Mint</dt><dd><CopyAddress address={quote.mint} /></dd></div>
              </dl>
              <p className="pad-links">
                <a href={solscanUrl('token', quote.mint)} target="_blank" rel="noreferrer">SV151 on Solscan</a>
                <Link href="/markets">Markets paired with SV151</Link>
              </p>
            </aside>
          </div>
        </>
      )}
    </PadFrame>
  );
}
