import LOOKS from './moveLooks.json'; // how a move looks -> its ids, for those that don't look like the usual one of their type (packages/battle-engine/scripts/move-looks.ts)
import MOVES from './moves.json'; // type -> physical, special and status (z) move ids, from the simulator's own dex

/**
 * Battle playback, paced like the games. The page feeds the simulator's lines through `interpret()` one at a
 * time: each changes the field and says what to show on the stage, what to write, and how long to wait.
 */

export type SideId = 'p1' | 'p2';

export interface PlayMon {
  ident: string;
  species: string;
  level: number;
  gender: string;
  hpPct: number;
  fainted: boolean;
  status: string;
  /** real HP: the protocol only gives it for your own side (the foe's is a percentage) */
  hp: number;
  maxHp: number;
}
export interface PreviewMon { species: string; level: number; gender: string }

export interface Field {
  turn: number;
  names: { p1: string; p2: string };
  active: { p1?: PlayMon; p2?: PlayMon };
  revealed: { p1: string[]; p2: string[] };
  /** idents that have fainted, for the dots on their plate */
  fainted: { p1: string[]; p2: string[] };
  preview: { p1: PreviewMon[]; p2: PreviewMon[] };
  ended: boolean;
  winner: string | null;
  tie: boolean;
  /** what falls from the sky, as a type: Water for rain, Ground for sand; '' when nothing does */
  weather: string;
}

export function emptyField(): Field {
  return {
    turn: 0,
    names: { p1: 'Player 1', p2: 'Player 2' },
    active: {},
    revealed: { p1: [], p2: [] },
    fainted: { p1: [], p2: [] },
    preview: { p1: [], p2: [] },
    ended: false,
    winner: null,
    tie: false,
    weather: '',
  };
}

export function cloneField(f: Field): Field {
  return {
    turn: f.turn,
    names: { ...f.names },
    active: { p1: f.active.p1 ? { ...f.active.p1 } : undefined, p2: f.active.p2 ? { ...f.active.p2 } : undefined },
    revealed: { p1: [...f.revealed.p1], p2: [...f.revealed.p2] },
    fainted: { p1: [...f.fainted.p1], p2: [...f.fainted.p2] },
    preview: { p1: [...f.preview.p1], p2: [...f.preview.p2] },
    ended: f.ended,
    winner: f.winner,
    tie: f.tie,
    weather: f.weather,
  };
}

export type Sfx = 'move' | 'hit' | 'heal' | 'faint' | 'super' | 'resist' | 'crit' | 'status' | 'boost' | 'throw' | 'land' | 'open' | 'cursor' | 'select' | 'win';

/** How a move looks; components/battle/stage.ts plays each of them. */
export type Look = keyof typeof LOOKS | 'warp' | 'curse' | 'gather';
/** What plays on the stage: someone's move, what happens to them, or that they come or go. */
export interface Fx {
  side: SideId;
  kind: 'attack' | 'hit' | 'hurt' | 'miss' | 'block' | 'up' | 'down' | 'status' | 'heal' | 'faint' | 'enter' | 'leave';
  type?: string;
  look?: Look;
  /** how hard a blow lands; 1 is as usual */
  power?: number;
  /** who comes or goes, as "species level": what the server's `battle:cast` lists their cards by */
  mon?: string;
}
type MoveCat = 'p' | 's' | 'z';

const moveOf = new Map(Object.entries(MOVES as Record<string, Partial<Record<MoveCat, string>>>).flatMap(([type, byCat]) =>
  Object.entries(byCat).flatMap(([cat, ids]) => (ids ?? '').split(' ').map((id) => [id, { type, cat: cat as MoveCat }] as const))));
const lookOf = new Map(Object.entries(LOOKS).flatMap(([look, ids]) => ids.split(' ').map((id) => [id, look as Look] as const)));
/** what a special move of a type usually looks like */
const USUAL: Partial<Record<string, Look>> = { Water: 'stream', Grass: 'leaf', Ice: 'storm', Bug: 'storm', Psychic: 'warp', Ghost: 'warp', Dark: 'rings', Dragon: 'beam', Normal: 'beam', Poison: 'volley' };
/** A move's type and look by its name, as the protocol prints it. */
export function moveInfo(name: string): { type: string; look: Look } {
  const id = name.toLowerCase().replace(/[^a-z0-9]/g, ''), { type, cat } = moveOf.get(id) ?? { type: 'Normal', cat: 'p' };
  return { type, look: lookOf.get(id) ?? (cat === 'p' ? 'strike' : cat === 'z' ? 'curse' : USUAL[type] ?? 'ball') };
}

export interface PlayEvent {
  text?: string;
  fx?: Fx;
  cry?: string;
  /** Sound effect to play for this event (synth, mute-aware). */
  sfx?: Sfx;
  turn?: number;
  delay: number;
}

const sideOf = (ident: string): SideId => (ident.slice(0, 2) as SideId);

function parseDetails(details: string): { species: string; level: number; gender: string } {
  const parts = (details ?? '').split(',').map((s) => s.trim());
  let level = 100;
  let gender = '';
  for (const p of parts.slice(1)) {
    if (/^L\d+$/.test(p)) level = parseInt(p.slice(1), 10);
    else if (p === 'M' || p === 'F') gender = p;
  }
  return { species: parts[0] ?? '', level, gender };
}

function parseCondition(cond: string): { hpPct: number; fainted: boolean; status: string; hp: number; maxHp: number } {
  if (!cond) return { hpPct: 100, fainted: false, status: '', hp: 100, maxHp: 100 };
  if (cond.includes('fnt')) return { hpPct: 0, fainted: true, status: '', hp: 0, maxHp: 0 };
  const parts = cond.split(' ');
  const [curS, maxS] = (parts[0] ?? '').split('/');
  const cur = Number(curS ?? 0);
  const max = Number(maxS ?? 0);
  const pct = max ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
  return { hpPct: pct, fainted: false, status: parts[1] ?? '', hp: cur, maxHp: max };
}

const STATUS_VERB: Record<string, string> = {
  par: 'was paralyzed', brn: 'was burned', psn: 'was poisoned', tox: 'was badly poisoned',
  slp: 'fell asleep', frz: 'was frozen solid',
};
const STATUS_TYPE: Record<string, string> = { par: 'Electric', brn: 'Fire', psn: 'Poison', tox: 'Poison', slp: 'Psychic', frz: 'Ice', confusion: 'Fairy' };
const CANT: Record<string, string> = {
  par: 'is paralyzed! It can’t move!', slp: 'is fast asleep.', frz: 'is frozen solid!', flinch: 'flinched and couldn’t move!',
  recharge: 'must recharge!',
};
/** damage that isn't a blow: what it comes from, the type it looks like, and what the games say about it */
const HURT: [RegExp, string, string?][] = [
  [/psn|tox/, 'Poison', 'is hurt by poison!'], [/brn/, 'Fire', 'is hurt by its burn!'], [/recoil/i, 'Normal', 'is damaged by the recoil!'],
  [/leech seed/i, 'Grass', '’s health is sapped by Leech Seed!'], [/sandstorm/i, 'Ground', 'is buffeted by the sandstorm!'], [/hail/i, 'Ice', 'is buffeted by the hail!'],
  [/stealth rock/i, 'Rock', 'is hurt by pointed stones!'], [/spikes/i, 'Ground', 'is hurt by the spikes!'], [/confusion/i, 'Normal', 'hurt itself in its confusion!'], [/./, 'Normal'],
];
const WEATHER: Record<string, [string, string]> = {
  raindance: ['Water', 'It started to rain!'], primordialsea: ['Water', 'A heavy rain began to fall!'], sunnyday: ['Fire', 'The sunlight turned harsh!'], desolateland: ['Fire', 'The sunlight turned extremely harsh!'],
  sandstorm: ['Ground', 'A sandstorm kicked up!'], hail: ['Ice', 'It started to hail!'], snow: ['Ice', 'It started to snow!'], snowscape: ['Ice', 'It started to snow!'], deltastream: ['Flying', 'Mysterious winds are protecting Flying types!'],
};
const PROTECT = /protect|detect|spiky ?shield|king'?s ?shield|baneful ?bunker|silk ?trap|burning ?bulwark|obstruct|max ?guard|mat ?block|wide ?guard|quick ?guard|crafty ?shield/i;
const STAT_NAME: Record<string, string> = {
  atk: 'Attack', def: 'Defense', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed',
  accuracy: 'accuracy', evasion: 'evasiveness',
};

/**
 * The simulator says that a hit was critical or super effective before its damage; the games show the blow
 * first. Moves the damage to the front of `lines` when that is what comes next, and says how hard it lands.
 */
export function blowFirst(lines: string[]): number {
  const hit = lines.findIndex((l) => !/^\|-(crit|supereffective|resisted)\|/.test(l));
  if (hit < 1 || !lines[hit]!.startsWith('|-damage|')) return 1;
  const power = lines.slice(0, hit).reduce((p, l) => p * (l.startsWith('|-resisted') ? 0.7 : 1.3), 1);
  lines.unshift(...lines.splice(hit, 1));
  return power;
}

/** the protocol names a trainer by wallet address */
const foeName = (n: string) => (n === 'BOT' ? 'The bot' : n.length > 20 ? `${n.slice(0, 4)}…${n.slice(-4)}` : n);

/** Apply one protocol line to `f` (mutating) and return how to animate it. */
export function interpret(line: string, f: Field, myId: SideId): PlayEvent {
  if (!line || line[0] !== '|') return { delay: 0 };
  const t = line.split('|');
  const cmd = t[1];
  // "The opposing" is how the games tell the two sides apart
  const sp = (side: SideId): string => f.active[side]?.species ?? 'Pokémon';
  const subj = (side: SideId): string => (side === myId ? sp(side) : `The opposing ${sp(side)}`);
  const reveal = (side: SideId, species: string) => {
    if (species && !f.revealed[side].includes(species)) f.revealed[side].push(species);
  };

  switch (cmd) {
    case 'player':
      if ((t[2] === 'p1' || t[2] === 'p2') && t[3]) f.names[t[2]] = t[3];
      return { delay: 0 };

    case 'poke': {
      const s = t[2];
      if (s === 'p1' || s === 'p2') {
        const d = parseDetails(t[3] ?? '');
        if (d.species) f.preview[s].push({ species: d.species, level: d.level, gender: d.gender });
      }
      return { delay: 35 };
    }

    case 'switch':
    case 'drag':
    case 'replace': {
      const s = sideOf(t[2] ?? '');
      const d = parseDetails(t[3] ?? '');
      const c = parseCondition(t[4] ?? '');
      f.active[s] = { ident: t[2] ?? '', species: d.species, level: d.level, gender: d.gender, ...c };
      reveal(s, d.species);
      const fx: Fx = { side: s, kind: 'enter', mon: `${d.species} ${d.level}` };
      if (cmd === 'replace') return { delay: 120 };
      const text = s === myId ? `Go! ${sp(s)}!` : `${foeName(f.names[s])} sent out ${sp(s)}!`;
      return { text, fx, cry: d.species, delay: 250 };
    }

    case 'move': {
      const s = sideOf(t[2] ?? '');
      const info = moveInfo(t[3] ?? '');
      if (line.includes('[still]')) info.look = 'gather'; // it only gathers strength this turn (Solar Beam, Fly)
      return { text: `${subj(s)} used ${t[3] ?? 'a move'}!`, fx: { side: s, kind: 'attack', ...info }, sfx: 'move', delay: 0 };
    }

    case 'cant': {
      const s = sideOf(t[2] ?? '');
      return { text: `${subj(s)} ${CANT[t[3] ?? ''] ?? 'can’t move!'}`, fx: STATUS_TYPE[t[3] ?? ''] ? { side: s, kind: 'status', type: STATUS_TYPE[t[3] ?? ''] } : undefined, delay: 500 };
    }

    case '-damage':
    case '-heal':
    case '-sethp': {
      const s = sideOf(t[2] ?? '');
      const c = parseCondition(t[3] ?? '');
      const m = f.active[s];
      const dropped = m ? c.hpPct < m.hpPct : false, rose = m ? c.hpPct > m.hpPct : false;
      if (m) { m.hpPct = c.hpPct; m.fainted = c.fainted; m.hp = c.hp; if (c.maxHp) m.maxHp = c.maxHp; if (c.status) m.status = c.status; }
      if (cmd === '-sethp') return { delay: 180 };
      if (cmd === '-heal') return { fx: rose ? { side: s, kind: 'heal' } : undefined, sfx: rose ? 'heal' : undefined, delay: 300 };
      // damage that isn't a blow says where it is from
      const from = t.find((p) => p.startsWith('[from]'))?.slice(6).trim(), [, type, says] = (from !== undefined && HURT.find(([is]) => is.test(from))) || [];
      return { text: says && `${subj(s)}${says[0] === '’' ? '' : ' '}${says}`, fx: dropped ? (from ? { side: s, kind: 'hurt', type } : { side: s, kind: 'hit' }) : undefined, sfx: dropped ? 'hit' : undefined, delay: 420 };
    }

    case 'faint': {
      const s = sideOf(t[2] ?? '');
      const m = f.active[s];
      const species = m?.species;
      f.fainted[s].push(t[2] ?? '');
      if (m) { m.fainted = true; m.hpPct = 0; m.hp = 0; }
      return { text: `${subj(s)} fainted!`, fx: { side: s, kind: 'faint', mon: m && `${m.species} ${m.level}` }, cry: species, sfx: 'faint', delay: 500 };
    }

    case '-status': {
      const s = sideOf(t[2] ?? '');
      const m = f.active[s];
      if (m) m.status = t[3] ?? '';
      return { text: `${subj(s)} ${STATUS_VERB[t[3] ?? ''] ?? 'was afflicted'}!`, fx: { side: s, kind: 'status', type: STATUS_TYPE[t[3] ?? ''] }, sfx: 'status', delay: 420 };
    }
    case '-curestatus': {
      const s = sideOf(t[2] ?? '');
      const m = f.active[s];
      if (m) m.status = '';
      return { delay: 320 };
    }

    case '-supereffective': return { text: 'It’s super effective!', sfx: 'super', delay: 420 };
    case '-resisted': return { text: 'It’s not very effective…', sfx: 'resist', delay: 420 };
    case '-crit': return { text: 'A critical hit!', sfx: 'crit', delay: 420 };
    case '-immune': { const s = sideOf(t[2] ?? ''); return { text: `It doesn’t affect ${sp(s)}…`, delay: 720 }; }
    case '-miss': { const s = sideOf(t[2] ?? ''); return { text: `${subj(s)}’s attack missed!`, fx: { side: s === 'p1' ? 'p2' : 'p1', kind: 'miss' }, delay: 500 }; }
    case '-fail': return { text: 'But it failed!', delay: 500 };
    case '-hitcount': return { text: `Hit ${t[3]} time${t[3] === '1' ? '' : 's'}!`, delay: 420 };

    case '-activate':
    case '-singleturn': {
      const s = sideOf(t[2] ?? ''), what = t[3] ?? '';
      if (PROTECT.test(what)) return { text: `${subj(s)} protected itself!`, fx: cmd === '-activate' ? { side: s, kind: 'block', type: 'Psychic' } : undefined, delay: 420 };
      return what === 'confusion' ? { text: `${subj(s)} is confused!`, fx: { side: s, kind: 'status', type: 'Fairy' }, delay: 420 } : { delay: 40 };
    }
    case '-start':
    case '-end': {
      const s = sideOf(t[2] ?? '');
      if (t[3] !== 'confusion') return { delay: 40 };
      return { text: `${subj(s)} ${cmd === '-end' ? 'snapped out of its confusion!' : 'became confused!'}`, fx: cmd === '-end' ? undefined : { side: s, kind: 'status', type: 'Fairy' }, delay: 420 };
    }
    case '-weather': {
      const [type = '', says] = WEATHER[(t[2] ?? '').toLowerCase().replace(/[^a-z]/g, '')] ?? [], new_ = type !== f.weather;
      f.weather = type;
      return new_ ? { text: says ?? 'The sky cleared.', delay: 420 } : { delay: 40 };
    }

    case '-boost':
    case '-unboost': {
      const s = sideOf(t[2] ?? '');
      const stat = STAT_NAME[t[3] ?? ''] ?? (t[3] ?? 'stats'), by = Number(t[4] ?? 1), up = cmd === '-boost';
      const says = !by ? `won’t go any ${up ? 'higher' : 'lower'}!` : up ? ['rose!', 'rose sharply!', 'rose drastically!'][Math.min(by, 3) - 1] : ['fell!', 'harshly fell!', 'severely fell!'][Math.min(by, 3) - 1];
      return { text: `${subj(s)}’s ${stat} ${says}`, fx: by ? { side: s, kind: up ? 'up' : 'down' } : undefined, sfx: by ? 'boost' : undefined, delay: 420 };
    }

    case 'turn':
      f.turn = parseInt(t[2] ?? '0', 10) || f.turn;
      return { turn: f.turn, delay: 240 };

    case 'win':
      f.ended = true;
      f.winner = (t[2] ?? '').trim();
      return { delay: 400 };
    case 'tie':
      f.ended = true;
      f.tie = true;
      return { delay: 400 };

    default:
      return { delay: 40 };
  }
}
