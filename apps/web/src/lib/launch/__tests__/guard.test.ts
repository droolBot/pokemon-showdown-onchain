import { describe, expect, it } from 'vitest';
import { payloadHasSecret } from '../guard';

describe('launch payload guard', () => {
  it('rejects vanity mint secrets and ignores ordinary copy', () => {
    expect(payloadHasSecret({ name: 'Fox', symbol: 'FOX' })).toBe(false);
    expect(payloadHasSecret({ vanityMintPrivateKey: 'abc' })).toBe(true);
    expect(payloadHasSecret({ meta: { secretKey: [1, 2, 3] } })).toBe(true);
    expect(payloadHasSecret({ description: 'not a key field' })).toBe(false);
  });
});
