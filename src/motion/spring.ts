/**
 * Spring — the single motion source for the renderer (port of the approved motion-kit spring).
 *
 * Rules:
 *  - Fixed timestep (1/120 s). Motion is never driven by raw requestAnimationFrame deltas: 60 Hz and 120 Hz
 *    screens follow the same path; the remainder between frames is drawn by linear interpolation (alpha).
 *  - Interruptible: a new target mid-flight keeps position AND velocity (no jump).
 *  - prefers-reduced-motion: settles on the target instantly.
 *  - When everything is settled the frame loop stops (no work while idle; hidden windows get no frames,
 *    and the first frame back is capped by MAX_FRAME).
 *
 * Pure module: touches the DOM only through the default scheduler and matchMedia, at call time
 * (tests pass fakes).
 */
export type SpringConfig = { stiffness: number; damping: number; mass?: number };

/** UI elements (panels, menus, toggles): quick, slight overshoot. */
export const SPRING_UI: SpringConfig = { stiffness: 170, damping: 18 };
/** Large objects (list column, nav indicator travel): softer. */
export const SPRING_SOFT: SpringConfig = { stiffness: 90, damping: 14 };
/** Press squash on buttons: a little bouncier, overshoot stays sub-pixel at the squash amounts used. */
export const SPRING_PRESS: SpringConfig = { stiffness: 170, damping: 12 };

export const FIXED_DT = 1 / 120;
/** Longest time (s) processed in one frame, so a returning window doesn't fling springs forward. */
export const MAX_FRAME = 0.1;
const NOMINAL_FRAME = 1 / 60;

export type Spring = {
  /** Physics position (last fixed step). Draw with `SpringSystem.value`. */
  x: number;
  v: number;
  target: number;
  /** Position of the previous step (for interpolation). */
  prev: number;
  config: SpringConfig;
  /** Rest threshold: distance to target and velocity below this count as settled. */
  precision: number;
};

export type Scheduler = { request: (cb: (timeMs: number) => void) => number; cancel: (id: number) => void };

/** One fixed step, semi-implicit Euler (stable because dt is small and constant). */
export function stepSpring(s: Spring, dt: number = FIXED_DT): void {
  const mass = s.config.mass ?? 1;
  const accel = (-s.config.stiffness * (s.x - s.target) - s.config.damping * s.v) / mass;
  s.prev = s.x;
  s.v += accel * dt;
  s.x += s.v * dt;
}

export function isSettled(s: Spring): boolean {
  return Math.abs(s.x - s.target) < s.precision && Math.abs(s.v) < s.precision * 10;
}

/** Has the user asked for reduced motion (read on every call; false outside a browser). */
export function prefersReducedMotion(): boolean {
  const mm = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
  return typeof mm === 'function' ? mm.call(globalThis, '(prefers-reduced-motion: reduce)').matches : false;
}

function defaultScheduler(): Scheduler {
  const g = globalThis as { requestAnimationFrame?: (cb: (t: number) => void) => number; cancelAnimationFrame?: (id: number) => void };
  return {
    request: (cb) => (g.requestAnimationFrame ? g.requestAnimationFrame(cb) : 0),
    cancel: (id) => g.cancelAnimationFrame?.(id),
  };
}

export type SpringSystem = {
  /** New spring (at rest). */
  add: (initial: number, config?: SpringConfig, precision?: number) => Spring;
  /** New target: position and velocity are kept; with reduced motion it settles at once. */
  set: (s: Spring, target: number) => void;
  /** Place without motion (measurement changed, first layout). */
  jump: (s: Spring, value: number) => void;
  /** Value to draw (interpolated between the last two steps). */
  value: (s: Spring) => number;
  /** Advance time in fixed steps; true while anything still moves. (The loop and tests share this path.) */
  advance: (seconds: number) => boolean;
  /** Is the frame loop running. */
  readonly running: boolean;
  /** Stop the loop (on unmount). */
  stop: () => void;
};

/**
 * A component's springs + one frame loop. `onFrame(settled)` is called once per drawn frame; `set` may be
 * called from inside it (chained / sampled targets) and the loop keeps going for the new target.
 */
export function createSpringSystem(opts: { onFrame: (settled: boolean) => void; scheduler?: Scheduler; reducedMotion?: () => boolean }): SpringSystem {
  const springs: Spring[] = [];
  const reduced = opts.reducedMotion ?? prefersReducedMotion;
  let scheduler: Scheduler | null = opts.scheduler ?? null;
  let frame: number | null = null;
  let last: number | null = null;
  let acc = 0;
  let dirty = false;

  const settle = (s: Spring) => { s.x = s.target; s.prev = s.target; s.v = 0; };

  function advance(seconds: number): boolean {
    acc += Math.min(Math.max(seconds, 0), MAX_FRAME);
    while (acc >= FIXED_DT) {
      for (const s of springs) stepSpring(s, FIXED_DT);
      acc -= FIXED_DT;
    }
    let active = false;
    for (const s of springs) {
      if (isSettled(s)) settle(s);
      else active = true;
    }
    if (!active) acc = 0;
    return active;
  }

  function tick(timeMs: number) {
    frame = null;
    const dt = last == null ? NOMINAL_FRAME : (timeMs - last) / 1000;
    last = timeMs;
    dirty = false;
    let active = advance(dt);
    opts.onFrame(!active);
    // A new target set inside onFrame (chain / sampling) keeps the loop alive.
    if (dirty) active = true;
    if (active) wake();
    else last = null;
  }

  function wake() {
    if (frame != null) return;
    scheduler ??= defaultScheduler();
    frame = scheduler.request(tick);
  }

  return {
    add(initial, config = SPRING_UI, precision = 0.001) {
      const s: Spring = { x: initial, v: 0, target: initial, prev: initial, config, precision };
      springs.push(s);
      return s;
    },
    set(s, target) {
      s.target = target;
      if (reduced()) settle(s);
      dirty = true;
      wake();
    },
    jump(s, value) {
      s.target = value;
      settle(s);
      dirty = true;
      wake();
    },
    value: (s) => s.prev + (s.x - s.prev) * Math.min(1, acc / FIXED_DT),
    advance,
    get running() { return frame != null; },
    stop() {
      if (frame != null) scheduler?.cancel(frame);
      frame = null;
      last = null;
    },
  };
}

/** Linear interpolation helper used by the motion components. */
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Clamp to [lo, hi]. */
export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
