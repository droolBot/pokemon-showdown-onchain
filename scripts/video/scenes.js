/* The six feature films for the landing's "Also inside" section. Each scene has:
   kanji / name / line for the title card, title for the window tab, app() = the recreated screens
   (1280×800, mirroring the real pages), fx() = the full-frame shot of what happens underneath,
   and build(tl), which lays out the cursor flow and returns the time its last shot ends.
   Card art is the real scan from pokemontcg.io; sprites are Showdown's gen 5 set, as in the app. */
/* global gsap, $, $$, ART, tcg, spr, card, SEARCH, nav, range, pt, at, place, cam, rest, cursorIn, hit, type, count, caption, stamp, go, winIn, winOut, through, CUR */
const SCENES = {};

/** a seeded random walk that drifts upward: sparklines and the price chart */
function walk(seed, n, w, h, up = 0.62) {
  let s = seed, y = h * 0.7;
  const out = [];
  for (let i = 0; i < n; i++) {
    s = (s * 9301 + 49297) % 233280;
    y = Math.min(h - 2, Math.max(2, y - (s / 233280 - (1 - up)) * h * 0.22));
    out.push(`${((i / (n - 1)) * w).toFixed(1)} ${y.toFixed(1)}`);
  }
  return `M${out.join(' L')}`;
}

/* ============================== 図鑑 Pokédex ============================== */
const DX_REEL = ['base1-15', 'base1-10', 'base1-16', 'base1-1', 'base1-6', 'base1-14', 'base1-2', 'base1-4', 'base1-12'];
const DX_GRID = [
  ['base1-4', 'Charizard', 'Base', 'Rare Holo'], ['base4-4', 'Charizard', 'Base Set 2', 'Rare Holo'], ['base5-4', 'Dark Charizard', 'Team Rocket', 'Rare Holo'],
  ['base5-21', 'Dark Charizard', 'Team Rocket', 'Rare'], ['gym2-2', 'Blaine’s Charizard', 'Gym Challenge', 'Rare Holo'], ['neo4-107', 'Shining Charizard', 'Neo Destiny', 'Rare Shining'],
  ['base6-3', 'Charizard', 'Legendary Collection', 'Rare Holo'], ['ecard1-6', 'Charizard', 'Expedition Base Set', 'Rare Holo'], ['ecard1-39', 'Charizard', 'Expedition Base Set', 'Rare'],
  ['ecard1-40', 'Charizard', 'Expedition Base Set', 'Rare'], ['ecard3-146', 'Charizard', 'Skyridge', 'Rare Secret'], ['ex3-100', 'Charizard', 'Dragon', 'Rare Secret'],
];
// classic holos, 151 illustration rares and Evolving Skies alt arts, shuffled (37 is coprime with 110)
const DX_WALL = (() => {
  const a = [...range(1, 30).map((n) => `base1-${n}`), ...range(1, 16).map((n) => `base2-${n}`), ...range(170, 207).map((n) => `sv3pt5-${n}`), ...range(212, 237).map((n) => `swsh7-${n}`)];
  return range(0, 107).map((i) => a[(i * 37) % a.length]);
})();

SCENES.pokedex = {
  poster: 12.2,
  kanji: '図鑑', name: 'Pokédex', title: 'Pokédex', line: 'Every official card, searchable, with the real scan.',
  app: () => `${nav('Pokédex')}
<section class="pg p1"><div class="sc">
  <div class="dx-hero"><h1 class="dx-title">POKÉDEX</h1>
    <p class="dx-lede">Every Pokémon Trading Card Game card, in one place. Drag the reel, then search the full archive below. Tap any card to inspect the real scan.</p>
    <div class="dx-reel"><div class="dx-track">${DX_REEL.map((id) => card(id)).join('')}</div></div></div>
  <div class="dx-ctrl"><div class="input dx-search">${SEARCH}<span class="q"></span><span class="caret"></span><span class="ph">Search 20,000+ cards: Charizard, Pikachu, Mewtwo…</span></div>
    <div class="dx-pills">${['See All', 'Mega Evolution', 'Pokémon ex', 'VMAX', 'Special Art'].map((f, i) => `<span class="pill${i ? '' : ' on'}">${f}</span>`).join('')}</div></div>
  <p class="dx-count"><span class="n">108</span> cards matching “charizard”</p>
  <div class="dx-grid">${DX_GRID.map(([id, n, s, r]) => `<div class="dx-item">${card(id)}<b>${n}</b><small>${s} · ${r}</small></div>`).join('')}</div>
</div></section>
<div class="lbx"><div class="lbx-bg"></div><div class="lbx-card">${card('base1-4')}<span class="glare"></span></div>
  <div class="lbx-info"><h3>Charizard</h3><p>Base Set · Rare Holo · 4/102</p><p>Stage 2 · Fire · 120 HP</p><span class="tag">Illustrated by Mitsuhiro Arita</span></div></div>`,
  fx: () => `<div class="wall"><div class="plane">${DX_WALL.map((id) => `<img src="${tcg(id, false)}" alt="">`).join('')}</div><div class="wall-fog"></div></div>
<div class="wall-copy"><b class="wall-n">0</b><span>cards, from every set since 1999</span></div>`,
  build(tl) {
    const sc = $('.p1 .sc'), search = $('.dx-search'), q = $('.dx-search .q'), ph = $('.dx-search .ph'), caret = $('.dx-search .caret');
    const items = $$('.dx-item'), first = items[0].querySelector('.card'), lc = $('.lbx-card');
    const S1 = $('.dx-ctrl').offsetTop - 120, S2 = $('.dx-count').offsetTop - 18;
    // 1 · the wall: every card there is
    place('.plane', 960, 760, { rotationX: 52, rotationZ: -24 });
    tl.fromTo('.fx', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6, immediateRender: false }, 1.95)
      .fromTo('.plane', { y: 820 }, { y: 300, duration: 4.4, ease: 'none', immediateRender: false }, 1.6)
      .fromTo('.wall-copy', { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power3.out', immediateRender: false }, 2.3)
      .to('.wall-copy', { autoAlpha: 0, y: -20, duration: 0.4, ease: 'power2.in' }, 4.55);
    count(tl, 2.35, $('.wall-n'), 0, 20811, 1.7);
    // 2 · the page: search, results, the real scan
    winIn(tl, 4.7);
    tl.to('.fx', { autoAlpha: 0, duration: 0.6 }, 5.3)
      .set(caret, { autoAlpha: 0 }, 0).set([...items, '.dx-count'], { autoAlpha: 0, y: 16 }, 0)
      .to('.dx-track', { x: -220, duration: 7, ease: 'none' }, 4.7);
    caption(tl, 5.8, 'Search every official card.', 1.9);
    tl.to(sc, { y: -S1, duration: 0.9, ease: 'power3.inOut' }, 6.0);
    const sp = pt(search, S1);
    cam(tl, 6.0, sp, 1.65, 1.0);
    cursorIn(tl, 6.7, sp.x + 260, sp.y + 150);
    const t1 = hit(tl, 6.75, { x: sp.x - 200, y: sp.y }, 0, 0.6);
    tl.set(ph, { autoAlpha: 0 }, t1 + 0.08).set(caret, { autoAlpha: 1 }, t1 + 0.08);
    const t2 = type(tl, t1 + 0.15, q, 'charizard');
    tl.to('.dx-count', { autoAlpha: 1, y: 0, duration: 0.4 }, t2 + 0.1)
      .to(items, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.045, ease: 'power3.out' }, t2 + 0.15);
    count(tl, t2 + 0.1, $('.dx-count .n'), 0, 108, 0.6);
    caption(tl, t2 + 0.2, 'Type a name. Every print shows up.', 2.0);
    tl.to(sc, { y: -S2, duration: 0.9, ease: 'power3.inOut' }, t2 + 0.7).set(caret, { autoAlpha: 0 }, t2 + 0.7);
    rest(tl, t2 + 0.7, 1.0);
    const tc = hit(tl, t2 + 1.2, first, S2, 0.65);
    tl.to(items[0], { y: -8, duration: 0.25, ease: 'power2.out' }, tc - 0.3);
    // the lightbox: the card lifts out of the grid and turns in the light
    const gp = pt(first, S2), lp = pt(lc), k = first.offsetWidth / lc.offsetWidth;
    tl.set('.lbx', { autoAlpha: 1 }, tc + 0.08).set(lc, { transformPerspective: 1100 }, 0)
      .fromTo('.lbx-bg', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4, immediateRender: false }, tc + 0.08)
      .fromTo(lc, { x: gp.x - lp.x, y: gp.y - 8 - lp.y, scale: k }, { x: 0, y: 0, scale: 1, duration: 0.75, ease: 'power3.inOut', immediateRender: false }, tc + 0.08)
      .set(items[0], { autoAlpha: 0 }, tc + 0.08)
      .fromTo('.lbx-info', { autoAlpha: 0, x: 30 }, { autoAlpha: 1, x: 0, duration: 0.6, ease: 'power3.out', immediateRender: false }, tc + 0.55)
      .to(CUR, { autoAlpha: 0, duration: 0.2 }, tc + 0.2)
      .to(lc, { keyframes: { rotationY: [0, -16, 13, -6, 0], rotationX: [0, 7, -5, 3, 0] }, duration: 2.4, ease: 'sine.inOut' }, tc + 0.85)
      .fromTo('.lbx .glare', { backgroundPosition: '100% 100%' }, { backgroundPosition: '0% 0%', duration: 2.4, ease: 'sine.inOut', immediateRender: false }, tc + 0.85);
    cam(tl, tc + 0.35, pt($('.lbx')), 1.5, 1.1);
    caption(tl, tc + 0.7, 'Open any card to inspect the real scan.', 2.2);
    winOut(tl, tc + 3.3);
    return tc + 3.7;
  },
};

/* ============================== 編成 Team ============================== */
const TM = [
  ['base1-1', 'Alakazam', 'alakazam', 'Psychic'], ['base1-2', 'Blastoise', 'blastoise', 'Water'], ['base1-3', 'Chansey', 'chansey', 'Normal'],
  ['base1-4', 'Charizard', 'charizard', 'Fire'], ['base1-5', 'Clefairy', 'clefairy', 'Fairy'], ['base1-6', 'Gyarados', 'gyarados', 'Water'],
  ['base1-7', 'Hitmonchan', 'hitmonchan', 'Fighting'], ['base1-8', 'Machamp', 'machamp', 'Fighting'], ['base1-10', 'Mewtwo', 'mewtwo', 'Psychic'],
  ['base1-12', 'Ninetales', 'ninetales', 'Fire'], ['base1-15', 'Venusaur', 'venusaur', 'Grass'], ['base1-16', 'Zapdos', 'zapdos', 'Electric'],
];
const TM_PICK = [3, 1, 5, 8, 10, 11]; // Charizard, Blastoise, Gyarados, Mewtwo, Venusaur, Zapdos

SCENES.team = {
  poster: 12.6,
  kanji: '編成', name: 'Your cards fight', title: 'Team', line: 'Every card you own fights as its Pokémon.',
  app: () => `${nav('Team')}
<section class="pg p1"><div class="sc">
  <div class="tm-head"><div><h1 class="h">Team</h1><p class="lede">Pick up to six of your cards. Each one fights as its Pokémon.</p>
    <div class="tm-stats"><div class="stat"><b><span class="sel">0</span>/6</b><small>Selected</small></div><div class="stat"><b>12</b><small>Available</small></div></div></div>
    <div class="tm-act"><span class="badge good saved">Team saved ✓</span><span class="btn">Refresh</span><span class="btn shu save">Save team</span></div></div>
  <div class="stake"><svg viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/></svg>Cards staked in wager battles are locked until the match ends.</div>
  <div class="party">${TM_PICK.map((k, i) => `<div class="slot"><span class="slot-f"></span><span class="n">${i + 1}</span><img src="${spr(TM[k][2])}" alt=""></div>`).join('')}</div>
  <div class="tm-grid">${TM.map(([id, n, , ty]) => `<div class="tile">${card(id)}<b>${n}</b><small>Lv 50 · ${ty}</small><span class="tile-sel"></span><span class="ribbon">In team</span></div>`).join('')}</div>
</div></section>`,
  fx: () => `<img class="cf-sun" src="${ART}sun.webp" alt=""><div class="cf-card">${card('base1-4')}</div><img class="cf-spr" src="${spr('charizard')}" alt="">
<div class="cf-sheet"><h3>Charizard</h3><small>Lv 50 · Fire / Flying</small><ul><li>Flamethrower</li><li>Air Slash</li><li>Dragon Pulse</li><li>Roost</li></ul></div>
<div class="cf-party">${TM_PICK.map((k) => `<span><img src="${spr(TM[k][2])}" alt=""></span>`).join('')}</div>`,
  build(tl) {
    const sc = $('.p1 .sc'), tiles = $$('.tile'), slots = $$('.slot'), sel = $('.sel');
    const S = $('.party').offsetTop - 14;
    winIn(tl, 2.1);
    cam(tl, 2.75, { x: 640, y: 480 }, 1.45, 1.0);
    tl.set('.saved', { autoAlpha: 0 }, 0).set($$('.slot img'), { autoAlpha: 0, scale: 0.3 }, 0);
    caption(tl, 2.8, 'Pick up to six of your cards.', 1.9);
    cursorIn(tl, 2.85, 900, 880);
    let t = 2.9;
    TM_PICK.forEach((k, i) => {
      const scroll = i < 3 ? 0 : S;
      if (i === 3) { tl.to(sc, { y: -S, duration: 0.6, ease: 'power3.inOut' }, t); t += 0.35; }
      const tc = hit(tl, t, tiles[k].querySelector('.card'), scroll, 0.42);
      tl.to(tiles[k].querySelector('.tile-sel'), { autoAlpha: 1, duration: 0.15 }, tc)
        .to(slots[i].querySelector('.slot-f'), { autoAlpha: 1, duration: 0.2 }, tc + 0.1)
        .to(slots[i].querySelector('img'), { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'back.out(2.2)' }, tc + 0.12)
        .set(sel, { text: String(i + 1) }, tc + 0.1);
      stamp(tl, tc + 0.04, tiles[k].querySelector('.ribbon'), 0);
      t = tc + 0.14;
    });
    caption(tl, 5.0, 'Each one fights as its Pokémon.', 1.9);
    tl.to(sc, { y: 0, duration: 0.7, ease: 'power3.inOut' }, t + 0.1);
    const ts = hit(tl, t + 0.35, $('.save'), 0, 0.6);
    stamp(tl, ts + 0.08, $('.saved'), 0);
    caption(tl, ts + 0.15, 'Save once. Your team follows you into battle.', 2.0);
    cam(tl, ts + 0.4, pt($('.party')), 1.55, 0.9);
    tl.to($$('.slot img'), { y: -9, duration: 0.18, yoyo: true, repeat: 1, stagger: 0.07, ease: 'power2.out' }, ts + 1.0);
    // through Charizard's slot: the card becomes its fighter
    const G = through(tl, ts + 2.0, pt(slots[0])) + 0.1;
    place('.cf-sun', 985, 460); place('.cf-card', 600, 500, { rotation: -3 }); place('.cf-spr', 985, 470); place('.cf-sheet', 1390, 500); place('.cf-party', 960, 520);
    tl.fromTo('.cf-card', { autoAlpha: 0, x: 520 }, { autoAlpha: 1, x: 600, duration: 0.6, ease: 'power3.out' }, G - 0.3)
      .fromTo('.cf-sun', { autoAlpha: 0, scale: 0.55 }, { autoAlpha: 0.95, scale: 1, duration: 0.9, ease: 'power2.out' }, G + 0.25)
      .fromTo('.cf-spr', { autoAlpha: 0, x: 640, y: 540, scale: 0.25 }, { autoAlpha: 1, x: 985, y: 470, scale: 1, duration: 0.85, ease: 'back.out(1.3)' }, G + 0.3)
      .fromTo('.cf-sheet', { autoAlpha: 0, x: 1450 }, { autoAlpha: 1, x: 1390, duration: 0.6, ease: 'power3.out' }, G + 0.85)
      .fromTo('.cf-sheet li', { autoAlpha: 0, x: 16 }, { autoAlpha: 1, x: 0, duration: 0.35, stagger: 0.08 }, G + 1.05);
    caption(tl, G + 0.4, 'The same card always brings the same fighter.', 2.1);
    const P = G + 2.8, slot1 = { x: 960 - (6 * 190 + 5 * 26) / 2 + 95, y: 520 };
    tl.to(['.cf-card', '.cf-sheet', '.cf-sun'], { autoAlpha: 0, duration: 0.4 }, P)
      .to('.cf-spr', { x: slot1.x, y: slot1.y, scale: 170 / 384, duration: 0.6, ease: 'power3.inOut' }, P)
      .fromTo('.cf-party span', { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.08, ease: 'back.out(1.6)' }, P + 0.25)
      .to('.cf-spr', { autoAlpha: 0, duration: 0.15 }, P + 0.6);
    caption(tl, P + 0.4, 'Your six, ready for any battle.', 1.6);
    tl.to('.fx', { autoAlpha: 0, duration: 0.45 }, P + 2.15);
    return P + 2.6;
  },
};

/* ============================== 仲間 Friends ============================== */
const FR = [['G', '@gary', '7xKX…9fQ2', 1312, '#2c4f86'], ['M', '@misty', '4mQe…tV1a', 1240, '#3c6a4a'], ['B', '@brock', '9pLd…Ze7c', 1180, '#8a5a2b']];

SCENES.friends = {
  poster: 13.2,
  kanji: '勝負', name: 'Win their card', title: 'Friends', line: 'Put a card on the line. The winner keeps both.',
  app: () => `${nav('Friends')}
<section class="pg p1"><div class="sc">
  <h1 class="h">Friends</h1><p class="lede">Add trainers by username or wallet address and challenge them in a tap. Each friend is shown by their username.</p>
  <div class="fr-cols"><div class="stack">
    <div class="panel"><h3>Add a friend</h3><p class="mute small">Type their @username or paste their wallet address.</p>
      <span class="lbl">Wallet address or @username</span>
      <div class="row"><div class="input fr-in"><span class="q"></span><span class="caret"></span><span class="ph">Their Solana address (base58) or @username</span></div><span class="btn shu add">Add</span></div></div>
    <div class="panel"><div class="row between"><h3>Your friends</h3><span class="badge"><span class="fc">2</span></span></div>
      <div class="fr-list">${FR.map(([a, n, w, e, c], i) => `<div class="fr-row${i ? '' : ' new'}"><span class="av" style="background:${c}">${a}</span><span><b>${n}</b><small>${w} · ${e} ELO</small></span><span class="btn shu sm">Challenge</span><span class="btn sm">Remove</span></div>`).join('')}</div></div>
  </div>
  <div class="panel"><h3>Your username</h3><p class="mute small">Friends find you by it.</p><div class="me"><span class="av" style="background:var(--shu)">A</span><b>@ash</b><span class="badge good">Claimed</span></div><p class="mute small">Shown on battles, wagers and your friends’ lists.</p></div>
  </div>
</div></section>
<section class="pg p2"><div class="sc">
  <h1 class="h">Challenge @gary</h1><p class="lede">Set the stakes. Escrow holds both sides until the match ends.</p>
  <div class="ch-cols">
    <div class="panel opp"><span class="av" style="background:#2c4f86">G</span><b>@gary</b><small class="mute">1312 ELO · 7xKX…9fQ2</small><span class="badge">Friend</span></div>
    <div class="panel ch-st"><h3>Your stake</h3>
      <div class="seg ch-seg"><i></i><a class="s1">SOL</a><a class="s2">A card</a></div>
      <div class="ch-pick"><div class="ch-sol"><b>0.5 SOL</b><small class="mute">They put up the same</small></div>
        <div class="ch-cards">${['base1-4', 'base1-15', 'base1-10'].map((id) => `<div class="ch-c">${card(id)}<span class="ch-ring"></span></div>`).join('')}</div></div>
      <div class="ch-sum"><span>Escrow holds both stakes</span><span>Winner takes both</span></div>
      <span class="btn shu ch-send"><span class="a">Send challenge</span><span class="b">Challenge sent</span></span>
      <p class="ch-wait"><span class="spin"></span>Waiting for @gary to accept…</p></div>
  </div>
</div></section>`,
  fx: () => `<img class="es-enso" src="${ART}enso.webp" alt=""><span class="es-lbl">Escrow</span>
<div class="es-c l">${card('base1-4')}</div><div class="es-c r">${card('base1-2')}</div>
<b class="es-n l">@ash</b><b class="es-n r">@gary</b>
<img class="es-slash" src="${ART}slash.webp" alt=""><span class="seal es-seal">預</span><span class="seal es-win">勝</span>`,
  build(tl) {
    const inp = $('.fr-in'), q = $('.fr-in .q'), ph = $('.fr-in .ph'), caret = $('.fr-in .caret');
    const nrow = $('.fr-row.new'), chal = pt(nrow.querySelector('.btn.shu')); // measured before the row collapses
    const s1 = $('.ch-seg .s1'), s2 = $('.ch-seg .s2'), knob = $('.ch-seg i'), pick = $$('.ch-c');
    const P = { st: pt($('.ch-st')), s2: pt(s2), c0: pt(pick[0]), send: pt($('.ch-send')) };
    gsap.set(knob, { width: s1.offsetWidth });
    gsap.set(s1, { color: '#f8f4ec' });
    winIn(tl, 2.1);
    cam(tl, 2.75, { x: 600, y: 330 }, 1.55, 1.0);
    tl.set(nrow, { height: 0, paddingTop: 0, paddingBottom: 0, marginBottom: 0, borderWidth: 0, autoAlpha: 0 }, 0)
      .set(caret, { autoAlpha: 0 }, 0).set('.p2', { autoAlpha: 0 }, 0).set(pick, { autoAlpha: 0, y: 20 }, 0)
      .set(['.ch-wait', '.ch-send .b'], { autoAlpha: 0 }, 0);
    caption(tl, 2.8, 'Add friends by their trainer name.', 1.9);
    cursorIn(tl, 2.85, 700, 720);
    let tc = hit(tl, 2.9, inp, 0, 0.6);
    tl.set(ph, { autoAlpha: 0 }, tc + 0.05).set(caret, { autoAlpha: 1 }, tc + 0.05);
    const te = type(tl, tc + 0.1, q, '@gary', 11);
    tc = hit(tl, te + 0.1, $('.add'), 0, 0.4);
    tl.to(nrow, { height: 62, paddingTop: 11, paddingBottom: 11, marginBottom: 10, borderWidth: 1, autoAlpha: 1, duration: 0.45, ease: 'power3.out' }, tc + 0.1)
      .fromTo(nrow, { backgroundColor: '#f1dcd2' }, { backgroundColor: '#fbf8f2', duration: 1.3, immediateRender: false }, tc + 0.1)
      .set('.fc', { text: '3' }, tc + 0.15)
      .set(q, { text: '' }, tc + 0.1).set(ph, { autoAlpha: 1 }, tc + 0.1).set(caret, { autoAlpha: 0 }, tc + 0.1);
    caption(tl, tc + 0.45, 'Challenge anyone on your list.', 1.8);
    tc = hit(tl, tc + 0.55, chal, 0, 0.6);
    go(tl, tc + 0.15, '.p1', '.p2', 'Battle');
    cam(tl, tc + 0.5, P.st, 1.45, 0.9);
    tc = hit(tl, tc + 0.7, P.s2, 0, 0.55);
    tl.to(knob, { x: s2.offsetLeft - s1.offsetLeft, width: s2.offsetWidth, duration: 0.3, ease: 'power3.inOut' }, tc + 0.04)
      .to(s1, { color: '#3a332b', duration: 0.2 }, tc + 0.04).to(s2, { color: '#f8f4ec', duration: 0.2 }, tc + 0.1)
      .to('.ch-sol', { autoAlpha: 0, duration: 0.2 }, tc + 0.05)
      .to(pick, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.08, ease: 'power3.out' }, tc + 0.15);
    caption(tl, tc + 0.2, 'Stake SOL or one of your cards.', 1.9);
    tc = hit(tl, tc + 0.55, P.c0, 0, 0.5);
    tl.to(pick[0].querySelector('.ch-ring'), { autoAlpha: 1, duration: 0.2 }, tc + 0.04).to(pick[0], { y: -8, duration: 0.25, ease: 'power2.out' }, tc + 0.04);
    tc = hit(tl, tc + 0.35, P.send, 0, 0.45);
    tl.to('.ch-send .a', { autoAlpha: 0, duration: 0.15 }, tc + 0.05).to('.ch-send .b', { autoAlpha: 1, duration: 0.2 }, tc + 0.1)
      .to('.ch-wait', { autoAlpha: 1, duration: 0.3 }, tc + 0.25)
      .to('.spin', { rotation: 720, duration: 1.6, ease: 'none' }, tc + 0.25);
    // through the staked card: escrow, the match, the payout
    const G = through(tl, tc + 1.0, P.c0) + 0.1;
    place('.es-enso', 960, 470); place('.es-lbl', 960, 745); place('.es-c.l', 560, 470, { rotation: -3 }); place('.es-c.r', 1360, 470, { rotation: 3 });
    place('.es-n.l', 560, 722); place('.es-n.r', 1360, 722); place('.es-slash', 960, 470); place('.es-seal', 1150, 285); place('.es-win', 750, 262);
    tl.fromTo('.es-c.l', { autoAlpha: 0, x: 420 }, { autoAlpha: 1, x: 560, duration: 0.6, ease: 'power3.out' }, G - 0.3)
      .fromTo('.es-c.r', { autoAlpha: 0, x: 1500 }, { autoAlpha: 1, x: 1360, duration: 0.6, ease: 'power3.out' }, G - 0.3)
      .fromTo('.es-n', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, G);
    caption(tl, G + 0.2, 'Both stakes go into escrow.', 2.1);
    const V = G + 0.8;
    tl.to('.es-c.l', { x: 905, y: 470, scale: 0.52, rotation: -7, duration: 0.7, ease: 'power3.inOut' }, V)
      .to('.es-c.r', { x: 1015, y: 470, scale: 0.52, rotation: 7, duration: 0.7, ease: 'power3.inOut' }, V)
      .set('.es-enso', { autoAlpha: 1, '--p': -10 }, V + 0.35).to('.es-enso', { '--p': 372, duration: 0.8, ease: 'power2.inOut' }, V + 0.35)
      .to('.es-lbl', { autoAlpha: 1, duration: 0.4 }, V + 0.9);
    stamp(tl, V + 1.05, '.es-seal', 8);
    const M = V + 1.75;
    tl.set('.es-slash', { autoAlpha: 1, '--p': -10 }, M).to('.es-slash', { '--p': 110, duration: 0.25, ease: 'power2.in' }, M)
      .to(['.es-c.l', '.es-c.r'], { keyframes: { y: [470, 461, 477, 466, 470] }, duration: 0.35 }, M + 0.22)
      .to('.es-slash', { autoAlpha: 0, duration: 0.3 }, M + 0.6);
    stamp(tl, M + 0.6, '.es-win', -8);
    tl.to('.es-c.l', { x: 520, y: 460, scale: 1, rotation: -5, duration: 0.7, ease: 'power3.inOut' }, M + 0.9)
      .to('.es-c.r', { x: 600, y: 485, scale: 1, rotation: 6, duration: 0.7, ease: 'power3.inOut' }, M + 0.96)
      .to(['.es-enso', '.es-lbl', '.es-seal'], { autoAlpha: 0, duration: 0.4 }, M + 0.9)
      .to('.es-n.r', { autoAlpha: 0.3, duration: 0.4 }, M + 0.9);
    caption(tl, M + 0.45, 'The winner takes both.', 1.9);
    tl.to('.fx', { autoAlpha: 0, duration: 0.45 }, M + 2.45);
    return M + 2.9;
  },
};

/* ============================== 交換 Wonder Trade ============================== */
const WT_MINE = ['base1-6', 'base1-58', 'base3-5', 'base1-15'];

SCENES.wonder = {
  poster: 11.6,
  kanji: '交換', name: 'Wonder Trade', title: 'Battle', line: 'Send in a card. Get another trainer’s card back.',
  app: () => `${nav('Battle')}
<section class="pg p1"><div class="sc">
  <h1 class="h">Arena</h1><p class="lede">Stake SOL or a card. Play a random trainer, or challenge one you pick.</p>
  <div class="panel wt-panel">
    <div class="seg"><a>Random match</a><a>Challenge a trainer</a><a class="on">Wonder Trade</a></div>
    <p class="lede">Send one of your cards into the void. It goes to escrow, and you get a random card from another trainer the moment one is queued.</p>
    <div class="wt-cards">${WT_MINE.map((id) => `<div class="ch-c">${card(id)}<span class="ch-ring"></span></div>`).join('')}</div>
    <span class="btn shu wt-go"><span class="a">Deposit card &amp; join Wonder Trade</span><span class="b">Card in escrow</span></span>
    <p class="ch-wait wt-wait"><span class="spin"></span>Waiting for another trainer to join…</p>
  </div>
</div></section>`,
  fx: () => `<img class="es-enso" src="${ART}enso.webp" alt=""><span class="es-lbl">Escrow</span>
<div class="es-c wt-mine">${card('base1-6')}</div>
<div class="es-c wt-theirs"><div class="wt-flip">${card('base1-2')}<div class="wt-back"><img src="${ART}mark.webp" alt=""></div><span class="glare"></span></div></div>
<b class="es-n wt-n1">@ash</b><b class="es-n wt-n2">@misty</b>`,
  build(tl) {
    const pick = $$('.wt-cards .ch-c');
    winIn(tl, 2.1);
    cam(tl, 2.75, pt($('.wt-panel')), 1.3, 1.0);
    tl.set(['.wt-wait', '.wt-go .b'], { autoAlpha: 0 }, 0);
    caption(tl, 2.8, 'Pick a card to send in.', 1.9);
    cursorIn(tl, 2.85, 900, 700);
    let tc = hit(tl, 3.0, pick[0], 0, 0.6);
    tl.to(pick[0].querySelector('.ch-ring'), { autoAlpha: 1, duration: 0.2 }, tc + 0.04).to(pick[0], { y: -8, duration: 0.25, ease: 'power2.out' }, tc + 0.04);
    tc = hit(tl, tc + 0.4, $('.wt-go'), 0, 0.5);
    tl.to('.wt-go .a', { autoAlpha: 0, duration: 0.15 }, tc + 0.05).to('.wt-go .b', { autoAlpha: 1, duration: 0.2 }, tc + 0.1)
      .to('.wt-wait', { autoAlpha: 1, duration: 0.3 }, tc + 0.25)
      .to('.spin', { rotation: 720, duration: 1.6, ease: 'none' }, tc + 0.25);
    caption(tl, tc + 0.3, 'It waits in escrow for another trainer.', 1.9);
    // through the card: the blind swap
    const G = through(tl, tc + 1.3, pt(pick[0])) + 0.1;
    place('.es-enso', 960, 470); place('.es-lbl', 960, 745);
    place('.wt-mine', 560, 470, { rotation: -3 }); place('.wt-theirs', 1360, 470, { rotation: 3 });
    place('.wt-n1', 560, 722); place('.wt-n2', 1360, 722);
    tl.fromTo('.wt-mine', { autoAlpha: 0, x: 420 }, { autoAlpha: 1, x: 560, duration: 0.6, ease: 'power3.out' }, G - 0.3)
      .fromTo('.wt-theirs', { autoAlpha: 0, x: 1500 }, { autoAlpha: 1, x: 1360, duration: 0.6, ease: 'power3.out' }, G - 0.3)
      .fromTo('.es-n', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, G);
    caption(tl, G + 0.2, 'Someone sends one in too. You can’t see it.', 2.1);
    const V = G + 0.8;
    tl.to('.wt-mine', { x: 905, y: 470, scale: 0.52, rotation: -7, duration: 0.7, ease: 'power3.inOut' }, V)
      .to('.wt-theirs', { x: 1015, y: 470, scale: 0.52, rotation: 7, duration: 0.7, ease: 'power3.inOut' }, V)
      .set('.es-enso', { autoAlpha: 1, '--p': -10 }, V + 0.35).to('.es-enso', { '--p': 372, duration: 0.8, ease: 'power2.inOut' }, V + 0.35)
      .to('.es-lbl', { autoAlpha: 1, duration: 0.4 }, V + 0.9);
    // the swap: yours goes to them, theirs comes to you and turns over
    const M = V + 1.6;
    tl.to('.wt-mine', { x: 1360, y: 470, scale: 1, rotation: 4, duration: 0.8, ease: 'power3.inOut' }, M)
      .to('.wt-theirs', { x: 560, y: 470, scale: 1, rotation: -3, duration: 0.8, ease: 'power3.inOut' }, M)
      .to(['.es-enso', '.es-lbl'], { autoAlpha: 0, duration: 0.4 }, M + 0.2)
      .to('.wt-mine', { autoAlpha: 0.35, duration: 0.5 }, M + 0.8)
      .to('.wt-flip', { scaleX: 0, duration: 0.22, ease: 'power2.in' }, M + 1.0)
      .set('.wt-back', { autoAlpha: 0 }, M + 1.22)
      .to('.wt-flip', { scaleX: 1, duration: 0.3, ease: 'power2.out' }, M + 1.22)
      .to('.wt-theirs', { scale: 1.12, duration: 0.5, ease: 'power3.out' }, M + 1.22)
      .fromTo('.wt-theirs .glare', { backgroundPosition: '100% 100%' }, { backgroundPosition: '0% 0%', duration: 1.5, ease: 'sine.inOut' }, M + 1.5);
    caption(tl, M + 0.3, 'The cards swap. Now it’s yours.', 2.2);
    tl.to('.fx', { autoAlpha: 0, duration: 0.45 }, M + 3.1);
    return M + 3.55;
  },
};

/* ============================== 銘柄 Launches ============================== */
const COINS = [
  ['base1-4', 'Charizard Coin', 'CHAR', '0.0000521', '52.1 SOL', '18.6 SOL', 0.64], ['swsh7-215', 'Umbreon Night', 'UMBR', '0.0000466', '46.6 SOL', '15.8 SOL', 0.58],
  ['base1-58', 'Pika Pika', 'PIKA', '0.0000314', '31.4 SOL', '9.2 SOL', 0.41], ['base1-10', 'Mewtwo Strikes', 'MEWT', '0.0000287', '28.7 SOL', '6.1 SOL', 0.37],
  ['base3-5', 'Gengar Hour', 'GENG', '0.0000192', '19.2 SOL', '4.4 SOL', 0.24], ['base1-6', 'Gyarados Rage', 'GYAR', '0.0000158', '15.8 SOL', '2.9 SOL', 0.19],
];
const CN_LINE = walk(11, 60, 640, 170, 0.6);
const TT_OLD = [['1m', 'buy', '88,120', '0.0000514'], ['2m', 'sell', '41,900', '0.0000509'], ['4m', 'buy', '120,400', '0.0000502'], ['6m', 'buy', '64,000', '0.0000497']];
const TT_NEW = [['now', 'buy', '182,400', '0.0000518'], ['now', 'sell', '30,250', '0.0000517'], ['now', 'buy', '96,700', '0.0000521']]; // in arrival order
const tt = ([a, s, n, p], cls = '') => `<div class="tt${cls}"><span>${a}</span><span class="${s}">${s === 'buy' ? 'Buy' : 'Sell'}</span><span>${n}</span><span>${p}</span></div>`;
const FF = [['buy', '182,400'], ['sell', '30,250'], ['buy', '96,700'], ['buy', '210,000']];
const FF_Y = [384, 472, 560, 648];

SCENES.launches = {
  poster: 10.3,
  kanji: '銘柄', name: 'Coins that buy cards', title: 'Markets', line: 'Half of every trading fee buys the coin’s real card.',
  app: () => `${nav('Launches')}
<section class="pg p1"><div class="sc">
  <div class="padtabs">${['Markets', 'Quote', 'Launch', 'Rewards', 'Portfolio', 'Stats', 'Docs', 'Security'].map((n, i) => `<a${i ? '' : ' class="on"'}>${n}</a>`).join('')}</div>
  <h1 class="h">Markets</h1><p class="lede">Coins launched against SOL. Search, sort, and see which curves are filling.</p>
  <div class="tiles4">${[['Markets', '12', 'SOL pairs'], ['24h volume', '184.2 SOL', 'From indexed trades'], ['Value locked', '96.4 SOL', 'Quote sitting in curves'], ['Fees on pools', '3.12 SOL', 'SOL, unclaimed']].map(([a, b, c]) => `<div class="panel t4"><small>${a}</small><b>${b}</b><small>${c}</small></div>`).join('')}</div>
  <div class="mk-bar"><div class="seg"><a class="on">All</a><a>New</a><a>Graduating</a><a>Graduated</a></div><div class="input sm">${SEARCH}<span class="ph">Search name, ticker, or mint</span></div><div class="input sm">Newest</div></div>
  <div class="panel tbl"><div class="tr th"><span>Market</span><span>Chart</span><span>Price</span><span>Market cap</span><span>24h volume</span><span>Curve</span></div>
  ${COINS.map(([id, n, tk, px, mc, vol, c], i) => `<div class="tr"><span class="coin"><span class="av"><img src="${tcg(id, false)}" alt=""></span><span><b>${n}</b><small>$${tk}</small></span></span><svg class="spark" viewBox="0 0 120 34"><path d="${walk(i * 7 + 3, 24, 120, 34)}" pathLength="1"/></svg><span>${px}</span><span>${mc}</span><span>${vol}</span><span class="curve"><i><s data-c="${c}"></s></i><small>${Math.round(c * 100)}%</small></span></div>`).join('')}</div>
</div></section>
<section class="pg p2"><div class="sc">
  <div class="cn-head"><span class="av xl"><img src="${tcg('base1-4', false)}" alt=""></span><div><h1 class="h">Charizard Coin</h1><p class="lede">$CHAR, themed on Charizard. Half of its trading fees buy the card.</p></div>
    <div class="cn-px"><b>0.0000521 SOL</b><span>+12.4% today</span></div></div>
  <div class="cn-cols"><div class="stack">
    <div class="panel chart"><div class="row between"><h3>Price</h3><div class="seg sm"><a>1H</a><a class="on">1D</a><a>1W</a></div></div>
      <svg viewBox="0 0 640 170" preserveAspectRatio="none"><defs><linearGradient id="cn-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8351d" stop-opacity="0.2"/><stop offset="1" stop-color="#c8351d" stop-opacity="0"/></linearGradient></defs><path class="area" d="${CN_LINE} L640 170 L0 170 Z"/><path class="line" d="${CN_LINE}" pathLength="1"/></svg></div>
    <div class="panel trades"><h3>Trades</h3><div class="tt th"><span>Time</span><span>Side</span><span>Tokens</span><span>Price</span></div>
      <div class="tt-body">${[...TT_NEW].reverse().map((r) => tt(r, ' fresh')).join('')}${TT_OLD.map((r) => tt(r)).join('')}</div></div>
  </div>
  <div class="panel rsv"><div class="row between"><h3>Card reserve</h3><span class="badge good">Live</span></div>
    <p class="mute small">Half of this coin’s trading fees buy Charizard ex. Every card it buys stays here.</p>
    <div class="jar"><div class="row between small"><span class="mute">Saved toward the next card</span><b><span class="saved">0.21</span> / 0.30 SOL</b></div><div class="bar-x"><i></i></div></div>
    <div class="next">${card('sv3pt5-199', '', false)}<div><small class="mute">Next buy</small><b>Charizard ex</b><small class="mute">151, special illustration rare</small></div></div>
    <div class="row between held-row"><span class="mute small">Cards held</span><b class="held">2</b></div>
    <div class="shelf">${card('sv3pt5-6', '', false)}${card('sv3pt5-199', '', false)}<span class="ff-slot"></span></div>
    <a class="sol-link">Reserve wallet on Solscan</a></div>
  </div>
</div></section>`,
  fx: () => `<svg class="ff-guides" viewBox="0 0 1920 1080">${'<path pathLength="1"/>'.repeat(6)}</svg><b class="ff-head">Trades on $CHAR</b>
${FF.map(([s, n]) => `<div class="ff-chip"><b class="${s}">${s === 'buy' ? 'Buy' : 'Sell'}</b><span>${n} $CHAR</span><em>fee</em></div>`).join('')}
<div class="ff-node"><img src="${ART}enso.webp" alt="">Fee</div>
<div class="ff-box ff-plat"><b>Platform</b><small>the other half</small></div>
<div class="ff-jar"><div class="tube"><i></i></div><b>Card reserve</b><small>half of every fee</small></div>
<div class="ff-shelf"><div class="ff-row">${card('sv3pt5-6', '', false)}${card('sv3pt5-199', '', false)}<span class="ff-slot"></span></div><small><b class="ff-held">2</b> cards held by the reserve</small></div>
<b class="ff-lbl">Charizard ex · 0.30 SOL</b><div class="ff-card">${card('sv3pt5-199')}<span class="seal">買</span></div>
${range(0, 11).map(() => '<span class="gold"></span>').join('')}`,
  build(tl) {
    const rows = $$('.p1 .tr:not(.th)'), sparks = $$('.spark path'), curves = $$('.curve s');
    const fresh = $$('.tt.fresh').reverse(); // arrival order
    winIn(tl, 2.1);
    tl.set('.p2', { autoAlpha: 0 }, 0).set(sparks, { strokeDashoffset: 1 }, 0).set(curves, { scaleX: 0 }, 0)
      .set(fresh, { height: 0, borderTopWidth: 0, autoAlpha: 0 }, 0)
      .set('.chart .line', { strokeDashoffset: 1 }, 0).set('.chart .area', { autoAlpha: 0 }, 0)
      .set('.jar .bar-x i', { scaleX: 0.21 / 0.3 }, 0)
      .to(sparks, { strokeDashoffset: 0, duration: 0.9, stagger: 0.08, ease: 'power2.inOut' }, 2.6)
      .to(curves, { scaleX: (i) => +curves[i].dataset.c, duration: 0.9, stagger: 0.08, ease: 'power3.out' }, 2.7);
    caption(tl, 2.8, 'Every coin on the pad, live.', 1.8);
    cursorIn(tl, 3.15, 900, 760);
    const tc = hit(tl, 3.2, rows[0].querySelector('.coin'), 0, 0.7);
    tl.to(rows[0], { backgroundColor: 'rgba(228,220,203,0.6)', duration: 0.2 }, tc - 0.3);
    go(tl, tc + 0.15, '.p1', '.p2', 'Charizard Coin');
    const T = tc + 0.6;
    tl.to('.chart .line', { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut' }, T)
      .to('.chart .area', { autoAlpha: 1, duration: 0.8 }, T + 0.5);
    caption(tl, T + 0.3, 'Half of every trading fee goes to its card reserve.', 2.6);
    const lv = [0.21, 0.24, 0.26, 0.29];
    fresh.forEach((row, k) => {
      const t = T + 0.5 + k * 0.6;
      tl.to(row, { height: 36, borderTopWidth: 1, autoAlpha: 1, duration: 0.35, ease: 'power3.out' }, t)
        .fromTo(row, { backgroundColor: 'rgba(60,106,74,0.18)' }, { backgroundColor: 'rgba(60,106,74,0)', duration: 0.9, immediateRender: false }, t)
        .to('.jar .bar-x i', { scaleX: lv[k + 1] / 0.3, duration: 0.4, ease: 'power2.out' }, t + 0.25);
      count(tl, t + 0.25, $('.saved'), lv[k], lv[k + 1], 0.4, (v) => v.toFixed(2));
    });
    cam(tl, T + 0.7, pt($('.rsv')), 1.6, 1.1);
    // through the jar: how a fee becomes a card
    const G = through(tl, T + 2.6, pt($('.jar .bar-x'))) + 0.05;
    const chips = $$('.ff-chip'), gold = $$('.fx .gold'), liq = $('.tube i'), guides = $$('.ff-guides path');
    place('.ff-head', 340, 304); chips.forEach((c, k) => place(c, 340, FF_Y[k]));
    place('.ff-node', 905, 516); place('.ff-plat', 1180, 236); place('.ff-jar', 1300, 600);
    place('.ff-card', 1650, 440); place('.ff-lbl', 1650, 690); place('.ff-shelf', 1650, 880); place(gold, 0, 0);
    const R = (el) => el.getBoundingClientRect();
    const nd = R($('.ff-node')), nx = (nd.left + nd.right) / 2, ny = (nd.top + nd.bottom) / 2;
    const pl = R($('.ff-plat')), tube = R($('.tube')), tubeX = (tube.left + tube.right) / 2;
    const slot = at($('.fx .ff-slot')), fill = [0.55, 0.66, 0.78, 0.89, 1];
    chips.forEach((c, k) => { const x = R(c).right + 8; guides[k].setAttribute('d', `M${x} ${FF_Y[k]} C${x + 130} ${FF_Y[k]} ${nd.left - 120} ${ny} ${nd.left + 12} ${ny}`); });
    guides[4].setAttribute('d', `M${nd.right - 30} ${nd.top + 40} C${nd.right + 20} ${pl.bottom + 80} ${pl.left + 30} ${pl.bottom + 60} ${pl.left + 60} ${pl.bottom + 8}`);
    guides[5].setAttribute('d', `M${nd.right - 8} ${ny + 30} C${nd.right + 130} ${ny + 70} ${tubeX - 60} ${tube.top - 140} ${tubeX} ${tube.top - 24}`);
    tl.set(liq, { scaleY: fill[0] }, 0).set('.ff-card .card', { filter: 'grayscale(1) opacity(0.45)' }, 0)
      .fromTo('.ff-guides path', { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.8, stagger: 0.08, ease: 'power2.inOut' }, G - 0.2)
      .fromTo(['.ff-head', '.ff-node', '.ff-plat', '.ff-jar', '.ff-shelf', '.ff-lbl', '.ff-card'], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, stagger: 0.06 }, G - 0.3);
    for (let k = 0; k < 4; k++) {
      const t = G + 0.45 + k * 0.42, y = FF_Y[k], x0 = R(chips[k]).right, [a, b, c] = gold.slice(k * 3, k * 3 + 3);
      const lvl = tube.bottom - 4 - (tube.height - 8) * fill[k + 1] + 14;
      tl.fromTo(chips[k], { autoAlpha: 0, x: 290 }, { autoAlpha: 1, x: 340, duration: 0.35, ease: 'power3.out' }, t)
        .set(a, { x: x0, y, autoAlpha: 1, scale: 0.5 }, t + 0.15)
        .to(a, { keyframes: [{ x: nd.left - 90, y: (y + ny) / 2, scale: 1, duration: 0.25, ease: 'none' }, { x: nx, y: ny, duration: 0.25, ease: 'power1.out' }] }, t + 0.15)
        .set(a, { autoAlpha: 0 }, t + 0.66)
        .set([b, c], { x: nx, y: ny, autoAlpha: 1, scale: 0.72 }, t + 0.66)
        .to(b, { x: (pl.left + pl.right) / 2, y: pl.bottom - 14, duration: 0.45, ease: 'power2.inOut' }, t + 0.66)
        .set(b, { autoAlpha: 0 }, t + 1.12)
        .to(c, { keyframes: [{ x: tubeX, y: tube.top - 30, duration: 0.3, ease: 'power2.out' }, { y: lvl, duration: 0.25, ease: 'power2.in' }] }, t + 0.66)
        .set(c, { autoAlpha: 0 }, t + 1.22)
        .to(liq, { scaleY: fill[k + 1], duration: 0.3, ease: 'power2.out' }, t + 1.2)
        .fromTo('.ff-node img', { scale: 1 }, { scale: 1.08, duration: 0.12, yoyo: true, repeat: 1, immediateRender: false }, t + 0.62);
    }
    caption(tl, G + 0.1, 'Every trade pays a fee.', 1.5);
    caption(tl, G + 1.75, 'Half of it fills the card reserve.', 1.35);
    const B = G + 3.3;
    stamp(tl, B, '.ff-card .seal', 8);
    tl.to('.ff-card .card', { filter: 'grayscale(0) opacity(1)', duration: 0.5 }, B + 0.05)
      .to(liq, { scaleY: 0, duration: 0.6, ease: 'power2.in' }, B + 0.25)
      .to(['.ff-card .seal', '.ff-lbl'], { autoAlpha: 0, duration: 0.25 }, B + 0.75)
      .to('.ff-card', { x: slot.x, y: slot.y, scale: 116 / 300, duration: 0.8, ease: 'power3.inOut' }, B + 0.8)
      .set('.ff-held', { text: '3' }, B + 1.55);
    caption(tl, B, 'When it’s full, it buys the card.', 2.0);
    tl.to('.fx', { autoAlpha: 0, duration: 0.45 }, B + 2.2);
    return B + 2.65;
  },
};

/* ============================== 実験 Launch lab ============================== */
const LAB = [
  ['Launch ↔ card', [
    ['Card reserve (fees auto-buy a card)', 'A normal token themed on a Pokémon. 50% of its trading fees auto-buy that Pokémon’s card into a locked reserve.'],
    ['Card-collateralized launch', 'A launch is backed by a real graded card NFT, escrowed at launch.'],
    ['1:1 launch↔card link', 'Token and card NFT point at each other on-chain: a soulbound link.'],
    ['Card-pegged graduation', 'Graduation means the real card is bought. The threshold is set in card-buy terms.'],
    ['Card-rarity-scaled curve', 'Curve settings scale with the paired card’s rarity, grade and value.'],
    ['Token redeemable for card', 'Holding enough tokens redeems the real card NFT.'],
    ['Card as the LP', 'The real card is part of the LP. Holding it earns a share of the LP fees.'],
    ['SV151 card-backed currency', 'SV151 is backed by a vault of cards that every launch’s fees add to.'],
    ['Token types = gacha pool', 'A token’s type picks the gacha pool its rewards draw from: Fire token, Fire cards.']]],
  ['Gacha rewards', [
    ['Gacha from fees', 'Part of the creator fee fills a treasury that buys real cards. Pull one when it’s ready.'],
    ['Gacha from holding', 'Hold enough tokens for a daily spin. The prize is a real card bought with fees.'],
    ['Collector Crypt direct', 'Fees buy a gacha spin. A verifiable draw sends a real card to the winner.'],
    ['OpenGacha card pool', 'A pool of real cards bought with fees. Draw one, keep it or take the buyback.'],
    ['Trade-to-earn fragments', 'Trading earns card fragments. Combine enough to claim a real card.']]],
  ['Graduation', [['Graduation prize', 'At graduation, fees buy a real card for the launcher or a raffle of early buyers.']]],
  ['Paired', [['NFT-paired memecoin', 'A real card backs the token. Holders can win it at graduation or earn a fee share.']]],
  ['Raffle', [['Card-raid raffle', 'Every buy is a raffle ticket. Each draw awards a real card bought with fees.']]],
];
const BALL = `<div class="face"><img src="${ART}wash.webp" alt=""><img src="${ART}band-l.webp" alt=""><img src="${ART}band-r.webp" alt=""><img src="${ART}button.webp" alt=""></div><img src="${ART}enso.webp" alt="">`;

SCENES.lab = {
  poster: 12.9,
  kanji: '実験', name: 'Launch lab', title: 'Launch lab', line: '17 ways a coin can work with real cards, each with a working demo.',
  app: () => `${nav('Launch')}
<section class="pg p1"><div class="sc">
  <h1 class="h">Launch lab</h1><p class="lede">Every way a coin can be tied to real Pokémon cards, one page each: card reserves, collateral, gacha, raffles and graduation prizes.</p>
  <div class="lab-btns"><span class="btn shu">Browse mechanics</span><span class="btn">Arena loop</span><span class="btn">Live pools</span></div>
  <h2 class="lab-h2">Mechanics</h2><p class="lede">Each mechanic has its own page with a working demo, its treasury and, where it launches a token, the launch form.</p>
  ${LAB.map(([c, list]) => `<h3 class="lab-cat">${c}</h3><div class="lab-grid">${list.map(([n, d]) => `<div class="panel mech"><b>${n}</b><p>${d}</p></div>`).join('')}</div>`).join('')}
</div></section>
<section class="pg p2"><div class="sc">
  <div class="mx-top"><span>All mechanics</span><span>10 of 17</span></div>
  <h1 class="h">Gacha from fees</h1><p class="lede">Part of the creator fee fills a treasury that buys real cards. Pull one when it’s ready.</p>
  <div class="mx-demo">
    <div class="panel mx-pool"><h3>Treasury</h3><p class="mute small">Filled by the coin’s creator fee.</p>
      <div class="mx-big"><span class="tv">0.62</span> SOL</div><div class="bar-x"><i></i></div>
      <div class="row between small"><span class="mute">Cards in the pool</span><b class="cp">4</b></div>
      <span class="btn shu pull">Pull a card</span></div>
    <div class="panel mach"><div class="mball">${BALL}</div></div>
  </div>
</div></section>`,
  fx: () => `<img class="gc-burst" src="${ART}sun.webp" alt="">
<div class="gc-ball"><div class="gc-win"><img src="${ART}sun.webp" alt=""><span class="gc-glow"></span></div><div class="gc-face"><div class="gc-lid"><img src="${ART}wash.webp" alt=""></div><div class="gc-seam"><img src="${ART}band-l.webp" alt=""><img src="${ART}band-r.webp" alt=""><img src="${ART}button.webp" alt=""></div></div><img src="${ART}enso.webp" alt=""></div>
<div class="gc-card"><div class="gc-flip">${card('swsh7-215')}<span class="glare"></span></div></div>
<p class="gc-name">Umbreon VMAX<small>Evolving Skies, alternate art</small></p>`,
  build(tl) {
    const sc = $('.p1 .sc'), mechs = $$('.mech'), cats = $$('.lab-cat');
    const S1 = $('.lab-h2').offsetTop - 30, S2 = cats[1].offsetTop - 24, gacha = mechs[9];
    winIn(tl, 2.1);
    cam(tl, 2.7, { x: 640, y: 430 }, 1.5, 1.1);
    tl.set('.p2', { autoAlpha: 0 }, 0).set(mechs, { autoAlpha: 0, y: 18 }, 0)
      .to(mechs, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.05, ease: 'power3.out' }, 2.6);
    caption(tl, 2.8, '17 ways a coin can work with real cards.', 2.0);
    tl.to(sc, { y: -S1, duration: 1.0, ease: 'power3.inOut' }, 3.1).to(sc, { y: -S2, duration: 0.9, ease: 'power3.inOut' }, 4.3);
    cursorIn(tl, 4.6, 900, 700);
    const tc = hit(tl, 4.65, gacha, S2, 0.7);
    tl.to(gacha, { y: -6, duration: 0.25, ease: 'power2.out' }, tc - 0.3);
    go(tl, tc + 0.15, '.p1', '.p2', 'Gacha from fees');
    const T = tc + 0.6;
    caption(tl, T + 0.1, 'Each one has a working demo.', 1.9);
    cam(tl, T - 0.3, pt($('.mx-demo')), 1.65, 1.0);
    tl.set('.mx-pool .bar-x i', { scaleX: 0.62 }, 0)
      .to('.mx-pool .bar-x i', { scaleX: 1, duration: 1.1, ease: 'power1.inOut' }, T + 0.2);
    count(tl, T + 0.2, $('.tv'), 0.62, 1, 1.1, (v) => v.toFixed(2), 'power1.inOut');
    tl.set('.cp', { text: '5' }, T + 1.35).to('.mx-pool .bar-x i', { scaleX: 0, duration: 0.4, ease: 'power2.in' }, T + 1.4);
    count(tl, T + 1.4, $('.tv'), 1, 0, 0.4, (v) => v.toFixed(2), 'power2.in');
    const tp = hit(tl, T + 1.3, $('.pull'), 0, 0.55);
    const ball = pt($('.mball'));
    cam(tl, tp + 0.1, ball, 2.1, 0.8);
    // through the ball: the pull
    const G = through(tl, tp + 0.9, ball) + 0.05;
    place('.gc-burst', 960, 470); place('.gc-ball', 960, 540, { transformOrigin: '50% 88%' }); place('.gc-card', 960, 450); place('.gc-name', 960, 800);
    tl.to('.gc-ball', { keyframes: { rotation: [0, -8, 7, -6, 4, -2, 0] }, duration: 0.9, ease: 'none' }, G + 0.1)
      .to('.gc-lid', { yPercent: -52, scaleY: 0.84, duration: 0.6, ease: 'power3.inOut' }, G + 1.05)
      .to('.gc-seam', { yPercent: 48, duration: 0.6, ease: 'power3.inOut' }, G + 1.05)
      .to(['.gc-win img', '.gc-glow'], { autoAlpha: (i) => (i ? 1 : 0.34), duration: 1.0, ease: 'power2.out' }, G + 1.15)
      .fromTo('.gc-burst', { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 0.9, scale: 1, duration: 0.9, ease: 'power2.out' }, G + 1.3)
      .fromTo('.gc-card', { autoAlpha: 0, y: 600, scale: 0.25 }, { autoAlpha: 1, y: 450, scale: 1, duration: 0.95, ease: 'power3.out' }, G + 1.35)
      .fromTo('.gc-flip', { rotationY: 100 }, { rotationY: 0, duration: 1.1, ease: 'power3.out' }, G + 1.35)
      .to('.gc-ball', { autoAlpha: 0, y: 640, scale: 0.8, duration: 0.7, ease: 'power2.in' }, G + 1.6)
      .fromTo('.gc-card .glare', { backgroundPosition: '100% 100%' }, { backgroundPosition: '0% 0%', duration: 1.5, ease: 'sine.inOut' }, G + 1.9)
      .fromTo('.gc-name', { autoAlpha: 0, y: 830 }, { autoAlpha: 1, y: 800, duration: 0.6, ease: 'power3.out' }, G + 2.2);
    caption(tl, G + 0.2, 'The creator fee buys real cards for the pool.', 1.7);
    caption(tl, G + 2.1, 'Pull one, and it’s yours.', 1.9);
    tl.to('.fx', { autoAlpha: 0, duration: 0.45 }, G + 4.1);
    return G + 4.55;
  },
};

/* ============================== 稽古 Practice on devnet ============================== */
SCENES.devnet = {
  poster: 12.4,
  kanji: '稽古', name: 'Play free first', title: 'Settings', line: 'Try everything with free test SOL before you play for real.',
  app: () => `${nav('Settings', '<span class="chip net"><span class="a">Mainnet</span><span class="b">Devnet</span></span><span class="chip bal"><span><span class="bv">0.00</span> SOL</span></span><span class="chip">@ash</span>')}
<section class="pg p1"><div class="sc">
  <h1 class="h">Settings</h1><p class="lede">Choose the network you play on. Preferences are saved on this device only.</p>
  <div class="dv-cols">
    <div class="panel"><h3>Network</h3><p class="mute small">Your cards, balance and battles follow this choice.</p>
      <div class="opts">
        <div class="opt o-dev"><span class="dot"><i></i></span><div><b>Devnet</b><p>Test with devnet SOL. Buy trending cards from the limited-stock marketplace, or add cards manually.</p></div><span class="opt-ring"></span></div>
        <div class="opt o-main"><span class="dot"><i></i></span><div><b>Mainnet</b><p>Your real Phygitals cNFTs from Solana mainnet-beta. Buy new cards on Magic Eden or Phygitals.</p></div><span class="opt-ring"></span></div>
      </div></div>
    <div class="panel"><h3>Preferences</h3><p class="mute small">Saved on this device only.</p>
      ${[['Sound effects', 1], ['Pokémon cries on hover', 0], ['Reduce motion', 0], ['Animated sprites', 1], ['Compact cards', 0]].map(([n, on]) => `<div class="pref"><span>${n}</span><span class="tog${on ? ' on' : ''}"></span></div>`).join('')}</div>
  </div>
</div></section>
<div class="toast"><i></i>Switched to devnet</div>
<div class="pop"><small>Devnet balance</small><b>0.00 SOL</b><span class="btn shu getsol">Get test SOL</span><small class="hint">Opens the Solana devnet faucet.</small></div>`,
  fx: () => `<div class="dv-sw"><i class="knob"></i><span class="a">Mainnet</span><span class="b">Devnet</span></div>
<div class="dv-wallet"><b class="dv-bal">0.00</b><small>test SOL in your wallet</small></div>
${range(0, 8).map(() => '<span class="gold"></span>').join('')}
<div class="dv-uses">${[['対戦', 'Battle', 'Stake test SOL or cards'], ['市場', 'Market', 'Buy and sell cards'], ['発行', 'Launch', 'Launch a Pokémon coin']].map(([k, n, d]) => `<div class="dv-u"><span class="hanko">${k}</span><b>${n}</b><small>${d}</small></div>`).join('')}</div>`,
  build(tl) {
    const dev = $('.o-dev'), main = $('.o-main'), bal = $('.chip.bal'), pop = $('.pop');
    const b = pt(bal);
    gsap.set(pop, { left: Math.min(b.x - 130, 1280 - 272), top: b.y - 40 + 24 });
    const getsol = pt($('.getsol'));
    winIn(tl, 2.1);
    cam(tl, 2.7, pt($('.dv-cols')), 1.6, 1.0);
    tl.set([dev.querySelector('.dot i'), dev.querySelector('.opt-ring'), '.chip.net .b', '.toast', pop], { autoAlpha: 0 }, 0);
    caption(tl, 2.8, 'Switch to devnet in Settings.', 1.9);
    cursorIn(tl, 2.85, 700, 760);
    let tc = hit(tl, 2.9, dev, 0, 0.65);
    tl.to([main.querySelector('.dot i'), main.querySelector('.opt-ring')], { autoAlpha: 0, duration: 0.2 }, tc + 0.05)
      .fromTo(dev.querySelector('.dot i'), { autoAlpha: 0, scale: 0.2 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: 'back.out(2)', immediateRender: false }, tc + 0.05)
      .to(dev.querySelector('.opt-ring'), { autoAlpha: 1, duration: 0.25 }, tc + 0.05)
      .to('.chip.net .a', { autoAlpha: 0, duration: 0.2 }, tc + 0.2).to('.chip.net .b', { autoAlpha: 1, duration: 0.2 }, tc + 0.3)
      .fromTo('.toast', { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power3.out', immediateRender: false }, tc + 0.3)
      .to('.toast', { autoAlpha: 0, duration: 0.3 }, tc + 1.9);
    cam(tl, tc + 0.6, { x: b.x - 120, y: b.y + 110 }, 1.85, 0.9);
    tc = hit(tl, tc + 0.8, bal, 0, 0.55);
    tl.fromTo(pop, { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power3.out', immediateRender: false }, tc + 0.08);
    caption(tl, tc + 0.05, 'Grab free test SOL from the faucet.', 2.2);
    tc = hit(tl, tc + 0.5, getsol, 0, 0.45);
    tl.to(pop, { autoAlpha: 0, duration: 0.2 }, tc + 0.35)
      .fromTo(bal, { backgroundColor: '#dfe6d9' }, { backgroundColor: '#f8f4ec', duration: 1.4, immediateRender: false }, tc + 0.5);
    count(tl, tc + 0.45, $('.bv'), 0, 2, 0.9, (v) => v.toFixed(2));
    // through the balance: what free test SOL gets you
    const G = through(tl, tc + 1.6, b) + 0.05;
    place('.dv-sw', 960, 232); place('.dv-wallet', 960, 590); place('.dv-uses', 960, 700);
    const knobX = $('.dv-sw .b').offsetLeft - $('.dv-sw .a').offsetLeft;
    tl.fromTo(['.dv-sw', '.dv-wallet'], { autoAlpha: 0, scale: 0.94 }, { autoAlpha: 1, scale: 1, duration: 0.5, stagger: 0.1, ease: 'power3.out' }, G - 0.3)
      .to('.knob', { x: knobX, duration: 0.45, ease: 'power3.inOut' }, G + 0.35)
      .to('.dv-sw .a', { color: '#6c6356', duration: 0.3 }, G + 0.4).to('.dv-sw .b', { color: '#f8f4ec', duration: 0.3 }, G + 0.45);
    $$('.fx .gold').forEach((g, i) => {
      const x = 870 + (i % 3) * 90 + (i % 2) * 16, t = G + 0.95 + i * 0.09;
      tl.fromTo(g, { x, y: -60, xPercent: -50, yPercent: -50, autoAlpha: 1, scale: 1.2, rotation: i * 40 }, { y: 476, rotation: i * 40 + 200, duration: 0.5, ease: 'power2.in', immediateRender: false }, t)
        .set(g, { autoAlpha: 0 }, t + 0.5);
    });
    count(tl, G + 1.0, $('.dv-bal'), 0, 2, 1.0, (v) => v.toFixed(2));
    caption(tl, G + 0.35, 'Free test SOL. No real money.', 1.9);
    const U = G + 2.45;
    tl.to('.dv-sw', { autoAlpha: 0, duration: 0.35 }, U)
      .to('.dv-wallet', { y: 362, scale: 0.8, duration: 0.6, ease: 'power3.inOut' }, U)
      .fromTo('.dv-u', { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.14, ease: 'back.out(1.4)', immediateRender: false }, U + 0.3);
    $$('.dv-u .hanko').forEach((h, i) => stamp(tl, U + 0.5 + i * 0.14, h, [-6, 4, -3][i]));
    caption(tl, U + 0.35, 'Battle, trade and launch, all for free.', 2.0);
    tl.to('.fx', { autoAlpha: 0, duration: 0.45 }, U + 2.45);
    return U + 2.9;
  },
};
