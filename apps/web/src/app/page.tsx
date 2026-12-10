'use client';

import Link from 'next/link';
import './landing.css';
import { Icon } from '@/components/Icon';
import { useNetwork } from '@/components/Providers';
import { HeroStage } from '@/components/landing/HeroStage';
import { PromoHero } from '@/components/landing/PromoHero';
import { PixelBall } from '@/components/landing/fx';

/**
 * Landing: the header (live strip, rotating promo hero, proof row), the pinned 3D card
 * stage (the five core features), "also inside" (everything else), then the footer.
 * Phones get the static versions.
 */

const LINKS = [
  { h: 'Play', items: [['Battle', '/battle'], ['Team', '/team'], ['Collection', '/collection'], ['Friends', '/friends']] },
  { h: 'Cards', items: [['Market', '/market'], ['Pokédex', '/pokedex'], ['Add card', '/add-card']] },
  { h: 'Launchpad', items: [['Launch a coin', '/launch'], ['Launches', '/markets'], ['Your coins', '/portfolio'], ['Stats', '/stats'], ['Docs', '/docs']] },
] as const;

const TICKER = 'REAL CARDS ✦ 6V6 BATTLES ✦ WAGER SOL OR CARDS ✦ ON-CHAIN ESCROW ✦ CARD MARKET ✦ 17,000+ CARD POKÉDEX ✦ COIN LAUNCHPAD ✦ CARD RESERVES ✦ ';

export default function HomePage() {
  const network = useNetwork();
  const net = network?.mode === 'mainnet' ? 'MAINNET' : 'DEVNET';

  return (
    <div className="ow jp">
      <PromoHero net={net} />
      <HeroStage net={net} />

      <section className="jp-more" aria-labelledby="jp-more-h">
        <header className="jp-more-head">
          <span className="jp-more-kick">For collectors, traders and coin launchers</span>
          <h2 id="jp-more-h">Also inside</h2>
        </header>
        <div className="jp-bento">
          <Link href="/pokedex" className="jp-tile t-dex">
            <span className="jp-tile-big" aria-hidden>17,000+</span>
            <h3>Pokédex</h3>
            <p>Every official card, searchable, with full art. Look one up before you buy, battle or bet it.</p>
            <span className="jp-tile-go">Open the Pokédex →</span>
          </Link>
          <Link href="/friends" className="jp-tile t-friends">
            <span className="jp-tile-big" aria-hidden>@trainer</span>
            <h3>Friends</h3>
            <p>Pick a trainer name, add friends and challenge them straight from your list.</p>
            <span className="jp-tile-go">Find friends →</span>
          </Link>
          <Link href="/markets" className="jp-tile t-coins">
            <span className="jp-tile-big" aria-hidden>$PIKA</span>
            <h3>Launches</h3>
            <p>Every coin on the pad, with the real cards its fees have bought so far.</p>
            <span className="jp-tile-go">Browse coins →</span>
          </Link>
          <Link href="/portfolio" className="jp-tile t-port">
            <span className="jp-tile-big" aria-hidden><Icon name="wallet" size={46} /></span>
            <h3>Your coins &amp; stats</h3>
            <p>The coins you hold in one list, plus launches, volume and fees across the pad.</p>
            <span className="jp-tile-go">See your coins →</span>
          </Link>
          <Link href="/launch-lab" className="jp-tile t-lab">
            <span className="jp-tile-tags" aria-hidden><i>gacha</i><i>raffles</i><i>reserves</i></span>
            <h3>Launch lab</h3>
            <p>16 ways a coin can work with real cards, from card reserves and collateral to gacha pulls and raffles.</p>
            <span className="jp-tile-go">Explore the lab →</span>
          </Link>
          {net === 'DEVNET' ? (
            <Link href="/battle" className="jp-tile t-free">
              <span className="jp-tile-stamp" aria-hidden>FREE<br />TEST SOL</span>
              <h3>Practice on devnet</h3>
              <p>Battles, the card market and the launchpad all run on Solana devnet, so you can try everything with free test SOL.</p>
              <span className="jp-tile-go">Start playing →</span>
            </Link>
          ) : (
            <Link href="/collection" className="jp-tile t-free">
              <span className="jp-tile-stamp" aria-hidden>YOUR<br />CARDS</span>
              <h3>Your collection</h3>
              <p>Every supported card in your wallet in one place, with its fighter and its market price.</p>
              <span className="jp-tile-go">Open collection →</span>
            </Link>
          )}
        </div>
      </section>

      <footer className="jp-foot">
        <div className="jp-foot-ticker" aria-hidden>
          <div>
            {[0, 1].map((k) => (
              <span key={k}>{TICKER}</span>
            ))}
          </div>
        </div>
        <div className="jp-foot-in">
          <div className="jp-foot-brand">
            <div>
              <p className="jp-foot-logo">POKÉMON<br />SHOWDOWN<br /><em>ONCHAIN</em></p>
              <p className="jp-foot-tag">Bring your cards. Leave with theirs.</p>
              <div className="jp-cta">
                <Link href="/login" className="jp-btn is-shu"><Icon name="bolt" size={16} /> Connect &amp; play</Link>
                <Link href="/pokedex" className="jp-btn"><Icon name="search" size={16} /> Pokédex</Link>
                <Link href="/launch" className="jp-btn is-ai"><Icon name="cards" size={16} /> Launch a coin</Link>
              </div>
            </div>
          </div>
          <nav className="jp-foot-nav" aria-label="Footer">
            {LINKS.map((col) => (
              <div key={col.h}>
                <h4>{col.h}</h4>
                {col.items.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
              </div>
            ))}
          </nav>
        </div>
        <div className="jp-foot-base">
          <span>© {new Date().getFullYear()} Pokémon Showdown Onchain · Built on Solana · {net}</span>
          <span>Card images via pokemontcg.io · Pokémon is a trademark of Nintendo / Creatures / GAME FREAK</span>
          <PixelBall />
        </div>
      </footer>
    </div>
  );
}
