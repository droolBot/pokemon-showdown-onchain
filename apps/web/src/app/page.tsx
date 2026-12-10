'use client';

import Link from 'next/link';
import './landing.css';
import { useNetwork } from '@/components/Providers';
import { HeroStage } from '@/components/landing/HeroStage';
import { EnsoHero } from '@/components/landing/EnsoHero';
import { InkIndex, type IndexItem } from '@/components/landing/InkIndex';

/**
 * Landing, on washi: the ink-painted hero (brand, promise, live strip, guarantees), the pinned
 * 3D card stage (the five core features), an index of everything else, then the ink footer.
 * Phones get the static versions.
 */

const LINKS = [
  { h: 'Play', items: [['Battle', '/battle'], ['Team', '/team'], ['Collection', '/collection'], ['Friends', '/friends']] },
  { h: 'Cards', items: [['Market', '/market'], ['Pokédex', '/pokedex'], ['Add card', '/add-card']] },
  { h: 'Launchpad', items: [['Launch a coin', '/launch'], ['Launches', '/markets'], ['Your coins', '/portfolio'], ['Stats', '/stats'], ['Docs', '/docs']] },
] as const;

const indexFor = (devnet: boolean): IndexItem[] => [
  { href: '/pokedex', name: 'Pokédex', meta: '17,000+ cards', cards: ['sv3pt5-199', 'swsh7-215'],
    desc: 'Every official card, searchable, with full art. Look one up before you buy, battle or bet it.' },
  { href: '/friends', name: 'Friends', meta: '@yourname', cards: ['base1-2', 'base1-15'],
    desc: 'Pick a trainer name, add friends and challenge them straight from your list.' },
  { href: '/markets', name: 'Launches', meta: '$PIKA', cards: ['sv8-238', 'swsh12-186'],
    desc: 'Every coin on the pad, with the real cards its fees have bought so far.' },
  { href: '/portfolio', name: 'Your coins', meta: 'Balances and stats', cards: ['base1-10', 'sv3pt5-205'],
    desc: 'The coins you hold in one list, plus launches, volume and fees across the pad.' },
  { href: '/launch-lab', name: 'Launch lab', meta: '16 mechanics', cards: ['swsh7-218', 'sv3pt5-205'],
    desc: '16 ways a coin can work with real cards, from card reserves and collateral to gacha pulls and raffles.' },
  devnet
    ? { href: '/battle', name: 'Practice on devnet', meta: 'Free test SOL', cards: ['base1-4', 'sv8-238'],
        desc: 'Battles, the card market and the launchpad all run on Solana devnet, so you can try everything for free.' }
    : { href: '/collection', name: 'Your collection', meta: 'Your cards', cards: ['base1-4', 'sv8-238'],
        desc: 'Every supported card in your wallet in one place, with its fighter and its market price.' },
];

export default function HomePage() {
  const network = useNetwork();
  const net = network?.mode === 'mainnet' ? 'MAINNET' : 'DEVNET';

  return (
    <div className="ow jp">
      <EnsoHero net={net} />
      <HeroStage net={net} />

      <section className="ii jp-pad" aria-labelledby="ii-h">
        <header className="ii-head">
          <h2 id="ii-h">Also inside</h2>
          <p>For collectors, traders and coin launchers.</p>
        </header>
        <InkIndex items={indexFor(net === 'DEVNET')} />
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
