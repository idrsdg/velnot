import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clamp, lerp } from './spring';
import { useSpring, useSpringSystem } from './react';

/**
 * Modal dialog in Velnot's one glass material: the app behind is blurred through the backdrop, the sheet
 * is translucent with a thin rim and a specular top edge. The sheet opens in place (slight rise + scale)
 * on a spring and springs out before unmounting. Esc closes; focus moves in and is restored on close.
 */
export default function Dialog({ open, onClose, onExited, children, width = 480, labelledBy, zIndex = 200 }: {
  open: boolean;
  onClose?: () => void;
  /** Called after the close motion has settled and the dialog is gone. */
  onExited?: () => void;
  children: React.ReactNode;
  width?: number;
  labelledBy?: string;
  zIndex?: number;
}) {
  const [mounted, setMounted] = useState(open);
  const overlay = useRef<HTMLDivElement | null>(null);
  const sheet = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const restore = useRef<HTMLElement | null>(null);

  const paint = (v: number) => {
    if (overlay.current) {
      overlay.current.style.opacity = String(clamp(v));
      overlay.current.style.pointerEvents = openRef.current ? '' : 'none';
    }
    if (sheet.current) {
      sheet.current.style.transform = v >= 1 ? '' : `translate3d(0, ${lerp(14, 0, v).toFixed(2)}px, 0) scale(${lerp(0.96, 1, v).toFixed(4)})`;
    }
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

  useLayoutEffect(() => {
    if (!(mounted && open)) return;
    paint(sys.value(p));
    sys.set(p, 1);
    restore.current = document.activeElement as HTMLElement | null;
    const first = sheet.current?.querySelector<HTMLElement>('input, button:not([disabled]), [tabindex]:not([tabindex="-1"])');
    first?.focus({ preventScroll: true });
  }, [mounted, open]);

  useEffect(() => {
    if (mounted) return;
    restore.current?.focus?.({ preventScroll: true });
    restore.current = null;
  }, [mounted]);

  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted) return null;
  return (
    <div ref={overlay} className="vn-glass-overlay" style={{ zIndex, opacity: 0 }}>
      <div ref={sheet} className="vn-glass-sheet" role="dialog" aria-modal="true" aria-labelledby={labelledBy} style={{ width: `min(${width}px, 90vw)` }}>
        {children}
      </div>
    </div>
  );
}
