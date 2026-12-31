'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Num } from '@/components/Num';
import { payout } from '@/lib/payout';
import { cardImage } from './cards';

const STAKES = [0.01, 0.05, 0.1, 0.5];

/** Where the money goes, as large as it matters: pick a stake and read what goes in and what comes out. */
export function Payout() {
  const [stake, setStake] = useState<number | 'card'>(0.05);
  const card = stake === 'card';
  const p = payout(card ? 0 : stake);
  return (
    <section className="pay jp-pad" aria-labelledby="pay-h">
      <div className="lp-head">
        <h2 id="pay-h" className="lp-h">The winner takes the pot</h2>
        <div className="pay-pick segmented" role="group" aria-label="What’s at stake">
          {STAKES.map((s) => <button key={s} type="button" className={s === stake ? 'on' : undefined} aria-pressed={s === stake} onClick={() => setStake(s)}>{s}<i> SOL</i></button>)}
          <button type="button" className={card ? 'on' : undefined} aria-pressed={card} onClick={() => setStake('card')}>A card</button>
        </div>
      </div>

      <dl className="pay-rows">
        {/* the key runs the light along the line again */}
        <div key={`a${stake}`} className="is-a">
          <dt>You put in</dt>
          <dd>{card
            // eslint-disable-next-line @next/next/no-img-element
            ? <><img className="scan" src={cardImage('swsh7-215', 480)} alt="" width={480} height={670} />Umbreon VMAX</>
            : <><Num value={stake} digits={2} /> SOL</>}</dd>
        </div>
        <div key={`b${stake}`} className="is-b"><dt>They put in</dt><dd>{card ? 'Nothing' : <><Num value={stake} digits={2} /> SOL</>}</dd></div>
        <div><dt>The winner gets</dt><dd>{card ? 'The card' : <><Num value={p.winner} digits={4} /> SOL</>}</dd></div>
      </dl>
      <p className="pay-more">
        {card
          ? 'They play for your card, and there’s no fee on it. After a tie, or if you never send it, it stays yours.'
          : <>We keep 2.5% of the pot, here <Num value={p.fee} digits={4} /> SOL. After a tie, or if someone never pays in, both stakes go back.</>}{' '}
        <Link href="/docs/battles/wagers">How escrow works</Link>
      </p>
    </section>
  );
}
