/**
 * Grind-resistant weighted draw from 32 random bytes (Switchboard VRF or demo
 * crypto.getRandomValues). Kept free of Node-only Switchboard SDK imports so
 * mechanic pages can run in the Next.js browser bundle.
 */
export function pickWeightedIndex(randomBytes: Uint8Array, weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (let i = 0; i < 8; i++) acc = acc * 256 + (randomBytes[i] ?? 0);
  const scaled = (acc / 0xffffffff) * total;
  let running = 0;
  for (let i = 0; i < weights.length; i++) {
    running += weights[i]!;
    if (scaled < running) return i;
  }
  return Math.max(0, weights.length - 1);
}
