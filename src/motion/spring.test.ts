import { describe, expect, it } from 'vitest';
import { createSpringSystem, FIXED_DT, MAX_FRAME, Scheduler, SPRING_SOFT, SPRING_UI, isSettled, stepSpring, Spring } from './spring';

const manual = () => {
  const queue: Array<(t: number) => void> = [];
  const scheduler: Scheduler = { request: (cb) => queue.push(cb), cancel: () => {} };
  return { scheduler, queue };
};
const sys = (reduced = false) => createSpringSystem({ onFrame: () => {}, scheduler: manual().scheduler, reducedMotion: () => reduced });

describe('spring', () => {
  it('settles on the target with a small overshoot (170/18)', () => {
    const s = sys();
    const sp = s.add(0, SPRING_UI);
    s.set(sp, 1);
    let max = 0;
    for (let i = 0; i < 240; i++) { s.advance(FIXED_DT); max = Math.max(max, sp.x); }
    expect(sp.x).toBe(1);
    expect(sp.v).toBe(0);
    expect(max).toBeGreaterThan(1);
    expect(max).toBeLessThan(1.08);
  });

  it('is frame-rate independent: 60 Hz and 120 Hz follow the same path', () => {
    const a = sys(); const b = sys();
    const sa = a.add(0, SPRING_SOFT); const sb = b.add(0, SPRING_SOFT);
    a.set(sa, 100); b.set(sb, 100);
    for (let i = 0; i < 30; i++) a.advance(1 / 60);
    for (let i = 0; i < 60; i++) b.advance(1 / 120);
    expect(Math.abs(sa.x - sb.x)).toBeLessThan(1e-6);
  });

  it('is interruptible: a new target keeps position and velocity', () => {
    const s = sys();
    const sp = s.add(0);
    s.set(sp, 1);
    for (let i = 0; i < 12; i++) s.advance(FIXED_DT);
    const { x, v } = sp;
    expect(v).toBeGreaterThan(0);
    s.set(sp, 0);
    expect(sp.x).toBe(x);
    expect(sp.v).toBe(v);
  });

  it('settles instantly when reduced motion is requested', () => {
    const s = sys(true);
    const sp = s.add(0);
    s.set(sp, 5);
    expect(sp.x).toBe(5);
    expect(sp.v).toBe(0);
    expect(s.advance(FIXED_DT)).toBe(false);
  });

  it('caps a long frame (window comes back) to MAX_FRAME', () => {
    const a = sys(); const b = sys();
    const sa = a.add(0); const sb = b.add(0);
    a.set(sa, 1); b.set(sb, 1);
    a.advance(5);
    b.advance(MAX_FRAME);
    expect(sa.x).toBeCloseTo(sb.x, 10);
  });

  it('interpolates between the last two steps for drawing', () => {
    const s = sys();
    const sp = s.add(0);
    s.set(sp, 1);
    s.advance(FIXED_DT * 2.5);
    const v = s.value(sp);
    expect(v).toBeGreaterThan(sp.prev);
    expect(v).toBeLessThan(sp.x);
  });

  it('runs the loop while moving, keeps it alive for targets set in onFrame, and stops when settled', () => {
    const { scheduler, queue } = manual();
    let frames = 0; let chained = false;
    const s = createSpringSystem({
      scheduler, reducedMotion: () => false,
      onFrame: () => { frames++; if (frames === 3 && !chained) { chained = true; s.set(sp, 2); } },
    });
    const sp = s.add(0);
    s.set(sp, 1);
    let t = 0;
    while (queue.length && frames < 2000) { const cb = queue.shift()!; t += 1000 / 60; cb(t); }
    expect(chained).toBe(true);
    expect(sp.x).toBe(2);
    expect(s.running).toBe(false);
    expect(frames).toBeGreaterThan(10);
  });

  it('step + settled helpers', () => {
    const sp: Spring = { x: 0, v: 0, target: 1, prev: 0, config: SPRING_UI, precision: 0.001 };
    stepSpring(sp);
    expect(sp.v).toBeCloseTo(170 * FIXED_DT, 6);
    expect(isSettled(sp)).toBe(false);
  });
});
