/**
 * Records the battles a visitor can play on the phone landing (components/landing/TryBattle.tsx).
 *
 *   pnpm --filter @battler/battle-engine exec tsx scripts/record-try.ts
 *
 * Each showcase card is turned into its fighter by the same derivation the arena uses, meets one
 * trainer, and every order of moves is played out in the simulator from one fixed seed. The page
 * then only looks up the turn you chose, so it needs no server. Writes try/<card>.json (the turns)
 * and try/index.json (who is on the shelf, and how each one fights: the Collection's example cards)
 * next to the component.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Battle, extractChannelMessages, type PRNGSeed } from '@pkmn/sim';
import { normalizeCardName } from '@battler/card-parser';
import { buildTeam, deriveBattleProfile, Dex } from '../src/index.js';

const OUT = new URL('../../../apps/web/src/components/landing/try/', import.meta.url);
const HOLO_1999 = { rarity: 'Rare Holo', year: '1999' };
const CARDS = [
  { id: 'base1-4', card: 'Charizard', ...HOLO_1999, foe: 'Venusaur', trainer: 'erika', place: 'meadow' },
  { id: 'sv8-238', card: 'Pikachu ex', rarity: 'Special Illustration Rare', year: '2024', foe: 'Starmie', trainer: 'misty', place: 'sea' },
  { id: 'base1-10', card: 'Mewtwo', ...HOLO_1999, foe: 'Nidoking', trainer: 'giovanni', place: 'cave' },
  { id: 'swsh7-215', card: 'Umbreon VMAX', rarity: 'Secret Rare', year: '2021', foe: 'Exeggutor', trainer: 'blue', place: 'snow' },
  { id: 'base1-2', card: 'Blastoise', ...HOLO_1999, foe: 'Arcanine', trainer: 'blaine', place: 'desert' },
  { id: 'swsh7-218', card: 'Rayquaza VMAX', rarity: 'Secret Rare', year: '2021', foe: 'Dragonite', trainer: 'lance', place: 'stadium' },
];
const MAX_TURNS = 9, MAX_PATHS = 1500;
/** what the page's player acts on (lib/battlePlayer.ts); the rest of the protocol would only be downloaded */
const KEEP = /^\|(player|poke|switch|drag|move|cant|-damage|-heal|-sethp|faint|-status|-curestatus|-supereffective|-resisted|-crit|-immune|-miss|-boost|-unboost|turn|win|tie)(\||$)/;
/** moves that lock, recharge, arrive late or wait for a condition make a poor first battle: take another copy of the card */
const POOR = new Set(['lastresort', 'futuresight', 'outrage', 'petaldance', 'thrash', 'whirlpool', 'firespin', 'infestation', 'magmastorm', 'dreameater', 'snore', 'belch', 'focuspunch', 'mindblown', 'steelbeam', 'doomdesire', 'steelroller', 'upperhand']);
/** a card always gets three attacks and one other move: one that helps, or at least does not drag the battle out */
const HELPS = new Set(['swordsdance', 'dragondance', 'nastyplot', 'calmmind', 'shellsmash', 'raindance', 'sunnyday', 'screech', 'tailwhip', 'leer', 'scaryface', 'agility', 'amnesia', 'howl', 'growth']);
const attack = (name: string) => Dex.moves.get(name).category !== 'Status';
const fine = (name: string) => {
  const m = Dex.moves.get(name);
  return HELPS.has(m.id) || (attack(name) && (m.accuracy === true || m.accuracy >= 75) && m.basePower >= 55 && m.priority >= 0 && !POOR.has(m.id) && !m.selfdestruct && !m.flags.charge && !m.flags.recharge && !m.selfSwitch && !m.forceSwitch);
};

type Team = ReturnType<typeof buildTeam>;
type Profile = Awaited<ReturnType<typeof deriveBattleProfile>>['profile'];
const attrs = (rarity: string, year: string) => ({ grade: null, gradingCompany: null, set: null, cardNumber: null, rarity, year, language: null, certNumber: null });
/** The first `n` copies of a card whose moves are worth showing, one of its own type among them; a trainer's needs two good attacks. */
async function copies(seed: string, card: string, rarity: string, year: string, n: number, foe = false) {
  const out: Profile[] = [];
  for (let i = 0; i < 3000 && out.length < n; i++) {
    const { profile } = await deriveBattleProfile(`${seed}/${i}`, normalizeCardName(card), attrs(rarity, year) as never);
    const own = Dex.species.get(profile.species).types[0];
    if (profile.moves.length === 4 && (foe ? profile.moves.filter((m) => attack(m) && fine(m)).length > 1 : profile.moves.every(fine)) && profile.moves.some((m) => attack(m) && Dex.moves.get(m).type === own)) out.push(profile);
  }
  if (!out.length) throw new Error(`no showable copy of ${card}`);
  return out;
}

/** The trainer's attacks, by move number: the best one against you, and the next if it is nearly as good. */
function plan(foe: Team, me: Team): number[] {
  const own = Dex.species.get(foe[0]!.species).types, against = Dex.species.get(me[0]!.species).types;
  const hits = foe[0]!.moves.flatMap((name, i) => {
    const m = Dex.moves.get(name);
    const dmg = m.basePower * (m.accuracy === true ? 1 : m.accuracy / 100) * (own.includes(m.type) ? 1.5 : 1) * (Dex.getImmunity(m.type, against) ? 2 ** Dex.getEffectiveness(m.type, against) : 0);
    return attack(name) && fine(name) ? [{ n: i + 1, dmg }] : [];
  }).sort((a, b) => b.dmg - a.dmg);
  return hits.filter((h) => h.dmg >= hits[0]!.dmg * 0.6).slice(0, 2).map((h) => h.n);
}

/** Play `path` ("132": moves 1, 3, 2) from the start; the lines of its last turn as player one sees them. */
function play(path: string, me: Team, foe: Team, trainer: string, seed: PRNGSeed) {
  const b = new Battle({ formatid: 'gen9customgame' as never, seed, p1: { name: 'You', team: me }, p2: { name: trainer.toUpperCase(), team: foe } });
  if (b.requestState === 'teampreview') { b.choose('p1', 'default'); b.choose('p2', 'default'); }
  const hits = plan(foe, me);
  let from = 0, stuck = false; // stuck: that move was not allowed (disabled, say), so this match-up is out
  [...path].forEach((m, turn) => {
    if (b.ended || stuck) return;
    from = b.log.length;
    if (!b.choose('p1', `move ${m}`)) { stuck = true; return; }
    if (!b.choose('p2', `move ${hits[turn % hits.length]}`)) b.choose('p2', 'default');
  });
  return { lines: extractChannelMessages(b.log.slice(from).join('\n'), [1])[1]!.filter((l) => KEEP.test(l)), over: b.ended, won: b.winner === 'You', turns: stuck ? 99 : b.turn, b };
}

/** Every order of moves until each battle has ended; null when one of them runs too long, or there are too many. */
function record(me: Team, foe: Team, trainer: string, seed: PRNGSeed) {
  const turns: Record<string, string[]> = {};
  let wins = 0, ends = 0, paths = 0;
  const walk = (path: string): boolean => {
    const r = play(path, me, foe, trainer, seed);
    turns[path] = r.lines;
    if (++paths > MAX_PATHS) return false;
    if (r.over) { ends++; if (r.won) wins++; return true; }
    return r.turns !== 99 && path.length < MAX_TURNS && ['1', '2', '3', '4'].every((m) => walk(path + m));
  };
  return walk('') ? { turns, ends, win: wins / ends } : null;
}

/** How a battle goes for someone tapping at random: most should win, in about three turns. */
function taste(me: Team, foe: Team, trainer: string, seed: PRNGSeed, rnd: () => number) {
  let wins = 0, turns = 0, longest = 0;
  for (let i = 0; i < 24; i++) {
    const r = play(Array.from({ length: MAX_TURNS + 2 }, () => 1 + Math.floor(rnd() * 4)).join(''), me, foe, trainer, seed);
    if (r.won) wins++;
    turns += r.turns / 24; longest = Math.max(longest, r.turns);
  }
  return Math.abs(wins / 24 - 0.85) + Math.abs(turns - 3) * 0.35 + (longest > MAX_TURNS ? 1 : 0);
}

mkdirSync(OUT, { recursive: true });
const shelf = [];
for (const c of CARDS) {
  let n = 1;
  const rnd = () => (n = (n * 48271) % 2147483647) / 2147483647; // the same recordings every time
  const tries: { me: Profile; foe: Profile; seed: PRNGSeed; score: number }[] = [];
  const foes = await copies(c.trainer, c.foe, HOLO_1999.rarity, HOLO_1999.year, 4, true);
  for (const me of await copies(c.id, c.card, c.rarity, c.year, 5)) for (const foe of foes) for (const s of [1, 2, 3]) {
    const seed = `${s},${s * 7},${s * 13},${s * 29}` as PRNGSeed;
    tries.push({ me, foe, seed, score: taste(buildTeam([me]), buildTeam([foe]), c.trainer, seed, rnd) });
  }
  // the best match-up in which every order of moves comes to an end
  let r: ReturnType<typeof record> = null;
  const best = tries.sort((a, b) => a.score - b.score).find((t) => (r = record(buildTeam([t.me]), buildTeam([t.foe]), c.trainer, t.seed)));
  if (!best || !r) throw new Error(`${c.card}: every match-up runs past turn ${MAX_TURNS}`);
  const { me, foe, seed } = best;
  const { turns, ends, win } = r as NonNullable<ReturnType<typeof record>>;
  const { b } = play('', buildTeam([me]), buildTeam([foe]), c.trainer, seed);
  const moves = (b.p1.activeRequest as unknown as { active: { moves: { move: string; id: string; pp: number; maxpp: number }[] }[] }).active[0]!.moves
    .map(({ move, id, pp, maxpp }) => ({ move, id, pp, maxpp, type: Dex.moves.get(id).type }));
  const json = JSON.stringify({ moves, turns });
  writeFileSync(new URL(`${c.id}.json`, OUT), json);
  shelf.push({ id: c.id, name: c.card, species: Dex.species.get(me.species).name, level: me.level, trainer: c.trainer, foe: Dex.species.get(foe.species).name, place: c.place,
    types: me.types, ability: me.ability, nature: me.nature, moves: me.moves, stats: me.stats });
  console.log(`${c.card} Lv${me.level} (${me.moves.join(', ')}) vs ${c.foe} Lv${foe.level} (${foe.moves.join(', ')}): ${ends} endings, ${Math.round(win * 100)}% of them won, ${Object.keys(turns).reduce((m, k) => Math.max(m, k.length), 0)} turns at most, ${(json.length / 1024).toFixed(0)} KB, score ${best.score.toFixed(2)}`);
}
writeFileSync(new URL('index.json', OUT), `${JSON.stringify(shelf, null, 2)}\n`);
