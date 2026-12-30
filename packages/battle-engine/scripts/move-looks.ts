/**
 * How each move looks in a battle, from the simulator's own data: npx tsx packages/battle-engine/scripts/move-looks.ts
 * Writes apps/web/src/lib/moveLooks.json, look -> move ids. `USUAL` there is what a move of its type and
 * category looks like, so only the moves that look different are listed.
 */
import { writeFileSync } from 'node:fs';
import { Dex } from '@pkmn/sim';

const list = (s: string) => new Set(s.split(' '));
const NAMED: Record<string, Set<string>> = {
  meteor: list('dracometeor doomdesire'),
  beam: list('hyperbeam solarbeam icebeam aurorabeam flashcannon signalbeam psybeam chargebeam meteorbeam steelbeam moongeistbeam photongeyser prismaticlaser eternabeam dynamaxcannon freezeray technoblast triattack electroshot hydrocannon terastarstorm fleurcannon powergem mirrorshot luminacrash twinbeam lightofruin dazzlinggleam'),
  stream: list('flamethrower hydropump watergun dragonbreath ember incinerate overheat scald smog acid acidspray dragonrage hydrosteam steameruption dragonenergy bubble bubblebeam armorcannon'),
  bolt: list('thunderbolt thunder thundershock shockwave discharge zapcannon risingvoltage thundercage thunderclap judgment'),
  quake: list('earthquake magnitude bulldoze landswrath thousandwaves fissure thousandarrows'),
  erupt: list('stoneedge earthpower precipiceblades frenzyplant blastburn eruption lavaplume magmastorm fireplege grasspledge waterpledge infernalparade diamondstorm scorchingsands geyser sandtomb firespin sacredfire inferno mindblown burnup'),
  fall: list('rockslide rockthrow rocktomb ancientpower iciclecrash smackdown glaciallance saltcure'),
  wave: list('surf muddywater whirlpool waterspout sludgewave burningjealousy sparklingaria'),
  leaf: list('leafstorm magicalleaf razorleaf leaftornado petaldance floralhealing trailblaze syrupbomb'),
  slash: list('scratch furyswipes metalclaw crushclaw dragonclaw shadowclaw direclaw falseswipe crosschop dualchop'), // claws aren't "slicing" in the data
  volley: list('swift poisonsting pinmissile spikecannon iciclespear iceshard watershuriken scaleshot twineedle bonemerang bonerush bonclub fling payday attackorder present makeitrain mudshot mudslap vacuumwave'),
};
const seen: Record<string, string[]> = {};
for (const m of Dex.moves.all()) {
  if (!m.exists || m.isMax || m.isZ || m.num <= 0) continue;
  const f = m.flags as Record<string, 1 | undefined>, self = /self|ally|allies/i.test(m.target), z = m.category === 'Status', cat = z ? 'z' : m.category[0]!.toLowerCase();
  const named = Object.keys(NAMED).find((k) => NAMED[k]!.has(m.id));
  const look = named && !z ? named
    : z ? (f.heal && self ? 'heal' : m.stallingMove || /reflect|lightscreen|auroraveil|safeguard|mist|guard/.test(m.sideCondition ?? m.id) ? 'shield' : m.target === 'foeSide' ? 'hazard' : f.powder ? 'powder' : f.sound ? 'sound' : self || /all|field/i.test(m.target) ? 'aura' : 'curse')
    : m.selfdestruct ? 'explode' : f.punch ? 'punch' : f.bite ? 'bite' : f.slicing ? (f.contact ? 'slash' : 'blades') : m.drain && !f.contact ? 'drain' : f.contact ? 'strike' : f.sound ? 'sound'
    : m.multihit ? 'volley' : f.bullet ? 'ball' : f.pulse ? 'rings' : f.wind ? 'storm' : '';
  // what the page takes for granted: a hit for physical moves, and for the others what their type does
  const usual = z ? 'curse' : cat === 'p' ? 'strike' : '';
  if (look && look !== usual) (seen[look] ??= []).push(m.id);
}
const out = Object.fromEntries(Object.entries(seen).sort().map(([k, ids]) => [k, ids.sort().join(' ')]));
writeFileSync(new URL('../../../apps/web/src/lib/moveLooks.json', import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
console.log(Object.entries(seen).map(([k, v]) => `${k} ${v.length}`).join(', '));
