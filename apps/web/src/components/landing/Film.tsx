'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';

const V = { reserve: 2, pick: 2, pot: 3 }; // the browser keeps the files for a day: a new render gets a new number
const PHONE = '(max-width: 760px) and (pointer: coarse), (max-height: 500px)'; // keep in step with landing.css

/**
 * Real cards, their Pokémon and the words themselves, in the room the battles are fought in (scripts/blender/films).
 * It plays while you look at it, from its start each time. On phones only the fight does, in an upright version of its own.
 * The others, and all of them for people who asked for less motion, are a still picture under the written heading: a video
 * that isn't displayed is never fetched (landing.css).
 */
export function Film({ name, title, say, alt, children }: { name: keyof typeof V; title: string; say: ReactNode; alt: string; children: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    const v = video.current!;
    const near = new IntersectionObserver((es) => { if (es.at(-1)!.isIntersecting) { v.preload = 'auto'; near.disconnect(); } }, { rootMargin: '100% 0px' });
    near.observe(v);
    return () => near.disconnect();
  }, []);
  useEffect(() => {
    const v = video.current!;
    if (stopped) { v.pause(); return; }
    const seen = new IntersectionObserver((es) => {
      const e = es.at(-1)!;
      if (e.intersectionRatio >= 0.35) v.play().catch(() => {}); // refused (a phone saving power): the still stays
      else if (!e.isIntersecting && v.currentTime) { v.pause(); v.currentTime = 0; }
    }, { threshold: [0, 0.35] });
    seen.observe(v);
    return () => seen.disconnect();
  }, [stopped]);

  const file = `/art/film/${name}-${V[name]}`;
  return (
    <section className={`film is-${name}`} aria-labelledby={`${name}-h`}>
      <h2 id={`${name}-h`} className="film-h jp-pad">{title}</h2>
      <div className="film-set">
        <picture>
          <source media={PHONE} srcSet={`${file}-tall.avif`} width={1170} height={1080} />
          {name !== 'pick' && <source media="(prefers-reduced-motion: reduce)" srcSet={`${file}-end.avif`} width={1920} height={960} />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${file}.avif`} alt={alt} width={1920} height={960} loading="lazy" decoding="async" />
        </picture>
        <video ref={video} className={on ? 'is-on' : undefined} muted loop playsInline preload="none" aria-hidden tabIndex={-1} onPlaying={() => setOn(true)}>
          {name === 'pot' && <source media={PHONE} src={`${file}-tall.av1.mp4`} type='video/mp4; codecs="av01.0.08M.10"' />}
          {name === 'pot' && <source media={PHONE} src={`${file}-tall.mp4`} type="video/mp4" />}
          <source src={`${file}.av1.mp4`} type='video/mp4; codecs="av01.0.08M.10"' />
          <source src={`${file}.mp4`} type="video/mp4" />
        </video>
      </div>
      <div className="film-say jp-pad">
        <p>{say}</p>
        <div className="film-go">
          <button type="button" className="btn ghost xl film-stop" aria-label={stopped ? 'Play the film' : 'Pause the film'} title={stopped ? 'Play' : 'Pause'} onClick={() => setStopped(!stopped)}>{stopped ? <Play size={20} aria-hidden /> : <Pause size={20} aria-hidden />}</button>
          {children}
        </div>
      </div>
    </section>
  );
}
