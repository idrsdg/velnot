import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import RecordingView from './views/RecordingView';
import HistoryView from './views/HistoryView';
import SettingsView from './views/SettingsView';
import LicenseView from './views/LicenseView';
import OnboardingModal from './views/OnboardingModal';
import { LanguageProvider, useT } from './LanguageContext';
import { LANGUAGES, Lang } from './i18n';
import type { LicenseStatus } from './types/api';
import { Pop, Reveal, useSpring, useSpringSystem } from './motion/react';

type View = 'recording' | 'history' | 'settings' | 'license';

function AppInner() {
  const { t, lang, setLang } = useT();
  const [activeView, setActiveView] = useState<View>('recording');
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | null>(null);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showTour, setShowTour] = useState(false);

  const refreshLicense = async () => {
    const status = await window.api.getLicenseStatus();
    setLicenseStatus(status);
    return status;
  };

  useEffect(() => {
    window.api.getSetting('onboarding_done').then(done => {
      if (!done) setShowTour(true);
    });
    refreshLicense();
  }, []);

  useEffect(() => {
    return window.api.onMenuNavigate((view: string) => {
      if (view === 'recording' || view === 'history' || view === 'settings' || view === 'license') {
        setActiveView(view as View);
      }
    });
  }, []);

  useEffect(() => {
    const unsub = window.api.onAuthLogin?.(() => {
      refreshLicense().then((status: any) => {
        if (status) setActiveView('recording');
      });
    });
    return () => { unsub?.(); };
  }, []);

  // close lang menu on outside click
  useEffect(() => {
    if (!showLangMenu) return;
    const handler = () => setShowLangMenu(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowLangMenu(false); };
    window.addEventListener('click', handler);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('click', handler); window.removeEventListener('keydown', onKey); };
  }, [showLangMenu]);

  const handleTourDone = () => {
    window.api.setSetting('onboarding_done', '1');
    setShowTour(false);
  };

  const isMac = navigator.userAgent.includes('Mac');
  const asideRef = useRef<HTMLElement | null>(null);
  const navRefs = {
    recording: useRef<HTMLButtonElement | null>(null),
    history: useRef<HTMLButtonElement | null>(null),
    settings: useRef<HTMLButtonElement | null>(null),
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: 'var(--bg)', color: 'var(--ink)' }}>
      {showTour && <OnboardingModal onDone={handleTourDone} />}

      {/* Custom Title Bar */}
      <div style={{
        display: 'flex', height: '38px', flexShrink: 0,
        WebkitAppRegion: 'drag',
      } as React.CSSProperties & { WebkitAppRegion: string }}>
        {/* macOS: keep the window buttons (traffic lights) clear of the logo */}
        {isMac && <div style={{ width: '72px', flexShrink: 0, background: 'var(--panel)' }} />}
        {/* Logo section — aligns with sidebar width */}
        <div style={{
          width: '60px', background: 'var(--panel)', borderRight: '1px solid var(--line)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          {/* Velnot emblem "Dalga V" (mark-dark geometry: light bars on the dark panel, coral record-head bar) */}
          <svg aria-hidden="true" width="24" height="17" viewBox="40 70 432 372" style={{ display: 'block' }}>
            <rect x="48" y="78" width="56" height="196" rx="28" fill="#F4F5F8" />
            <rect x="138" y="158" width="56" height="196" rx="28" fill="#F4F5F8" />
            <rect x="228" y="238" width="56" height="196" rx="28" fill="#FF6B5B" />
            <rect x="318" y="158" width="56" height="196" rx="28" fill="#F4F5F8" />
            <rect x="408" y="78" width="56" height="196" rx="28" fill="#F4F5F8" />
          </svg>
        </div>
        {/* App name + draggable area */}
        <div style={{
          flex: 1, background: 'var(--bg)',
          display: 'flex', alignItems: 'center', paddingLeft: '12px',
        }}>
          <span className="engr" style={{ color: 'var(--ink-3)' }}>
            Velnot
          </span>
        </div>
      </div>

      {/* Sidebar + Main */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      {/* Sidebar */}
      <aside ref={asideRef} style={{
        width: '60px', background: 'var(--panel)', borderRight: '1px solid var(--line)',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        padding: '16px 0', gap: '6px', flexShrink: 0, position: 'relative',
      }}>
        <NavBtn btnRef={navRefs.recording} icon={ICONS.record} label={t.nav.record} active={activeView === 'recording'} onClick={() => setActiveView('recording')} />
        <NavBtn btnRef={navRefs.history} icon={ICONS.history} label={t.nav.history} active={activeView === 'history'} onClick={() => setActiveView('history')} />

        <div style={{ flex: 1 }} />

        {/* Language selector */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={e => { e.stopPropagation(); setShowLangMenu(v => !v); }}
            title={t.nav.language}
            style={{
              width: '44px', height: '44px', borderRadius: '10px', border: 'none',
              background: showLangMenu ? 'var(--cap)' : 'transparent',
              color: showLangMenu ? 'var(--ink)' : 'var(--ink-3)',
              font: '500 11px/1 var(--mono)', letterSpacing: '0.08em', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'background-color 0.15s, color 0.15s',
              position: 'relative', zIndex: 1,
            }}
            aria-expanded={showLangMenu}
            aria-haspopup="menu"
          >
            {lang.toUpperCase()}
          </button>

          <Pop
            open={showLangMenu}
            origin="0% 100%"
            from={{ scale: 0.94, x: -6, y: 0 }}
            className="vn-pop"
            role="menu"
            onClick={e => e.stopPropagation()}
            style={{
                position: 'absolute', bottom: '0', left: '52px',
                background: 'var(--panel)', border: '1px solid var(--line-strong)', borderRadius: '10px',
                padding: '6px', minWidth: '148px', zIndex: 100,
                boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
              }}
            >
              {LANGUAGES.map(l => (
                <button
                  key={l.code}
                  role="menuitemradio"
                  aria-checked={lang === l.code}
                  onClick={() => { setLang(l.code as Lang); setShowLangMenu(false); }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '8px',
                    width: '100%', padding: '7px 10px', borderRadius: '7px', border: 'none',
                    background: lang === l.code ? 'var(--cap)' : 'transparent',
                    color: lang === l.code ? 'var(--ink)' : 'var(--ink-2)',
                    fontSize: '13px', cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <span style={{ fontSize: '16px' }}>{l.flag}</span>
                  <span>{l.label}</span>
                </button>
              ))}
          </Pop>
        </div>

        <NavBtn btnRef={navRefs.settings} icon={ICONS.settings} label={t.nav.settings} active={activeView === 'settings'} onClick={() => setActiveView('settings')} />
        {/* Last child on purpose: its layout effect measures the buttons, whose refs attach in tree order. */}
        <NavIndicator container={asideRef} target={activeView === 'license' ? null : navRefs[activeView]} />
      </aside>

      {/* Main content */}
      <main style={{ flex: 1, overflow: 'auto' }}>
        <Reveal key={activeView} y={6} style={{ height: '100%' }}>
        {activeView === 'recording' && (
          <RecordingView licenseStatus={licenseStatus} onLicenseChange={setLicenseStatus} onSessionSaved={refreshLicense} onGetLicense={() => setActiveView('license')} />
        )}
        {activeView === 'history' && <HistoryView />}
        {activeView === 'settings' && <SettingsView onSaved={() => {}} licenseStatus={licenseStatus} onGetLicense={() => setActiveView('license')} />}
        {activeView === 'license' && (
          <LicenseView onActivated={() => { refreshLicense(); setActiveView('recording'); }} />
        )}
        </Reveal>
      </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppInner />
    </LanguageProvider>
  );
}

const svg = (d: React.ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
/** Line icons for the sidebar (engraved-panel style; no emoji). */
const ICONS = {
  record: svg(<><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" /></>),
  history: svg(<><rect x="4.5" y="3.5" width="15" height="17" rx="1.5" /><path d="M8 8h8M8 12h8M8 16h5" /></>),
  settings: svg(<><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>),
};

function NavBtn({ icon, label, active, onClick, btnRef }: {
  icon: React.ReactNode; label: string; active: boolean; onClick: () => void;
  btnRef?: React.MutableRefObject<HTMLButtonElement | null>;
}) {
  return (
    <button
      ref={btnRef}
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      style={{
        width: '44px', height: '44px', borderRadius: '10px', border: 'none',
        // The active background is the travelling NavIndicator behind the buttons.
        background: 'transparent',
        color: active ? 'var(--ink)' : 'var(--ink-3)',
        fontSize: '20px', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'color 0.15s',
        position: 'relative', zIndex: 1,
      }}
    >
      {icon}
    </button>
  );
}

/**
 * The active-view highlight: one pill that travels between the nav buttons on a spring (the same node
 * moves; it never blinks off one button and on at another). Fades out when no nav item is active.
 */
function NavIndicator({ container, target }: {
  container: React.MutableRefObject<HTMLElement | null>;
  target: React.MutableRefObject<HTMLButtonElement | null> | null;
}) {
  const el = useRef<HTMLDivElement | null>(null);
  const placed = useRef(false);
  const sys = useSpringSystem((s) => {
    if (!el.current) return;
    el.current.style.transform = `translate3d(0, ${s.value(y).toFixed(2)}px, 0)`;
    el.current.style.opacity = Math.max(0, Math.min(1, s.value(shown))).toFixed(3);
  });
  const y = useSpring(sys, 0);
  const shown = useSpring(sys, 0);

  const measure = () => (target?.current ? target.current.offsetTop : null);

  useLayoutEffect(() => {
    const top = measure();
    if (top == null) { sys.set(shown, 0); return; }
    if (!placed.current) { sys.jump(y, top); sys.jump(shown, 1); placed.current = true; }
    else { sys.set(y, top); sys.set(shown, 1); }
  }, [target]);

  useEffect(() => {
    const c = container.current;
    if (!c || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { const top = measure(); if (top != null) sys.jump(y, top); });
    ro.observe(c);
    return () => ro.disconnect();
  });

  return (
    <div
      ref={el}
      aria-hidden="true"
      style={{
        position: 'absolute', left: '8px', top: 0, width: '44px', height: '44px', borderRadius: '10px',
        background: 'var(--cap)',
        boxShadow: '0 0 0 1px rgba(0,0,0,.7), inset 0 1px 0 rgba(255,255,255,.06), inset 0 -2px 0 rgba(0,0,0,.25)',
        opacity: 0, pointerEvents: 'none', zIndex: 0,
      }}
    />
  );
}
