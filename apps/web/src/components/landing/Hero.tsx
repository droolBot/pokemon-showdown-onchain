import Link from 'next/link';
import { Handheld } from './Handheld';
import { PlayLink } from './PlayLink';

/** The landing's title screen: the name, the promise in a message window, and a handheld that plays it out. */
const PROOF = [
  { h: 'Escrow pays the winner', p: 'Stakes are held during the battle and paid out when it ends.' },
  { h: 'Same card, same fighter', p: 'A card always battles as the same Pokémon. The server sets it, not the player.' },
  { h: 'You approve every step', p: 'Your wallet signs each transaction.', link: { label: 'See what it signs', href: '/security' } },
];

export function Hero() {
  return (
    <div className="hx-track">
    <header className="hx">
      <div className="hx-main jp-pad">
        <div className="hx-copy">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <h1 className="hx-title"><img src="/art/game/logo.png" alt="Pokémon Showdown Onchain" width={1104} height={544} fetchPriority="high" /></h1>
          <div className="hx-say">
            <p className="hx-promise">Win the battle. Win the card.</p>
            <p>
              Bring the Pokémon cards you own. Each one fights as its Pokémon in a 6v6 Showdown battle, and you can
              stake SOL or the card itself.
            </p>
            <div className="hx-cta">
              <PlayLink className="btn accent xl" />
              <Link href="/battle" className="btn xl">Start a battle</Link>
            </div>
          </div>
        </div>
        <Handheld />
      </div>

      <ul className="hx-proof">
        {PROOF.map((x) => (
          <li key={x.h}>
            <b>{x.h}</b>
            <span>{x.p}{x.link && <> <Link href={x.link.href}>{x.link.label}</Link></>}</span>
          </li>
        ))}
      </ul>
    </header>
    </div>
  );
}
