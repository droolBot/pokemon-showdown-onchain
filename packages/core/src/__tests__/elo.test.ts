import { describe, expect, it } from 'vitest';
import { eloUpdate } from '../match.js';

describe('eloUpdate', () => {
  it('moves even ratings by half of k and keeps the total', () => {
    expect(eloUpdate(1000, 1000, 1)).toEqual([1016, 984]);
    expect(eloUpdate(1000, 1000, 0)).toEqual([984, 1016]);
    expect(eloUpdate(1000, 1000, 0.5)).toEqual([1000, 1000]);
  });

  it('pays an upset more than an expected win', () => {
    const [upset] = eloUpdate(1000, 1400, 1);
    const [expected] = eloUpdate(1400, 1000, 1);
    expect(upset - 1000).toBeGreaterThan(expected - 1400);
    expect(eloUpdate(1200, 1000, 0.5)[0]).toBeLessThan(1200); // a tie costs the favourite
  });
});
