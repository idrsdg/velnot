import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createSpringSystem, Spring, SpringConfig, SpringSystem, SPRING_SOFT, SPRING_UI, clamp, lerp } from './spring';

/**
 * One spring system per component, stopped on unmount. `onFrame` always sees the latest closure.
 */
export function useSpringSystem(onFrame: (sys: SpringSystem, settled: boolean) => void): SpringSystem {
  const cb = useRef(onFrame);
  cb.current = onFrame;
  const ref = useRef<SpringSystem | null>(null);
  if (!ref.current) {
    const sys: SpringSystem = createSpringSystem({ onFrame: (settled) => cb.current(sys, settled) });
    ref.current = sys;
  }
  useEffect(() => () => ref.current?.stop(), []);
  return ref.current;
}

/** A spring owned by a system, created once. */
export function useSpring(sys: SpringSystem, initial: number, config: SpringConfig = SPRING_UI, precision?: number): Spring {
  const ref = useRef<Spring | null>(null);
  if (!ref.current) ref.current = sys.add(initial, config, precision);
  return ref.current;
}

export type PopFrom = { scale?: number; x?: number; y?: number };

type PopProps = {
  open: boolean;
  children: React.ReactNode;
  /** Where the panel comes from: it opens in place, growing from its anchor. */
  from?: PopFrom;
  origin?: string;
  style?: React.CSSProperties;
  className?: string;
  /** Called once the close motion has settled and the panel is unmounted. */
  onExited?: () => void;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'style' | 'className' | 'children'>;

/**
 * Panel that opens in place with a spring (opacity + small scale/offset from its anchor) and springs back
 * out before unmounting. Interruptible: toggling mid-flight reverses from the current state.
 * At rest the transform is cleared so position:fixed descendants keep the viewport as containing block.
 */
export function Pop({ open, children, from, origin = '50% 0%', style, className, onExited, ...rest }: PopProps) {
  const [mounted, setMounted] = useState(open);
  const el = useRef<HTMLDivElement | null>(null);
  const f = { scale: from?.scale ?? 0.96, x: from?.x ?? 0, y: from?.y ?? -4 };
  const openRef = useRef(open);
  openRef.current = open;

  const paint = (p: number) => {
    const node = el.current;
    if (!node) return;
    if (p >= 1) {
      node.style.opacity = '';
      node.style.transform = '';
    } else {
      node.style.opacity = String(clamp(p));
      node.style.transform = `translate3d(${lerp(f.x, 0, p).toFixed(2)}px, ${lerp(f.y, 0, p).toFixed(2)}px, 0) scale(${lerp(f.scale, 1, p).toFixed(4)})`;
    }
    node.style.pointerEvents = openRef.current ? '' : 'none';
  };

  const sys = useSpringSystem((s, settled) => {
    const v = s.value(p);
    paint(v);
    if (settled && !openRef.current && v <= 0) {
      setMounted(false);
      onExited?.();
    }
  });
  const p = useSpring(sys, 0);

  useEffect(() => {
    if (open) setMounted(true);
    else if (mounted) sys.set(p, 0);
  }, [open]);

  // First paint of a newly mounted panel starts at 0, then springs to 1 (no flash of the final state).
  useLayoutEffect(() => {
    if (mounted && open) {
      paint(sys.value(p));
      sys.set(p, 1);
    }
  }, [mounted, open]);

  if (!mounted) return null;
  return (
    <div ref={el} className={className} style={{ transformOrigin: origin, ...style }} {...rest}>
      {children}
    </div>
  );
}

/** Content that settles into place when it first appears (opacity + short rise). */
export function Reveal({ children, style, y = 8, className }: { children: React.ReactNode; style?: React.CSSProperties; y?: number; className?: string }) {
  return (
    <Pop open from={{ scale: 1, y }} style={style} className={className}>
      {children}
    </Pop>
  );
}

/**
 * Container whose height follows its content on a spring (90/14: it is a large surface), so a panel
 * that gains or loses rows grows/shrinks instead of snapping and shoving its neighbours.
 * The inner content is measured with ResizeObserver (delivered after layout, before paint).
 */
export function AutoHeight({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  const outer = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const placed = useRef(false);
  const sys = useSpringSystem((s) => {
    if (outer.current) outer.current.style.height = `${Math.max(0, s.value(h)).toFixed(2)}px`;
  });
  const h = useSpring(sys, 0, SPRING_SOFT, 0.25);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = () => {
      const next = el.offsetHeight;
      if (!placed.current) {
        placed.current = true;
        sys.jump(h, next);
        if (outer.current) outer.current.style.height = `${next}px`;
      } else if (Math.abs(h.target - next) > 0.5) {
        sys.set(h, next);
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outer} style={{ overflow: 'hidden', ...style }}>
      <div ref={inner} style={{ display: 'flow-root' }}>{children}</div>
    </div>
  );
}
