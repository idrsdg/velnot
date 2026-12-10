/**
 * Audio level → ring motion (pure, no DOM). The record button's ring follows the result through a spring,
 * so these functions only decide *where* the ring wants to be, never how it gets there.
 */

/** Floor/ceiling of the level meter in dBFS: quieter than FLOOR reads 0, louder than CEIL reads 1. */
export const LEVEL_FLOOR_DB = -54;
export const LEVEL_CEIL_DB = -8;

/** RMS of an AnalyserNode time-domain byte buffer (128 = silence), in 0..1. */
export function rmsFromTimeDomain(bytes: ArrayLike<number>): number {
  const n = bytes.length;
  if (!n) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = (bytes[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / n);
}

/** Map RMS (0..1) to a perceptual 0..1 level on a dB scale, so speech moves the ring and room noise doesn't. */
export function levelFromRms(rms: number): number {
  if (!(rms > 0)) return 0;
  const db = 20 * Math.log10(rms);
  const t = (db - LEVEL_FLOOR_DB) / (LEVEL_CEIL_DB - LEVEL_FLOOR_DB);
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

/** Ring geometry for a level: how far it grows past the disc and how visible it is. */
export function ringForLevel(level: number): { scale: number; opacity: number } {
  const l = level <= 0 ? 0 : level >= 1 ? 1 : level;
  return { scale: 1 + 0.34 * l, opacity: 0.18 + 0.62 * l };
}

/** Drop leading symbols/emoji from a translated label ("⏺  Start" → "Start"); the disc already shows the glyph. */
export function stripLeadingSymbols(label: string): string {
  return label.replace(/^[^\p{L}\p{N}]+/u, '');
}
