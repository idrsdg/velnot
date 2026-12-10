import React, { useEffect, useRef } from 'react';
import { SPRING_PRESS, SPRING_UI, lerp } from './spring';
import { useSpring, useSpringSystem } from './react';
import { ringForLevel, stripLeadingSymbols } from './level';

export type RecordMode = 'idle' | 'recording' | 'busy';

/**
 * Velnot's one signature interaction: the record button and its live level ring.
 *  - The disc squashes when pressed and springs back (its own spring, so it opts out of the global squash).
 *  - The glyph morphs dot → stop-square when recording starts (same node, no cross-fade).
 *  - While recording, the ring follows the input level through a spring: speech breathes it outward,
 *    silence lets it settle back onto the disc. Levels are sampled once per drawn frame.
 * It is one real <button>; its visible label is its accessible name.
 */
export default function RecordButton({ mode, label, onClick, readLevel }: {
  mode: RecordMode;
  label: string;
  onClick: () => void;
  /** Current input level 0..1 (only read while recording). */
  readLevel?: () => number;
}) {
  const ring = useRef<HTMLSpanElement | null>(null);
  const disc = useRef<HTMLSpanElement | null>(null);
  const glyph = useRef<HTMLSpanElement | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const readRef = useRef(readLevel);
  readRef.current = readLevel;

  const sys = useSpringSystem((s) => {
    if (modeRef.current === 'recording' && readRef.current) s.set(level, readRef.current());
    const m = s.value(morph);
    const { scale, opacity } = ringForLevel(s.value(level));
    if (ring.current) {
      ring.current.style.transform = `scale(${scale.toFixed(4)})`;
      ring.current.style.opacity = (opacity * Math.max(0, Math.min(1, m))).toFixed(3);
    }
    if (disc.current) disc.current.style.transform = `scale(${s.value(press).toFixed(4)})`;
    if (glyph.current) {
      const size = lerp(26, 22, m);
      glyph.current.style.width = `${size.toFixed(2)}px`;
      glyph.current.style.height = `${size.toFixed(2)}px`;
      glyph.current.style.borderRadius = `${lerp(13, 5, m).toFixed(2)}px`;
    }
  });
  const press = useSpring(sys, 1, SPRING_PRESS, 0.0005);
  const level = useSpring(sys, 0, SPRING_UI);
  const morph = useSpring(sys, mode === 'recording' ? 1 : 0, SPRING_UI);

  useEffect(() => {
    sys.set(morph, mode === 'recording' ? 1 : 0);
    if (mode !== 'recording') sys.set(level, 0);
  }, [mode]);

  const disabled = mode === 'busy';
  const down = () => { if (!disabled) sys.set(press, 0.92); };
  const up = () => sys.set(press, 1);

  return (
    <button
      type="button"
      className="vn-rec"
      data-mode={mode}
      data-press="off"
      disabled={disabled}
      onClick={onClick}
      onPointerDown={e => { if (e.button === 0) down(); }}
      onPointerUp={up}
      onPointerLeave={up}
      onPointerCancel={up}
      onKeyDown={e => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) down(); }}
      onKeyUp={up}
      onBlur={up}
    >
      <span className="vn-rec-stage" aria-hidden="true">
        <span ref={ring} className="vn-rec-ring" style={{ opacity: 0 }} />
        <span ref={disc} className="vn-rec-disc">
          <span ref={glyph} className="vn-rec-glyph" />
        </span>
      </span>
      <span className="vn-rec-label">{stripLeadingSymbols(label)}</span>
    </button>
  );
}
