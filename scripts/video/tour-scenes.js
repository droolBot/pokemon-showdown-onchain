/* The first-visit tour's how-to clips, in the films' own look: one game screen, a pointer that presses
   the buttons, and a message window with one short line per step. Rendered with
     node scripts/video/render.mjs --tour            all four
     node scripts/video/render.mjs --tour buy        one
   They are cut to 16:10, so everything sits between x 96 and 1824. */
/* global SCENES, $, $$, card, spr, range, place, pixels, bg, img, ball, real, mon, pop, flash, say, shut */
const ARROW = ['X', 'XX', 'XoX', 'XooX', 'XoooX', 'XooooX', 'XoooooX', 'XooooooX', 'XoooooooX', 'XooooooooX', 'XoooooXXXXX', 'XooXooX', 'XoX XooX', 'XX  XooX', 'X    XooX', '     XooX', '      XX'];
const PTR = `<img class="ptr" src="${pixels(11, 17, (x, y) => ({ X: '#2a2019', o: '#fffdf4' })[ARROW[y][x]])}" alt="">`;
const TAP = '<i class="tap"></i>';
const over = () => TAP + PTR;
const bt = (cls, text) => `<div class="bt ${cls}"><b>${text}</b></div>`;

const mid = (el) => { const r = (typeof el === 'string' ? $(el) : el).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
const point = (tl, x, y) => tl.set('.ptr', { x, y, autoAlpha: 1 }, 0);
/** walk the pointer to el and press it; returns the moment it is pressed */
function press(tl, t, el, d = 0.6) {
  const p = mid(el), at = t + d + 0.08;
  tl.to('.ptr', { x: p.x, y: p.y, duration: d, ease: 'power2.inOut' }, t)
    .to('.ptr', { scale: 0.8, duration: 0.08, repeat: 1, yoyo: true }, at)
    .to(el, { scale: 0.94, duration: 0.09, repeat: 1, yoyo: true }, at)
    .fromTo('.tap', { x: p.x, y: p.y, scale: 0.3, autoAlpha: 1 }, { scale: 1.5, autoAlpha: 0, duration: 0.4, ease: 'steps(6)', immediateRender: false }, at);
  return at;
}

/* ============================== test SOL from the faucet ============================== */
SCENES['tour-faucet'] = {
  poster: 6.6, over,
  html: () => `${bg('meadow')}<div class="win w1"><p>Your wallet</p><b class="sum"><s>0</s> SOL</b>${bt('copy', 'Copy address')}</div>
<div class="win w2"><p>faucet.solana.com</p><b class="addr"></b>${bt('go2', 'Confirm airdrop')}</div>${range(1, 7).map(() => '<i class="fee"></i>').join('')}`,
  build(tl) {
    place(['.w1', '.w2'], 960, 410); place('.fee', 960, 200);
    point(tl, 1500, 640);
    tl.set('.w1', { autoAlpha: 1 }, 0);
    say(tl, 0.5, 'Copy your wallet address.');
    const a = press(tl, 0.9, '.copy');
    tl.set('.copy b', { text: 'Copied!' }, a + 0.12);
    tl.set('.w1', { autoAlpha: 0 }, a + 1.0);
    pop(tl, '.w2', a + 1.0, 0.3);
    say(tl, a + 1.1, 'Paste it at faucet.solana.com.');
    tl.to('.addr', { text: { value: '8hCU1ihQ...uHmeyTm' }, duration: 0.5, ease: 'none' }, a + 1.6);
    const c = press(tl, a + 2.2, '.go2');
    tl.set('.w2', { autoAlpha: 0 }, c + 0.5).set('.w1', { autoAlpha: 1 }, c + 0.5).set('.copy', { display: 'none' }, c + 0.5).to('.ptr', { x: 1600, y: 700, duration: 0.5 }, c + 0.4);
    $$('.fee').forEach((f, i) => tl.fromTo(f, { x: 660 + i * 100, y: -80, autoAlpha: 1 }, { y: 420, duration: 0.45, ease: 'steps(9)', immediateRender: false }, c + 0.55 + i * 0.07).set(f, { autoAlpha: 0 }, c + 1.02 + i * 0.07));
    tl.set('.sum s', { text: '1' }, c + 1.1);
    say(tl, c + 1.1, '1 test SOL. It is free.');
    return shut(tl, c + 3.0);
  },
};

/* ============================== build a team ============================== */
const SIX = [['base1-4', 'charizard'], ['base1-2', 'blastoise'], ['base1-15', 'venusaur'], ['base1-58', 'pikachu'], ['base1-10', 'mewtwo'], ['base3-5', 'gengar']];
SCENES['tour-team'] = {
  poster: 5.2, over: () => bt('save', 'Save team') + over(),
  html: () => `${bg('sea')}<div class="six">${SIX.map(([, s]) => `<span><img src="${spr(s)}" alt=""></span>`).join('')}</div>
<div class="hand6">${SIX.map(([id]) => `<div class="c">${card(id)}</div>`).join('')}</div>`,
  build(tl) {
    const cards = $$('.hand6 .c'), slots = $$('.six img');
    place('.save', 1560, 950);
    point(tl, 900, 760);
    tl.set(cards, { autoAlpha: 1 }, 0).set(slots, { autoAlpha: 0 }, 0).set('.save', { autoAlpha: 1 }, 0);
    say(tl, 0.4, 'Pick six of your cards.');
    let t = 0.7;
    cards.forEach((c, i) => {
      const a = press(tl, t, c, i ? 0.3 : 0.5);
      tl.to(c, { opacity: 0.35, duration: 0.2, ease: 'steps(3)' }, a + 0.18);
      pop(tl, slots[i], a + 0.08, 0.3);
      t = a + 0.14;
    });
    const s = press(tl, t + 0.15, '.save', 0.5);
    flash(tl, s + 0.15);
    tl.to(slots, { y: -24, duration: 0.15, yoyo: true, repeat: 1, stagger: 0.07, ease: 'steps(3)' }, s + 0.35);
    say(tl, s + 0.2, 'Team saved. Ready to battle!');
    return shut(tl, s + 2.4);
  },
};

/* ============================== buy a card ============================== */
const SHOP = [['base2-60', '0.02'], ['base1-58', '0.03'], ['cel25-5', '0.05']];
SCENES['tour-buy'] = {
  poster: 6.4, over,
  html: () => `${bg('desert')}${img('burst', 'burst')}<div class="shop">${SHOP.map(([id, p]) => `<div><div class="c">${card(id)}</div>${bt('red', `${p} SOL`)}</div>`).join('')}</div>
<div class="win ask"><p>Your wallet asks</p><b>Pay 0.03 SOL?</b>${bt('yes', 'Approve')}</div>${real('got', 'base1-58')}`,
  build(tl) {
    place('.burst', 960, 400); place('.ask', 960, 410); place('.got', 960, 410);
    point(tl, 1560, 720);
    tl.set(['.shop', '.shop .c'], { autoAlpha: 1 }, 0);
    say(tl, 0.4, 'Pick a card and press its price.');
    const a = press(tl, 1.3, $$('.shop .bt')[1], 0.7);
    tl.to('.shop', { opacity: 0.25, duration: 0.2, ease: 'steps(3)' }, a + 0.3);
    pop(tl, '.ask', a + 0.35, 0.3);
    say(tl, a + 0.4, 'Approve it in your wallet.');
    const c = press(tl, a + 1.3, '.yes');
    flash(tl, c + 0.3);
    tl.set(['.shop', '.ask'], { autoAlpha: 0 }, c + 0.32).to('.ptr', { x: 1640, y: 720, duration: 0.5 }, c + 0.3)
      .fromTo('.burst', { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'steps(8)', immediateRender: false }, c + 0.3)
      .fromTo('.got', { autoAlpha: 1, scale: 0.1, rotation: -120 }, { scale: 1.06, rotation: 0, duration: 0.55, ease: 'back.out(1.3)', immediateRender: false }, c + 0.3);
    say(tl, c + 0.5, 'Pikachu is yours, on-chain.');
    return shut(tl, c + 2.9);
  },
};

/* ============================== a battle ============================== */
SCENES['tour-battle'] = {
  poster: 5.6,
  over: () => `<div class="moves">${['Thunderbolt', 'Quick Attack', 'Iron Tail', 'Volt Tackle'].map((m) => bt('', m)).join('')}</div>${over()}`,
  html: () => `${bg('stadium')}${img('burst', 'burst')}<div class="win find"><p>Your stake</p><b>0.05 SOL</b>${bt('match', 'Find a match')}</div>
${img('pad p1', 'pad-stadium')}${img('pad p2', 'pad-stadium')}${mon('m2', 'gyarados')}${mon('m1', 'pikachu', true)}<div class="hp"><b>Gyarados</b><span><i></i></span></div><i class="bolt"></i>`,
  build(tl) {
    place('.burst', 960, 400); place('.find', 960, 410);
    place('.p1', 600, 790); place('.p2', 1330, 470); place('.m1', 600, 640); place('.m2', 1330, 300); place('.hp', 600, 170); place('.bolt', 1330, 270); place('.moves', 960, 948);
    point(tl, 1500, 700);
    tl.set('.find', { autoAlpha: 1 }, 0);
    say(tl, 0.4, 'Set a stake and find a match.');
    const a = press(tl, 1.1, '.match');
    flash(tl, a + 0.35);
    tl.set('.find', { autoAlpha: 0 }, a + 0.37)
      .fromTo(['.p1', '.m1'], { autoAlpha: 1, x: -500 }, { x: 600, duration: 0.5, ease: 'steps(10)', immediateRender: false }, a + 0.45)
      .fromTo(['.p2', '.m2'], { autoAlpha: 1, x: 2400 }, { x: 1330, duration: 0.5, ease: 'steps(10)', immediateRender: false }, a + 0.45)
      .set(['.hp', '.moves'], { autoAlpha: 1 }, a + 0.95).set('.say p', { text: '' }, a + 0.95).set('.say b', { opacity: 0 }, a + 0.95);
    const c = press(tl, a + 1.3, $('.moves .bt'));
    tl.set('.moves', { autoAlpha: 0 }, c + 0.2).to('.ptr', { x: 1640, y: 700, duration: 0.4 }, c + 0.15);
    say(tl, c + 0.22, 'Pikachu used Thunderbolt!');
    tl.set('.bolt', { autoAlpha: 1 }, c + 0.8).set('.bolt', { autoAlpha: 0 }, c + 0.92).set('.bolt', { autoAlpha: 1, scaleX: -1 }, c + 1.0).set('.bolt', { autoAlpha: 0 }, c + 1.14);
    flash(tl, c + 1.12);
    tl.to('.hp i', { scaleX: 0, duration: 0.6, ease: 'steps(16)' }, c + 1.2).set('.hp i', { backgroundColor: '#f2b52c' }, c + 1.45).set('.hp i', { backgroundColor: '#e2382c' }, c + 1.63)
      .to('.m2', { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.35, ease: 'steps(8)' }, c + 1.9);
    say(tl, c + 2.2, 'You win 0.0975 SOL!');
    tl.fromTo('.burst', { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'steps(8)', immediateRender: false }, c + 2.2)
      .to('.m1', { y: 600, duration: 0.16, yoyo: true, repeat: 3, ease: 'steps(3)' }, c + 2.4);
    return shut(tl, c + 4.0);
  },
};
