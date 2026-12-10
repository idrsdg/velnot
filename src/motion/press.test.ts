import { describe, expect, it } from 'vitest';
import { pressScaleFor } from './press';

describe('press squash', () => {
  it('shrinks a few pixels, bounded to 1.5%..6%', () => {
    expect(pressScaleFor(44, 44)).toBeCloseTo(0.94, 6);
    expect(pressScaleFor(100, 36)).toBeCloseTo(0.95, 6);
    expect(pressScaleFor(1000, 40)).toBeCloseTo(0.985, 6);
    expect(pressScaleFor(0, 0)).toBeCloseTo(0.94, 6);
  });
});
