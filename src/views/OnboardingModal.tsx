import React, { useEffect, useRef, useState } from 'react';
import { useT } from '../LanguageContext';
import Dialog from '../motion/Dialog';
import { AutoHeight, useSpring, useSpringSystem } from '../motion/react';

const FEATURE_STEPS = [
  { icon: '🎙', accentColor: 'var(--accent)', bgColor: 'rgba(236,233,227,0.12)' },
  { icon: '✨', accentColor: 'var(--ink-2)', bgColor: 'rgba(236,233,227,0.08)' },
  { icon: '📑', accentColor: 'var(--ok)', bgColor: 'rgba(169,216,181,0.12)' },
];

const TOTAL_STEPS = 5; // welcome + 3 features + finish
/** Distance between progress dots (6px dot + gap); the travelling pill moves by this per step. */
const DOT_STEP = 16;

export default function OnboardingModal({ onDone }: { onDone: () => void }) {
  const { t } = useT();
  const ob = t.onboarding;
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(true);

  const isLast = step === TOTAL_STEPS - 1;

  // One spring carries the tour position: the step content slides in from the side it comes from and the
  // progress pill travels between the dots (same node, no fade-out/fade-in).
  const content = useRef<HTMLDivElement | null>(null);
  const pill = useRef<HTMLDivElement | null>(null);
  const stepRef = useRef(step);
  stepRef.current = step;
  const sys = useSpringSystem((s) => {
    const v = s.value(pos);
    const d = stepRef.current - v;
    if (content.current) {
      content.current.style.transform = Math.abs(d) < 0.001 ? '' : `translate3d(${(d * 36).toFixed(2)}px, 0, 0)`;
      content.current.style.opacity = (1 - Math.min(1, Math.abs(d)) * 0.85).toFixed(3);
    }
    if (pill.current) pill.current.style.transform = `translate3d(${(v * DOT_STEP).toFixed(2)}px, 0, 0)`;
  });
  const pos = useSpring(sys, 0);

  const navigate = (next: number) => {
    if (next < 0 || next >= TOTAL_STEPS) return;
    setStep(next);
    sys.set(pos, next);
  };

  // Close springs the dialog out, then reports done (Dialog.onExited).
  const finish = () => setOpen(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') navigate(stepRef.current + 1);
      if (e.key === 'ArrowLeft') navigate(stepRef.current - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const titles = [
    ob.tourWelcomeTitle,
    ob.tourStep1Title, ob.tourStep2Title, ob.tourStep3Title,
    ob.tourFinishTitle,
  ];
  const descs = [
    ob.tourWelcomeDesc,
    ob.tourStep1Desc, ob.tourStep2Desc, ob.tourStep3Desc,
    ob.tourFinishDesc,
  ];

  const isWelcome = step === 0;
  const isFinish = step === TOTAL_STEPS - 1;
  const featureData = (step >= 1 && step <= 3) ? FEATURE_STEPS[step - 1] : null;

  return (
    <Dialog open={open} onClose={finish} onExited={onDone} width={460} zIndex={9999} labelledBy="vn-tour-title">
      {/* Steps differ in height: the sheet grows/shrinks on a spring instead of snapping. */}
      <AutoHeight>
      <div style={{
        position: 'relative',
        padding: '44px 44px 36px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0',
      }}>

        {/* Skip button */}
        {!isLast && (
          <button
            onClick={finish}
            style={{
              position: 'absolute', top: '16px', right: '18px',
              background: 'transparent', border: 'none',
              color: 'var(--ink-3)', fontSize: '12px', cursor: 'pointer',
              padding: '5px 10px', borderRadius: '6px',
              transition: 'color 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.color = 'var(--ink-2)')}
            onMouseLeave={e => (e.currentTarget.style.color = 'var(--ink-3)')}
          >
            {ob.skip}
          </button>
        )}

        <div ref={content} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
        {/* Icon / Visual */}
        {isWelcome && (
          <div style={{
            width: '68px', height: '68px', borderRadius: '18px',
            background: 'var(--accent)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '30px', marginBottom: '24px',
            boxShadow: '0 8px 24px rgba(236,233,227,0.35)',
          }}>
            🎙
          </div>
        )}

        {featureData && (
          <div style={{
            width: '88px', height: '88px', borderRadius: '22px',
            background: featureData.bgColor,
            border: `1px solid ${featureData.accentColor}30`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '40px', marginBottom: '24px',
          }}>
            {featureData.icon}
          </div>
        )}

        {isFinish && (
          <div style={{ fontSize: '56px', marginBottom: '20px', lineHeight: 1 }}>
            🚀
          </div>
        )}

        {/* Title */}
        <h2 id="vn-tour-title" style={{
          margin: '0 0 12px',
          fontSize: isWelcome || isFinish ? '22px' : '20px',
          fontWeight: 700,
          color: 'var(--ink)',
          textAlign: 'center',
          lineHeight: 1.3,
        }}>
          {titles[step]}
        </h2>

        {/* Description */}
        <p style={{
          margin: '0 0 32px',
          fontSize: '14px',
          color: 'var(--ink-3)',
          lineHeight: '1.65',
          textAlign: 'center',
          maxWidth: '340px',
        }}>
          {descs[step]}
        </p>
        </div>

        {/* Progress dots */}
        <div aria-hidden="true" style={{ position: 'relative', display: 'flex', gap: `${DOT_STEP - 6}px`, marginBottom: '28px' }}>
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <div key={i} style={{ height: '6px', width: '6px', borderRadius: '3px', background: 'rgba(255,255,255,0.12)' }} />
          ))}
          <div ref={pill} style={{ position: 'absolute', left: '-6px', top: 0, width: '18px', height: '6px', borderRadius: '3px', background: 'var(--accent)' }} />
        </div>

        {/* CTA Button */}
        <button
          onClick={isLast ? finish : () => navigate(step + 1)}
          style={{
            padding: '13px 48px',
            borderRadius: '12px',
            border: 'none',
            background: 'var(--accent)',
            color: 'var(--on-accent)',
            fontSize: '15px',
            fontWeight: 600,
            cursor: 'pointer',
            boxShadow: '0 6px 20px rgba(236,233,227,0.35)',
            transition: 'opacity 0.15s',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.opacity = '0.9'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.opacity = '1'; }}
        >
          {isLast ? ob.getStarted : ob.next}
        </button>
      </div>
      </AutoHeight>
    </Dialog>
  );
}
