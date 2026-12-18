import Link from 'next/link';
import { cardImage } from './cards';

/**
 * Below the hero: a pack is opened as you scroll (landing.css § 2, CSS scroll-driven, no JS).
 * The pack tears, the cards rise, four commons go to the back one by one, and the hit is
 * stamped. The point it ends on is real: a card's battle level comes from the card itself
 * (packages/battle-engine computeLevel), so the rarer pull is the stronger fighter.
 * Phones, reduced motion and browsers without scroll timelines get the last frame, still.
 */

// a Scarlet & Violet 151 pack. Pack-fresh = ungraded (grade 5, +4):
// Common 50 + 4 = 54; Special Illustration Rare 78 + 4 + ex 7 = 89
const COMMONS = [
  { id: 'sv3pt5-1', say: 'Not this one.' },
  { id: 'sv3pt5-4', say: 'Not this one either.' },
  { id: 'sv3pt5-7', say: 'Keep going.' },
  { id: 'sv3pt5-25', say: 'Not even Pikachu.' },
] as const;
const HIT = 'sv3pt5-199';

/** 本物, "the real thing", carved like the hero's seal: the characters are paper. */
const Seal = () => (
  <svg className="pl-seal" viewBox="0 0 56 100" aria-hidden>
    <defs>
      <filter id="pl-stamp" x="-8%" y="-8%" width="116%" height="116%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="11" result="n" />
        <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 2.1" result="speck" />
        <feComposite in="SourceGraphic" in2="speck" operator="in" result="ink" />
        <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="4" result="w" />
        <feDisplacementMap in="ink" in2="w" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <mask id="pl-seal-m">
        <rect width="56" height="100" fill="#fff" />
        <text x="28" y="43" textAnchor="middle" fill="#000">本</text>
        <text x="28" y="86" textAnchor="middle" fill="#000">物</text>
      </mask>
    </defs>
    <rect x="3" y="3" width="50" height="94" rx="3" fill="var(--c-red)" mask="url(#pl-seal-m)" filter="url(#pl-stamp)" />
  </svg>
);

const Face = ({ id, w }: { id: string; w: 480 | 720 }) => (
  <span className="pl-face">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={cardImage(id, w)} alt="" width={w} height={Math.round((w * 88) / 63)} loading="lazy" decoding="async" />
    {w === 720 && <span className="pl-foil" />}
  </span>
);

export function PullScene() {
  return (
    <section className="pl" aria-labelledby="pl-h">
      <div className="pl-pin jp-pad">
        <div className="pl-copy">
          <p className="pl-say is-0" aria-hidden>You’re hoping for one card.</p>
          {COMMONS.map((c, i) => <p key={c.id} className={`pl-say is-${i + 1}`} aria-hidden>{c.say}</p>)}
          <p className="pl-say is-5" aria-hidden>There it is.</p>
          <div className="pl-end">
            <h2 id="pl-h"><span>The rarer the pull,</span> <span>the stronger it fights.</span></h2>
            <p>
              Each card battles as its Pokémon, at a level set by the card itself: rarity, tier, grade and age.
              This Charizard ex fights at level 89. A common fights at 54.
            </p>
            <div className="pl-cta">
              <Link href="/team" className="jp-btn is-shu">Build your team</Link>
              <Link href="/docs/cards/how-cards-become-pokemon" className="wh-link">How levels work</Link>
            </div>
          </div>
        </div>

        <div className="pl-stage" aria-hidden>
          <div className="pl-pack">
            <span className="pl-half is-top" />
            <span className="pl-half is-body">
              <span className="pl-label">
                {['wash', 'band-l', 'band-r', 'button', 'enso'].map((a) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={a} src={`/art/${a}.webp`} alt="" width={1200} height={1200} loading="lazy" decoding="async" />
                ))}
              </span>
              <span className="pl-word"><b>Showdown</b><small>Onchain</small></span>
            </span>
            <span className="pl-shine" />
          </div>

          <div className="pl-stack">
            {COMMONS.map((c, i) => (
              <span key={c.id} className={`pl-card is-${i + 1}`}>
                <Face id={c.id} w={480} />
                <span className="pl-lv">Lv. 54</span>
              </span>
            ))}
            <span className="pl-card is-hit">
              <Face id={HIT} w={720} />
              <span className="pl-lv"><b>Charizard ex</b> <span>Lv. 89</span><Seal /></span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
