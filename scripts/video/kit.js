/* Feature film studio: stage, camera, cursor, captions, title and end cards.
   Each scene is one paused GSAP timeline that render.mjs seeks frame by frame, so every state
   comes from tweens and sets (seek-safe), never from callbacks that only run going forward.
   Positions inside the window come from layout (offsetLeft/Top), so they ignore transforms:
   page scroll is a transform on .sc and is passed in by hand. */
/* global gsap, TextPlugin, SCENES */
const ART = '../../apps/web/public/art/';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const tcg = (id, hi = true) => { const i = id.indexOf('-'); return `https://images.pokemontcg.io/${id.slice(0, i)}/${id.slice(i + 1)}${hi ? '_hires' : ''}.png`; };
const spr = (name, back = false) => `https://play.pokemonshowdown.com/sprites/gen5${back ? '-back' : ''}/${name}.png`;
const card = (id, cls = '', hi = true) => `<img class="card ${cls}" src="${tcg(id, hi)}" alt="">`;
const SEARCH = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const NAV = ['Launch', 'Launches', 'Pokédex', 'Collection', 'Market', 'Team', 'Battle', 'Friends', 'Add Card', 'Settings'];
const WHO = '<span class="chip net">Devnet</span><span class="chip">2.41 SOL</span><span class="chip">@ash</span>';
const nav = (on, who = WHO) => `<header class="nav"><span class="brand"><img src="${ART}mark.webp" alt="">Pokémon Showdown <b>Onchain</b></span><nav class="links">${NAV.map((n) => `<a${n === on ? ' class="on"' : ''}>${n}</a>`).join('')}</nav><span class="who">${who}</span></header>`;
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

const CX = 960, CY = 520;                 // where the camera puts its focus on the stage
/* Tour clips (?tour=1): just the task. No title or end card, no captions, and the camera stays close
   enough that the window always fills the 16:10 cut (stage x 96–1824), so no stage shows round it. */
const TOUR = new URLSearchParams(location.search).has('tour');
const CUT = { l: 96, r: 1824, w: 1280, h: 800 };
const REST = { x: 640, y: 420, s: 1.12 }; // the whole window, centred
let STAGE, CAM, WIN, CUR, TAP, TTL;

/** centre of el in .win coordinates, from layout only, minus the page scroll */
function pt(el, scroll = 0) {
  let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
  for (let e = el; e && e !== WIN; e = e.offsetParent) {
    x += e.offsetLeft; y += e.offsetTop;
    if (e.offsetParent && e.offsetParent !== WIN) { x += e.offsetParent.clientLeft; y += e.offsetParent.clientTop; }
  }
  return { x, y: y - scroll };
}
/** centre of el on the stage (for the .fx layer, which is laid out with GSAP transforms) */
const at = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
/** park el's centre at (x, y) on the stage */
const place = (el, x, y, extra = {}) => gsap.set(el, { xPercent: -50, yPercent: -50, x, y, ...extra });

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const camAt = (p, s) => {
  if (TOUR) {
    s = Math.max(s, 1.36);
    p = { x: clamp(p.x, (CX - CUT.l) / s, CUT.w - (CUT.r - CX) / s), y: clamp(p.y, CY / s, CUT.h - (1080 - CY) / s) };
  }
  return { x: CX - s * p.x, y: CY - s * p.y, scale: s };
};
const cam = (tl, t, p, s, d = 1.1, ease = 'power3.inOut') => tl.to(CAM, { ...camAt(p, s), duration: d, ease }, t);
const rest = (tl, t, d = 1) => cam(tl, t, REST, REST.s, d);

function cursorIn(tl, t, x, y) { tl.set(CUR, { x, y, autoAlpha: 0, scale: 1 }, 0).to(CUR, { autoAlpha: 1, duration: 0.2 }, t); }
const move = (tl, t, p, d = 0.7) => tl.to(CUR, { x: p.x, y: p.y, duration: d, ease: 'power2.inOut' }, t);
function click(tl, t, p) {
  tl.to(CUR, { scale: 0.8, duration: 0.08, ease: 'power2.in' }, t).to(CUR, { scale: 1, duration: 0.18, ease: 'power2.out' }, t + 0.08)
    .fromTo(TAP, { x: p.x, y: p.y, scale: 0.25, autoAlpha: 0.95 }, { scale: 1.7, autoAlpha: 0, duration: 0.55, ease: 'power2.out', immediateRender: false }, t);
}
/** move to an element (or a point) and click it; returns the click time */
function hit(tl, t, target, scroll = 0, d = 0.65) {
  const p = target.nodeType ? pt(target, scroll) : target;
  move(tl, t, p, d);
  click(tl, t + d + 0.06, p);
  return t + d + 0.06;
}
/** type text into el (TextPlugin, seek-safe); returns the end time */
function type(tl, t, el, text, cps = 13) {
  tl.to(el, { text: { value: text }, duration: text.length / cps, ease: 'none' }, t);
  return t + text.length / cps;
}
function count(tl, t, el, from, to, d = 0.9, fmt = (v) => Math.round(v).toLocaleString('en-US'), ease = 'power2.out') {
  const o = { v: from };
  tl.fromTo(o, { v: from }, { v: to, duration: d, ease, immediateRender: false, onUpdate: () => { el.textContent = fmt(o.v); } }, t);
}
const CAPS = []; // every caption and when it appears: the page lists them beside the film
function caption(tl, t, text, d = 2.2) {
  if (TOUR) return;
  CAPS.push({ t: Math.round(t * 100) / 100, text });
  const el = Object.assign(document.createElement('div'), { className: 'cap', innerHTML: `<i></i><span>${text}</span>` });
  STAGE.append(el);
  gsap.set(el, { xPercent: -50 });
  tl.fromTo(el, { autoAlpha: 0, y: 14, clipPath: 'inset(0% 100% 0% 0%)' }, { autoAlpha: 1, y: 0, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.6, ease: 'power3.out', immediateRender: false }, t)
    .to(el, { autoAlpha: 0, y: -8, duration: 0.3, ease: 'power2.in' }, t + d);
}
/** a red brush ring painted round point p (in parent's coordinates) */
function ring(tl, t, parent, p, size, hold = 1.8) {
  const r = Object.assign(document.createElement('img'), { className: 'ring', src: `${ART}ring.webp`, alt: '' });
  parent.append(r);
  gsap.set(r, { width: size, height: size, x: p.x - size / 2, y: p.y - size / 2 });
  tl.set(r, { autoAlpha: 1, '--p': -10 }, t).to(r, { '--p': 372, duration: 0.75, ease: 'power2.inOut' }, t).to(r, { autoAlpha: 0, duration: 0.35 }, t + hold);
}
/** a hanko seal stamped down */
const stamp = (tl, t, el, rot = -8) => tl.fromTo(el, { autoAlpha: 0, scale: 1.9, rotation: rot - 14 }, { autoAlpha: 1, scale: 1, rotation: rot, duration: 0.3, ease: 'power4.in', immediateRender: false }, t);
/** switch pages inside the window */
function go(tl, t, from, to, title) {
  tl.to(from, { autoAlpha: 0, y: -12, duration: 0.3, ease: 'power2.in' }, t)
    .fromTo(to, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power3.out', immediateRender: false }, t + 0.25)
    .set(TTL, { text: title }, t + 0.1);
}
/** the window rises in from below at t */
function winIn(tl, t) {
  const a = camAt(REST, REST.s);
  tl.set(CAM, { ...a, y: a.y + 1120, rotationX: 12, transformPerspective: 2600, autoAlpha: 0 }, 0)
    .set(CAM, { autoAlpha: 1 }, t)
    .to(CAM, { y: a.y, rotationX: 0, duration: 1.1, ease: 'power3.out' }, t);
}
const winOut = (tl, t) => tl.to(CAM, { autoAlpha: 0, y: '+=30', duration: 0.5, ease: 'power2.in' }, t).to(CUR, { autoAlpha: 0, duration: 0.2 }, t);
/** zoom the camera through point p and let the explainer shot take over */
function through(tl, t, p, d = 0.75) {
  tl.to(CUR, { autoAlpha: 0, duration: 0.2 }, t)
    .to(CAM, { ...camAt(p, 4.2), duration: d, ease: 'power3.in' }, t)
    .to(CAM, { autoAlpha: 0, duration: d * 0.45, ease: 'power1.in' }, t + d * 0.55)
    .fromTo('.fx', { autoAlpha: 0, scale: 1.06 }, { autoAlpha: 1, scale: 1, duration: 0.6, ease: 'power2.out', immediateRender: false }, t + d * 0.6)
    .to('.fx', { scale: 1.035, duration: 7, ease: 'none' }, t + d * 0.6 + 0.6); // a slow push-in keeps the shot alive
  return t + d;
}

function intro(tl, sc) {
  tl.set('.t-enso', { '--p': -10 }, 0).set('.t-k span', { '--r': -25 }, 0).set(['.t-name', '.t-line'], { autoAlpha: 0, y: 18 }, 0)
    .to('.t-enso', { '--p': 372, duration: 0.95, ease: 'power2.inOut' }, 0.05)
    .to('.t-k span', { '--r': 130, duration: 0.45, ease: 'power1.inOut', stagger: 0.25 }, 0.2)
    .to('.t-name', { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 0.45)
    .to('.t-line', { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 0.6)
    .to('.t', { autoAlpha: 0, y: -150, duration: 0.45, ease: 'power2.in' }, 2.0);
}
function outro(tl, t, len) {
  tl.fromTo('.end', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power3.out', immediateRender: false }, t)
    .to('.end', { autoAlpha: 0, duration: 0.45, ease: 'power1.in' }, len - 0.5)
    .set({}, {}, len);
}

const loaded = (img) => new Promise((r) => { if (img.complete) r(); else img.addEventListener('load', r, { once: true }), img.addEventListener('error', r, { once: true }); })
  .then(() => img.decode?.().catch(() => {}));

async function boot() {
  gsap.registerPlugin(TextPlugin);
  const key = new URLSearchParams(location.search).get('s') ?? 'launches';
  const sc = SCENES[key];
  STAGE = $('#stage'); CAM = $('.cam'); WIN = $('.win'); CUR = $('.cur'); TAP = $('.tap'); TTL = $('.ttl');
  if (TOUR) document.body.classList.add('tour');
  $('.t-k').innerHTML = [...(sc.kanji ?? '')].map((c) => `<span>${c}</span>`).join('');
  $('.t-name').textContent = sc.name ?? '';
  $('.t-line').textContent = sc.line ?? '';
  $('.app').innerHTML = sc.app();
  $('.fx').innerHTML = sc.fx?.() ?? '';
  TTL.textContent = sc.title ?? '';
  // fonts: Google serves the Japanese faces in unicode-range slices, so ask for every glyph on the stage
  const text = STAGE.innerText + (sc.kanji ?? '');
  await Promise.all(['500', '600', '700', '800'].map((w) => document.fonts.load(`${w} 20px "Shippori Mincho B1"`, text))
    .concat(['400', '500', '700'].map((w) => document.fonts.load(`${w} 20px "Zen Kaku Gothic New"`, text))));
  await document.fonts.ready;
  const tl = gsap.timeline({ paused: true });
  gsap.set(CAM, { autoAlpha: 0 });
  let len;
  if (TOUR) {
    // a short fade in and out, so the loop point is a breath rather than a cut
    const end = sc.build(tl);
    len = Math.round((end + 0.5) * 10) / 10;
    tl.fromTo(CAM, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'power1.out', immediateRender: false }, 0)
      .to(CAM, { autoAlpha: 0, duration: 0.35, ease: 'power1.in' }, len - 0.35)
      .set({}, {}, len);
  } else {
    intro(tl, sc);
    const end = sc.build(tl);
    len = Math.round((end + 1.9) * 10) / 10;
    outro(tl, end + 0.05, len);
  }
  await Promise.all($$('img').map(loaded));
  await Promise.all(['washi', 'ring'].map((f) => { const i = new Image(); i.src = `${ART}${f}.webp`; return i.decode().catch(() => {}); }));
  window.__seek = (t) => { tl.seek(t, false); return new Promise((r) => { requestAnimationFrame(() => r(1)); setTimeout(() => r(1), 80); }); };
  window.__len = len;
  window.__caps = CAPS.sort((x, y) => x.t - y.t);
  window.__poster = sc.poster ?? len * 0.55;
  tl.seek(0, false);
  window.__ready = true;
}
