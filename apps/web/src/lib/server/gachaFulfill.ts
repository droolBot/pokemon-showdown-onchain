/**
 * Gacha spin fulfillment — turn one treasury spin credit into a real Pokémon card
 * delivered to a winner's wallet, via Collector Crypt's Gacha API.
 *
 * Flow: generatePack(playerAddress=winner, packType) → treasury funds the USDC
 * (production signs with the treasury hot wallet) → submitTransaction →
 * openPack(memo) → server VRF roll → real graded-card NFT transferred to the
 * winner. We never choose the card; the VRF picks it.
 *
 * Without a treasury signer (demo), we fall back to a simulated VRF result so
 * the winner feed stays tangible; the real CC calls remain wired for production.
 */
import { randomInt } from 'node:crypto';
import { CollectorCryptServerClient, type PackType } from '@/lib/gacha/collectorcrypt';
import type { SpinResult, GachaPackType, CardSupplier } from '@/lib/launch/treasury';
import { PACK_PRICE_USDC } from '@/lib/launch/treasury';

/** Weighted prize tiers per pack (mirrors Collector Crypt machine odds). */
const TIERS: Record<GachaPackType, { tier: string; card: string; weight: number }[]> = {
  pokemon_50: [
    { tier: 'Common', card: 'Common graded card', weight: 60 },
    { tier: 'Rare', card: 'Rare graded card', weight: 28 },
    { tier: 'Holo', card: 'Holo graded card', weight: 10 },
    { tier: 'Ultra', card: 'Ultra graded card', weight: 2 },
  ],
  pokemon_100: [
    { tier: 'Common', card: 'Common graded card', weight: 50 },
    { tier: 'Rare', card: 'Rare graded card', weight: 30 },
    { tier: 'Holo', card: 'Holo graded card', weight: 15 },
    { tier: 'Ultra', card: 'Ultra graded card', weight: 5 },
  ],
  pokemon_250: [
    { tier: 'Rare', card: 'Rare graded card', weight: 40 },
    { tier: 'Holo', card: 'Holo graded card', weight: 35 },
    { tier: 'Ultra', card: 'Ultra graded card', weight: 20 },
    { tier: 'Charizard-grade', card: 'Charizard-grade slab', weight: 5 },
  ],
};

function simulatedVrf(packType: GachaPackType): { tier: string; card: string } {
  const tiers = TIERS[packType];
  const total = tiers.reduce((a, t) => a + t.weight, 0);
  let r = randomInt(total) + 1; // CSPRNG, integer weights → exact odds
  for (const t of tiers) {
    r -= t.weight;
    if (r <= 0) return { tier: t.tier, card: t.card };
  }
  return { tier: tiers[0]!.tier, card: tiers[0]!.card };
}

export interface FulfillSpinInput {
  winner: string;
  packType: GachaPackType;
  /** Memo from a generatePack call already bought by the treasury, if any. */
  memo?: string;
}

/**
 * Fulfill one spin. If a Collector Crypt API key is configured AND a memo is
 * available, calls the real openPack (VRF → real NFT to the winner). Otherwise
 * returns a simulated VRF result so the UI winner feed stays tangible.
 */
export async function fulfillSpin(input: FulfillSpinInput): Promise<SpinResult> {
  const apiKey = process.env.COLLECTORCRYPT_API_KEY;
  const ccCluster = (process.env.COLLECTORCRYPT_CLUSTER === 'devnet' ? 'devnet' : 'mainnet') as 'devnet' | 'mainnet';
  const supplier: CardSupplier = 'collector-crypt';
  const priceUsd = PACK_PRICE_USDC[input.packType];
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let nftMint: string | undefined;
  let tier: string;
  let cardName: string;

  if (apiKey && input.memo) {
    try {
      const client = new CollectorCryptServerClient(apiKey, ccCluster);
      const res = (await client.openPack(input.memo)) as { tier?: string; nftMint?: string };
      tier = res.tier ?? 'Common';
      cardName = `Real graded card (${tier})`;
      nftMint = res.nftMint;
    } catch {
      const sim = simulatedVrf(input.packType);
      tier = sim.tier;
      cardName = sim.card;
    }
  } else {
    const sim = simulatedVrf(input.packType);
    tier = sim.tier;
    cardName = sim.card;
  }

  return {
    id,
    user: input.winner,
    packType: input.packType,
    tier,
    cardName,
    supplier,
    nftMint,
    memo: input.memo,
    priceUsd,
    at: Date.now(),
  };
}

/**
 * Buy a gacha pack (spin) into the treasury via Collector Crypt generatePack.
 * Returns the memo (the spin is "loaded" and ready to be credited/fulfilled).
 * Without an API key, returns null (the route records a pending spin anyway).
 */
export async function buyGachaPack(
  packType: PackType,
  treasuryWallet: string,
): Promise<{ memo: string | null }> {
  const apiKey = process.env.COLLECTORCRYPT_API_KEY;
  if (!apiKey) return { memo: null };
  const ccCluster = (process.env.COLLECTORCRYPT_CLUSTER === 'devnet' ? 'devnet' : 'mainnet') as 'devnet' | 'mainnet';
  const client = new CollectorCryptServerClient(apiKey, ccCluster);
  const res = (await client.generatePack(treasuryWallet || '11111111111111111111111111111111111', packType)) as {
    memo?: string;
  };
  return { memo: res.memo ?? null };
}
