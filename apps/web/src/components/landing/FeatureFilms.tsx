'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import FILMS from './films.json';

/**
 * The features section: one short film per feature (scripts/video renders them), each beside its story.
 * The line under each title says only what the steps don't: the steps carry the detail.
 * A film shows the screen and cursor doing the real flow, then a drawn shot of what happens
 * underneath. The steps beside it are the film's own captions (films.json, written by the
 * renderer): the current one lights up and fills as the film plays, and clicking one jumps there.
 * Desktop starts downloading every film as soon as the page has loaded (AV1, H.264 for older
 * Safari) and plays each while it's on screen; phones and reduced motion get the poster and a tap.
 */

/** Bump when scripts/video re-renders the films: the files are cached for a year under this version. */
const V = 7; // never reuse a number: 3 was the rejected blue renders, cached in some browsers

type Key = keyof typeof FILMS;
const LIST: { id: Key; name: string; desc: string; href: string; cta: string }[] = [
  { id: 'friends', name: 'Win their card', href: '/friends', cta: 'Challenge a friend',
    desc: 'Challenge a friend and put a real card on the line.' },
  { id: 'wonder', name: 'Wonder Trade', href: '/battle', cta: 'Try Wonder Trade',
    desc: 'Send one of your cards in and get another trainer’s card back.' },
  { id: 'launches', name: 'Coins that buy cards', href: '/markets', cta: 'See the coins',
    desc: 'Launch a Pokémon coin. Anyone can check its card reserve.' },
  { id: 'lab', name: 'Launch lab', href: '/launch-lab', cta: 'Open the lab',
    desc: 'From reserves and collateral to gacha pulls and raffles.' },
  { id: 'team', name: 'Your cards fight', href: '/team', cta: 'Build your team',
    desc: 'Every card in your wallet is a fighter.' },
  { id: 'pokedex', name: 'Pokédex', href: '/pokedex', cta: 'Open the Pokédex',
    desc: 'Every official card since 1999, over 20,000 of them. Look one up before you buy, battle or bet it.' },
];

export function FeatureFilms() {
  return (
    <div className="fm-list">
      {LIST.map((f, i) => <Film key={f.id} {...f} flip={i % 2 === 1} />)}
    </div>
  );
}

function Film({ id: k, name, desc, href, cta, flip }: (typeof LIST)[number] & { flip: boolean }) {
  const { len, steps } = FILMS[k];
  const video = useRef<HTMLVideoElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [paused, setPaused] = useState(true);

  useEffect(() => {
    const v = video.current, ol = list.current;
    if (!v || !ol) return;
    const items = Array.from(ol.children) as HTMLElement[];
    const still = window.matchMedia('(max-width: 760px), (prefers-reduced-motion: reduce)');
    let raf = 0;
    const paint = () => {
      const t = v.currentTime;
      steps.forEach((s, i) => {
        const end = steps[i + 1]?.t ?? len;
        items[i]?.style.setProperty('--fp', Math.min(1, Math.max(0, (t - s.t) / (end - s.t))).toFixed(3));
        items[i]?.classList.toggle('is-on', t >= s.t && t < end);
      });
      raf = v.paused ? 0 : requestAnimationFrame(paint);
    };
    const onPlay = () => { setPaused(false); cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); };
    const onPause = () => { setPaused(true); paint(); };
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('seeked', paint);
    // fetch the film once the page itself has loaded, so it is ready before you scroll to it
    const warm = () => {
      if (still.matches || v.preload === 'auto') return;
      v.preload = 'auto';
      if (v.readyState === 0 && v.paused) v.load();
    };
    if (document.readyState === 'complete') warm();
    else window.addEventListener('load', warm, { once: true });
    const io = new IntersectionObserver(([e]) => {
      if (still.matches) return;
      if (e?.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.5 });
    io.observe(v);
    return () => {
      io.disconnect();
      window.removeEventListener('load', warm);
      cancelAnimationFrame(raf);
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('seeked', paint);
    };
  }, [len, steps]);

  // play() rejects when a pause interrupts it; that's expected, not an error
  const toggle = () => { const v = video.current; if (!v) return; if (v.paused) v.play().catch(() => {}); else v.pause(); };
  const jump = (t: number) => { const v = video.current; if (!v) return; v.currentTime = t; v.play().catch(() => {}); };

  return (
    <article className={`fm-ch${flip ? ' is-flip' : ''}`}>
      <div className={`fm-media${paused ? ' is-paused' : ''}`}>
        <video ref={video} muted loop playsInline preload="none" width={1280} height={720} poster={`/media/features/${k}.webp?v=${V}`}>
          <source src={`/media/features/${k}.av1.mp4?v=${V}`} type='video/mp4; codecs="av01.0.05M.08"' />
          <source src={`/media/features/${k}.mp4?v=${V}`} type="video/mp4" />
        </video>
        <button type="button" className="fm-toggle" onClick={toggle} aria-label={`${paused ? 'Play' : 'Pause'} the ${name} film`} />
      </div>
      <div className="fm-txt">
        <h3>{name}</h3>
        <p className="fm-lede">{desc}</p>
        <ol ref={list} className="fm-steps" aria-label={`What the ${name} film shows`}>
          {steps.map((s) => (
            <li key={s.t}><button type="button" onClick={() => jump(s.t)}>{s.text}</button></li>
          ))}
        </ol>
        {k === 'pokedex' && (
          <form className="fm-search" action="/pokedex#search" role="search">
            <input className="input" name="q" type="search" placeholder="Search 20,000+ cards" aria-label="Search 20,000+ Pokémon cards" maxLength={60} />
          </form>
        )}
        <Link href={href} className="btn">{cta}</Link>
      </div>
    </article>
  );
}
