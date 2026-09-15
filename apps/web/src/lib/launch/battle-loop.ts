/**
 * Battle-loop — the integration glue that fuses the launchpad INTO the
 * existing Pokémon Showdown arena.
 *
 * Integration boundary (read-only, does NOT modify the battle engine):
 *   - A card cNFT (DAS `assetId`) flows into the arena via `apiClient.setTeam([assetIds])`;
 *     the battle service derives a fighter (species) from the card. So a won
 *     gacha card (real NFT in the wallet) becomes a usable fighter by joining the team.
 *   - The mascot is a Pokémon species chosen via the TCG API (`/api/tcg/search`).
 *   - CP / evolution scale with the token's market cap, tying token activity to
 *     card power. Raids resolve by buy-volume; the loser's treasury funds a
 *     gacha spin for the winning community. Winning arena battles earns
 *     gacha spins (real cards) — full loop: launch → win card → battle → win more.
 */

/** Pokémon type meta for launched tokens (rock-paper-scissors across raids). */
export type TokenType = 'Fire' | 'Water' | 'Grass' | 'Electric' | 'Normal';

export const TOKEN_TYPES: TokenType[] = ['Fire', 'Water', 'Grass', 'Electric', 'Normal'];

/** Deterministic type assignment for a token from its symbol (so it's stable per launch). */
export function tokenTypeForSymbol(symbol: string): TokenType {
  const hash = [...symbol.toLowerCase()].reduce((a, c) => a + c.charCodeAt(0), 0);
  return TOKEN_TYPES[hash % TOKEN_TYPES.length]!;
}

/** Type-advantage multiplier (attacker vs defender). >1 = super-effective, <1 = resisted. */
export function typeAdvantage(attacker: TokenType, defender: TokenType): number {
  if (attacker === defender) return 1;
  const beats: Partial<Record<TokenType, TokenType[]>> = {
    Fire: ['Grass'],
    Water: ['Fire'],
    Grass: ['Water'],
    Electric: ['Water'],
  };
  if (beats[attacker]?.includes(defender)) return 2;
  if (beats[defender]?.includes(attacker)) return 0.5;
  return 1;
}

/** Evolution stage for a mascot (Charmander → Charmeleon → Charizard). */
export interface EvolutionStage {
  stage: number; // 0..2
  name: string;
  /** Market-cap threshold (USDC) to reach this stage. */
  mcapThresholdUsd: number;
  /** CP multiplier applied at this stage. */
  cpMultiplier: number;
}

/** Default 3-stage evolution ladder (overridable per launch). */
export const DEFAULT_EVOLUTIONS: EvolutionStage[] = [
  { stage: 0, name: 'Base', mcapThresholdUsd: 0, cpMultiplier: 1 },
  { stage: 1, name: 'Stage 1', mcapThresholdUsd: 25_000, cpMultiplier: 1.4 },
  { stage: 2, name: 'Final', mcapThresholdUsd: 100_000, cpMultiplier: 2 },
];

/** Resolve the current evolution stage for a market cap. */
export function evolutionForMcap(mcapUsd: number, stages: EvolutionStage[] = DEFAULT_EVOLUTIONS): EvolutionStage {
  let current = stages[0]!;
  for (const s of stages) if (mcapUsd >= s.mcapThresholdUsd) current = s;
  return current;
}

/**
 * Map a token's market cap to a battle CP (Combat Power). The champion
 * "levels up" as the token grows — token activity directly raises card power.
 * Base 300 CP at $0 mcap, scaling logarithmically so it never explodes.
 */
export function mcapToCp(mcapUsd: number, evolution: EvolutionStage = DEFAULT_EVOLUTIONS[0]!): number {
  const base = 300;
  const growth = mcapUsd > 0 ? Math.log10(mcapUsd + 1) * 120 : 0;
  return Math.round((base + growth) * evolution.cpMultiplier);
}

/** A mascot fighter — the Pokémon a launch is built around. */
export interface MascotFighter {
  /** Launch/pool id. */
  launchId: string;
  /** Pokémon species (TCG name, e.g. "Charizard"). */
  species: string;
  /** TCG card id (e.g. "xy1-1") if picked from the TCG API. */
  tcgId?: string;
  /** Token type meta. */
  type: TokenType;
  /** Market cap (USDC) — drives CP + evolution. */
  mcapUsd: number;
  /** Current evolution stage. */
  evolution: EvolutionStage;
  /** Derived battle CP. */
  cp: number;
  /** Real card NFT assetId once a gacha spin delivered the mascot card. */
  cardAssetId?: string;
}

/** Build a MascotFighter from a launch + species + mcap. */
export function buildMascotFighter(input: {
  launchId: string;
  species: string;
  symbol: string;
  mcapUsd: number;
  tcgId?: string;
  cardAssetId?: string;
  stages?: EvolutionStage[];
}): MascotFighter {
  const type = tokenTypeForSymbol(input.symbol);
  const evolution = evolutionForMcap(input.mcapUsd, input.stages);
  const cp = mcapToCp(input.mcapUsd, evolution);
  return {
    launchId: input.launchId,
    species: input.species,
    tcgId: input.tcgId,
    type,
    mcapUsd: input.mcapUsd,
    evolution,
    cp,
    cardAssetId: input.cardAssetId,
  };
}

/** A raid (gym battle) between two launched tokens. */
export interface Raid {
  id: string;
  attackerLaunchId: string;
  defenderLaunchId: string;
  /** Buy-volume (USDC) each side has brought to the raid. */
  attackerVolumeUsd: number;
  defenderVolumeUsd: number;
  /** Window end (unix ms). */
  endsAt: number;
  resolved?: boolean;
  winnerLaunchId?: string;
}

/** Resolve a raid: the token with more buy-volume wins the gym battle. */
export function resolveRaid(raid: Raid): { winnerLaunchId: string; loserLaunchId: string } {
  const winnerLaunchId =
    raid.attackerVolumeUsd >= raid.defenderVolumeUsd ? raid.attackerLaunchId : raid.defenderLaunchId;
  const loserLaunchId = winnerLaunchId === raid.attackerLaunchId ? raid.defenderLaunchId : raid.attackerLaunchId;
  return { winnerLaunchId, loserLaunchId };
}

/** Shiny hunting — rare gacha spins can yield "shiny" card variants. */
export interface ShinyOdds {
  /** Probability of a shiny (0..1). */
  p: number;
  /** Battle CP bonus a shiny grants. */
  cpBonus: number;
}

export const DEFAULT_SHINY_ODDS: ShinyOdds = { p: 1 / 256, cpBonus: 1.5 };

/** Roll a shiny from a random 0..1 value. */
export function rollShiny(r: number, odds: ShinyOdds = DEFAULT_SHINY_ODDS): boolean {
  return r < odds.p;
}

/** Pokédex completion rewards — cards won across launches unlock bonuses. */
export interface PokedexProgress {
  /** Distinct species won. */
  speciesSeen: string[];
  /** Bonus SV151 unlocked at this many distinct species. */
  bonusThreshold: number;
}

export function pokedexCompletionPercent(progress: PokedexProgress): number {
  return Math.min(100, (progress.speciesSeen.length / progress.bonusThreshold) * 100);
}

/** Whether completing the Pokédex unlocks a bonus (e.g. a rarer pull / SV151). */
export function pokedexBonusUnlocked(progress: PokedexProgress): boolean {
  return progress.speciesSeen.length >= progress.bonusThreshold;
}

/**
 * Battle-to-earn: winning an arena battle earns gacha spins (real cards).
 * Returns the number of spin credits a battle win is worth. The spin is
 * fulfilled by the treasury (Collector Crypt VRF → real card to the winner),
 * closing the loop: launch → win card → battle with it → win more cards.
 */
export function battleWinToSpins(streak: number): number {
  // 1 spin per win, +1 bonus per 3-win streak.
  return 1 + Math.floor(streak / 3);
}
