'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { clientConfig } from '@/lib/clientConfig';

/**
 * The features section: one short film per feature (scripts/video renders them) beside its name.
 * Each film is a single game screen that tells its own story in a message window, so the page adds
 * one line and one button. A film plays while it is on screen, and they all start downloading as soon
 * as the page has loaded (AV1, H.264 for older Safari). With reduced motion or data saving on, it shows
 * the poster and waits for a click. Phones get the same list as a menu, without the films (landing.css).
 */

/** Bump when scripts/video re-renders the films: the files are cached for a year under this version. */
const V = 8; // never reuse a number: 3 was the rejected blue renders, cached in some browsers

const LIST = [
  { id: 'friends', pokemon: 'jigglypuff', name: 'Win their card', href: '/friends', cta: 'Challenge a friend',
    desc: 'Challenge a friend and put a real card on the line.' },
  { id: 'wonder', pokemon: 'kadabra', name: 'Wonder Trade', href: '/battle', cta: 'Try Wonder Trade',
    desc: 'Send one of your cards in and get another trainer’s card back.' },
  { id: 'launches', pokemon: 'gimmighoul', name: 'Coins that buy cards', href: '/markets', cta: 'See the coins',
    desc: 'Launch a Pokémon coin. Anyone can check its card reserve.' },
  { id: 'lab', pokemon: 'ditto', name: 'Launch lab', href: '/launch-lab', cta: 'Open the lab',
    desc: 'From reserves and collateral to gacha pulls and raffles.' },
  { id: 'team', pokemon: 'eevee', name: 'Your cards fight', href: '/team', cta: 'Build your team',
    desc: 'Every card in your wallet is a fighter.' },
  { id: 'pokedex', pokemon: 'porygon', name: 'Pokédex', href: '/pokedex', cta: 'Open the Pokédex',
    desc: 'Look a card up before you buy it, battle it or bet it.' },
];

export function FeatureFilms() {
  return <>{LIST.map((f, i) => <Film key={f.id} {...f} flip={i % 2 === 1} />)}</>;
}

function Film({ id, pokemon, name, desc, href, cta, flip }: (typeof LIST)[number] & { flip: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(true);

  useEffect(() => {
    const v = video.current;
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!v || window.matchMedia('(max-width: 760px)').matches) return;
    v.poster = `/media/features/${id}.webp?v=${V}`; // set here: a browser fetches a poster even when the film is hidden
    if (saver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // fetch the film once the page itself has loaded, so it is ready before you scroll to it
    const warm = () => { v.preload = 'auto'; if (v.readyState === 0 && v.paused) v.load(); };
    if (document.readyState === 'complete') warm();
    else window.addEventListener('load', warm, { once: true });
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.5 });
    io.observe(v);
    return () => { io.disconnect(); window.removeEventListener('load', warm); };
  }, [id]);

  // play() rejects when a pause interrupts it; that's expected, not an error
  const toggle = () => { const v = video.current; if (!v) return; if (v.paused) v.play().catch(() => {}); else v.pause(); };

  return (
    <article className={`fm-ch${flip ? ' is-flip' : ''}`}>
      <div className={`fm-media${paused ? ' is-paused' : ''}`}>
        <video ref={video} muted loop playsInline preload="none" width={1280} height={720}
          onPlay={() => setPaused(false)} onPause={() => setPaused(true)}>
          <source src={`/media/features/${id}.av1.mp4?v=${V}`} type='video/mp4; codecs="av01.0.05M.08"' />
          <source src={`/media/features/${id}.mp4?v=${V}`} type="video/mp4" />
        </video>
        <button type="button" className="fm-toggle" onClick={toggle} aria-label={`${paused ? 'Play' : 'Pause'} the ${name} film`} />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="fm-icon" src={`${clientConfig.spriteHost}/gen5/${pokemon}.png`} alt="" width={96} height={96} loading="lazy" />
      <div className="fm-txt">
        <h3><Link href={href}>{name}</Link></h3>
        <p>{desc}</p>
        {id === 'pokedex' && (
          <form className="fm-search" action="/pokedex#search" role="search">
            <input className="input" name="q" type="search" placeholder="Search 20,000+ cards" aria-label="Search 20,000+ Pokémon cards" maxLength={60} />
          </form>
        )}
        <Link href={href} className="btn">{cta}</Link>
      </div>
    </article>
  );
}
