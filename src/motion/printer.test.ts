import { describe, expect, it } from 'vitest';
import { PRINT_MAX_SEC, printProgress } from './Printer';

describe('transcript printer', () => {
  it('advances in whole lines and finishes', () => {
    expect(printProgress(0, 10)).toBe(0);
    const p = printProgress(0.2, 10);
    expect(p * 10).toBe(Math.round(p * 10));
    expect(printProgress(10, 10)).toBe(1);
    expect(printProgress(0, 0)).toBe(1);
  });
  it('never takes longer than the cap, even for long transcripts', () => {
    expect(printProgress(PRINT_MAX_SEC, 5000)).toBe(1);
    expect(printProgress(PRINT_MAX_SEC * 0.5, 5000)).toBeCloseTo(0.5, 2);
  });
});
