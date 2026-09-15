/**
 * tokenType — a token's Pokémon type is a GACHA-POOL SELECTOR, not a battle stat.
 *
 * The token type chooses which card-type gacha pool the treasury buys spins
 * from for that launch's rewards: a Fire token's gacha pulls from Fire Pokémon
 * cards, a Water token pulls from Water cards, Grass → Grass cards, etc. So
 * the token type is a bridge between the launch and the card (part of the core
 * launch↔card pairing).
 *
 * In the arena, only the CARD's own type matters (the card NFT's type) — not the
 * token's type. Token type is purely a launchpad/gacha mechanic.
 */
import { TOKEN_TYPES, tokenTypeForSymbol, type TokenType } from './battle-loop.js';

/** A card-type gacha pool the treasury can buy spins from. */
export interface GachaPool {
  type: TokenType;
  /** Which Pokémon cards this pool draws from. */
  cardFilter: string;
  /** Human label, e.g. "Fire cards". */
  label: string;
  /** Color used for the type badge (matches the arena TYPE_COLORS). */
  color: string;
}

export const TOKEN_GACHA_POOLS: GachaPool[] = [
  { type: 'Fire', cardFilter: 'types:Fire', label: 'Fire cards', color: '#ff6b3d' },
  { type: 'Water', cardFilter: 'types:Water', label: 'Water cards', color: '#3a9bf4' },
  { type: 'Grass', cardFilter: 'types:Grass', label: 'Grass cards', color: '#54b84f' },
  { type: 'Electric', cardFilter: 'types:Electric', label: 'Electric cards', color: '#f7c531' },
  { type: 'Normal', cardFilter: 'types:Colorless', label: 'Colorless cards', color: '#9099a1' },
];

/** The gacha pool a token type draws from. */
export function gachaPoolForType(type: TokenType): GachaPool {
  return TOKEN_GACHA_POOLS.find((p) => p.type === type) ?? TOKEN_GACHA_POOLS[0]!;
}

/** The gacha pool a token symbol draws from (deterministic per launch). */
export function gachaPoolForSymbol(symbol: string): GachaPool {
  return gachaPoolForType(tokenTypeForSymbol(symbol));
}

export { TOKEN_TYPES, tokenTypeForSymbol, type TokenType };
