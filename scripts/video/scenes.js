/* The landing's six feature films. Each one is a single game screen: a place, real cards (the scans from
   pokemontcg.io) and Showdown's gen 5 sprites, and a message window that says one short line at a time.
   Nothing small to read, no title or end card: the page has the name beside the film.
   html() draws the screen, build(tl) moves it and returns the length. Styles: films.css. */
/* global $, $$, ART, card, spr, range, place, pixels */
const SCENES = {};
const img = (cls, file) => `<img class="${cls}" src="${ART}game/${file}.png" alt="">`;
const bg = (name) => img('bg', `bg-${name}`);
const ball = (cls = '') => `<div class="ball ${cls}">${img('lid', 'ball-xl')}${img('cup', 'ball-xl')}</div>`;
const real = (cls, id) => `<div class="c ${cls}">${card(id)}<i></i></div>`;
const mon = (cls, name, back) => `<img class="mon ${cls}" src="${spr(name, back)}" alt="">`;

/* the retro moves: steps for sprites, a white flash, a ball that wobbles and opens */
const pop = (tl, el, t, d = 0.4) => tl.fromTo(el, { autoAlpha: 0, scale: 0.2 }, { autoAlpha: 1, scale: 1, duration: d, ease: 'back.out(1.7)', immediateRender: false }, t);
const flash = (tl, t) => tl.set('.white', { autoAlpha: 0.9 }, t).to('.white', { autoAlpha: 0, duration: 0.35, ease: 'steps(5)' }, t + 0.06);
const wobble = (tl, el, t, n = 2) => { for (let i = 0; i < n; i++) tl.to(el, { keyframes: { rotation: [0, i % 2 ? 16 : -16, i % 2 ? -10 : 10, 0] }, duration: 0.34, ease: 'none' }, t + i * 0.5); return t + n * 0.5; };
const drop = (tl, el, t, y) => tl.fromTo(el, { autoAlpha: 1, y: -300, rotation: -200 }, { y, rotation: 0, duration: 0.55, ease: 'bounce.out', immediateRender: false }, t);
function unlock(tl, el, t) {
  flash(tl, t);
  tl.fromTo('.burst', { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'steps(8)', immediateRender: false }, t)
    .to(`${el} .lid`, { y: -330, rotation: -18, autoAlpha: 0, duration: 0.5, ease: 'power2.out' }, t)
    .to(`${el} .cup`, { y: 330, autoAlpha: 0, duration: 0.5, ease: 'power2.out' }, t);
}
/** the next line in the message window, typed out; its prompt blinks while it waits */
function say(tl, t, text) {
  const d = text.length / 34;
  tl.set('.say p', { text: '' }, t).set('.say b', { autoAlpha: 0 }, t).to('.say p', { text: { value: text }, duration: d, ease: 'none' }, t + 0.02)
    .to('.say b', { autoAlpha: 1, duration: 0.7, ease: 'steps(2)', repeat: 3 }, t + d + 0.25);
}
/** shut the blinds, so the film can start over */
function shut(tl, t) { tl.to('.blind i', { scaleY: 1, duration: 0.4, ease: 'steps(6)', stagger: 0.025 }, t); return t + 0.75; }

/* ============================== Win their card ============================== */
SCENES.friends = {
  poster: 7.9,
  html: () => `${bg('stadium')}${img('burst', 'burst')}
${img('pad p1', 'pad-stadium')}${img('pad p2', 'pad-stadium')}${mon('m2', 'blastoise')}${mon('m1', 'charizard', true)}
${range(1, 6).map(() => '<i class="fire"></i>').join('')}<div class="hp"><b>Blastoise</b><span><i></i></span></div>
${real('l', 'base1-4')}${real('r', 'base1-2')}${ball()}`,
  build(tl) {
    place('.burst', 960, 400); place('.l', 560, 420, { rotation: -4 }); place('.r', 1360, 420, { rotation: 4 }); place('.ball', 960, 400);
    place('.p1', 560, 790); place('.p2', 1360, 470); place('.m1', 560, 620); place('.m2', 1360, 290); place('.hp', 560, 170); place('.fire', 0, 0);
    tl.fromTo('.l', { autoAlpha: 0, x: -300 }, { autoAlpha: 1, x: 560, duration: 0.6, ease: 'power3.out' }, 0.3)
      .fromTo('.r', { autoAlpha: 0, x: 2220 }, { autoAlpha: 1, x: 1360, duration: 0.6, ease: 'power3.out' }, 0.45);
    say(tl, 0.5, 'Your Charizard against their Blastoise.');
    // both cards go into the ball
    drop(tl, '.ball', 2.1, 400);
    tl.to('.l', { x: 960, y: 400, scale: 0.08, rotation: -60, duration: 0.45, ease: 'power2.in' }, 2.65).set('.l', { autoAlpha: 0 }, 3.1)
      .to('.r', { x: 960, y: 400, scale: 0.08, rotation: 60, duration: 0.45, ease: 'power2.in' }, 2.75).set('.r', { autoAlpha: 0 }, 3.2);
    flash(tl, 3.15); wobble(tl, '.ball', 3.3);
    say(tl, 2.7, 'Escrow holds both cards.');
    // one hit settles it
    tl.to('.ball', { y: -300, duration: 0.35, ease: 'steps(6)' }, 4.5)
      .fromTo(['.p1', '.m1'], { autoAlpha: 1, x: -500 }, { x: 560, duration: 0.5, ease: 'steps(10)', immediateRender: false }, 4.6)
      .fromTo(['.p2', '.m2'], { autoAlpha: 1, x: 2400 }, { x: 1360, duration: 0.5, ease: 'steps(10)', immediateRender: false }, 4.6)
      .set('.hp', { autoAlpha: 1 }, 5.05);
    say(tl, 5.0, 'Charizard used Flamethrower!');
    $$('.fire').forEach((f, i) => tl.set(f, { autoAlpha: 1, x: 690, y: 500 }, 5.5 + i * 0.07)
      .to(f, { x: 1360 + (i % 3) * 50 - 50, y: 330 - (i % 2) * 70, scale: 2.6, duration: 0.4, ease: 'steps(9)' }, 5.5 + i * 0.07).set(f, { autoAlpha: 0 }, 5.95 + i * 0.07));
    flash(tl, 5.95);
    tl.to('.m2', { keyframes: { autoAlpha: [1, 0, 1, 0, 1] }, duration: 0.5, ease: 'steps(8)' }, 6.0)
      .to('.hp i', { scaleX: 0, duration: 0.6, ease: 'steps(16)' }, 6.05).set('.hp i', { backgroundColor: '#f2b52c' }, 6.3).set('.hp i', { backgroundColor: '#e2382c' }, 6.48)
      .to('.m2', { yPercent: 0, clipPath: 'inset(0% 0% 100% 0%)', duration: 0.35, ease: 'steps(8)' }, 6.7);
    // the winner's cards
    tl.set(['.m1', '.m2', '.p1', '.p2', '.hp'], { autoAlpha: 0 }, 7.25).fromTo('.burst', { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'steps(8)', immediateRender: false }, 7.2);
    flash(tl, 7.2);
    tl.fromTo('.l', { x: 960, y: 400, scale: 0.1, rotation: -90, autoAlpha: 1 }, { x: 740, y: 410, scale: 1, rotation: -8, duration: 0.55, ease: 'back.out(1.3)', immediateRender: false }, 7.2)
      .fromTo('.r', { x: 960, y: 400, scale: 0.1, rotation: 90, autoAlpha: 1 }, { x: 1180, y: 410, scale: 1, rotation: 8, duration: 0.55, ease: 'back.out(1.3)', immediateRender: false }, 7.28);
    say(tl, 7.3, 'You win. Both cards are yours!');
    return shut(tl, 9.6);
  },
};

/* ============================== Wonder Trade ============================== */
SCENES.wonder = {
  poster: 6.6,
  html: () => `<div class="night"></div>${img('burst', 'burst')}<div class="cable"><i></i></div>${real('a', 'base1-6')}${ball('b1')}${ball('b2')}${real('z', 'base1-10')}`,
  build(tl) {
    place('.burst', 960, 400); place(['.a', '.z'], 960, 410); place(['.b1', '.b2'], 960, 410); place('.cable', 960, 410);
    pop(tl, '.a', 0.3);
    say(tl, 0.5, 'Bye-bye, Gyarados!');
    flash(tl, 1.7);
    tl.to('.a', { scale: 0.08, rotation: 90, duration: 0.35, ease: 'power2.in' }, 1.45).set('.a', { autoAlpha: 0 }, 1.8).set('.b1', { autoAlpha: 1, scale: 1 }, 1.76)
      .fromTo('.cable', { autoAlpha: 1, scaleY: 0 }, { scaleY: 1, duration: 0.3, ease: 'steps(5)', immediateRender: false }, 2.1)
      .to('.b1', { scale: 0.55, duration: 0.3, ease: 'steps(5)' }, 2.1)
      .to('.b1', { x: 2300, rotation: 720, duration: 1.1, ease: 'power1.in' }, 2.45)
      .fromTo('.cable i', { x: 0 }, { x: 288, duration: 2.7, ease: 'none', immediateRender: false }, 2.1);
    say(tl, 2.5, 'Another trainer sends one too.');
    tl.fromTo('.b2', { autoAlpha: 1, x: -400, scale: 0.55, rotation: -720 }, { x: 960, rotation: 0, duration: 1.1, ease: 'power1.out', immediateRender: false }, 3.4)
      .to('.cable', { scaleY: 0, duration: 0.25, ease: 'steps(5)' }, 4.55).set('.cable', { autoAlpha: 0 }, 4.8)
      .to('.b2', { scale: 1, duration: 0.25, ease: 'steps(5)' }, 4.55);
    const o = wobble(tl, '.b2', 4.85) + 0.05;
    unlock(tl, '.b2', o);
    tl.fromTo('.z', { autoAlpha: 1, scale: 0.1 }, { scale: 1.06, duration: 0.55, ease: 'back.out(1.4)', immediateRender: false }, o);
    say(tl, o + 0.1, 'Take good care of Mewtwo!');
    return shut(tl, o + 2.5);
  },
};

/* ============================== Coins that buy cards ============================== */
/** a gold coin, 40 art pixels across */
const COIN = `<img src="${pixels(40, 40, (x, y) => {
  const d = Math.hypot(x - 19.5, y - 19.5), light = x + y < 39;
  return d > 20 ? null : d > 18.4 ? '#2a2019' : d > 15.6 ? (light ? '#fff3a8' : '#d99c14') : d > 14.6 ? (light ? '#c98a12' : '#ffe98a') : '#f7c632';
})}" alt="">`;

SCENES.launches = {
  poster: 7,
  html: () => `${bg('sea')}${img('burst', 'burst')}<div class="coin">${COIN}${mon('', 'charizard')}</div><b class="tick">$CHAR</b>
<div class="jar"><b>Card reserve</b><span><i></i></span></div>${range(1, 6).map(() => '<i class="fee"></i>').join('')}${real('buy', 'sv3pt5-199')}`,
  build(tl) {
    place('.burst', 960, 400); place('.coin', 520, 390); place('.tick', 520, 690); place('.jar', 1330, 400); place('.fee', 520, 390); place('.buy', 960, 410);
    tl.fromTo('.coin', { autoAlpha: 1, y: -400 }, { y: 390, duration: 0.6, ease: 'bounce.out' }, 0.25).set(['.tick'], { autoAlpha: 1 }, 0.8);
    pop(tl, '.jar', 0.7);
    tl.set('.jar i', { scaleX: 0 }, 0);
    say(tl, 0.6, 'Every trade of this coin pays a fee.');
    $$('.fee').forEach((f, i) => {
      const t = 1.6 + i * 0.5;
      tl.to('.coin', { keyframes: { scaleX: [1, 0.1, 1] }, duration: 0.36, ease: 'steps(8)' }, t)
        .set(f, { autoAlpha: 1 }, t + 0.2).to(f, { x: 1000 + i * 118, duration: 0.5, ease: 'none' }, t + 0.2)
        .to(f, { keyframes: { y: [390, 130, 446] }, duration: 0.5, ease: 'steps(12)' }, t + 0.2).set(f, { autoAlpha: 0 }, t + 0.7)
        .to('.jar i', { scaleX: (i + 1) / 6, duration: 0.2, ease: 'steps(4)' }, t + 0.7);
    });
    say(tl, 2.9, 'Half of it is saved for a real card.');
    tl.to('.jar i', { keyframes: { backgroundColor: ['#48c058', '#fffdf4', '#48c058', '#fffdf4', '#48c058'] }, duration: 0.5, ease: 'steps(8)' }, 5.0);
    flash(tl, 5.6);
    tl.set(['.coin', '.tick', '.jar'], { autoAlpha: 0 }, 5.62)
      .fromTo('.burst', { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'steps(8)', immediateRender: false }, 5.6)
      .fromTo('.buy', { autoAlpha: 1, scale: 0.1, rotation: -120 }, { scale: 1.06, rotation: 0, duration: 0.6, ease: 'back.out(1.3)', immediateRender: false }, 5.62);
    say(tl, 5.8, 'Full! The reserve buys Charizard ex.');
    return shut(tl, 8.4);
  },
};

/* ============================== Launch lab ============================== */
SCENES.lab = {
  poster: 7,
  html: () => `${bg('cave')}${img('burst', 'burst')}<div class="rack">${range(1, 17).map(() => img('', 'ball')).join('')}</div><i class="hand"></i>${ball()}${real('won', 'swsh7-215')}`,
  build(tl) {
    place('.burst', 960, 400); place('.rack', 960, 400); place(['.ball', '.won'], 960, 410); place('.hand', 0, 0);
    const balls = $$('.rack img'), spot = (i) => ({ x: 960 - 546 + balls[i].offsetLeft + 60, y: 400 - 234 + balls[i].offsetTop - 34 });
    tl.set('.rack', { autoAlpha: 1 }, 0).fromTo(balls, { autoAlpha: 0, y: -40 }, { autoAlpha: 1, y: 0, duration: 0.2, stagger: 0.05, ease: 'steps(4)' }, 0.3);
    say(tl, 0.5, '17 ways a coin can work with real cards.');
    [1, 2, 8].forEach((i, k) => tl.set('.hand', { autoAlpha: 1, ...spot(i) }, 1.6 + k * 0.38));
    const p = balls[8];
    tl.to(p, { keyframes: { y: [0, -26, 0] }, duration: 0.3, ease: 'steps(6)' }, 2.6).set('.hand', { autoAlpha: 0 }, 2.95);
    flash(tl, 2.95);
    tl.set('.rack', { autoAlpha: 0 }, 2.97);
    pop(tl, '.ball', 2.97);
    say(tl, 3.1, 'This one is a prize draw.');
    const o = wobble(tl, '.ball', 3.7, 3) + 0.05;
    unlock(tl, '.ball', o);
    tl.fromTo('.won', { autoAlpha: 1, scale: 0.1 }, { scale: 1.06, duration: 0.55, ease: 'back.out(1.4)', immediateRender: false }, o);
    say(tl, o + 0.1, 'You pulled Umbreon VMAX!');
    return shut(tl, o + 2.7);
  },
};

/* ============================== Your cards fight ============================== */
const GO = [['base1-58', 'pikachu', 'Pikachu', 'meadow', 508], ['base3-5', 'gengar', 'Gengar', 'stadium', 478], ['base1-4', 'charizard', 'Charizard', 'desert', 430]]; // the last number stands it on its pad

SCENES.team = {
  poster: 6.4,
  html: () => GO.map(([id, s, , place_], i) => `<section class="go g${i}">${bg(place_)}${img('pad', `pad-${place_}`)}${real('from', id)}${mon('to', s)}</section>`).join(''),
  build(tl) {
    let t = 0;
    GO.forEach(([, , name, , y], i) => {
      const g = `.g${i}`;
      place(`${g} .from`, 560, 420, { rotation: -4 }); place(`${g} .to`, 1330, 420); place(`${g} .pad`, 1330, 690);
      if (i) { flash(tl, t); tl.set(g, { autoAlpha: 1 }, t); } else tl.set(g, { autoAlpha: 1 }, 0);
      tl.fromTo(`${g} .from`, { autoAlpha: 1, x: -300 }, { x: 560, duration: 0.45, ease: 'power3.out' }, t + 0.15)
        .set(`${g} .pad`, { autoAlpha: 1 }, t)
        .to(`${g} .from i`, { keyframes: { opacity: [0, 1, 0, 1, 0] }, duration: 0.45, ease: 'steps(8)' }, t + 0.7)
        .fromTo(`${g} .to`, { autoAlpha: 1, x: 560, y, scale: 0.1, filter: 'brightness(8)' }, { x: 1330, scale: 1, duration: 0.42, ease: 'steps(9)', immediateRender: false }, t + 1.05)
        .to(`${g} .to`, { keyframes: { y: [y, y - 170, y] }, duration: 0.42, ease: 'steps(9)' }, t + 1.05)
        .set(`${g} .to`, { filter: 'brightness(1)' }, t + 1.5)
        .to(`${g} .to`, { keyframes: { y: [y, y - 36, y, y - 36, y] }, duration: 0.7, ease: 'steps(10)' }, t + 1.6);
      say(tl, t + 0.95, `Go! ${name}!`);
      t += 2.55;
    });
    return shut(tl, t + 0.25);
  },
};

/* ============================== Pokédex ============================== */
// classic holos, 151 illustration rares and Evolving Skies alternate arts, shuffled (37 is coprime with 110)
const WALL = (() => {
  const a = [...range(1, 30).map((n) => `base1-${n}`), ...range(1, 16).map((n) => `base2-${n}`), ...range(170, 207).map((n) => `sv3pt5-${n}`), ...range(212, 237).map((n) => `swsh7-${n}`)];
  return range(0, 39).map((i) => a[(i * 37) % a.length]);
})();
const ZARDS = ['base1-4', 'base5-4', 'gym2-2', 'neo4-107', 'ecard3-146'];

SCENES.pokedex = {
  poster: 6.2,
  html: () => `<div class="dex">${img('lens', 'lens')}<div class="glass"><div class="wall">${WALL.map((id) => card(id, '', false)).join('')}</div>
<div class="row">${ZARDS.map((id) => `<div>${card(id)}</div>`).join('')}</div></div></div>`,
  build(tl) {
    const row = $$('.row > div');
    tl.fromTo('.wall', { y: 0 }, { y: -560, duration: 3.4, ease: 'none' }, 0);
    say(tl, 0.5, 'Over 20,000 cards, from every set since 1999.');
    tl.set('.say p', { text: '' }, 2.6).set('.say b', { autoAlpha: 0 }, 2.6).set('.say p', { text: 'Search: ' }, 2.6)
      .to('.say p', { text: { value: 'Search: charizard' }, duration: 0.75, ease: 'none' }, 2.7);
    tl.set('.wall', { autoAlpha: 0 }, 3.65);
    flash(tl, 3.63);
    tl.fromTo(row, { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.08, ease: 'steps(6)' }, 3.75);
    say(tl, 4.0, '108 cards found.');
    tl.to(row.slice(1), { autoAlpha: 0, duration: 0.25, ease: 'steps(4)' }, 5.3)
      .to(row[0], { x: 664, scale: 1.62, duration: 0.5, ease: 'back.out(1.2)' }, 5.4);
    say(tl, 5.6, 'Charizard, Base Set, 1999.');
    return shut(tl, 7.7);
  },
};
