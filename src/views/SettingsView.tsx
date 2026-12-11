import React, { useState, useEffect, useRef } from 'react';
import { useT } from '../LanguageContext';
import Toggle from '../motion/Toggle';
import { Pop, Reveal, useSpring, useSpringSystem } from '../motion/react';

import type { LicenseStatus } from '../types/api';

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
        <p style={{ color: 'var(--ink-3)', fontSize: '13px', marginTop: '2px' }}>{t.settings.subtitle}</p>
      </div>

      {/* Account / Magic Link */}
      <AccountSection t={t} />

      {/* Plan Status */}
      {licenseStatus && <PlanCard status={licenseStatus} t={t} onGetLicense={onGetLicense} />}

      {/* Usage Card */}
      {usage && licenseStatus?.type === 'licensed' && <UsageCard usage={usage} t={t} onGetLicense={onGetLicense} licenseStatus={licenseStatus} />}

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
          <div role="alert" style={{ padding: '10px 14px', borderRadius: '8px', background: 'var(--panel-2)', border: '1px solid var(--line-strong)', color: 'var(--danger)', fontSize: '13px', marginBottom: '12px' }}>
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
          background: status === 'saved' ? 'var(--ok)' : 'var(--accent)', color: 'var(--on-accent)',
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
        background: 'var(--panel)', border: '1px solid var(--line-strong)',
        fontSize: '12px', color: 'var(--ink-3)', lineHeight: '1.6',
      }}>
        <div style={{ fontWeight: 600, marginBottom: '6px', color: 'var(--ink)' }}>{t.settings.privacy.title}</div>
        <div style={{ marginBottom: '8px' }}>{t.settings.privacy.text}</div>
        <div style={{ color: 'var(--ink-3)', marginBottom: '10px' }}>
          {t.settings.privacy.processors}
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={() => window.api.openExternal('https://velnot.com/privacy')}
            style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--line-strong)', background: 'transparent', color: 'var(--ink)', fontSize: '11px', cursor: 'pointer' }}
          >
            {t.settings.privacy.policyLink}
          </button>
          <button
            onClick={() => window.api.openExternal('https://velnot.com/terms')}
            style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--line-strong)', background: 'transparent', color: 'var(--ink)', fontSize: '11px', cursor: 'pointer' }}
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

  const barColor = isDanger ? 'var(--rec)' : isWarning ? 'var(--accent)' : 'var(--accent)';
  const tier: string = licenseStatus?.type ?? '';
  const showUpgrade = tier === 'starter' || tier === 'monthly';

  return (
    <div style={{ marginBottom: '20px', padding: '18px 20px', background: 'var(--panel)', borderRadius: '12px', border: '1px solid var(--line-strong)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>{t.settings.usage?.title ?? 'Kullanım'}</div>
        {isUnlimited
          ? <span style={{ fontSize: '12px', color: 'var(--ok)', fontWeight: 600 }}>{t.settings.usage?.unlimited ?? '∞ Unlimited'}</span>
          : <span style={{ fontSize: '12px', color: isDanger ? 'var(--danger)' : 'var(--ink-2)' }}>
              {usage.remaining} / {usage.limit} {t.settings.usage?.recordsLeft ?? 'remaining'}
            </span>
        }
      </div>

      {!isUnlimited && (
        <>
          <UsageBar pct={pct} color={barColor} />
          <div style={{ fontSize: '12px', color: 'var(--ink-3)', marginBottom: showUpgrade ? '12px' : '0' }}>
            {usage.used} {t.settings.usage?.recordsUsed ?? 'sessions used'}
          </div>
        </>
      )}

      {showUpgrade && (
        <button
          onClick={() => window.api.openExternal(BILLING_URL)}
          style={{
            padding: '7px 16px', borderRadius: '8px', border: 'none',
            background: 'var(--accent)', color: 'var(--on-accent)', fontSize: '12px', fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {t.settings.usage?.upgradeBtn ?? 'Pro\'ya Geç →'}
        </button>
      )}
    </div>
  );
}

function PlanCard({ status, t, onGetLicense }: { status: LicenseStatus; t: any; onGetLicense?: () => void }) {
  const isTrial = status.type === 'free';
  const isExpired = status.type === 'limit';
  const isActive = !isTrial && !isExpired;

  const planLabel = isTrial || isExpired ? t.settings.plan.trial : t.settings.plan.active;

  const badgeColor = isTrial || isExpired ? 'var(--accent)' : 'var(--ok)';
  const bgColor = isTrial || isExpired ? 'rgba(236,233,227,0.08)' : 'rgba(169,216,181,0.08)';
  const borderColor = isTrial || isExpired ? 'var(--line-strong)' : 'var(--line-strong)';

  return (
    <div style={{ marginBottom: '20px', padding: '18px 20px', background: bgColor, borderRadius: '12px', border: `1px solid ${borderColor}` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>{t.settings.plan.title}</div>
        <span style={{ padding: '3px 10px', borderRadius: '20px', background: badgeColor, color: 'var(--on-accent)', fontSize: '11px', fontWeight: 700 }}>
          {planLabel}
        </span>
      </div>

      {(isTrial || isExpired) && (
        <div style={{ fontSize: '12px', color: 'var(--ink-2)', marginBottom: '12px', lineHeight: '1.6' }}>
          {status.usedToday !== undefined && status.dailyLimit !== undefined && (
            <div>{t.settings.plan.sessionsUsed(status.usedToday, status.dailyLimit)}</div>
          )}
          <div style={{ color: 'var(--ink-3)' }}>{t.settings.plan.renews}</div>
        </div>
      )}

      {isActive && (
        <div style={{ fontSize: '12px', color: 'var(--ok)', marginBottom: '12px' }}>
          ✓ {t.settings.plan.active}
        </div>
      )}

      {(isTrial || isExpired) && (
        <button
          onClick={onGetLicense}
          style={{
            padding: '7px 16px', borderRadius: '8px', border: 'none',
            background: 'var(--accent)', color: 'var(--on-accent)', fontSize: '12px', fontWeight: 600,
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
              padding: '7px 16px', borderRadius: '8px', border: '1px solid var(--line-strong)',
              background: 'transparent', color: 'var(--ok)', fontSize: '12px', fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {t.settings.plan.manage}
          </button>
          <button
            onClick={onGetLicense}
            style={{
              padding: '7px 16px', borderRadius: '8px', border: '1px solid var(--line-strong)',
              background: 'var(--cap)', color: 'var(--ink-2)', fontSize: '12px', fontWeight: 600,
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
    <div style={{ marginBottom: '20px', padding: '18px 20px', background: 'var(--panel)', borderRadius: '12px', border: '1px solid var(--line-strong)' }}>
      <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', marginBottom: '12px' }}>{at.title}</div>

      {state === 'loggedIn' ? (
        <>
          <div style={{ fontSize: '13px', color: 'var(--ink-2)', marginBottom: '4px' }}>{at.loggedInAs}</div>
          <div style={{ fontSize: '14px', color: 'var(--accent)', fontWeight: 600, marginBottom: '8px' }}>{accountEmail}</div>
          {accountPlan && (
            <div style={{ fontSize: '12px', color: 'var(--ok)', marginBottom: '4px' }}>
              {accountPlan}{expiresLabel ? ` · ${expiresLabel}` : ''}
            </div>
          )}
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
            <button
              onClick={() => window.api.openExternal('https://velnot.lemonsqueezy.com/billing')}
              style={{ padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--line-strong)', background: 'transparent', color: 'var(--accent)', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
            >
              {at.manage}
            </button>
            <button
              onClick={logout}
              style={{ padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--line-strong)', background: 'transparent', color: 'var(--ink-2)', fontSize: '12px', cursor: 'pointer' }}
            >
              {at.logout}
            </button>
          </div>
        </>
      ) : state === 'sent' ? (
        <Reveal y={-4}><div role="status" style={{ fontSize: '13px', color: 'var(--ink)', lineHeight: '1.6' }}>{at.checkEmail}</div></Reveal>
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
                background: 'var(--bg)', border: '1px solid var(--line-strong)',
                color: 'var(--ink)', fontSize: '13px', outline: 'none',
              }}
            />
            <button
              onClick={sendLink}
              disabled={state === 'sending'}
              style={{
                padding: '8px 14px', borderRadius: '8px', border: 'none',
                background: 'var(--accent)', color: 'var(--on-accent)', fontSize: '12px', fontWeight: 600,
                cursor: state === 'sending' ? 'not-allowed' : 'pointer',
                opacity: state === 'sending' ? 0.6 : 1, whiteSpace: 'nowrap',
              }}
            >
              {state === 'sending' ? at.sending : at.sendLink}
            </button>
          </div>
          {errorMsg && (
            <div style={{ fontSize: '12px', color: 'var(--danger)', marginTop: '6px' }}>{errorMsg}</div>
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
          background: 'var(--bg)', border: `1px solid ${open ? 'var(--accent)' : 'var(--line-strong)'}`,
          color: 'var(--ink)', fontSize: '13px', cursor: 'pointer',
          minWidth: '160px', justifyContent: 'space-between',
          transition: 'border-color 0.15s',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '16px' }}>{selected.flag}</span>
          <span>{selected.label}</span>
        </span>
        <span style={{ color: 'var(--ink-3)', fontSize: '10px', marginLeft: '4px' }}>▼</span>
      </button>

      <Pop open={open} origin="0% 0%" from={{ scale: 0.96, y: -6 }} className="vn-pop" role="listbox" style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0,
          background: 'var(--panel)', border: '1px solid var(--line-strong)', borderRadius: '10px',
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
                background: opt.value === value ? 'rgba(236,233,227,0.15)' : 'transparent',
                color: opt.value === value ? 'var(--ink)' : 'var(--ink-2)',
                fontSize: '13px', cursor: 'pointer', textAlign: 'left',
              }}
            >
              <span style={{ fontSize: '15px' }}>{opt.flag}</span>
              <span>{opt.label}</span>
              {opt.value === value && <span style={{ marginLeft: 'auto', color: 'var(--accent)', fontSize: '11px' }}>✓</span>}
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
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} style={{ height: '6px', borderRadius: '3px', background: 'var(--line-strong)', overflow: 'hidden', marginBottom: '12px' }}>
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
    <div style={{ marginBottom: '20px', padding: '18px 20px', background: 'var(--panel)', borderRadius: '12px', border: '1px solid var(--line-strong)' }}>
      <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', marginBottom: '4px' }}>{t.settings.backup?.title ?? 'Backup & Restore'}</div>
      <div style={{ fontSize: '12px', color: 'var(--ink-3)', marginBottom: '14px' }}>
        {t.settings.backup?.desc ?? 'Export all sessions to a single file or restore from a previous backup.'}
      </div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <button
          onClick={doExport}
          disabled={exportStatus === 'busy'}
          style={{
            padding: '8px 16px', borderRadius: '8px', border: 'none',
            background: exportStatus === 'done' ? 'var(--ok)' : 'var(--accent)',
            color: 'var(--on-accent)', fontSize: '12px', fontWeight: 600,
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
            padding: '8px 16px', borderRadius: '8px', border: '1px solid var(--line-strong)',
            background: 'transparent', color: importStatus === 'done' ? 'var(--ok)' : 'var(--accent)',
            fontSize: '12px', fontWeight: 600,
            cursor: importStatus === 'busy' ? 'not-allowed' : 'pointer',
            opacity: importStatus === 'busy' ? 0.6 : 1,
          }}
        >
          {importStatus === 'busy' ? '...' : importStatus === 'done' ? (t.settings.backup?.imported ?? '✅ Restored') : (t.settings.backup?.importBtn ?? '⬆ Restore')}
        </button>
      </div>
      {exportMsg && (
        <div style={{ fontSize: '11px', marginTop: '8px', color: exportStatus === 'error' ? 'var(--danger)' : 'var(--accent)', wordBreak: 'break-all' }}>
          {exportStatus === 'error' ? `❌ ${exportMsg}` : `✅ ${exportMsg}`}
        </div>
      )}
      {importMsg && (
        <div style={{ fontSize: '11px', marginTop: '8px', color: importStatus === 'error' ? 'var(--danger)' : 'var(--accent)' }}>
          {importStatus === 'error' ? `❌ ${importMsg}` : `ℹ ${importMsg}`}
        </div>
      )}
    </div>
  );
}

function SettingCard({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '20px', padding: '18px 20px', background: 'var(--panel)', borderRadius: '12px', border: '1px solid var(--line-strong)' }}>
      <div style={{ marginBottom: '10px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', marginBottom: '2px' }}>{title}</div>
        <div style={{ fontSize: '12px', color: 'var(--ink-3)' }}>{desc}</div>
      </div>
      {children}
    </div>
  );
}
