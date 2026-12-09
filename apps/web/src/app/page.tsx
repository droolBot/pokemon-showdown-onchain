'use client';

import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { useNetwork } from '@/components/Providers';
import { CardSpin, SHOW_CARDS, cardImage } from '@/components/landing/CardSpin';
import { Halftone, PixelBall } from '@/components/landing/fx';

/**
 * OVERWORLD — 16-bit pixel-art editorial landing. Opens on a pinned stage where a
 * real card turns in 3D as you scroll (CardSpin), then features, quest log and a
 * finale. Halftone + pixel + dither effects throughout. Scoped under `.ow`.
 */

const FEATURES = [
  { icon: 'wallet', bg: '#2f6fd6', h: 'Sign in w/ Solana', p: 'One signature proves the wallet. Your card cNFTs never leave your custody.' },
  { icon: 'cards', bg: '#e8472b', h: 'Cards → fighters', p: 'Every Phygitals card is read on-chain and derived into a battle-ready Pokémon. Same card, same fighter, forever.' },
  { icon: 'sword', bg: '#3e7d3a', h: '6v6 onchain', p: '100% server-authoritative Showdown battles vs real trainers. A hostile client can never cheat.' },
  { icon: 'trophy', bg: '#e6a32c', h: 'Wager SOL or cards', p: 'Random-match by stake or challenge a friend. Put SOL — or the card itself — on the line.' },
] as const;

const STEPS = [
  { n: '01', h: 'Connect', p: 'Sign In With Solana. Your collection loads from the chain.' },
  { n: '02', h: 'Draft six', p: 'Pick a squad of six playable cards. The server re-derives it at match start.' },
  { n: '03', h: 'Find a foe', p: 'Random SOL wager match or challenge a trainer by username.' },
  { n: '04', h: 'Win the pot', p: 'Take the SOL — or the staked card. Settlement runs behind one interface.' },
] as const;

export default function HomePage() {
  const network = useNetwork();
  const net = network?.mode === 'mainnet' ? 'MAINNET' : 'DEVNET';

  return (
    <div className="ow">
      <div className="ow-bg" aria-hidden><span className="ow-burst" /></div>

      <CardSpin net={net} />

      {/* pixel ticker + real-card reel */}
      <div className="ow-ticker" aria-hidden>
        <div className="ow-ticker-row">
          {[0, 1].map((k) => (
            <span key={k}>REAL CARDS ✦ REAL CHAIN ✦ 6V6 SHOWDOWN ✦ WAGER SOL ✦ STAKE THE CARD ✦ BACK A COIN ✦&nbsp;</span>
          ))}
        </div>
      </div>
      <div className="ow-reel" aria-hidden>
        <div className="ow-reel-row">
          {[...SHOW_CARDS, ...SHOW_CARDS].map((c, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={`${c.id}-${i}`} src={cardImage(c, 480)} alt="" loading="lazy" decoding="async" />
          ))}
        </div>
      </div>

      <div className="ow-wrap">
        {/* features */}
        <section className="ow-sec">
          <div className="ow-sec-head">
            <span className="ow-sec-kicker">■ THE SYSTEM</span>
            <h2 className="ow-h2">Built like a real TCG</h2>
            <span className="ow-rule" />
          </div>
          <div className="ow-feats">
            {FEATURES.map((f, i) => (
              <article className="ow-feat" key={f.h}>
                <span className="ow-feat-n">0{i + 1}</span>
                <span className="ow-feat-ico" style={{ background: f.bg }}><Icon name={f.icon} size={22} /></span>
                <h3 className="ow-feat-h">{f.h}</h3>
                <p className="ow-feat-p">{f.p}</p>
              </article>
            ))}
          </div>
        </section>

        {/* steps */}
        <section className="ow-sec">
          <div className="ow-sec-head">
            <span className="ow-sec-kicker">■ QUEST LOG</span>
            <h2 className="ow-h2">Wallet → arena</h2>
            <span className="ow-rule" />
          </div>
          <div className="ow-steps">
            {STEPS.map((s) => (
              <div className="ow-step" key={s.n}>
                <div className="ow-step-n">{s.n}</div>
                <h3 className="ow-step-h">{s.h}</h3>
                <p className="ow-step-p">{s.p}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* finale: dithered edge into a dark halftone panel */}
      <section className="ow-end">
        <span className="ow-dither" aria-hidden />
        <Halftone shape="sun" className="ow-end-sun" />
        <div className="ow-end-in">
          <PixelBall className="ow-end-ball" />
          <h2 className="ow-end-h">Ready, trainer<span>?</span></h2>
          <p>Bring your cards. Leave with theirs.</p>
          <div className="ow-cta">
            <Link href="/login" className="ow-btn ow-btn-blue"><Icon name="bolt" size={16} /> Connect &amp; play</Link>
            <Link href="/pokedex" className="ow-btn ow-btn-ghost"><Icon name="search" size={16} /> Open the Pokédex</Link>
            <Link href="/launch" className="ow-btn ow-btn-red"><Icon name="cards" size={16} /> Launch a coin</Link>
          </div>
        </div>
        <footer className="ow-footer ow-end-foot">
          <span>© {new Date().getFullYear()} Pokémon Showdown Onchain · 16-bit edition</span>
          <span>Built on Solana · <Link href="/pokedex">Atlas</Link> · <Link href="/market">Market</Link> · <Link href="/friends">Friends</Link></span>
        </footer>
      </section>
    </div>
  );
}
