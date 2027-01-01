'use client';

import Link from 'next/link';
import './landing.css';
import { Logo } from '@/components/Logo';
import { useNetwork } from '@/components/Providers';
import { Film } from '@/components/landing/Film';
import { Hero } from '@/components/landing/Hero';
import { HeroStage } from '@/components/landing/HeroStage';
import { PlayLink } from '@/components/landing/PlayLink';
import { Record } from '@/components/landing/Record';
import { TryBattle } from '@/components/landing/TryBattle';

/** Phones skip the stage, so there this is the way to the rest of the app. */
const MORE = [
  ['/launch-lab', 'Launch lab', 'Other ways to launch, from reserves and collateral to gacha pulls and raffles.'],
  ['/pokedex', 'Pokédex', 'Look up any of 17,500 cards before you battle it or bet it.'],
  ['/friends', 'Play a friend', 'Find them by username, agree on a stake and fight.'],
  ['/battle', 'Wonder Trade', 'Send one of your cards in and get another trainer’s card back.'],
] as const;

const LINKS = [
  { h: 'Launchpad', items: [['Launch a coin', '/launch'], ['Launches', '/markets'], ['Your coins', '/portfolio'], ['Stats', '/stats'], ['How the pad works', '/docs/launchpad/curve-and-fees']] },
  { h: 'Cards', items: [['Market', '/market'], ['Pokédex', '/pokedex'], ['Add a card', '/add-card']] },
  { h: 'Play', items: [['Battle', '/battle'], ['Team', '/team'], ['Collection', '/collection'], ['Friends', '/friends']] },
  { h: 'Help', items: [['Docs', '/docs'], ['Quickstart', '/docs/quickstart'], ['FAQ', '/docs/faq'], ['What you sign', '/docs/safety/what-you-sign']] },
] as const;

export default function HomePage() {
  const network = useNetwork();
  return (
    <div className="jp">
      <Hero />
      <HeroStage />
      <Film name="reserve" title={'One coin.\nA wall of Charizards.'} say={<>Pick a Pokémon when you launch. Half of your coin’s trading fees buy its cards, and they stay in a reserve anyone can check. <Link href="/docs/launchpad/card-reserve">How the reserve works</Link></>}
        alt="You launch a coin. People trade it. It buys a Charizard card, then another, and another, until they fill a wall: its reserve.">
        <Link href="/launch" className="btn accent xl">Launch a coin</Link>
        <Link href="/markets" className="btn xl">See the coins</Link>
      </Film>
      <Film name="pick" title="Cards that fight." say={<>Each card battles as its Pokémon, with its own level and moves. The rarer the card, the higher its level. <Link href="/docs/cards/how-cards-become-pokemon">How a card becomes a Pokémon</Link></>}
        alt="A row of real cards. The one in the light sends its Pokémon out: Pikachu, Umbreon, Blastoise, Rayquaza, Mewtwo, Gengar.">
        <Link href="/team" className="btn accent xl">Build your team</Link>
        <Link href="/pokedex" className="btn xl">Open the Pokédex</Link>
      </Film>
      <TryBattle />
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
            <p className="lp-h">Launch your coin.<br />Win their cards.</p>
            <div className="film-go">
              <Link href="/launch" className="btn accent xl">Launch a coin</Link>
              <PlayLink className="btn xl" />
            </div>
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
        <div className="jp-foot-logo jp-pad"><Logo /></div>
        <div className="jp-foot-base jp-pad">
          <span>© {new Date().getFullYear()} Pokémon Showdown Onchain. Running on Solana {network?.mode === 'mainnet' ? 'mainnet' : 'devnet'}.</span>
          <span>Card images via pokemontcg.io. Pokémon is a trademark of Nintendo, Creatures and GAME FREAK.</span>
        </div>
      </footer>
    </div>
  );
}
