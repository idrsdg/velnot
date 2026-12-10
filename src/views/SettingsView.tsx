import React, { useState, useEffect, useRef } from 'react';
import { useT } from '../LanguageContext';
import Toggle from '../motion/Toggle';
import { Pop, Reveal, useSpring, useSpringSystem } from '../motion/react';

interface LicenseStatus {
  type: string;
  sessionsUsed?: number;
  sessionsLimit?: number;
  daysLeft?: number;
}

interface UsageInfo {
  used: number;
  limit: number;
  remaining: number;
}

export default function SettingsView({ onSaved, licenseStatus, onGetLicense }: { onSaved?: () => void; licenseStatus?: LicenseStatus | null; onGetLicense?: () => void } = {}) {
  const { t } = useT();
  const [language, setLanguage] = useState('tr');
  const [autoDelete, setAutoDelete] = useState(true);
  const [startupEnabled, setStartupEnabled] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [usage, setUsage] = useState<UsageInfo | null>(null);

  useEffect(() => {
    window.api.getSetting('language').then(val => { if (val) setLanguage(val); });
    window.api.getSetting('auto_delete').then(val => { if (val !== null) setAutoDelete(val === 'true'); });
    (window.api as any).getStartup?.().then((v: boolean) => setStartupEnabled(!!v)).catch(() => {});
    window.api.getLicenseUsage?.().then((u: UsageInfo) => setUsage(u)).catch(() => {});
  }, []);

  const save = async () => {
    setStatus('saving');
    setErrorMsg('');
    try {
      await Promise.all([
        window.api.setSetting('language', language),
        window.api.setSetting('auto_delete', String(autoDelete)),
      ]);
      setStatus('saved');
      setTimeout(() => setStatus('idle'), 2000);
      onSaved?.();
    } catch (e: any) {
      setErrorMsg(e?.message ?? t.settings.saveFailed);
      setStatus('error');
    }
  };

  return (
    <div style={{ padding: '28px 32px', maxWidth: '560px' }}>
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ fontSize: '20px', fontWeight: 700 }}>{t.settings.title}</h1>
        <p style={{ color: '#555', fontSize: '13px', marginTop: '2px' }}>{t.settings.subtitle}</p>
      </div>

      {/* Account / Magic Link */}
      <AccountSection t={t} />

      {/* Plan Status */}
      {licenseStatus && <PlanCard status={licenseStatus} t={t} onGetLicense={onGetLicense} />}

      {/* Usage Card */}
      {usage && <UsageCard usage={usage} t={t} onGetLicense={onGetLicense} licenseStatus={licenseStatus} />}

      {/* Transcription Language */}
      <SettingCard title={t.settings.transcribeLang.title} desc={t.settings.transcribeLang.desc}>
        <LangDropdown value={language} onChange={setLanguage} />
      </SettingCard>

      {/* Backup / Restore */}
      <BackupSection t={t} />

      {/* Windows startup */}
      <SettingCard title={t.settings.startup?.title ?? 'Launch at Startup'} desc={t.settings.startup?.desc ?? 'Automatically start Velnot when your computer boots.'}>
        <Toggle
          checked={startupEnabled}
          label={t.settings.startup?.title ?? 'Launch at Startup'}
          onChange={next => {
            setStartupEnabled(next);
            (window.api as any).setStartup?.(next);
          }}
        />
      </SettingCard>

      {/* Auto delete */}
      <SettingCard title={t.settings.autoDelete.title} desc={t.settings.autoDelete.desc}>
        <Toggle checked={autoDelete} label={t.settings.autoDelete.title} onChange={setAutoDelete} />
      </SettingCard>

      {/* Error */}
      {status === 'error' && (
        <Reveal y={-4}>
          <div role="alert" style={{ padding: '10px 14px', borderRadius: '8px', background: '#1a0a0a', border: '1px solid #3a1a1a', color: '#f87171', fontSize: '13px', marginBottom: '12px' }}>
            {errorMsg}
          </div>
        </Reveal>
      )}

      {/* Save */}
      <button
        onClick={save}
        disabled={status === 'saving'}
        style={{
          marginTop: '8px', padding: '10px 24px', borderRadius: '9px', border: 'none',
          background: status === 'saved' ? '#059669' : '#f59e0b', color: '#fff',
          fontSize: '14px', fontWeight: 600,
          cursor: status === 'saving' ? 'not-allowed' : 'pointer',
          opacity: status === 'saving' ? 0.6 : 1,
          transition: 'background 0.3s',
        }}
      >
        {status === 'saving' ? t.settings.saving : status === 'saved' ? t.settings.saved : t.settings.save}
      </button>

      {/* Privacy & Legal */}
      <div style={{
        marginTop: '32px', padding: '16px', borderRadius: '10px',
        background: '#120f0b', border: '1px solid #2a2218',
        fontSize: '12px', color: '#71717a', lineHeight: '1.6',
      }}>
        <div style={{ fontWeight: 600, marginBottom: '6px', color: '#fde68a' }}>{t.settings.privacy.title}</div>
        <div style={{ marginBottom: '8px' }}>{t.settings.privacy.text}</div>
        <div style={{ color: '#71717a', marginBottom: '10px' }}>
          {t.settings.privacy.processors}
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={() => window.api.openExternal('https://velnot.com/privacy')}
            style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #2a2218', background: 'transparent', color: '#fde68a', fontSize: '11px', cursor: 'pointer' }}
          >
            {t.settings.privacy.policyLink}
          </button>
          <button
            onClick={() => window.api.openExternal('https://velnot.com/terms')}
            style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #2a2218', background: 'transparent', color: '#fde68a', fontSize: '11px', cursor: 'pointer' }}
          >
            {t.settings.privacy.termsLink}
          </button>
        </div>
      </div>
    </div>
  );
}

const BILLING_URL = 'https://velnot.lemonsqueezy.com/billing';

function UsageCard({ usage, t, onGetLicense, licenseStatus }: { usage: UsageInfo; t: any; onGetLicense?: () => void; licenseStatus?: LicenseStatus | null }) {
  const isUnlimited = usage.limit === -1;
  const pct = isUnlimited ? 100 : Math.min(100, Math.round((usage.used / Math.max(usage.limit, 1)) * 100));
  const isWarning = !isUnlimited && pct >= 80;
  const isDanger  = !isUnlimited && pct >= 100;

  const barColor = isDanger ? '#ef4444' : isWarning ? '#f59e0b' : '#f59e0b';
  const tier = licenseStatus?.type ?? '';
  const showUpgrade = tier === 'starter' || tier === 'monthly';

  return (
    <div style={{ marginBottom: '20px', padding: '18px 20px', background: '#120f0b', borderRadius: '12px', border: '1px solid #222' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: '#e5e5e5' }}>{t.settings.usage?.title ?? 'Kullanım'}</div>
        {isUnlimited
          ? <span style={{ fontSize: '12px', color: '#22c55e', fontWeight: 600 }}>{t.settings.usage?.unlimited ?? '∞ Unlimited'}</span>
          : <span style={{ fontSize: '12px', color: isDanger ? '#f87171' : '#888' }}>
              {usage.remaining} / {usage.limit} {t.settings.usage?.recordsLeft ?? 'remaining'}
            </span>
        }
      </div>

      {!isUnlimited && (
        <>
          <UsageBar pct={pct} color={barColor} />
          <div style={{ fontSize: '12px', color: '#555', marginBottom: showUpgrade ? '12px' : '0' }}>
            {usage.used} {t.settings.usage?.recordsUsed ?? 'sessions used'}
          </div>
        </>
      )}

      {showUpgrade && (
        <button
          onClick={() => window.api.openExternal(BILLING_URL)}
          style={{
            padding: '7px 16px', borderRadius: '8px', border: 'none',
            background: '#f59e0b', color: '#fff', fontSize: '12px', fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {t.settings.usage?.upgradeBtn ?? 'Pro\'ya Geç →'}
        </button>
      )}
    </div>
  );
}

function PlanCard({ status, t, onGetLicense }: { status: { type: string; sessionsUsed?: number; sessionsLimit?: number; daysLeft?: number }; t: any; onGetLicense?: () => void }) {
  const isTrial = status.type === 'trial';
  const isExpired = status.type === 'expired';
  const isActive = !isTrial && !isExpired;

  const planLabel = isTrial
    ? t.settings.plan.trial
    : isExpired
    ? t.settings.plan.expired
    : status.type === 'starter' || status.type === 'monthly'
    ? t.settings.plan.starter ?? t.settings.plan.monthly
    : status.type === 'pro' || status.type === 'yearly'
    ? t.settings.plan.pro ?? t.settings.plan.yearly
    : status.type === 'unlimited' || status.type === 'lifetime'
    ? t.settings.plan.unlimited ?? t.settings.plan.lifetime
    : t.settings.plan.active;

  const badgeColor = isExpired ? '#ef4444' : isTrial ? '#f59e0b' : '#22c55e';
  const bgColor = isExpired ? 'rgba(239,68,68,0.08)' : isTrial ? 'rgba(245,158,11,0.08)' : 'rgba(34,197,94,0.08)';
  const borderColor = isExpired ? '#3a1a1a' : isTrial ? '#2a2218' : '#1a3a1a';

  return (
    <div style={{ marginBottom: '20px', padding: '18px 20px', background: bgColor, borderRadius: '12px', border: `1px solid ${borderColor}` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: '#e5e5e5' }}>{t.settings.plan.title}</div>
        <span style={{ padding: '3px 10px', borderRadius: '20px', background: badgeColor, color: '#fff', fontSize: '11px', fontWeight: 700 }}>
          {planLabel}
        </span>
      </div>

      {isTrial && (
        <div style={{ fontSize: '12px', color: '#aaa', marginBottom: '12px', lineHeight: '1.6' }}>
          {status.sessionsUsed !== undefined && status.sessionsLimit !== undefined && (
            <div>{t.settings.plan.sessionsUsed(status.sessionsUsed, status.sessionsLimit)}</div>
          )}
          {status.daysLeft !== undefined && (
            <div>{t.settings.plan.daysLeft(status.daysLeft)}</div>
          )}
        </div>
      )}

      {isExpired && (
        <div style={{ fontSize: '12px', color: '#f87171', marginBottom: '12px' }}>
          {t.license.expired}
        </div>
      )}

      {isActive && (
        <div style={{ fontSize: '12px', color: '#86efac', marginBottom: '12px' }}>
          ✓ {t.settings.plan.active}
        </div>
      )}

      {(isTrial || isExpired) && (
        <button
          onClick={onGetLicense}
          style={{
            padding: '7px 16px', borderRadius: '8px', border: 'none',
            background: '#f59e0b', color: '#fff', fontSize: '12px', fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {t.settings.plan.upgrade}
        </button>
      )}

      {isActive && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button
            onClick={() => window.api.openExternal(BILLING_URL)}
            style={{
              padding: '7px 16px', borderRadius: '8px', border: '1px solid #1a3a1a',
              background: 'transparent', color: '#86efac', fontSize: '12px', fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {t.settings.plan.manage}
          </button>
          <button
            onClick={onGetLicense}
            style={{
              padding: '7px 16px', borderRadius: '8px', border: '1px solid #2a2218',
              background: '#1c1814', color: '#a1a1aa', fontSize: '12px', fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {t.settings.plan.changeKey ?? 'Enter license key'}
          </button>
        </div>
      )}
    </div>
  );
}

function AccountSection({ t }: { t: any }) {
  type State = 'idle' | 'sending' | 'sent' | 'loggedIn';
  const [email, setEmail] = useState('');
  const [state, setState] = useState<State>('idle');
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPlan, setAccountPlan] = useState('');
  const [accountExpires, setAccountExpires] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const at = t.settings.account;

  // Load stored account info
  useEffect(() => {
    window.api.getAccountEmail?.().then((e: string) => {
      if (e) { setAccountEmail(e); setState('loggedIn'); }
    }).catch(() => {});
    window.api.getAccountPlan?.().then((p: string) => setAccountPlan(p)).catch(() => {});
    window.api.getAccountExpires?.().then((ex: string) => setAccountExpires(ex)).catch(() => {});
  }, []);

  // Listen for deep link auth
  useEffect(() => {
    const unsub = window.api.onAuthLogin?.((data: { email: string; plan: string; expires: string }) => {
      window.api.setSetting('account_email', data.email);
      window.api.setSetting('account_plan', data.plan);
      window.api.setSetting('account_expires', data.expires);
      setAccountEmail(data.email);
      setAccountPlan(data.plan);
      setAccountExpires(data.expires);
      setState('loggedIn');
    });
    return () => { unsub?.(); };
  }, []);

  const sendLink = async () => {
    if (!email.trim()) return;
    setState('sending');
    setErrorMsg('');
    try {
      const res = await window.api.requestMagicLink?.(email.trim());
      if (res?.sent) {
        setState('sent');
      } else {
        setErrorMsg(at.notFound);
        setState('idle');
      }
    } catch {
      setState('idle');
    }
  };

  const logout = async () => {
    await window.api.authLogout?.();
    window.api.setSetting('account_email', '');
    window.api.setSetting('account_plan', '');
    window.api.setSetting('account_expires', '');
    setAccountEmail('');
    setAccountPlan('');
    setAccountExpires('');
    setEmail('');
    setState('idle');
  };

  const expiresLabel = accountExpires && accountExpires !== 'null' && accountExpires !== ''
    ? new Date(Number(accountExpires)).toLocaleDateString()
    : null;

  return (
    <div style={{ marginBottom: '20px', padding: '18px 20px', background: '#120f0b', borderRadius: '12px', border: '1px solid #222' }}>
      <div style={{ fontSize: '14px', fontWeight: 600, color: '#e5e5e5', marginBottom: '12px' }}>{at.title}</div>

      {state === 'loggedIn' ? (
        <>
          <div style={{ fontSize: '13px', color: '#888', marginBottom: '4px' }}>{at.loggedInAs}</div>
          <div style={{ fontSize: '14px', color: '#f59e0b', fontWeight: 600, marginBottom: '8px' }}>{accountEmail}</div>
          {accountPlan && (
            <div style={{ fontSize: '12px', color: '#22c55e', marginBottom: '4px' }}>
              {accountPlan}{expiresLabel ? ` · ${expiresLabel}` : ''}
            </div>
          )}
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
            <button
              onClick={() => window.api.openExternal('https://velnot.lemonsqueezy.com/billing')}
              style={{ padding: '6px 14px', borderRadius: '8px', border: '1px solid #2a2218', background: 'transparent', color: '#f59e0b', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
            >
              {at.manage}
            </button>
            <button
              onClick={logout}
              style={{ padding: '6px 14px', borderRadius: '8px', border: '1px solid #2a2218', background: 'transparent', color: '#888', fontSize: '12px', cursor: 'pointer' }}
            >
              {at.logout}
            </button>
          </div>
        </>
      ) : state === 'sent' ? (
        <Reveal y={-4}><div role="status" style={{ fontSize: '13px', color: '#fde68a', lineHeight: '1.6' }}>{at.checkEmail}</div></Reveal>
      ) : (
        <>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && sendLink()}
              placeholder={at.emailPlaceholder}
              style={{
                flex: 1, padding: '8px 12px', borderRadius: '8px',
                background: '#0d0b08', border: '1px solid #2a2218',
                color: '#f0f0f0', fontSize: '13px', outline: 'none',
              }}
            />
            <button
              onClick={sendLink}
              disabled={state === 'sending'}
              style={{
                padding: '8px 14px', borderRadius: '8px', border: 'none',
                background: '#f59e0b', color: '#fff', fontSize: '12px', fontWeight: 600,
                cursor: state === 'sending' ? 'not-allowed' : 'pointer',
                opacity: state === 'sending' ? 0.6 : 1, whiteSpace: 'nowrap',
              }}
            >
              {state === 'sending' ? at.sending : at.sendLink}
            </button>
          </div>
          {errorMsg && (
            <div style={{ fontSize: '12px', color: '#f87171', marginTop: '6px' }}>{errorMsg}</div>
          )}
        </>
      )}
    </div>
  );
}

const LANG_OPTIONS = [
  { value: 'tr', label: 'Türkçe',    flag: '🇹🇷' },
  { value: 'en', label: 'English',   flag: '🇬🇧' },
  { value: 'es', label: 'Español',   flag: '🇪🇸' },
  { value: 'fr', label: 'Français',  flag: '🇫🇷' },
  { value: 'de', label: 'Deutsch',   flag: '🇩🇪' },
  { value: 'pt', label: 'Português', flag: '🇵🇹' },
  { value: 'zh', label: '中文',      flag: '🇨🇳' },
  { value: 'ar', label: 'العربية',  flag: '🇸🇦' },
  { value: 'hi', label: 'हिन्दी',   flag: '🇮🇳' },
  { value: 'ru', label: 'Русский',  flag: '🇷🇺' },
  { value: 'ja', label: '日本語',   flag: '🇯🇵' },
  { value: 'id', label: 'Indonesia', flag: '🇮🇩' },
  { value: 'ko', label: '한국어',   flag: '🇰🇷' },
  { value: 'bn', label: 'বাংলা',   flag: '🇧🇩' },
  { value: 'auto', label: 'Auto',    flag: '🌐' },
];

function LangDropdown({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = LANG_OPTIONS.find(o => o.value === value) ?? LANG_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', handler); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        onClick={() => setOpen(v => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{
          display: 'flex', alignItems: 'center', gap: '8px',
          padding: '8px 12px', borderRadius: '8px',
          background: '#0d0b08', border: `1px solid ${open ? '#f59e0b' : '#2a2218'}`,
          color: '#f0f0f0', fontSize: '13px', cursor: 'pointer',
          minWidth: '160px', justifyContent: 'space-between',
          transition: 'border-color 0.15s',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '16px' }}>{selected.flag}</span>
          <span>{selected.label}</span>
        </span>
        <span style={{ color: '#555', fontSize: '10px', marginLeft: '4px' }}>▼</span>
      </button>

      <Pop open={open} origin="0% 0%" from={{ scale: 0.96, y: -6 }} className="vn-pop" role="listbox" style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0,
          background: '#120f0b', border: '1px solid #2a2218', borderRadius: '10px',
          padding: '4px', minWidth: '160px', zIndex: 200,
          boxShadow: '0 8px 24px rgba(0,0,0,0.7)',
          maxHeight: '320px', overflowY: 'auto',
        }}>
          {LANG_OPTIONS.map(opt => (
            <button
              key={opt.value}
              role="option"
              aria-selected={opt.value === value}
              onClick={() => { onChange(opt.value); setOpen(false); }}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                width: '100%', padding: '7px 10px', borderRadius: '7px', border: 'none',
                background: opt.value === value ? 'rgba(245,158,11,0.15)' : 'transparent',
                color: opt.value === value ? '#fde68a' : '#a1a1aa',
                fontSize: '13px', cursor: 'pointer', textAlign: 'left',
              }}
            >
              <span style={{ fontSize: '15px' }}>{opt.flag}</span>
              <span>{opt.label}</span>
              {opt.value === value && <span style={{ marginLeft: 'auto', color: '#f59e0b', fontSize: '11px' }}>✓</span>}
            </button>
          ))}
      </Pop>
    </div>
  );
}

/** Usage meter: the fill springs from empty to its value when the card appears and on every change. */
function UsageBar({ pct, color }: { pct: number; color: string }) {
  const fill = useRef<HTMLDivElement | null>(null);
  const sys = useSpringSystem((s) => {
    if (fill.current) fill.current.style.transform = `scaleX(${Math.max(0, s.value(w) / 100).toFixed(4)})`;
  });
  const w = useSpring(sys, 0, undefined, 0.05);
  useEffect(() => { sys.set(w, pct); }, [pct]);
  return (
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} style={{ height: '6px', borderRadius: '3px', background: '#1e1e1e', overflow: 'hidden', marginBottom: '12px' }}>
      <div ref={fill} style={{ height: '100%', width: '100%', background: color, borderRadius: '3px', transformOrigin: '0 50%', transform: 'scaleX(0)', transition: 'background-color 0.3s' }} />
    </div>
  );
}

function BackupSection({ t }: { t: any }) {
  const [exportStatus, setExportStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [importStatus, setImportStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [exportMsg, setExportMsg] = useState('');
  const [importMsg, setImportMsg] = useState('');

  const doExport = async () => {
    setExportStatus('busy');
    setExportMsg('');
    try {
      const filePath = await (window.api as any).exportBackup();
      if (filePath) {
        setExportMsg(filePath);
        setExportStatus('done');
      } else {
        setExportStatus('idle'); // cancelled
      }
    } catch (e: any) {
      setExportMsg(e?.message ?? 'Hata');
      setExportStatus('error');
    }
  };

  const doImport = async () => {
    setImportStatus('busy');
    setImportMsg('');
    try {
      const count = await (window.api as any).importBackup();
      if (count === -1) {
        setImportStatus('idle'); // cancelled
      } else {
        setImportMsg(`${count} ${t.settings.backup?.importedSuffix ?? 'sessions restored. Restart the app.'}`);
        setImportStatus('done');
      }
    } catch (e: any) {
      setImportMsg(e?.message ?? 'Hata');
      setImportStatus('error');
    }
  };

  return (
    <div style={{ marginBottom: '20px', padding: '18px 20px', background: '#120f0b', borderRadius: '12px', border: '1px solid #222' }}>
      <div style={{ fontSize: '14px', fontWeight: 600, color: '#e5e5e5', marginBottom: '4px' }}>{t.settings.backup?.title ?? 'Backup & Restore'}</div>
      <div style={{ fontSize: '12px', color: '#555', marginBottom: '14px' }}>
        {t.settings.backup?.desc ?? 'Export all sessions to a single file or restore from a previous backup.'}
      </div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <button
          onClick={doExport}
          disabled={exportStatus === 'busy'}
          style={{
            padding: '8px 16px', borderRadius: '8px', border: 'none',
            background: exportStatus === 'done' ? '#059669' : '#f59e0b',
            color: '#fff', fontSize: '12px', fontWeight: 600,
            cursor: exportStatus === 'busy' ? 'not-allowed' : 'pointer',
            opacity: exportStatus === 'busy' ? 0.6 : 1,
          }}
        >
          {exportStatus === 'busy' ? '...' : exportStatus === 'done' ? (t.settings.backup?.exported ?? '✅ Exported') : (t.settings.backup?.exportBtn ?? '⬇ Export')}
        </button>
        <button
          onClick={doImport}
          disabled={importStatus === 'busy'}
          style={{
            padding: '8px 16px', borderRadius: '8px', border: '1px solid #2a2218',
            background: 'transparent', color: importStatus === 'done' ? '#22c55e' : '#f59e0b',
            fontSize: '12px', fontWeight: 600,
            cursor: importStatus === 'busy' ? 'not-allowed' : 'pointer',
            opacity: importStatus === 'busy' ? 0.6 : 1,
          }}
        >
          {importStatus === 'busy' ? '...' : importStatus === 'done' ? (t.settings.backup?.imported ?? '✅ Restored') : (t.settings.backup?.importBtn ?? '⬆ Restore')}
        </button>
      </div>
      {exportMsg && (
        <div style={{ fontSize: '11px', marginTop: '8px', color: exportStatus === 'error' ? '#f87171' : '#f59e0b', wordBreak: 'break-all' }}>
          {exportStatus === 'error' ? `❌ ${exportMsg}` : `✅ ${exportMsg}`}
        </div>
      )}
      {importMsg && (
        <div style={{ fontSize: '11px', marginTop: '8px', color: importStatus === 'error' ? '#f87171' : '#f59e0b' }}>
          {importStatus === 'error' ? `❌ ${importMsg}` : `ℹ ${importMsg}`}
        </div>
      )}
    </div>
  );
}

function SettingCard({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '20px', padding: '18px 20px', background: '#120f0b', borderRadius: '12px', border: '1px solid #222' }}>
      <div style={{ marginBottom: '10px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: '#e5e5e5', marginBottom: '2px' }}>{title}</div>
        <div style={{ fontSize: '12px', color: '#555' }}>{desc}</div>
      </div>
      {children}
    </div>
  );
}
