'use client';

import Link from 'next/link';
import './landing.css';
import { useNetwork } from '@/components/Providers';
import { HeroStage } from '@/components/landing/HeroStage';
import { Hero } from '@/components/landing/Hero';
import { TryBattle } from '@/components/landing/TryBattle';
import { FeatureFilms } from '@/components/landing/FeatureFilms';
import { PlayLink } from '@/components/landing/PlayLink';

/**
 * Landing: the title screen with its handheld, the pinned 3D card stage (the five core features),
 * a short film of each other feature, then the footer. Phones get a battle to play instead of the stage
 * and a menu instead of the films.
 */

const LINKS = [
  { h: 'Play', items: [['Battle', '/battle'], ['Team', '/team'], ['Collection', '/collection'], ['Friends', '/friends']] },
  { h: 'Cards', items: [['Market', '/market'], ['Pokédex', '/pokedex'], ['Add card', '/add-card']] },
  { h: 'Launchpad', items: [['Launch a coin', '/launch'], ['Launches', '/markets'], ['Your coins', '/portfolio'], ['Stats', '/stats'], ['How the pad works', '/docs/launchpad/curve-and-fees']] },
  { h: 'Help', items: [['Docs', '/docs'], ['Quickstart', '/docs/quickstart'], ['FAQ', '/docs/faq'], ['What you sign', '/docs/safety/what-you-sign']] },
] as const;

export default function HomePage() {
  const network = useNetwork();
  const net = network?.mode === 'mainnet' ? 'MAINNET' : 'DEVNET';

  return (
    <div className="ow jp">
      <Hero />
      <HeroStage net={net} />
      <TryBattle />

      <section className="fm jp-pad" aria-labelledby="fm-h">
        <h2 id="fm-h" className="sr-only">Features</h2>
        <FeatureFilms />
      </section>

      <footer className="jp-foot">
        <div className="jp-foot-in jp-pad">
          <div className="jp-foot-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="jp-foot-logo" src="/art/game/logo.png" alt="Pokémon Showdown Onchain" width={1104} height={544} loading="lazy" />
            <p className="jp-foot-tag">Bring your cards. Leave with theirs.</p>
            <div className="jp-cta">
              <PlayLink className="btn accent" />
              <Link href="/pokedex" className="btn">Pokédex</Link>
              <Link href="/launch" className="btn">Launch a coin</Link>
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
        <div className="jp-foot-base jp-pad">
          <span>© {new Date().getFullYear()} Pokémon Showdown Onchain. Running on Solana {net === 'MAINNET' ? 'mainnet' : 'devnet'}.</span>
          <span>Card images via pokemontcg.io. Pokémon is a trademark of Nintendo, Creatures and GAME FREAK.</span>
        </div>
      </footer>
    </div>
  );
}
