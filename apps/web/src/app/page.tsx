'use client';

import Link from 'next/link';
import './landing.css';
import { useNetwork } from '@/components/Providers';
import { HeroStage } from '@/components/landing/HeroStage';
import { EnsoHero } from '@/components/landing/EnsoHero';
import { FeatureFilms } from '@/components/landing/FeatureFilms';

/**
 * Landing, on washi: the ink-painted hero (brand, promise, live strip, guarantees), the pinned
 * 3D card stage (the five core features), a short film of each other feature, then the ink footer.
 * Phones get the static versions.
 */

const LINKS = [
  { h: 'Play', items: [['Battle', '/battle'], ['Team', '/team'], ['Collection', '/collection'], ['Friends', '/friends']] },
  { h: 'Cards', items: [['Market', '/market'], ['Pokédex', '/pokedex'], ['Add card', '/add-card']] },
  { h: 'Launchpad', items: [['Launch a coin', '/launch'], ['Launches', '/markets'], ['Your coins', '/portfolio'], ['Stats', '/stats'], ['How the pad works', '/docs']] },
  { h: 'Help', items: [['Guide', 'https://pokemon-78ec584e.mintlify.app'], ['Quickstart', 'https://pokemon-78ec584e.mintlify.app/quickstart'], ['FAQ', 'https://pokemon-78ec584e.mintlify.app/faq'], ['What you sign', 'https://pokemon-78ec584e.mintlify.app/safety/what-you-sign']] },
] as const;

export default function HomePage() {
  const network = useNetwork();
  const net = network?.mode === 'mainnet' ? 'MAINNET' : 'DEVNET';

  return (
    <div className="ow jp">
      <EnsoHero net={net} />
      <HeroStage net={net} />

      <section className="fm jp-pad" aria-labelledby="fm-h">
        <header className="fm-head">
          <h2 id="fm-h">Also inside</h2>
          <p>A short film of each feature: what you click, then what happens underneath.</p>
        </header>
        <FeatureFilms />
      </section>

      <footer className="jp-foot">
        <div className="jp-foot-in jp-pad">
          <div className="jp-foot-brand">
            <p className="jp-foot-logo">Pokémon Showdown Onchain</p>
            <p className="jp-foot-tag">Bring your cards. Leave with theirs.</p>
            <div className="jp-cta">
              <Link href="/login" className="jp-btn is-shu">Connect &amp; play</Link>
              <Link href="/pokedex" className="jp-btn">Pokédex</Link>
              <Link href="/launch" className="jp-btn">Launch a coin</Link>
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
