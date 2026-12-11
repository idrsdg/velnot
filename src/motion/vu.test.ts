import { describe, expect, it } from 'vitest';
import { SPRING_PRESS, SPRING_UI, createSpringSystem, FIXED_DT } from './spring';
import {
  BAR_SEGMENTS, PEAK_HOLD, SPRING_NEEDLE, VU_ATTACK, VU_RELEASE, VU_SPAN,
  angleOf, barStep, envelopeStep, fmtClock, litSegments, needleTarget, peakStep, posOf,
} from './vu';

const run = (env: number, level: number, seconds: number) => {
  let e = env;
  for (let t = 0; t < seconds - 1e-9; t += FIXED_DT) e = envelopeStep(e, level, FIXED_DT);
  return e;
};

describe('VU ballistics', () => {
  it('uses the approved spring and envelope values', () => {
    expect(SPRING_NEEDLE).toEqual({ stiffness: 90, damping: 14 });
    expect(SPRING_PRESS).toEqual({ stiffness: 170, damping: 12 });
    expect(SPRING_UI).toEqual({ stiffness: 170, damping: 18 });
    expect(VU_ATTACK).toBe(0.012);
    expect(VU_RELEASE).toBe(0.55);
  });

  it('attacks fast: about 63% of a step within one attack constant', () => {
    const e = envelopeStep(0, 1, VU_ATTACK);
    expect(e).toBeCloseTo(1 - Math.exp(-1), 6);
    expect(run(0, 1, 0.06)).toBeGreaterThan(0.99);
  });

  it('releases slowly: about 37% left after one release constant', () => {
    expect(envelopeStep(1, 0, VU_RELEASE)).toBeCloseTo(Math.exp(-1), 6);
    const after100ms = run(1, 0, 0.1);
    expect(after100ms).toBeGreaterThan(0.8);
    expect(run(1, 0, 3)).toBeLessThan(0.01);
  });

  it('is monotonic towards the input and never overshoots it', () => {
    let e = 0;
    for (let i = 0; i < 200; i++) { const n = envelopeStep(e, 0.7, FIXED_DT); expect(n).toBeGreaterThanOrEqual(e); expect(n).toBeLessThanOrEqual(0.7); e = n; }
  });

  it('maps the VU scale: 0 VU at ~71%, +3 VU at full scale, symmetric angles', () => {
    expect(posOf(0)).toBeCloseTo(0.708, 3);
    expect(posOf(3)).toBeCloseTo(1, 2);
    expect(angleOf(0)).toBe(-VU_SPAN);
    expect(angleOf(1)).toBe(VU_SPAN);
    expect(angleOf(0.5)).toBe(0);
  });

  it('keeps the needle target inside the end stop', () => {
    expect(needleTarget(-1)).toBe(0);
    expect(needleTarget(0.5)).toBeCloseTo(0.475);
    expect(needleTarget(5)).toBe(1.06);
  });

  it('needle spring overshoots a little and settles', () => {
    const sys = createSpringSystem({ onFrame: () => {}, scheduler: { request: () => 0, cancel: () => {} }, reducedMotion: () => false });
    const n = sys.add(0, SPRING_NEEDLE, 0.0004);
    sys.set(n, 0.6);
    let max = 0;
    for (let i = 0; i < 400; i++) { sys.advance(FIXED_DT); max = Math.max(max, n.x); }
    expect(max).toBeGreaterThan(0.6);
    expect(max).toBeLessThan(0.6 * 1.1);
    expect(n.x).toBeCloseTo(0.6, 3);
  });

  it('bars jump up, fall back, and hold their peak', () => {
    expect(barStep(0.2, 0.9, FIXED_DT)).toBe(0.9);
    expect(barStep(0.9, 0, FIXED_DT)).toBeLessThan(0.9);
    let p = peakStep(0, 0, 0.8, FIXED_DT);
    expect(p).toEqual({ peak: 0.8, hold: PEAK_HOLD });
    p = peakStep(p.peak, p.hold, 0.1, 0.5);
    expect(p.peak).toBe(0.8);
    p = peakStep(p.peak, p.hold, 0.1, 0.5);
    expect(p.peak).toBeLessThan(0.8);
  });

  it('counts lit segments and formats the clock', () => {
    expect(litSegments(-1)).toBe(0);
    expect(litSegments(0.5)).toBe(BAR_SEGMENTS / 2);
    expect(litSegments(2)).toBe(BAR_SEGMENTS);
    expect(fmtClock(0)).toBe('00:00:00');
    expect(fmtClock(3723.9)).toBe('01:02:03');
  });
});
