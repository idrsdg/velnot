import React, { useEffect, useRef } from 'react';
import { lerp } from './spring';
import { useSpring, useSpringSystem } from './react';

/**
 * On/off switch: a real <button role="switch">. The knob travels on a spring and stretches a little
 * while pressed (it reads as something you push, not a checkbox that blinks).
 */
export default function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  const knob = useRef<HTMLSpanElement | null>(null);
  const sys = useSpringSystem((s) => {
    const k = s.value(pos);
    const w = s.value(stretch);
    if (knob.current) {
      knob.current.style.width = `${(18 + w).toFixed(2)}px`;
      // Keep the stretched knob inside the track: it grows towards the centre.
      knob.current.style.transform = `translateX(${lerp(0, 20, k) - w * k}px)`;
    }
  });
  const pos = useSpring(sys, checked ? 1 : 0);
  const stretch = useSpring(sys, 0);

  useEffect(() => { sys.set(pos, checked ? 1 : 0); }, [checked]);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-press="off"
      className="vn-switch"
      data-on={checked ? 'true' : 'false'}
      onClick={() => onChange(!checked)}
      onPointerDown={e => { if (e.button === 0) sys.set(stretch, 4); }}
      onPointerUp={() => sys.set(stretch, 0)}
      onPointerLeave={() => sys.set(stretch, 0)}
      onKeyDown={e => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) sys.set(stretch, 4); }}
      onKeyUp={() => sys.set(stretch, 0)}
      onBlur={() => sys.set(stretch, 0)}
    >
      <span ref={knob} className="vn-switch-knob" style={{ transform: `translateX(${checked ? 20 : 0}px)` }} />
    </button>
  );
}
