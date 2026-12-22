/* The film studio: a 1920×1080 stage and the helpers the films (scenes.js) and the tour's how-to clips
   (tour-scenes.js) share. Each one is a single paused GSAP timeline that render.mjs seeks frame by
   frame, so every state comes from tweens and sets, never from callbacks that only run going forward. */
/* global gsap, TextPlugin, SCENES */
const ART = '../../apps/web/public/art/';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const spr = (name, back = false) => `https://play.pokemonshowdown.com/sprites/gen5${back ? '-back' : ''}/${name}.png`;
const card = (id, cls = '', hi = true) => { const i = id.indexOf('-'); return `<img class="card ${cls}" src="https://images.pokemontcg.io/${id.slice(0, i)}/${id.slice(i + 1)}${hi ? '_hires' : ''}.png" alt="">`; };
/** park el's centre at (x, y) on the stage */
const place = (el, x, y, extra = {}) => gsap.set(el, { xPercent: -50, yPercent: -50, x, y, ...extra });
/** a small drawing, one stage element per art pixel: at(x, y) gives the colour, or nothing */
function pixels(w, h, at) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = at(x, y); if (f) { g.fillStyle = f; g.fillRect(x, y, 1, 1); } }
  return c.toDataURL();
}

const loaded = (img) => new Promise((r) => { if (img.complete) r(); else img.addEventListener('load', r, { once: true }), img.addEventListener('error', r, { once: true }); })
  .then(() => img.decode?.().catch(() => {}));

async function boot() {
  gsap.registerPlugin(TextPlugin);
  const sc = SCENES[new URLSearchParams(location.search).get('s') ?? 'friends'];
  // the screen, then what lies over every one of them
  $('.fx').innerHTML = `${sc.html()}<div class="say"><p></p><b></b></div><div class="over">${sc.over?.() ?? ''}</div><div class="white"></div><div class="blind">${'<i></i>'.repeat(9)}</div>`;
  await Promise.all(['400', '700'].map((w) => document.fonts.load(`${w} 24px "Tall Grass"`)));
  await Promise.all($$('img').map(loaded));
  const tl = gsap.timeline({ paused: true });
  tl.fromTo('.blind i', { scaleY: 1 }, { scaleY: 0, duration: 0.4, ease: 'steps(6)', stagger: 0.025 }, 0);
  const len = Math.round(sc.build(tl) * 10) / 10;
  tl.set({}, {}, len);
  window.__seek = (t) => { tl.seek(t, false); return new Promise((r) => { requestAnimationFrame(() => r(1)); setTimeout(() => r(1), 80); }); };
  window.__len = len;
  window.__poster = sc.poster ?? len * 0.55;
  tl.seek(0, false);
  window.__ready = true;
}
