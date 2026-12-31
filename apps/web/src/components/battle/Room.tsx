import './battle.css';

/**
 * The room a battle is fought in (scripts/blender/arena-scene.py): two platforms, a line of light between them, and
 * a light over each side. A parent's data-lit="a" or "b" leaves only that side's light on, "off" neither.
 */
export function Room() {
  return (
    <span className="room" aria-hidden>
      {['', '-left', '-right'].map((v) => (
        <picture key={v}>
          <source media="(max-width: 760px) and (orientation: portrait)" srcSet={`/art/arena-tall${v}-780.avif`} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={v ? `is${v}` : undefined} src={`/art/arena${v}-1200.avif`} srcSet={`/art/arena${v}-1200.avif 1200w, /art/arena${v}-2000.avif 2000w`} sizes="(min-width: 1500px) 1440px, 96vw" alt="" />
        </picture>
      ))}
    </span>
  );
}

/** The arena as a battle sees it, from behind you (stage.ts moves through this same picture). */
export function Arena({ lazy = false }: { lazy?: boolean }) {
  return (
    <picture className="bs-still" aria-hidden>
      <source media="(orientation: portrait)" srcSet="/art/fight-tall.avif" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/art/fight.avif" alt="" loading={lazy ? 'lazy' : undefined} decoding={lazy ? 'async' : undefined} />
    </picture>
  );
}
