import { describe, expect, it } from 'vitest';
import { fmtQuote } from '../format';

describe('fmtQuote', () => {
  it('keeps a price readable at every size', () => {
    const cases: [number | null, string][] = [
      [null, '—'], [0, '0'], [20.06942, '20.0694'], [1234.5678, (1234.57).toLocaleString()],
      [0.076812, '0.07681'], [0.0001234, '0.0001234'], [0.99999, '1'],
      // from four zeros on they are counted
      [0.00002, '0.0₄2'], [2.0069e-8, '0.0₇2007'], [9.99999e-9, '0.0₇1'], [-2e-8, '-0.0₇2'], [1.5e-12, '0.0₁₁15'],
    ];
    for (const [n, text] of cases) expect(fmtQuote(n), String(n)).toBe(text);
  });
});
