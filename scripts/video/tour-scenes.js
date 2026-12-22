/* Tour clips: the first-visit tour's short "watch it done" loops. Rendered with
     node scripts/video/render.mjs --tour            all four
     node scripts/video/render.mjs --tour buy        one
   Each one is only the task: no title, no end card, no captions, the camera close on the action.
   Uses the film kit (kit.js) and the team film's cards (scenes.js). */
/* global SCENES, TM, TM_PICK, ART, SEARCH, $, $$, card, spr, pt, cam, camAt, hit, type, count, stamp, go, cursorIn, gsap */

const NOW = ['Dashboard', 'Play', 'Cards', 'Launchpad', 'Docs'];
/** today's nav: brand, five menus, network chip and the account letter */
const navNow = (on) => `<header class="nav"><span class="brand"><img src="${ART}game/ball.png" alt="">Pokémon Showdown <b>Onchain</b></span><nav class="links tn-links">${NOW.map((n) => `<a${n === on ? ' class="on"' : ''}>${n}</a>`).join('')}</nav><span class="who"><span class="chip net">Devnet</span><span class="tn-av">A</span></span></header>`;
/** frame the camera at t = 0 (no move) */
const shot = (tl, p, s) => tl.set(window.CAM ?? $('.cam'), camAt(p, s), 0);

/* ============================== test SOL from the faucet ============================== */
SCENES['tour-faucet'] = {
  poster: 5.2,
  app: () => `${navNow('Dashboard')}
<section class="pg p1"><div class="sc tf-sc">
  <div class="panel tf-wallet">
    <p class="tf-k">Net worth</p>
    <p class="tf-sol"><b class="tf-n">0</b> SOL</p>
    <dl class="tf-dl"><div><dt>SOL in your wallet</dt><dd><span class="tf-n2">0</span> SOL</dd></div><div><dt>Coins you hold</dt><dd>0 SOL</dd></div><div><dt>0 cards</dt><dd>0 SOL</dd></div></dl>
    <p class="tf-note">Need test SOL? <a class="tf-copy">Copy your address</a>, paste it at <a class="tf-link">faucet.solana.com</a> and choose devnet.</p>
  </div>
</div></section>
<section class="pg p2 tf-site"><span class="tf-url">faucet.solana.com</span>
  <div class="tf-form">
    <h2>Request devnet SOL</h2>
    <label>Wallet address</label>
    <div class="input tf-addr"><span class="v"></span><span class="ph">Paste your address</span></div>
    <label>Amount</label>
    <div class="tf-amts"><span>0.5</span><span class="one">1</span><span>2.5</span><span>5</span></div>
    <span class="btn tf-go">Confirm airdrop</span>
    <p class="tf-done">1 SOL sent to your wallet on devnet</p>
  </div>
</section>`,
  build(tl) {
    const P1 = $('.p1'), P2 = $('.p2');
    const W = () => { const p = pt($('.tf-wallet')); return { x: p.x, y: p.y + 24 }; }; // a little low, so no sliver of nav shows
    tl.set(P2, { autoAlpha: 0 }, 0).set('.tf-done', { autoAlpha: 0, y: 6 }, 0);
    shot(tl, W(), 2.0);
    cursorIn(tl, 0.15, 760, 560);
    const t1 = hit(tl, 0.35, $('.tf-copy'), 0, 0.6);
    tl.set('.tf-copy', { text: 'Address copied' }, t1 + 0.08);
    const t2 = hit(tl, t1 + 0.55, $('.tf-link'), 0, 0.5);
    go(tl, t2 + 0.15, P1, P2, '');
    cam(tl, t2 + 0.15, pt($('.tf-form')), 1.9, 0.7);
    const t3 = hit(tl, t2 + 0.85, $('.tf-addr'), 0, 0.5);
    tl.set('.tf-addr .ph', { autoAlpha: 0 }, t3 + 0.12).set('.tf-addr .v', { text: '8hCU1ihQkQELBT5QGVucMRJMsjg9jETkn3z77uHmeyTm' }, t3 + 0.12);
    const t4 = hit(tl, t3 + 0.45, $('.tf-amts .one'), 0, 0.45);
    tl.to('.tf-amts .one', { backgroundColor: '#1f1b17', color: '#f8f4ec', duration: 0.15 }, t4);
    const t5 = hit(tl, t4 + 0.35, $('.tf-go'), 0, 0.45);
    tl.to('.tf-done', { autoAlpha: 1, y: 0, duration: 0.35, ease: 'power2.out' }, t5 + 0.4);
    go(tl, t5 + 1.35, P2, P1, '');
    cam(tl, t5 + 1.35, W(), 2.0, 0.7);
    count(tl, t5 + 1.75, $('.tf-n'), 0, 1, 0.8, (v) => v.toFixed(2));
    count(tl, t5 + 1.75, $('.tf-n2'), 0, 1, 0.8, (v) => v.toFixed(2));
    return t5 + 3.0;
  },
};

/* ============================== build a team ============================== */
SCENES['tour-team'] = {
  poster: 4.4,
  app: () => `${navNow('Play')}
<section class="pg p1"><div class="sc">
  <div class="tm-head"><div><h1 class="h">Team</h1><p class="lede">Pick up to six of your cards. Each one fights as its Pokémon.</p></div>
    <div class="tm-act"><span class="badge good saved">Team saved ✓</span><span class="btn shu save">Save team</span></div></div>
  <div class="party">${TM_PICK.map((k, i) => `<div class="slot"><span class="slot-f"></span><span class="n">${i + 1}</span><img src="${spr(TM[k][2])}" alt=""></div>`).join('')}</div>
  <div class="tm-grid">${TM.map(([id, n, , ty]) => `<div class="tile">${card(id)}<b>${n}</b><small>Lv 50 · ${ty}</small><span class="tile-sel"></span><span class="ribbon">In team</span></div>`).join('')}</div>
</div></section>`,
  build(tl) {
    const sc = $('.p1 .sc'), tiles = $$('.tile'), slots = $$('.slot');
    const S = $('.party').offsetTop - 14;
    tl.set('.saved', { autoAlpha: 0 }, 0).set($$('.slot img'), { autoAlpha: 0, scale: 0.3 }, 0);
    shot(tl, { x: 640, y: 400 }, 1.5);
    cursorIn(tl, 0.1, 700, 520);
    let t = 0.2;
    TM_PICK.forEach((k, i) => {
      const scroll = i < 3 ? 0 : S;
      if (i === 3) { tl.to(sc, { y: -S, duration: 0.55, ease: 'power3.inOut' }, t); t += 0.3; }
      const tc = hit(tl, t, tiles[k].querySelector('.card'), scroll, 0.42);
      tl.to(tiles[k].querySelector('.tile-sel'), { autoAlpha: 1, duration: 0.15 }, tc)
        .to(slots[i].querySelector('.slot-f'), { autoAlpha: 1, duration: 0.2 }, tc + 0.1)
        .to(slots[i].querySelector('img'), { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'back.out(2.2)' }, tc + 0.12);
      stamp(tl, tc + 0.04, tiles[k].querySelector('.ribbon'), 0);
      t = tc + 0.14;
    });
    tl.to(sc, { y: 0, duration: 0.6, ease: 'power3.inOut' }, t + 0.1);
    const ts = hit(tl, t + 0.3, $('.save'), 0, 0.6);
    stamp(tl, ts + 0.08, $('.saved'), 0);
    cam(tl, ts + 0.3, pt($('.party')), 1.5, 0.8);
    tl.to($$('.slot img'), { y: -9, duration: 0.18, yoyo: true, repeat: 1, stagger: 0.07, ease: 'power2.out' }, ts + 0.8);
    return ts + 2.1;
  },
};

/* ============================== buy a card ============================== */
const BUY = [
  ['sv3pt5-25', 'Pikachu', '151 · #25', '0.01'], ['base1-58', 'Pikachu', 'Base Set · #58', '0.03'],
  ['base2-60', 'Pikachu', 'Jungle · #60', '0.02'], ['cel25-5', 'Pikachu', 'Celebrations · #5', '0.05'],
];
SCENES['tour-buy'] = {
  poster: 5.6,
  app: () => `${navNow('Cards')}
<section class="pg p1"><div class="sc">
  <h1 class="h">Every Pokémon card</h1>
  <p class="lede">Search any card. Player listings come first; if nobody is selling, the house prints a fresh devnet copy for you.</p>
  <div class="input tb-search">${SEARCH}<span class="q"></span><span class="ph">Search a Pokémon: Charizard, Pikachu, Mewtwo…</span></div>
  <div class="tb-grid">${BUY.map(([id, n, set, p]) => `<div class="tb-tile">${card(id)}<b>${n}</b><small>${set}</small><div class="row between"><span class="tb-px">${p} SOL</span><span class="btn shu sm tb-buy">Buy</span></div></div>`).join('')}</div>
</div></section>
<div class="tb-dim"></div>
<div class="tb-wallet"><p class="tb-wk">Approve transaction</p><p class="tb-wamt">0.01 SOL</p><small>Pokémon Showdown Onchain · Solana devnet</small>
  <div class="row"><span class="btn">Cancel</span><span class="btn shu tb-ok">Approve</span></div></div>
<div class="tb-rc">${card('sv3pt5-25')}<div class="tb-rc-body">
  <p class="tb-rc-ok">Purchase confirmed on Solana devnet</p><h3>Pikachu</h3>
  <dl><div><dt>Paid</dt><dd>0.01 SOL</dd></div>
    <div><dt>Owner</dt><dd class="tb-own"><span class="a"><i class="spin"></i> Checking on-chain…</span><span class="b">Your wallet ✓ checked on-chain</span></dd></div>
    <div><dt>Transaction</dt><dd class="tb-link">5Kq7…Wd9 ↗</dd></div><div><dt>Card NFT</dt><dd class="tb-link">9fTx…2Lp ↗</dd></div></dl>
  <div class="row"><span class="btn shu">See it in your collection</span><span class="btn">Keep shopping</span></div>
</div></div>`,
  build(tl) {
    const tiles = $$('.tb-tile');
    tl.set(tiles, { autoAlpha: 0, y: 14 }, 0).set(['.tb-dim', '.tb-wallet', '.tb-rc', '.tb-own .b'], { autoAlpha: 0 }, 0);
    shot(tl, pt($('.tb-search')), 2.0);
    cursorIn(tl, 0.1, 520, 420);
    const t1 = hit(tl, 0.3, $('.tb-search'), 0, 0.5);
    tl.set('.tb-search .ph', { autoAlpha: 0 }, t1 + 0.1);
    const t2 = type(tl, t1 + 0.15, $('.tb-search .q'), 'Pikachu', 14);
    tl.to(tiles, { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.07, ease: 'power3.out' }, t2 + 0.1);
    cam(tl, t2 + 0.15, pt($('.tb-grid')), 1.5, 0.9);
    const t3 = hit(tl, t2 + 0.95, tiles[0].querySelector('.tb-buy'), 0, 0.6);
    tl.to('.tb-dim', { autoAlpha: 1, duration: 0.3 }, t3 + 0.12)
      .fromTo('.tb-wallet', { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power3.out', immediateRender: false }, t3 + 0.15);
    cam(tl, t3 + 0.15, pt($('.tb-wallet')), 2.1, 0.7);
    const t4 = hit(tl, t3 + 0.8, $('.tb-ok'), 0, 0.5);
    tl.to('.tb-wallet', { autoAlpha: 0, y: 12, duration: 0.25 }, t4 + 0.12)
      .fromTo('.tb-rc', { autoAlpha: 0, scale: 0.97 }, { autoAlpha: 1, scale: 1, duration: 0.45, ease: 'power3.out', immediateRender: false }, t4 + 0.35)
      .to('.tb-own .spin', { rotation: 540, duration: 1.0, ease: 'none' }, t4 + 0.35)
      .to('.tb-own .a', { autoAlpha: 0, duration: 0.15 }, t4 + 1.35)
      .to('.tb-own .b', { autoAlpha: 1, duration: 0.25 }, t4 + 1.4);
    cam(tl, t4 + 0.35, pt($('.tb-rc')), 1.95, 0.8);
    return t4 + 3.0;
  },
};

/* ============================== a battle ============================== */
SCENES['tour-battle'] = {
  poster: 4.6,
  app: () => `${navNow('Play')}
<section class="pg p1"><div class="sc">
  <h1 class="h">Battle</h1><p class="lede">Find a trainer at random, or challenge a friend. Stakes sit in escrow until the battle ends.</p>
  <div class="panel tw-lobby">
    <p class="tw-l">Stake</p>
    <div class="seg"><a>No stake</a><a class="on">SOL</a><a>A card</a></div>
    <div class="input sm tw-amt">0.05 SOL</div>
    <span class="btn shu tw-find"><span class="a">Find a match</span><span class="b"><i class="spin"></i>Finding a trainer…</span></span>
    <p class="tw-found">Matched with <b>@misty</b>. Both stakes are in escrow.</p>
  </div>
</div></section>
<section class="pg p2"><div class="tw-screen">
  <i class="tw-pad foe"></i><i class="tw-pad me"></i>
  <img class="tw-foe" src="${spr('gyarados')}" alt="">
  <img class="tw-me" src="${spr('pikachu', true)}" alt="">
  <i class="tw-bolt"></i>
  <div class="tw-hp foe"><b>Gyarados</b><small>Lv50</small><span class="tw-bar">HP<s><i class="foe-hp"></i></s></span></div>
  <div class="tw-hp me"><b>Pikachu</b><small>Lv50</small><span class="tw-bar">HP<s><i></i></s></span></div>
  <div class="tw-win"><b>You won</b><small>0.0975 SOL paid to your wallet</small></div>
  <div class="tw-log"><span class="l1">What will<br>PIKACHU do?</span><span class="l2">PIKACHU used Thunderbolt!<br>It’s super effective!</span><span class="l3">The foe’s GYARADOS fainted!</span></div>
  <div class="tw-moves"><span class="mv">Thunderbolt</span><span class="mv">Quick Attack</span><span class="mv">Iron Tail</span><span class="mv">Volt Tackle</span></div>
</div>
</section>`,
  build(tl) {
    const P1 = $('.p1'), P2 = $('.p2');
    tl.set(P2, { autoAlpha: 0 }, 0).set(['.tw-find .b', '.tw-found', '.tw-log .l2', '.tw-log .l3', '.tw-win'], { autoAlpha: 0 }, 0);
    shot(tl, pt($('.tw-lobby')), 2.0);
    cursorIn(tl, 0.1, 760, 600);
    const t1 = hit(tl, 0.3, $('.tw-find'), 0, 0.55);
    tl.to('.tw-find .a', { autoAlpha: 0, duration: 0.12 }, t1 + 0.05).to('.tw-find .b', { autoAlpha: 1, duration: 0.15 }, t1 + 0.1)
      .to('.tw-find .spin', { rotation: 900, duration: 1.3, ease: 'none' }, t1 + 0.1)
      .fromTo('.tw-found', { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.3, immediateRender: false }, t1 + 1.1);
    const T = t1 + 1.75;
    go(tl, T, P1, P2, '');
    cam(tl, T, { x: 640, y: 426 }, 1.24, 0.8);
    tl.fromTo('.tw-foe', { autoAlpha: 0, x: 60 }, { autoAlpha: 1, x: 0, duration: 0.5, ease: 'power3.out', immediateRender: false }, T + 0.25)
      .fromTo('.tw-me', { autoAlpha: 0, x: -60 }, { autoAlpha: 1, x: 0, duration: 0.5, ease: 'power3.out', immediateRender: false }, T + 0.3)
      .fromTo('.tw-hp', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, stagger: 0.08, immediateRender: false }, T + 0.5);
    const t2 = hit(tl, T + 0.9, $('.tw-moves .mv'), 0, 0.55);
    tl.set(['.tw-log .l1', '.tw-moves'], { autoAlpha: 0 }, t2 + 0.15).set('.tw-log .l2', { autoAlpha: 1 }, t2 + 0.2)
      .set('.tw-bolt', { autoAlpha: 1 }, t2 + 0.42).set('.tw-bolt', { autoAlpha: 0 }, t2 + 0.5).set('.tw-bolt', { autoAlpha: 1, scaleX: -1 }, t2 + 0.56).set('.tw-bolt', { autoAlpha: 0 }, t2 + 0.68)
      .to('.tw-me', { x: 22, y: -10, duration: 0.14, yoyo: true, repeat: 1, ease: 'power2.out' }, t2 + 0.15)
      .to('.tw-foe', { filter: 'brightness(2.4) saturate(0)', duration: 0.07, yoyo: true, repeat: 3, ease: 'none' }, t2 + 0.45)
      .to('.foe-hp', { scaleX: 0, duration: 0.9, ease: 'power2.inOut' }, t2 + 0.7)
      .to('.tw-foe', { yPercent: 100, clipPath: 'inset(0 0 100% 0)', duration: 0.4, ease: 'steps(10)' }, t2 + 1.75)
      .to('.tw-log .l2', { autoAlpha: 0, duration: 0.12 }, t2 + 1.85).to('.tw-log .l3', { autoAlpha: 1, duration: 0.2 }, t2 + 1.9)
      .fromTo('.tw-win', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power3.out', immediateRender: false }, t2 + 2.25);
    cam(tl, t2 + 2.2, { x: 640, y: 380 }, 1.4, 0.8);
    return t2 + 3.8;
  },
};
