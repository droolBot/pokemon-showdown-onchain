'use client';

import { useEffect, useState } from 'react';
import { PadFrame, Stat, fmtQuote, fmtUsd } from '@/components/pad/PadChrome';
import { PAD_ON_DEVNET, QUOTE_SYMBOL } from '@/lib/launch/cluster';

type Board = {
  totals?: { feesQuote: number; count: number };
  sv151Usd?: number | null;
  initialMarketCap?: number;
  migrationMarketCap?: number;
};

export default function RewardsPage() {
  const [board, setBoard] = useState<Board | null>(null);
  useEffect(() => {
    fetch('/api/launch/board').then((r) => r.json()).then(setBoard).catch(() => setBoard(null));
  }, []);
  const fees = board?.totals?.feesQuote ?? null;
  const usd = fees != null && board?.sv151Usd != null ? fees * board.sv151Usd : null;
  return (
    <PadFrame
      title="Trading fees"
      lede="Fees on this pad follow the shared PoolConfig. They are not a commodity payout."
    >
      <div className="pad-figs is-3">
        <Stat label="Unclaimed fees" value={fmtQuote(fees)} note={`${QUOTE_SYMBOL} on pools`} />
        {!PAD_ON_DEVNET && <Stat label="USD estimate" value={fmtUsd(usd)} note={`At the latest ${QUOTE_SYMBOL} print`} />}
        <Stat label="Markets" value={board?.totals?.count ?? '—'} note="Sharing one config" />
      </div>
      <section className="pad-prose">
        <h2>Where a swap fee goes</h2>
        <p>The curve starts at 4% and steps down toward 2.5%. Dynamic fee is on. The creator trading-fee share is 0, so the whole DBC trading fee goes to the card-reserve wallet, which claims it and splits it:</p>
        <ul>
          <li>Half goes to the treasury.</li>
          <li>Half stays in the coin&apos;s reserve and buys the card its creator picked.</li>
          <li>Holders and the creator get no automatic share.</li>
          <li>At migration, liquidity is locked 50% partner and 50% creator.</li>
        </ul>
        <h2>Payout history</h2>
        <p>None. This config pays no holder distribution.</p>
        <h2>Your wallet</h2>
        <p>Connect on the portfolio page to see coins you hold. A claim button is not shown, because there is nothing to claim from a holder epoch.</p>
      </section>
    </PadFrame>
  );
}
