'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Num } from '@/components/Num';
import { payout } from '@/lib/payout';
import { cardImage } from './cards';

const STAKES = [0.01, 0.05, 0.1, 0.5];

/** Where the money goes: pick a stake and see what each side puts in, what escrow holds, and who gets what. */
export function Payout() {
  const [stake, setStake] = useState<number | 'card'>(0.05);
  const card = stake === 'card';
  const p = payout(card ? 0 : stake);
  return (
    <section className="pay jp-pad" aria-labelledby="pay-h">
      <div className="pay-head">
        <h2 id="pay-h" className="lp-h">Both stakes go in. The winner takes the pot.</h2>
        <div className="pay-pick">
          <span id="pay-l">What’s at stake</span>
          <div className="segmented" role="group" aria-labelledby="pay-l">
            {STAKES.map((s) => <button key={s} type="button" className={s === stake ? 'on' : undefined} aria-pressed={s === stake} onClick={() => setStake(s)}>{s} SOL</button>)}
            <button type="button" className={card ? 'on' : undefined} aria-pressed={card} onClick={() => setStake('card')}>A card</button>
          </div>
        </div>
      </div>

      {/* the key plays the stakes going in again */}
      <div className="esc pay-esc" key={String(stake)}>
        <div className="esc-side is-a is-in">
          <div className="esc-who"><b>{card ? 'Your card' : `${stake} SOL`}</b><span>{card ? 'goes in' : 'you put in'}</span></div>
          <span className="esc-wire" />
        </div>
        <div className="esc-pot">
          {card
            // eslint-disable-next-line @next/next/no-img-element
            ? <img className="scan" src={cardImage('swsh7-215', 480)} alt="" width={480} height={670} />
            : <span className="ball" aria-hidden />}
          <b>{card ? 'One card' : <><Num value={p.pot} digits={2} /> SOL</>}</b>
          <span>held in escrow</span>
        </div>
        <div className={`esc-side is-b${card ? '' : ' is-in'}`}>
          <div className="esc-who"><b>{card ? 'Nothing' : `${stake} SOL`}</b><span>{card ? 'from them: it’s your card they’re after' : 'they put in'}</span></div>
          <span className="esc-wire" />
        </div>
      </div>

      <dl className="pay-out">
        <div><dt>The winner gets</dt><dd>{card ? 'The card' : <><Num value={p.winner} digits={4} /> SOL</>}</dd></div>
        <div><dt>{card ? 'Our fee on a card' : 'Our fee, 2.5% of the pot'}</dt><dd>{card ? 'None' : <><Num value={p.fee} digits={4} /> SOL</>}</dd></div>
        <div><dt>A tie, or someone never pays in</dt><dd>{card ? 'It comes back' : 'Stakes go back'}</dd></div>
      </dl>
      <p className="pay-more">Payouts leave escrow in one transaction. <Link href="/docs/battles/wagers">How escrow works</Link></p>
    </section>
  );
}
