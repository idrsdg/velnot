import { describe, expect, it } from 'vitest';
import { FREE_DAILY_LIMIT, consumeOne, localDay, remainingToday, todayState } from './freePlan';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0, 0);

describe('free plan daily limit', () => {
  it('defaults to 2 meeting transcriptions a day', () => {
    expect(FREE_DAILY_LIMIT).toBe(2);
  });

  it('uses the local calendar day', () => {
    expect(localDay(at(2026, 3, 7, 0))).toBe('2026-03-07');
    expect(localDay(at(2026, 12, 31, 23))).toBe('2026-12-31');
  });

  it('starts a fresh day at zero', () => {
    expect(todayState(null, at(2026, 5, 1))).toEqual({ day: '2026-05-01', used: 0 });
    expect(todayState({ day: '2026-04-30', used: 2 }, at(2026, 5, 1))).toEqual({ day: '2026-05-01', used: 0 });
  });

  it('ignores a broken stored counter', () => {
    expect(todayState({ day: '2026-05-01', used: Number.NaN }, at(2026, 5, 1)).used).toBe(0);
    expect(todayState({ day: '2026-05-01', used: -3 }, at(2026, 5, 1)).used).toBe(0);
  });

  it('allows exactly the limit, then refuses', () => {
    const now = at(2026, 5, 1);
    const a = consumeOne(null, now);
    expect(a).toMatchObject({ ok: true, remaining: 1, state: { used: 1 } });
    const b = consumeOne(a.state, now);
    expect(b).toMatchObject({ ok: true, remaining: 0, state: { used: 2 } });
    const c = consumeOne(b.state, now);
    expect(c).toMatchObject({ ok: false, remaining: 0, state: { used: 2 } });
  });

  it('resets after midnight', () => {
    const full = { day: '2026-05-01', used: 2 };
    expect(consumeOne(full, at(2026, 5, 1, 23)).ok).toBe(false);
    expect(consumeOne(full, at(2026, 5, 2, 0))).toMatchObject({ ok: true, remaining: 1 });
  });

  it('reports what is left', () => {
    expect(remainingToday({ day: 'x', used: 0 })).toBe(2);
    expect(remainingToday({ day: 'x', used: 5 })).toBe(0);
    expect(remainingToday({ day: 'x', used: 1 }, 3)).toBe(2);
  });
});
