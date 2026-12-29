import { dexNumber } from '@battler/card-parser';

/** The PokeAPI sprite set files regional forms under numbers of its own; everyone else is under their Pokédex number. */
const FORMS = new Map<string, number>([
  ['rattataalola', 10091], ['raticatealola', 10092], ['raichualola', 10100], ['sandshrewalola', 10101], ['sandslashalola', 10102],
  ['vulpixalola', 10103], ['ninetalesalola', 10104], ['diglettalola', 10105], ['dugtrioalola', 10106], ['meowthalola', 10107],
  ['persianalola', 10108], ['geodudealola', 10109], ['graveleralola', 10110], ['golemalola', 10111], ['grimeralola', 10112],
  ['mukalola', 10113], ['exeggutoralola', 10114], ['marowakalola', 10115],
  ['meowthgalar', 10161], ['ponytagalar', 10162], ['rapidashgalar', 10163], ['slowpokegalar', 10164], ['slowbrogalar', 10165],
  ['farfetchdgalar', 10166], ['weezinggalar', 10167], ['mrmimegalar', 10168], ['articunogalar', 10169], ['zapdosgalar', 10170],
  ['moltresgalar', 10171], ['slowkinggalar', 10172], ['corsolagalar', 10173], ['zigzagoongalar', 10174], ['linoonegalar', 10175],
  ['darumakagalar', 10176], ['darmanitangalar', 10177], ['yamaskgalar', 10179], ['stunfiskgalar', 10180],
  ['growlithehisui', 10229], ['arcaninehisui', 10230], ['voltorbhisui', 10231], ['electrodehisui', 10232], ['typhlosionhisui', 10233],
  ['qwilfishhisui', 10234], ['sneaselhisui', 10235], ['samurotthisui', 10236], ['lilliganthisui', 10237], ['zoruahisui', 10238],
  ['zoroarkhisui', 10239], ['braviaryhisui', 10240], ['sliggoohisui', 10241], ['goodrahisui', 10242], ['avalugghisui', 10243],
  ['decidueyehisui', 10244],
  ['taurospaldeacombat', 10250], ['taurospaldeablaze', 10251], ['taurospaldeaaqua', 10252], ['wooperpaldea', 10253],
]);

/** Where a fighter's picture lives (a Pokémon HOME render, 512px, no background); null for a species that doesn't exist. */
export function fighterArt(species: string): string | null {
  const n = FORMS.get(species) ?? dexNumber(species);
  return n ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/${n}.png` : null;
}
