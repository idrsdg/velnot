// Free plan: a fixed number of meeting transcriptions per local calendar day.
// Pure logic (no Electron, no storage) so it can be unit tested; license.ts wires it to settings.
//
// Unit = one meeting transcription (one stopped recording that gets transcribed), not minutes:
// the app already counts per meeting, while minutes are only metered server-side for paid keys.

export const FREE_DAILY_LIMIT = 2;

export interface FreeDayState {
  /** Local calendar day the counter belongs to, YYYY-MM-DD. */
  day: string;
  /** Meeting transcriptions started on that day. */
  used: number;
}

export function localDay(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** The counter for today: a stored state from an earlier day starts again at zero. */
export function todayState(stored: Partial<FreeDayState> | null | undefined, now: Date): FreeDayState {
  const day = localDay(now);
  const used = Number(stored?.used);
  if (!stored || stored.day !== day || !Number.isFinite(used) || used < 0) return { day, used: 0 };
  return { day, used: Math.floor(used) };
}

export function remainingToday(state: FreeDayState, limit = FREE_DAILY_LIMIT): number {
  return Math.max(0, limit - state.used);
}

/** Uses one transcription if any are left today. Never goes past the limit. */
export function consumeOne(
  stored: Partial<FreeDayState> | null | undefined,
  now: Date,
  limit = FREE_DAILY_LIMIT,
): { ok: boolean; state: FreeDayState; remaining: number } {
  const state = todayState(stored, now);
  if (state.used >= limit) return { ok: false, state, remaining: 0 };
  const next = { day: state.day, used: state.used + 1 };
  return { ok: true, state: next, remaining: remainingToday(next, limit) };
}
