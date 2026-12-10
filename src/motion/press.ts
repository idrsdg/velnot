import { createSpringSystem, SpringSystem, Spring, SPRING_PRESS } from './spring';

/**
 * Press squash for every real button in the app: pressed buttons shrink a few pixels and spring back.
 * One delegated listener; a spring per button, created on first press. Writes only the CSS `scale`
 * property, so React's inline `transform` is never touched. Opt out with data-press="off".
 */

/** Scale for a pressed element: shrinks by ~5px on its long side, never more than 6%, never less than 1.5%. */
export function pressScaleFor(width: number, height: number): number {
  const long = Math.max(width, height, 1);
  const shrink = Math.min(0.06, Math.max(0.015, 5 / long));
  return 1 - shrink;
}

const SELECTOR = 'button, [role="button"], [role="switch"]';

type Entry = { sys: SpringSystem; s: Spring; el: HTMLElement };

export function installPressSquash(doc: Document = document): () => void {
  const entries = new WeakMap<HTMLElement, Entry>();
  const pressed = new Set<Entry>();

  const entryFor = (el: HTMLElement): Entry => {
    let e = entries.get(el);
    if (!e) {
      const sys: SpringSystem = createSpringSystem({
        onFrame: (settled) => {
          const v = sys.value(s);
          if (settled && v === 1) el.style.removeProperty('scale');
          else el.style.setProperty('scale', v.toFixed(4));
        },
      });
      const s = sys.add(1, SPRING_PRESS, 0.0005);
      e = { sys, s, el };
      entries.set(el, e);
    }
    return e;
  };

  const target = (node: EventTarget | null): HTMLElement | null => {
    const el = (node as Element | null)?.closest?.(SELECTOR) as HTMLElement | null;
    if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
    if (el.closest('[data-press="off"]')) return null;
    return el;
  };

  const press = (el: HTMLElement) => {
    const e = entryFor(el);
    const r = el.getBoundingClientRect();
    e.sys.set(e.s, pressScaleFor(r.width, r.height));
    pressed.add(e);
  };
  const releaseAll = () => {
    pressed.forEach((e) => e.sys.set(e.s, 1));
    pressed.clear();
  };

  const onDown = (ev: PointerEvent) => {
    if (ev.button !== 0) return;
    const el = target(ev.target);
    if (el) press(el);
  };
  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.repeat || (ev.key !== ' ' && ev.key !== 'Enter')) return;
    const el = target(doc.activeElement);
    if (el) press(el);
  };
  const onKeyUp = (ev: KeyboardEvent) => {
    if (ev.key === ' ' || ev.key === 'Enter') releaseAll();
  };

  doc.addEventListener('pointerdown', onDown, true);
  doc.addEventListener('pointerup', releaseAll, true);
  doc.addEventListener('pointercancel', releaseAll, true);
  doc.addEventListener('keydown', onKeyDown, true);
  doc.addEventListener('keyup', onKeyUp, true);
  const win = doc.defaultView;
  win?.addEventListener('blur', releaseAll);
  return () => {
    doc.removeEventListener('pointerdown', onDown, true);
    doc.removeEventListener('pointerup', releaseAll, true);
    doc.removeEventListener('pointercancel', releaseAll, true);
    doc.removeEventListener('keydown', onKeyDown, true);
    doc.removeEventListener('keyup', onKeyUp, true);
    win?.removeEventListener('blur', releaseAll);
  };
}
