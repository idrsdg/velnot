/**
 * Plain-JS port of the motion-kit spring (same algorithm as the app's src/motion/spring.ts).
 * Same algorithm: fixed 1/120 s step + interpolation, interruptible (velocity kept), reduced motion settles
 * instantly, loop stops when everything is settled. No changes in behaviour, only types removed.
 * One addition for the landing: `onStep(dt)` hook runs inside every fixed step, so non-spring physics
 * (reel angle integration, VU ballistics, synthetic speech) share the exact same clock.
 */
(function (global) {
  // QA hook (?qa=1): headless screenshot tabs are 'hidden' and get no animation frames; tick on a timer instead.
  if (/[?&]qa=1/.test(location.search) && document.visibilityState === 'hidden') {
    global.requestAnimationFrame = function (cb) { return setTimeout(function () { cb(performance.now()); }, 90); };
    global.cancelAnimationFrame = function (id) { clearTimeout(id); };
  }
  const SPRING_UI = { stiffness: 170, damping: 18 };
  const SPRING_SOFT = { stiffness: 90, damping: 14 };
  const FIXED_DT = 1 / 120;
  const MAX_FRAME = 0.1;
  const NOMINAL_FRAME = 1 / 60;

  function stepSpring(s, dt = FIXED_DT) {
    const mass = s.config.mass ?? 1;
    const accel = (-s.config.stiffness * (s.x - s.target) - s.config.damping * s.v) / mass;
    s.prev = s.x;
    s.v += accel * dt;
    s.x += s.v * dt;
  }
  function isSettled(s) {
    return Math.abs(s.x - s.target) < s.precision && Math.abs(s.v) < s.precision * 10;
  }
  function prefersReducedMotion() {
    if (/[?&]rm=1/.test(location.search)) return true; // test hook: force reduced motion
    return typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)').matches : false;
  }

  function createSpringSystem(opts) {
    const springs = [];
    const reduced = opts.reducedMotion ?? prefersReducedMotion;
    let frame = null, last = null, acc = 0, dirty = false;
    const settle = (s) => { s.x = s.target; s.prev = s.target; s.v = 0; };

    function advance(seconds) {
      acc += Math.min(Math.max(seconds, 0), MAX_FRAME);
      let keep = false;
      while (acc >= FIXED_DT) {
        if (opts.onStep && opts.onStep(FIXED_DT)) keep = true;
        for (const s of springs) stepSpring(s, FIXED_DT);
        acc -= FIXED_DT;
      }
      let active = keep || (opts.isBusy ? opts.isBusy() : false);
      for (const s of springs) {
        if (isSettled(s)) settle(s);
        else active = true;
      }
      if (!active) acc = 0;
      return active;
    }
    function tick(timeMs) {
      frame = null;
      const dt = last == null ? NOMINAL_FRAME : (timeMs - last) / 1000;
      last = timeMs;
      dirty = false;
      let active = advance(dt);
      opts.onFrame(!active);
      if (dirty) active = true;
      if (active) wake();
      else last = null;
    }
    function wake() {
      if (frame != null) return;
      frame = requestAnimationFrame(tick);
    }
    return {
      add(initial, config = SPRING_UI, precision = 0.001) {
        const s = { x: initial, v: 0, target: initial, prev: initial, config, precision };
        springs.push(s);
        return s;
      },
      set(s, target) { s.target = target; if (reduced()) settle(s); dirty = true; wake(); },
      jump(s, value) { s.target = value; settle(s); dirty = true; wake(); },
      value: (s) => s.prev + (s.x - s.prev) * Math.min(1, acc / FIXED_DT),
      advance,
      wake,
      get running() { return frame != null; },
      stop() { if (frame != null) cancelAnimationFrame(frame); frame = null; last = null; },
    };
  }

  global.Spring = { SPRING_UI, SPRING_SOFT, FIXED_DT, createSpringSystem, prefersReducedMotion, stepSpring, isSettled };
})(window);
