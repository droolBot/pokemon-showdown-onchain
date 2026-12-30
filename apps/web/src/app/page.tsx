'use client';

import Link from 'next/link';
import './landing.css';
import { Pokeball } from '@/components/Pokeball';
import { useNetwork } from '@/components/Providers';
import { Hero } from '@/components/landing/Hero';
import { HeroStage } from '@/components/landing/HeroStage';
import { LiveMarket } from '@/components/landing/LiveMarket';
import { Payout } from '@/components/landing/Payout';
import { PlayLink } from '@/components/landing/PlayLink';
import { Record } from '@/components/landing/Record';
import { TryBattle } from '@/components/landing/TryBattle';

/** What the stage and the sections above don't cover. On phones, which skip the stage, this is the way to it all. */
const MORE = [
  ['/friends', 'Play a friend', 'Find them by username, agree on a stake and fight.'],
  ['/battle', 'Wonder Trade', 'Send one of your cards in and get another trainer’s card back.'],
  ['/pokedex', 'Pokédex', 'Look up any of 17,500 cards before you buy it, battle it or bet it.'],
  ['/launch', 'Launch a coin', 'Half of its trading fees buy the card you pick, into a reserve anyone can check.'],
  ['/launch-lab', 'Launch lab', 'Other ways to launch, from reserves and collateral to gacha pulls and raffles.'],
] as const;

const LINKS = [
  { h: 'Play', items: [['Battle', '/battle'], ['Team', '/team'], ['Collection', '/collection'], ['Friends', '/friends']] },
  { h: 'Cards', items: [['Market', '/market'], ['Pokédex', '/pokedex'], ['Add a card', '/add-card']] },
  { h: 'Launchpad', items: [['Launch a coin', '/launch'], ['Launches', '/markets'], ['Your coins', '/portfolio'], ['Stats', '/stats'], ['How the pad works', '/docs/launchpad/curve-and-fees']] },
  { h: 'Help', items: [['Docs', '/docs'], ['Quickstart', '/docs/quickstart'], ['FAQ', '/docs/faq'], ['What you sign', '/docs/safety/what-you-sign']] },
] as const;

export default function HomePage() {
  const network = useNetwork();
  return (
    <div className="jp">
      <Hero />
      <HeroStage />
      <Payout />
      <TryBattle />
      <LiveMarket />
      <Record />

      <section className="more jp-pad" aria-labelledby="more-h">
        <h2 id="more-h" className="lp-h">There’s more to do</h2>
        <ul>
          {MORE.map(([href, name, text]) => <li key={href}><Link href={href}><b>{name}</b><span>{text}</span></Link></li>)}
        </ul>
      </section>

      <footer className="jp-foot">
        <div className="jp-foot-in jp-pad">
          <div className="jp-foot-brand">
            <Pokeball size={56} />
            <p>Bring your cards. Leave with theirs.</p>
            <PlayLink className="btn accent" />
          </div>
          <nav className="jp-foot-nav" aria-label="Footer">
            {LINKS.map((col) => (
              <div key={col.h}>
                <h3>{col.h}</h3>
                {col.items.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
              </div>
            ))}
          </nav>
        </div>
        <div className="jp-foot-base jp-pad">
          <span>© {new Date().getFullYear()} Pokémon Showdown Onchain. Running on Solana {network?.mode === 'mainnet' ? 'mainnet' : 'devnet'}.</span>
          <span>Card images via pokemontcg.io. Pokémon is a trademark of Nintendo, Creatures and GAME FREAK.</span>
        </div>
      </footer>
    </div>
  );
}
