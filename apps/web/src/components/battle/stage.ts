import type { Fx, Look } from '@/lib/battlePlayer';
import { playSfx } from '@/lib/sfx';
import { add, cross, Effects, HEAL, LIGHT, long, mix, rnd, unit, type Lamp, type Ramp, type V } from './effects';
import { drawRoom, type Cam } from './roomPicture';
import { collapse, forget, recall, summon, type Who } from './summon';

/**
 * The battle's stage. The arena is a picture rendered in Blender and laid back over the shapes it was
 * rendered from (roomPicture.ts), so the camera can move through it with real depth. The Pokémon are their
 * sprites, stood on the platforms and scaled by that same camera. Attacks are drawn over both (effects.ts)
 * and light the room as they go. How a Pokémon comes out of its card and goes back is in summon.ts.
 */

/** In room units: x to the right, y up, z towards you. The numbers are scripts/blender/arena-scene.py's; `low` is how much lower the stage looks than the picture did, `pot` is the middle of the line of light, and `across` is how many sprite pixels fit across the stage, for yours and for theirs. */
const VIEW = {
  wide: { art: 'fight', at: [0, 1.9, 5.2], aim: [0, 0.44, 0], low: 0.035, half: 18 / 58, aspect: 2, a: [-0.84, 0.05, 0.62], b: [0.9, 0.05, -0.8], R: 0.62, pot: [0.03, 0, -0.09], across: [303, 404] },
  tall: { art: 'fight-tall', at: [0, 2.5, 5], aim: [0, 0.3, 0], low: 0, half: 18 / 62, aspect: 1.12, a: [-0.62, 0.05, 0.75], b: [0.66, 0.05, -0.85], R: 0.66, pot: [0.02, 0, -0.05], across: [195, 234] },
} as const;
export type View = (typeof VIEW)[keyof typeof VIEW];
/** where the camera looks (from the middle), how far away it is (1 as usual) and how far round it has gone */
interface Shot { x: number; y: number; z: number; far: number; turn: number }

const out = (t: number) => 1 - (1 - t) ** 3, soft = (t: number) => t * t * (3 - 2 * t), hump = (t: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
const pose = () => ({ x: 0, y: 0, z: 0, sx: 1, sy: 1, tilt: 0, white: 0, pale: 0, show: 1, sink: 0 });
/** one of the two: its element, where it stands, its size in room units, how it is posed in this frame, and the card it came out of */
export interface Actor { side: 'a' | 'b'; el: HTMLElement; home: V; w: number; h: number; k: number; now: ReturnType<typeof pose>; gone: boolean; mon?: string; who?: Who }

const CONTACT = new Set<Look>(['strike', 'slash', 'punch', 'bite']);
const ALONE = new Set<Look>(['aura', 'shield', 'heal', 'gather']);

export class Stage {
  private view: View = VIEW.wide;
  W = 1; H = 1; private dpr = 1;
  a: Actor; private b: Actor;
  fx: Effects; private front: CanvasRenderingContext2D; private floor: CanvasRenderingContext2D;
  private jobs: { ms: number; life: number; run: (t: number, ms: number) => void }[] = [];
  cam!: Cam;
  /** where the camera is (`now`) and where it is going: turn around the middle, height, distance, and what it looks at */
  private now = { turn: 0, lift: 0, far: 1, x: 0, y: 0, z: 0, a: 1.1, b: 1.1, pot: 1 };
  private goal = { ...this.now };
  private aimed = 0; shake = 0; private hold = 0; then = 0; private raf = 0;
  /** who has been out already: the long way out of the card is for the first time */
  met = new Set<string>();
  private last: { look: Look; ramp: Ramp } = { look: 'strike', ramp: LIGHT.Normal! };
  private room?: ReturnType<typeof drawRoom>;
  private pot: HTMLElement | null;
  private watch: ResizeObserver; private seen: IntersectionObserver;
  private sky = '';
  speed = 1;

  /** `calm`: nothing moves but the sprites themselves (Reduce motion) */
  constructor(private host: HTMLElement, private calm: boolean) {
    const el = (q: string) => host.querySelector<HTMLElement>(q)!;
    const actor = (side: 'a' | 'b'): Actor => ({ side, el: el(`.bs-mon.is-${side}`), home: VIEW.wide[side], w: 0.6, h: 0.6, k: 1, now: pose(), gone: false });
    this.a = actor('a'); this.b = actor('b');
    this.pot = host.querySelector('.bs-pot');
    const flat = (q: string) => host.querySelector<HTMLCanvasElement>(q)!.getContext('2d')!;
    this.front = flat('.bs-fx'); this.floor = flat('.bs-low'); this.fx = new Effects(this.front, this.floor, (p) => this.eye(p));
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host);
    this.seen = new IntersectionObserver((es) => { cancelAnimationFrame(this.raf); if (es.at(-1)!.isIntersecting) { this.then = performance.now(); this.raf = requestAnimationFrame(this.tick); } });
    this.seen.observe(host);
    host.addEventListener('load', this.sized, true); // a sprite has arrived: only now is its size known
    this.fit();
  }
  stop() { cancelAnimationFrame(this.raf); this.watch.disconnect(); this.seen.disconnect(); this.host.removeEventListener('load', this.sized, true); this.room?.stop(); forget(); }

  private sized = (e: Event) => { if (e.target instanceof HTMLImageElement && e.target.closest('.bs-mon')) this.fit(); };
  private fit() {
    const { clientWidth: W, clientHeight: H } = this.host, view = W / H < 1.5 ? VIEW.tall : VIEW.wide, g = this.host.querySelector<HTMLCanvasElement>('.bs-gl')!;
    if (!W || !H) return;
    if (view !== this.view || !this.room) { this.view = view; this.room?.stop(); this.room = drawRoom(g, view); }
    this.W = W; this.H = H; this.dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const { canvas: c } of [this.front, this.floor]) { c.width = Math.round(W * this.dpr); c.height = Math.round(H * this.dpr); }
    const fine = Math.min(1.5, this.dpr); g.width = Math.round(W * fine); g.height = Math.round(H * fine);
    this.cam = this.look(1, 0, 0, [0, 0, 0]);
    for (const [i, m] of [this.a, this.b].entries()) {
      m.home = view[m.side]; m.k = this.eye(m.home)[2];
      // every sprite pixel covers a whole number of the screen's
      const px = Math.max(1, Math.round((W * window.devicePixelRatio) / view.across[i]!)) / window.devicePixelRatio, img = m.el.querySelector('img');
      if (!img?.naturalWidth) continue;
      m.w = (img.naturalWidth * px) / m.k; m.h = ((img.naturalHeight - Number(img.style.getPropertyValue('--feet') || 0)) * px) / m.k;
      img.style.width = `${img.naturalWidth * px}px`; img.style.setProperty('--px', `${px}px`);
    }
    this.draw(0);
  }

  /** the camera, `far` times its distance from the middle, turned around it and raised, looking `off` it */
  private look(far: number, turn: number, lift: number, off: V): Cam {
    const { at, aim, half, low } = this.view, d = add(at, aim, -1), c = Math.cos(turn), s = Math.sin(turn);
    const p = add([aim[0] + (d[0] * c + d[2] * s) * far, aim[1] + d[1] * far + lift, aim[2] + (d[2] * c - d[0] * s) * far], off, 0.6);
    const f = unit(add(add(aim, add(off, [0, -low, 0])), p, -1)), r = unit(cross(f, [0, 1, 0]));
    return { p, f, r, u: cross(r, f), half };
  }
  private eye(q: V): readonly [number, number, number] {
    const { p, f, r, u, half } = this.cam, d = add(q, p, -1), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], k = this.W / 2 / half / z;
    if (z < 0.12) return [-9999, -9999, 0]; // the camera has gone past it
    return [this.W / 2 + (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) * k, this.H / 2 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) * k, k];
  }

  /* ---------- time ---------- */
  /** run `f` with 0 to 1 (and the milliseconds) for `life` ms, `wait` ms from now. A pose lasts one frame, so whatever stops posing goes back by itself. */
  go(life: number, f: (t: number, ms: number) => void, wait = 0) { this.jobs.push({ ms: -wait, life, run: f }); }
  at(wait: number, f: () => void) { this.go(0, f, wait); }
  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const real = Math.min(50, now - this.then); this.then = now;
    this.hold = Math.max(0, this.hold - real);
    this.draw(this.hold ? 0 : real * this.speed);
  };
  private draw(dt: number) {
    const { a, b, now, goal } = this, near = 1 - Math.exp(-dt / 130);
    for (const m of [a, b]) { m.now = pose(); if (m.gone) m.now.show = 0; }
    const due = this.jobs; this.jobs = []; // what they start themselves joins the next frame
    for (const j of due) { j.ms += dt; if (j.ms >= 0) j.run(j.life ? Math.min(1, j.ms / j.life) : 1, Math.min(j.ms, j.life)); if (j.ms < j.life) this.jobs.push(j); }
    for (const k of Object.keys(now) as (keyof typeof now)[]) now[k] += (goal[k] - now[k]) * near;
    this.shake *= Math.exp(-dt / 110);
    const drift = this.calm ? 0 : this.then / 1000, s = dt ? this.shake : 0;
    this.cam = this.look(now.far, now.turn + 0.022 * Math.sin(drift / 4.7), now.lift + 0.014 * Math.sin(drift / 3.1), [now.x + rnd(-s, s), now.y + rnd(-s, s), now.z]);

    for (const g of [this.front, this.floor]) g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.fx.frame(dt, this.W, this.H);
    this.rain(dt);
    for (const m of [a, b]) this.stand(m);
    if (this.pot) { const [x, y] = this.eye(this.view.pot); this.pot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
    const feet = [a, b].map((m) => { const [x, y, z] = this.place(m); return [x, y - 0.05, z, m.el.firstChild ? m.now.show * (1 - m.now.sink) * Math.min(1, m.w * 0.55) : 0] as const; });
    this.room?.draw(this.cam, [now.a, now.b, now.pot], this.fx.lamps, feet);
  }
  private stand(m: Actor) {
    const img = m.el.querySelector('img'); if (!img) return;
    const p = m.now, [x, y, k] = this.eye(this.place(m)), by = k / m.k - 1, s = 1 + Math.sign(by) * Math.max(0, Math.abs(by) - 0.02); // small camera moves leave the sprite's pixels even
    const set = (el: HTMLElement, css: Partial<CSSStyleDeclaration>) => { for (const [key, v] of Object.entries(css)) if (el.style[key as 'transform'] !== v) el.style[key as 'transform'] = v as string; };
    set(m.el, { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${p.tilt.toFixed(3)}rad) scale(${(s * p.sx).toFixed(3)}, ${(s * p.sy).toFixed(3)})`, opacity: (p.show * Math.min(1, Math.max(0, this.W / 2 / this.cam.half / Math.max(1, k) / 0.4 - 1))).toFixed(2), clipPath: p.sink ? 'inset(-999px -999px 0 -999px)' : '' }); // it sinks behind the edge it stands on
    set(img, { translate: p.sink ? `-50% ${(p.sink * 100).toFixed(1)}%` : '', filter: p.pale > 0.01 ? `contrast(${((1 - p.pale) / (1 + p.pale)).toFixed(3)}) brightness(${(1 + p.pale).toFixed(3)})` /* this much of it is white */ : p.white > 0.97 ? 'brightness(0) invert(1)' : p.white > 0.01 ? `brightness(${(1 + p.white * 5).toFixed(2)})` : '' });
  }

  /* ---------- where things are ---------- */
  private place(m: Actor): V { return add(m.home, [m.now.x, m.now.y, m.now.z]); }
  mid(m: Actor, up = 0.5): V { return add(this.place(m), [0, m.h * up * m.now.sy, 0]); }
  private other(m: Actor) { return m === this.a ? this.b : this.a; }
  private to(m: Actor): V { return unit(add(this.other(m).home, m.home, -1)); }
  /** where its breath, light or voice comes from */
  private mouth(m: Actor): V { return add(this.mid(m, 0.6), this.to(m), m.w * 0.34); }

  /** look towards one of them (or back at both) for a while; `turn` swings the camera round, positive to the right */
  focus(m: Actor | null, ms: number, by = 0.3, far = 0.9, turn = 0) {
    if (this.calm) return;
    const id = ++this.aimed, q = m ? m.home : [0, 0, 0] as const;
    Object.assign(this.goal, { x: q[0] * by, y: m ? 0.1 : 0, z: q[2] * by * 0.5, far, turn });
    if (ms < Infinity) this.at(ms, () => { if (id === this.aimed) Object.assign(this.goal, { x: 0, y: 0, z: 0, far: 1, turn: 0 }); });
  }
  lights(a: number, b: number, pot = 1) { Object.assign(this.goal, { a, b, pot }); }
  /** where the camera stands when nothing happens, and whether the stage is a tall one */
  get seat(): V { return this.view.at; }
  get tall() { return this.view === VIEW.tall; }
  near(p: V) { return this.eye(p)[2] > this.W * 0.5; }
  /** the camera on exactly this place */
  on(p: V, far: number, turn = 0): Shot { const { aim, low } = this.view; return { x: p[0] - aim[0], y: p[1] - aim[1] + low, z: p[2] - aim[2], far, turn }; }
  /** the camera goes there in exactly `ms`, and stays until it is sent somewhere else */
  film(ms: number, to: Shot, ease = soft) {
    const id = ++this.aimed, from = { ...this.now };
    this.go(ms, (t) => { if (id === this.aimed) for (const k of Object.keys(to) as (keyof Shot)[]) this.now[k] = this.goal[k] = from[k] + (to[k] - from[k]) * ease(t); });
  }
  /** the next picture: the camera is there at once */
  cut(to: Shot) { this.aimed++; Object.assign(this.now, to); Object.assign(this.goal, to); }
  back() { this.aimed++; Object.assign(this.goal, { x: 0, y: 0, z: 0, far: 1, turn: 0 }); }
  /** a scene of its own: names, clock and buttons step aside for `ms` */
  scene(ms: number) { const id = ++this.scenes, on = this.host.classList; on.add('is-scene'); this.at(ms, () => { if (id === this.scenes) on.remove('is-scene'); }); }
  private scenes = 0;
  /** the sprite's outline in one colour, `off` from where it stands */
  ghost(m: Actor, off: V, color: string, life: number) { const img = m.el.querySelector('img'), p = add(this.place(m), off), w = m.w * this.eye(p)[2]; if (img?.naturalWidth) this.fx.ghost(img, p, w, w * (img.naturalHeight / img.naturalWidth), color, life); }

  /* ---------- what happens in a battle ---------- */
  /** Play it, and say how many ms later it has happened: the blow lands, the Pokémon stands there. */
  play(cue: Fx, mine: boolean, who?: Who): number {
    const m = mine ? this.a : this.b;
    if (cue.mon) { m.mon = cue.mon; m.who = who; }
    if (this.calm) return this.quietly(cue, m);
    if (document.hidden) { if (cue.kind === 'faint' || cue.kind === 'leave') m.gone = true; if (cue.kind === 'enter') m.gone = false; return 0; }
    const ramp = LIGHT[cue.type ?? 'Normal'] ?? LIGHT.Normal!, e = this.fx;
    switch (cue.kind) {
      case 'attack': return this.attack(m, cue.look ?? 'strike', ramp);
      case 'hit': return this.hit(m, cue.power ?? 1);
      case 'hurt': // poison, a burn, a stone it stepped on: no blow, so no knock-back
        for (let i = 0; i < 12; i++) e.put('light', add(this.mid(m, rnd(0.1, 0.8)), [rnd(-0.5, 0.5) * m.w, 0, 0.05]), [rnd(-0.2, 0.2), rnd(0.3, 0.9), 0], rnd(350, 650), rnd(0.06, 0.13), ramp);
        this.go(340, (t, ms) => { m.now.x += Math.sin(ms / 17) * 0.018 * (1 - t); m.now.white = 0.25 * hump(t); });
        return 380;
      case 'miss': this.go(420, (t) => { m.now.x += this.to(m)[0] * -0.34 * hump(t); m.now.z += 0.16 * hump(t); m.now.y += 0.07 * hump(t); }); return 260;
      case 'block': this.shield(m, ramp); return 420;
      case 'up': case 'down': return this.stat(m, cue.kind === 'up');
      case 'heal': return this.heal(m);
      case 'status': return this.ail(m, ramp, cue.type);
      case 'faint': return this.faint(m);
      case 'enter': return summon(this, m);
      case 'leave': return recall(this, m);
    }
  }
  /** Reduce motion: who is out and who is in, and a short flash on whoever is hit */
  private quietly(cue: Fx, m: Actor): number {
    if (cue.kind === 'faint' || cue.kind === 'leave') this.go(260, (t) => { m.now.show = 1 - t; if (t === 1) m.gone = true; });
    if (cue.kind === 'enter') { m.gone = false; playSfx('open', m.who?.types[0]); this.go(260, (t) => { m.now.show = t; }); }
    if (cue.kind === 'hit' || cue.kind === 'hurt') this.go(320, (t) => { m.now.show = 1 - 0.55 * hump(t); });
    return 300;
  }
  /** The end: the camera goes to whoever won, and only their light stays on. */
  end(won: boolean | null) {
    if (won === null) { this.lights(0.8, 0.8, 1.3); return; }
    const m = won ? this.a : this.b;
    this.lights(won ? 1.7 : 0.12, won ? 0.12 : 1.7, 1.1);
    this.focus(m, Infinity, 0.42, 0.84, won ? 0.1 : -0.1);
    if (!this.calm) for (const wait of [250, 640]) this.go(330, (t) => { m.now.y += 0.17 * hump(t); m.now.sy += 0.05 * hump(t * 2); }, wait);
  }

  /** Between turns: who is standing and who is not. */
  settle(mineOut: boolean, theirsOut: boolean) { this.a.gone = mineOut; this.b.gone = theirsOut; }
  /** What falls from the sky until it stops, as a type. */
  weather(type: string) { this.sky = type; }
  private rain(dt: number) {
    const e = this.fx, ramp = LIGHT[this.sky]; if (!ramp || this.calm || !dt) return;
    const over = (h: number): V => [rnd(-2.2, 2.2), h, rnd(-1.6, 1.4)];
    if (this.sky === 'Water') for (let i = e.often(130); i > 0; i--) { const p = over(2.6); e.put('streak', p, [-0.9, -7.5, 0], 340, 0.018, ramp); if (Math.random() < 0.3) { const q: V = [p[0] - 0.3, 0.02, p[2]]; this.at(330, () => e.shape(260, (t) => e.line(e.circle(q, 0.02 + 0.09 * t, [0, 1, 0], 0, 1, 12), 0.006, ramp, 0.5 * (1 - t), false))); } }
    if (this.sky === 'Ice') for (let i = e.often(38); i > 0; i--) e.put('light', over(2.2), [rnd(-0.4, 0.1), rnd(-0.8, -0.5), 0], 3200, rnd(0.03, 0.07), ramp);
    if (this.sky === 'Ground') for (let i = e.often(120); i > 0; i--) e.put(i % 6 ? 'streak' : 'dust', [-2.8, rnd(0, 1.9), rnd(-1.4, 1.4)], [rnd(4.4, 6.4), rnd(-0.4, 0.4), 0], 950, rnd(0.02, 0.05), ramp, { to: i % 6 ? 0 : 0.7 });
    if (this.sky === 'Fire') { e.lamp([0.2, 2.4, 0.4], ramp[1], 1.5 + 0.1 * Math.sin(this.then / 700)); for (let i = e.often(5); i > 0; i--) e.put('light', over(rnd(0.1, 1)), [0.05, 0.16, 0], 2600, rnd(0.03, 0.06), ramp); }
  }

  private attack(me: Actor, look: Look, ramp: Ramp): number {
    const you = this.other(me), e = this.fx, mine = me === this.a;
    this.last = { look, ramp };
    this.lights(mine ? 1.5 : 0.35, mine ? 0.35 : 1.5, 0.7); this.at(900, () => this.lights(1.1, 1.1));
    if (ALONE.has(look)) return this.alone(me, look, ramp);
    if (CONTACT.has(look)) return this.charge(me, you, ramp);
    if (look === 'quake') return this.quake(me, you, ramp);
    // from where it stands: it draws itself up, light gathers, and it lets go
    const wind = look === 'explode' ? 420 : 340, lean = this.to(me);
    this.focus(me, wind + 60, 0.26, 0.92, mine ? 0.07 : -0.05);
    this.at(wind, () => this.focus(you, 760, mine ? 0.15 : 0.28, 0.91, mine ? -0.045 : 0.07));
    this.go(wind, (t) => { const q = soft(t); me.now.x -= lean[0] * 0.07 * q; me.now.z -= lean[2] * 0.07 * q; me.now.sy += 0.05 * q; me.now.sx -= 0.02 * q; me.now.white = 0.12 * q; });
    this.go(300, (t) => { const q = (1 - t) ** 2; me.now.x += lean[0] * 0.09 * q; me.now.z += lean[2] * 0.09 * q; me.now.sy -= 0.05 * q; me.now.sx += 0.04 * q; }, wind);
    if (!['curse', 'powder', 'hazard', 'warp', 'fall', 'meteor', 'erupt'].includes(look)) e.gather(() => this.mouth(me), ramp, wind, look === 'beam' || look === 'ball' ? 0.42 : 0.26);
    else e.shape(wind + 160, (t) => { e.glow(this.mid(me), 1.5 * hump(t), ramp[2], 0.4); e.lamp(this.mid(me), ramp[1], 0.8 * hump(t)); });
    let after = 0;
    this.at(wind, () => { this.shake = Math.max(this.shake, 0.008); });
    after = REACH[look] ?? 300;
    this.at(wind, () => this.release(look, me, you, ramp));
    return wind + after;
  }

  /** a blow: back a step, in with a leap, and home again */
  private charge(me: Actor, you: Actor, ramp: Ramp): number {
    const d = this.to(me), way = add(add(you.home, me.home, -1), d, -(you.w * 0.3 + me.w * 0.24)), e = this.fx, mine = me === this.a, plain = ramp === LIGHT.Normal;
    this.focus(me, 180, 0.2, 0.94, mine ? 0.05 : -0.04);
    this.at(180, () => this.focus(you, 620, 0.32, 0.86, mine ? -0.07 : 0.09));
    this.go(880, (t, ms) => {
      const back = ms < 180 ? soft(ms / 180) : 0, go = ms < 180 ? -0.07 * back : ms < 400 ? -0.07 + 1.07 * ((ms - 180) / 220) ** 1.8 : ms < 520 ? 1 : 1 - soft((ms - 520) / 360);
      me.now.x += way[0] * go; me.now.z += way[2] * go;
      if (ms < 180) { me.now.sy -= 0.09 * back; me.now.sx += 0.06 * back; }
      else if (ms < 400) { me.now.y += 0.2 * hump((ms - 180) / 220); me.now.sx += 0.06; me.now.tilt = (mine ? 1 : -1) * 0.12 * hump((ms - 180) / 260); }
      else if (ms > 520) me.now.y += 0.26 * hump((ms - 520) / 360);
      if (ms > 200 && ms < 410) {
        for (let i = e.often(28); i > 0; i--) this.ghost(me, [0, 0, 0], plain ? '#ffffff' : ramp[2], 190);
        for (let i = e.often(60); i > 0; i--) e.put('streak', add(this.mid(me, rnd(0.1, 0.9)), [rnd(-0.25, 0.25), 0, 0]), add([0, rnd(-0.1, 0.1), 0], d, rnd(1.5, 3)), rnd(120, 240), 0.028, ramp);
        if (!plain) e.lamp(this.mid(me), ramp[1], 1);
      }
    });
    this.at(390, () => e.dust(add(you.home, d, -0.3), LIGHT.Steel!, 5, 0.2));
    return 400;
  }

  private hit(m: Actor, power: number): number {
    const e = this.fx, { look, ramp } = this.last, p = this.mid(m), d = this.to(m), lean = m === this.a ? -1 : 1;
    this.hold = 45 + 35 * power; this.shake = 0.026 * power; this.now.far -= 0.025 * power;
    const by = (n: number, f: (i: number) => void, gap: number) => { for (let i = 0; i < n; i++) this.at(i * gap, () => f(i)); };
    if (look === 'slash' || look === 'blades') by(3, (i) => e.shape(210, (t) => e.crescent(add(p, [(i - 1) * 0.1, (i - 1) * -0.07, 0.1]), 0.95 * m.h + 0.35, 0.035, (i === 1 ? 2.5 : -0.75) + i * 0.1, ramp, out(Math.min(1, t * 2.2)), 1 - t)), 50);
    if (look === 'punch') e.shape(200, (t) => { for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + 0.2, r = 0.16 + 0.75 * out(t) * power; e.line([add(p, [Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 0.1]), add(p, [Math.cos(a) * r, Math.sin(a) * r, 0.1])], 0.05 * (1 - t), ramp, 1 - t); } });
    if (look === 'bite') this.bite(p, m.h * 0.42 + 0.12, ramp);
    e.burst(p, ramp, 0.72 * power + (look === 'punch' ? 0.2 : 0));
    this.go(460, (t, ms) => {
      const back = Math.sin(Math.min(1, ms / 330) ** 0.6 * Math.PI) * 0.2 * power;
      m.now.x -= d[0] * back; m.now.z -= d[2] * back; m.now.tilt = lean * 0.1 * power * hump(ms / 300); m.now.sx += 0.05 * hump(ms / 200); m.now.sy -= 0.06 * hump(ms / 200);
      m.now.white = ms < 80 ? 1 : 0; if (ms > 170) m.now.show = ((ms / 58) | 0) % 2 ? 1 : 0.22;
      if (t === 1) m.now.show = 1;
    });
    return 460;
  }
  private bite(p: V, r: number, ramp: Ramp) {
    const e = this.fx;
    e.shape(240, (t) => { const open = r * 0.8 * (1 - out(Math.min(1, t * 2))) + 0.012, on = t > 0.6 ? (1 - t) / 0.4 : 1;
      for (const s of [-1, 1]) e.solid(() => { for (let i = -2; i <= 2; i++) { const x = i * r * 0.34, w = r * (i % 2 ? 0.12 : 0.17), tip = s * open, root = tip + s * r * (i % 2 ? 0.42 : 0.66), belly = tip + (root - tip) * 0.55, at = (dx: number, y: number) => add(p, [x + dx, y, 0.12]);
        e.fill([at(-w, root), at(-w * 0.74, belly), at(0, tip), at(0, root)], '#ffffff', on); e.fill([at(0, root), at(0, tip), at(w * 0.74, belly), at(w, root)], ramp[0], on); } }); });
  }

  private quake(me: Actor, you: Actor, ramp: Ramp): number {
    const e = this.fx;
    this.focus(null, 1100, 0, 0.95, 0.03);
    this.go(360, (t) => { me.now.y += 0.42 * hump(t); me.now.sy += 0.05 * hump(t * 2); });
    this.at(360, () => {
      const jolt = () => { this.shake = 0.045; }; for (const w of [0, 120, 240, 360]) this.at(w, jolt);
      this.go(200, (t) => { me.now.sy -= 0.1 * hump(t); me.now.sx += 0.08 * hump(t); });
      e.dust(me.home, ramp, 14, 0.6); e.ground(me.home, ramp, 0.2, 2.6, 620, 0.05);
      for (let i = 0; i < 18; i++) { const a = rnd(0, 6.3), r = rnd(0.2, 0.6); e.put('chip', add(you.home, [Math.cos(a) * r, 0, Math.sin(a) * r]), [Math.cos(a) * 0.5, rnd(1.4, 2.9), Math.sin(a) * 0.4], rnd(700, 1100), rnd(0.05, 0.14), ramp, { fall: 6.5, rest: true }); }
      e.dust(you.home, ramp, 14, 0.6);
    });
    return 460;
  }

  /** what leaves the attacker, or comes down on the target; REACH says when it gets there */
  private release(look: Look, me: Actor, you: Actor, ramp: Ramp) {
    const e = this.fx, from = this.mouth(me), to = this.mid(you), d = add(to, from, -1), u = unit(d), across = unit(cross(u, [0, 1, 0])), wet = ramp === LIGHT.Water, solid = [LIGHT.Rock, LIGHT.Ground, LIGHT.Ice, LIGHT.Steel].includes(ramp);
    const near = (r: number): V => add(add(to, [0, rnd(-r, r), 0]), across, rnd(-r, r)), floor = (r: number): V => { const a = rnd(0, 6.3), q = r * Math.sqrt(Math.random()); return add(you.home, [Math.cos(a) * q, 0, Math.sin(a) * q]); };
    const each = (n: number, gap: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) this.at(i * gap, () => f(i)); };
    /** one thing thrown from here to there */
    const fly = (ms: number, goal: V, arc: number, draw: (p: V, t: number) => void, start = from) => e.shape(ms, (t) => { const p = add(mix(start, goal, t), [0, arc * hump(t), 0]); draw(p, t); });
    switch (look) {
      case 'beam': e.shape(620, (t, ms) => {
        const tip = mix(from, to, Math.min(1, ms / 110)), w = t > 0.72 ? (1 - t) / 0.28 : 1;
        e.line([from, tip], (0.1 + 0.016 * Math.sin(ms / 11)) * w, ramp); e.glow(from, 0.55 * w, ramp[1]); e.glow(tip, rnd(0.8, 1.05) * w, ramp[1]); e.glow(tip, 0.5 * w, '#ffffff');
        for (const q of [0.3, 0.7]) e.lamp(mix(from, tip, q), ramp[1], 1.3 * w); e.lamp(tip, ramp[1], 1.6 * w);
        for (let i = e.often(70); i > 0; i--) { const p = mix(from, tip, Math.random()); e.put('streak', add(p, [rnd(-0.1, 0.1), rnd(-0.1, 0.1), 0]), add([rnd(-0.3, 0.3), rnd(-0.3, 0.3), 0], u, 2), 260, 0.035, ramp); }
      }); return;
      case 'stream': e.shape(600, (t) => {
        const core = (1 - t) ** 0.6; e.line([from, mix(from, to, 0.55 * Math.min(1, t * 4))], 0.05 * core, ramp, 0.55 * core);
        for (let i = e.often(wet ? 230 : 260); i > 0; i--) { const v = add([rnd(-1, 1) * 0.4, rnd(-1, 1) * 0.4 + (wet ? 0.35 : 0), rnd(-1, 1) * 0.3], d, 1 / 0.27); e.put(wet ? 'streak' : 'light', from, v, rnd(270, 350), wet ? 0.06 : 0.09, ramp, { to: wet ? 0.1 : rnd(0.4, 0.62), fall: wet ? 1.6 : -0.6 }); }
        if (!wet) for (let i = e.often(22); i > 0; i--) e.put('dust', mix(from, to, rnd(0.5, 1)), [rnd(-0.2, 0.2), rnd(0.3, 0.8), 0], rnd(400, 700), 0.25, LIGHT.Dark!, { to: 0.6 });
        e.glow(from, 0.34, ramp[1], 1 - t); e.lamp(mix(from, to, 0.35), ramp[1], 1.2 * hump(t)); e.lamp(to, ramp[2], 1.5 * hump(t));
      }); return;
      case 'ball': fly(330, to, 0.16, (p) => {
        e.glow(p, rnd(0.72, 0.86), ramp[2]); e.glow(p, 0.46, ramp[1]); e.glow(p, 0.22, '#ffffff'); e.lamp(p, ramp[1], 1.7);
        for (let i = e.often(110); i > 0; i--) e.put('light', add(p, [rnd(-0.08, 0.08), rnd(-0.08, 0.08), 0]), add([rnd(-0.2, 0.2), rnd(-0.2, 0.3), 0], u, 0.4), rnd(220, 420), rnd(0.12, 0.24), ramp);
      }); return;
      case 'bolt': each(4, 75, (i) => {
        const top = i % 2 ? from : add(to, [rnd(-0.5, 0.5), 2.3, rnd(-0.3, 0.1)]), end = near(0.16), zig = (a: V, b: V, n: number, w: number) => Array.from({ length: n + 1 }, (_, j) => (j === 0 ? a : j === n ? b : add(mix(a, b, j / n), [rnd(-w, w), rnd(-w, w) * 0.6, 0])));
        const main = zig(top, end, 11, 0.15), fork = zig(main[4 + (i % 3)]!, add(end, [rnd(-0.7, 0.7), rnd(-0.1, 0.5), 0]), 5, 0.09);
        e.shape(130, (t) => { e.line(main, 0.032 * (1 - t) + 0.008, ramp, 1 - t * t); e.line(fork, 0.014, ramp, 0.8 * (1 - t)); e.glow(end, 0.9 * (1 - t), ramp[1]); e.lamp(end, ramp[1], 2.4 * (1 - t)); e.whole(ramp[1], 0.07 * (1 - t), this.W, this.H); });
        for (let k = 0; k < 7; k++) { const a = rnd(0, 6.3); e.put('streak', end, [Math.cos(a) * 2, Math.sin(a) * 2, 0], 200, 0.035, ramp, { drag: 3 }); }
      }); return;
      case 'rings': case 'sound': each(look === 'sound' ? 5 : 4, 65, () => fly(330, to, 0, (p, t) => { e.line(e.circle(p, (look === 'sound' ? 0.1 : 0.07) + (look === 'sound' ? 0.5 : 0.26) * t, u), 0.028, ramp, 0.95 * (1 - t * 0.55)); e.lamp(p, ramp[1], 0.5); })); return;
      case 'warp': each(5, 70, (i) => e.shape(340, (t) => { const r = (0.95 - i * 0.05) * (1 - soft(t)) + 0.08; e.line(e.circle(to, r, [0, 0.12 * i - 0.2, 1]), 0.03, ramp, hump(t)); e.lamp(to, ramp[1], 1.1 * hump(t)); }));
        this.go(520, (t, ms) => { you.now.sx += 0.07 * Math.sin(ms / 34) * hump(t); you.now.sy -= 0.05 * Math.sin(ms / 34) * hump(t); }); return;
      case 'storm': e.shape(760, (t) => {
        for (let i = e.often(170); i > 0; i--) { const p = add(add(near(0.75), u, -1.5), [0, 0.1, 0]); e.put('streak', p, add([0, rnd(-0.5, 0.5), 0], u, rnd(3.4, 5)), rnd(320, 480), rnd(0.025, 0.06), ramp); }
        for (let i = e.often(solid ? 46 : 12); i > 0; i--) e.put(solid ? 'chip' : 'dust', add(near(0.7), u, -1.3), add([0, rnd(-0.4, 0.4), 0], u, rnd(2.6, 4)), 460, solid ? rnd(0.04, 0.1) : 0.4, ramp, { to: solid ? 0.03 : 0.8 });
        e.lamp(to, ramp[1], 1.1 * hump(t)); e.whole(ramp[2], 0.05 * hump(t), this.W, this.H);
      }); return;
      case 'wave': each(3, 85, (n) => { const start: V = [from[0], 0.02, me.home[2]], end: V = [you.home[0] + d[0] * 0.18, 0.02, you.home[2] + d[2] * 0.18], tall = 0.82 - 0.2 * n; e.shape(640, (t, ms) => { // a swell the width of the stage, rolling from one to the other
        const p = mix(start, end, t), high = tall * hump(0.16 + t * 0.7), fade = Math.min(1, t * 6, (1 - t) * 4), N = 40, q = (i: number) => (i / N) * 2 - 1;
        /** a line along the swell, `h` of the way up it */
        const along = (h: number, w = 0): V[] => Array.from({ length: N + 1 }, (_, i): V => add(p, [q(i) * (1.8 - 0.1 * h), high * h * Math.cos(q(i) * 1.5) ** 0.55 * (1 + 0.07 * Math.sin(i * 0.42 + ms / 130 + n * 2) + 0.04 * Math.sin(i * 0.9 - ms / 80)) + w * Math.sin(i * 0.7 + ms / 90 + h * 9), 0.34 * (1 - h)]));
        const crest = along(1), [, y0] = this.eye(add(p, [0, high, 0])), [, y1] = this.eye(add(p, [0, 0, 0.34])), body = this.front.createLinearGradient(0, y0, 0, y1);
        body.addColorStop(0, `${ramp[1]}f0`); body.addColorStop(0.25, `${ramp[2]}d8`); body.addColorStop(0.7, `${ramp[3]}b0`); body.addColorStop(1, `${ramp[3]}00`);
        e.solid(() => e.fill([...crest, ...along(0).reverse()], body, 0.86 * fade));
        for (const h of [0.8, 0.56, 0.34]) e.line(along(h, 0.018).slice(4 + Math.round(h * 5), N - 3 - Math.round(h * 5)), 0.007 + 0.006 * h, ramp, 0.55 * h * fade, false);
        e.line(crest.slice(2, N - 1), 0.02, ramp, 0.9 * fade);
        for (let i = 3; i < N - 2; i++) e.glow(add(crest[i]!, [0, rnd(-0.03, 0.01), 0]), rnd(0.07, 0.17) * (0.4 + high), i % 3 ? '#ffffff' : ramp[1], 0.6 * fade);
        e.lamp(add(p, [0, 0.4, 0.2]), ramp[1], 0.7 * fade);
        for (let i = e.often(80); i > 0; i--) e.put('light', crest[Math.floor(rnd(4, N - 3))]!, [rnd(-0.4, 0.4) + d[0] * 0.5, rnd(0.4, 1.4), d[2] * 0.5], rnd(260, 520), rnd(0.03, 0.08), ramp, { fall: 3.6 });
      }); }); return;
      case 'leaf': each(30, 11, (i) => { const a = i * 0.8, side = add([0, Math.sin(a) * 0.3, 0], across, Math.cos(a) * 0.3); e.put('leaf', add(from, side), add(add([0, rnd(-0.2, 0.5), 0], side, -1), d, 1 / rnd(0.36, 0.5)), rnd(620, 900), rnd(0.08, 0.17), ramp, { fall: 0.7, drag: 0.25 }); }); e.shape(500, (t) => e.lamp(mix(from, to, t), ramp[1], 0.8)); return;
      case 'volley': each(7, 55, () => { const goal = near(0.2), start = add(from, [rnd(-0.12, 0.12), rnd(-0.12, 0.18), 0]); if (solid) { e.put('chip', start, add([0, 0.6, 0], add(goal, start, -1), 1 / 0.24), 250, rnd(0.09, 0.16), ramp, { fall: 5 }); e.shape(240, () => {}); } else fly(240, goal, 0.1, (p, t) => { e.line([mix(start, goal, Math.max(0, t - 0.22)), p], 0.03, ramp, 0.8); e.glow(p, 0.26, ramp[1]); e.lamp(p, ramp[1], 0.35); }, start); }); return;
      case 'blades': each(3, 60, (i) => { const goal = near(0.12); fly(240, goal, 0, (p, t) => { e.crescent(p, 0.42 + 0.4 * t, 0.045, -1.2 + i * 0.7, ramp, 1, 0.95); e.lamp(p, ramp[1], 0.4); }); }); return;
      case 'drain': e.burst(to, ramp, 0.5); each(26, 16, () => { const start = near(0.22), bend = rnd(-0.35, 0.5); e.shape(430, (t) => { const goal = this.mid(me); e.glow(add(mix(start, goal, soft(t)), [0, bend * hump(t), 0]), 0.17 * (1 - t * 0.4), ramp[1]); }); }); e.shape(700, (t) => { e.glow(this.mid(me), 1.2 * hump(t), ramp[1], 0.5); e.lamp(this.mid(me), ramp[1], hump(t)); }); return;
      case 'erupt': e.ground(you.home, ramp, 0.5, 0.12, 200, 0.05); this.at(190, () => {
        this.shake = 0.03;
        e.shape(420, (t) => { const top = add(you.home, [0, 1.5 * out(t), 0]); e.line([you.home, top], 0.2 * (1 - t), ramp, (1 - t) * 0.8, false); e.lamp(add(you.home, [0, 0.4, 0]), ramp[1], 2 * (1 - t)); });
        for (let i = 0; i < 44; i++) { const p = floor(0.4), hard = solid && i % 3 !== 0; e.put(hard ? 'chip' : 'light', p, [(p[0] - you.home[0]) * 2.4, rnd(1.6, 4), (p[2] - you.home[2]) * 1.6], rnd(520, 950), hard ? rnd(0.06, 0.2) : rnd(0.1, 0.3), ramp, { fall: 6.5, rest: hard }); }
        e.dust(you.home, solid ? ramp : LIGHT.Dark!, 12, 0.55);
      }); return;
      case 'fall': each(12, 36, () => { const p = floor(0.42), size = rnd(0.2, 0.46); e.put('chip', add(p, [0, 1.75, 0]), [0, -5, 0], 285, size, ramp, { to: size, fall: 8 }); this.at(275, () => { this.shake = Math.max(this.shake, 0.018); e.dust(p, ramp, 4, 0.25); for (let k = 0; k < 4; k++) e.put('chip', p, [rnd(-1.2, 1.2), rnd(0.8, 2), rnd(-0.6, 0.6)], rnd(500, 800), size * 0.36, ramp, { fall: 6.5, rest: true }); }); }); return;
      case 'meteor': each(6, 105, () => { const goal = floor(0.45), start = add(goal, [rnd(-1.5, -0.8), 2.7, -0.4]); fly(300, goal, 0, (p) => { e.glow(p, 0.7, ramp[1]); e.glow(p, 0.3, '#ffffff'); e.lamp(p, ramp[1], 1); for (let i = e.often(90); i > 0; i--) e.put('light', p, add([rnd(-0.2, 0.2), 0.4, 0], add(start, goal, -1), 0.3), rnd(200, 420), rnd(0.12, 0.3), ramp); }, start); this.at(300, () => { this.shake = 0.04; e.burst(add(goal, [0, 0.1, 0]), ramp, 0.5); e.dust(goal, ramp, 5, 0.4); }); }); return;
      case 'explode': this.shake = 0.08; e.burst(this.mid(me), ramp, 2.2); e.dust(me.home, LIGHT.Dark!, 26, 1.1); e.ground(me.home, ramp, 0.2, 3.6, 620, 0.08); e.shape(420, (t) => { e.whole('#ffffff', 0.4 * (1 - t) ** 2, this.W, this.H); e.lamp(this.mid(me), '#ffffff', 5 * (1 - t)); }); return;
      case 'powder': each(46, 9, () => e.put(ramp === LIGHT.Grass ? 'light' : 'dust', add(near(0.36), [0, 0.38, 0]), [rnd(-0.15, 0.15), rnd(-0.7, -0.35), 0], rnd(700, 1100), rnd(0.05, 0.11), ramp, { drag: 0.6 })); return;
      case 'hazard': each(9, 40, () => { const p = floor(0.7); e.put('chip', from, add([0, 2.4, 0], add(p, from, -1), 1 / 0.48), 1500, rnd(0.07, 0.13), ramp, { fall: 9.6, rest: true }); }); return;
      default: // a spell on the other one: the light around it closes in
        each(3, 110, (i) => e.shape(420, (t) => { const r = 0.9 * (1 - soft(t)) + 0.16; e.line(e.circle(add(you.home, [0, 0.1 + i * you.h * 0.4, 0]), r, [0, 1, 0]), 0.028, ramp, hump(t)); e.lamp(to, ramp[1], 0.6 * hump(t)); }));
        this.go(460, (t, ms) => { you.now.x += Math.sin(ms / 20) * 0.014 * hump(t); you.now.white = 0.14 * hump(t); }, 220);
    }
  }

  /* ---------- on one of them alone ---------- */
  private alone(m: Actor, look: Look, ramp: Ramp): number {
    this.focus(m, 760, 0.34, 0.88, m === this.a ? 0.06 : -0.06);
    if (look === 'shield') { this.shield(m, ramp); return 480; }
    if (look === 'heal') return this.heal(m);
    const e = this.fx;
    if (look === 'gather') { e.gather(() => this.mid(m), ramp, 620, 0.9); return 620; }
    for (let i = 0; i < 3; i++) this.at(i * 130, () => e.shape(480, (t) => { e.line(e.circle(add(this.place(m), [0, 0.04 + m.h * 1.05 * soft(t), 0]), m.w * 0.62 * (1 - t * 0.25), [0, 1, 0]), 0.026, ramp, hump(t)); e.lamp(this.mid(m), ramp[1], 0.6 * hump(t)); }));
    this.go(620, (t) => { m.now.white = 0.2 * hump(t); m.now.sy += 0.04 * hump(t); m.now.y += 0.03 * hump(t); });
    return 560;
  }
  private shield(m: Actor, ramp: Ramp) {
    const e = this.fx, d = this.to(m), r = Math.max(m.w, m.h) * 0.62 + 0.06;
    e.shape(640, (t) => {
      const p = add(this.mid(m), d, 0.3), on = Math.min(1, t * 6) * (t > 0.6 ? (1 - t) / 0.4 : 1), six = e.circle(p, r, d, 0, 1, 6);
      e.fill(six, ramp[2], 0.16 * on); e.line(six, 0.022, ramp, on); e.line(e.circle(p, r * 0.62, d, 0, 1, 6), 0.012, ramp, 0.6 * on, false); e.line(e.circle(p, r * (0.2 + t), d, 0, 1, 6), 0.014, ramp, on * (1 - t), false); e.lamp(p, ramp[1], on);
    });
  }
  private heal(m: Actor): number {
    const e = this.fx;
    for (let i = 0; i < 24; i++) this.at(i * 18, () => e.put('light', add(this.place(m), [rnd(-0.6, 0.6) * m.w, rnd(0.02, m.h * 0.7), 0.08]), [0, rnd(0.5, 1.1), 0], rnd(420, 720), rnd(0.06, 0.15), HEAL));
    e.shape(640, (t) => { e.glow(this.mid(m), (m.h + 0.7) * hump(t), HEAL[2], 0.45); e.lamp(this.mid(m), HEAL[1], hump(t)); });
    this.go(560, (t) => { m.now.white = 0.16 * hump(t); });
    return 520;
  }
  private stat(m: Actor, up: boolean): number {
    const e = this.fx, ramp = up ? LIGHT.Fire! : LIGHT.Water!;
    for (let i = 0; i < 22; i++) this.at(i * 15, () => e.put('streak', add(this.place(m), [rnd(-0.55, 0.55) * m.w, up ? rnd(0, m.h * 0.5) : rnd(m.h * 0.5, m.h * 1.1), 0.08]), [0, up ? rnd(1.4, 2.3) : rnd(-2.3, -1.4), 0], rnd(260, 420), rnd(0.03, 0.055), ramp));
    e.shape(480, (t) => e.lamp(this.mid(m), ramp[1], 0.7 * hump(t)));
    this.go(480, (t) => { m.now.white = 0.2 * hump(t); m.now.sy += (up ? 0.05 : -0.06) * hump(t); m.now.sx += (up ? -0.02 : 0.03) * hump(t); });
    return 420;
  }
  private ail(m: Actor, ramp: Ramp, type?: string): number {
    const e = this.fx;
    if (type === 'Electric') for (const w of [0, 90, 190]) this.at(w, () => { const p = add(this.mid(m), [rnd(-0.3, 0.3) * m.w, rnd(-0.3, 0.3) * m.h, 0.08]), q = Array.from({ length: 6 }, (_, i) => add(p, [(i / 5 - 0.5) * m.w * 0.9, rnd(-0.12, 0.12), 0])); e.shape(110, (t) => { e.line(q, 0.02, ramp, 1 - t); e.lamp(p, ramp[1], 1.2 * (1 - t)); }); });
    else for (let i = 0; i < 18; i++) this.at(i * 20, () => e.put(type === 'Ice' ? 'chip' : 'light', add(this.place(m), [rnd(-0.5, 0.5) * m.w, rnd(0.05, m.h * 0.8), 0.08]), [rnd(-0.1, 0.1), type === 'Ice' ? 0 : rnd(0.3, 0.9), 0], rnd(420, 760), rnd(0.06, 0.15), ramp));
    e.shape(520, (t) => e.lamp(this.mid(m), ramp[1], 0.7 * hump(t)));
    this.go(420, (t, ms) => { m.now.x += Math.sin(ms / 18) * 0.02 * (1 - t); m.now.white = 0.22 * hump(t); });
    return 480;
  }

  /** out of strength: its light goes, and it is a card again */
  private faint(m: Actor): number {
    this.focus(m, 900, 0.3, 0.92);
    this.lights(m === this.a ? 0.15 : 1.1, m === this.b ? 0.15 : 1.1); this.at(1500, () => this.lights(1.1, 1.1));
    return collapse(this, m);
  }
}

/** ms from letting go to arriving */
const REACH: Partial<Record<Look, number>> = { beam: 120, stream: 250, ball: 330, bolt: 90, rings: 330, sound: 320, warp: 360, storm: 300, wave: 430, leaf: 400, volley: 240, blades: 240, drain: 60, erupt: 230, fall: 290, meteor: 320, explode: 60, powder: 520, hazard: 480, curse: 480 };
