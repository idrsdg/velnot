/**
 * VU ballistics for the recording instrument (pure, no DOM).
 *
 * The input level (0..1 from `levelFromRms`, i.e. the real analyser RMS on a dB scale) goes through an
 * envelope follower with a fast attack and a slow release; the needle then follows the envelope through
 * its own spring (90/14), which gives it the mass and slight overshoot of a moving-coil meter.
 */
import type { SpringConfig } from './spring';

/** Needle mass: 90/14 (zeta ≈ 0.74, a small overshoot). */
export const SPRING_NEEDLE: SpringConfig = { stiffness: 90, damping: 14 };
/** Envelope attack / release time constants (s). */
export const VU_ATTACK = 0.012;
export const VU_RELEASE = 0.55;
/** Level bars: release time constant and how long a peak segment holds (s). */
export const BAR_RELEASE = 0.16;
export const PEAK_HOLD = 0.9;
export const BAR_SEGMENTS = 40;
/** Half of the needle's swing in degrees. */
export const VU_SPAN = 47;

/** One envelope step: rises with the attack constant, falls with the release constant. */
export function envelopeStep(env: number, level: number, dt: number): number {
  const tau = level > env ? VU_ATTACK : VU_RELEASE;
  return env + (level - env) * (1 - Math.exp(-dt / tau));
}

/** Scale position (0..1) of a VU mark: the scale is linear in voltage, +3 VU is full scale. */
export function posOf(db: number): number {
  return Math.pow(10, db / 20) / 1.4125;
}

/** Needle angle in degrees (0 = straight up) for a scale position. */
export function angleOf(pos: number): number {
  return -VU_SPAN + 2 * VU_SPAN * pos;
}

/** Where the needle wants to be for an envelope value; never pinned hard past the end stop. */
export function needleTarget(env: number): number {
  const e = env <= 0 ? 0 : env;
  return Math.min(1.06, e * 0.95);
}

/** Fast bar follower: jumps up at once, falls with BAR_RELEASE. */
export function barStep(bar: number, level: number, dt: number): number {
  return level > bar ? level : bar + (level - bar) * (1 - Math.exp(-dt / BAR_RELEASE));
}

/** Peak-hold segment: holds the highest bar value for PEAK_HOLD, then drops slowly. */
export function peakStep(peak: number, hold: number, bar: number, dt: number): { peak: number; hold: number } {
  if (bar >= peak) return { peak: bar, hold: PEAK_HOLD };
  const h = hold - dt;
  return h >= 0 ? { peak, hold: h } : { peak: Math.max(bar, peak - dt * 0.5), hold: h };
}

/** Lit segment count (0..BAR_SEGMENTS) for a 0..1 level. */
export function litSegments(level: number): number {
  const l = level <= 0 ? 0 : level >= 1 ? 1 : level;
  return Math.round(l * BAR_SEGMENTS);
}

/** 00:00:00 clock for the instrument's display. */
export function fmtClock(totalSec: number): string {
  const t = Math.max(0, Math.floor(totalSec));
  return [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
