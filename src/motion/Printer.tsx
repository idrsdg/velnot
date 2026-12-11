import React, { useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion } from './spring';

/** Printer feed: lines per second and the longest the reveal may take (s). */
export const PRINT_LINES_PER_SEC = 18;
export const PRINT_MAX_SEC = 1.6;

/** Reveal progress (0..1) at time t, advanced in whole-line steps so the feed reads as a printer. */
export function printProgress(t: number, lines: number): number {
  if (lines <= 0) return 1;
  const dur = Math.min(PRINT_MAX_SEC, lines / PRINT_LINES_PER_SEC);
  const done = Math.floor((t / dur) * lines);
  return Math.min(1, done / lines);
}

/**
 * Transcript "printer": when the transcript arrives, a mask feeds away line by line from the top
 * while an orange print head rides its edge. Purely visual; the text underneath is there from the start
 * (screen readers and copy work immediately). Reduced motion shows the text at once.
 */
export default function Printer({ children, lineHeight = 22.75 }: { children: React.ReactNode; lineHeight?: number }) {
  const box = useRef<HTMLDivElement | null>(null);
  const mask = useRef<HTMLDivElement | null>(null);
  const head = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = box.current, m = mask.current, h = head.current;
    if (!el || !m || !h || prefersReducedMotion()) { if (m) m.style.display = 'none'; return; }
    const height = el.clientHeight;
    const lines = Math.max(1, Math.ceil(height / lineHeight));
    let start = 0, frame = 0;
    const draw = (p: number) => {
      const y = p * height;
      m.style.top = `${y}px`;
      h.style.transform = `translateY(${y}px)`;
      h.style.opacity = p >= 1 ? '0' : '1';
      if (p >= 1) m.style.display = 'none';
    };
    draw(0);
    const tick = (now: number) => {
      if (!start) start = now;
      const p = printProgress((now - start) / 1000, lines);
      draw(p);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="printer" ref={box}>
      {children}
      <div className="printer-mask" ref={mask} aria-hidden="true" />
      <div className="printer-head" ref={head} aria-hidden="true" />
    </div>
  );
}
