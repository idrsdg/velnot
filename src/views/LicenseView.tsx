import React, { useState } from 'react';
import { useT, localizeError } from '../LanguageContext';
import { Reveal } from '../motion/react';

// Paid checkout stays wired on the server side, but no screen links to it while only the free
// plan is public (no prices anywhere in the UI). Kept for when the upper plan opens.
export const CHECKOUT_URLS = {
  monthly:  'https://velnot.lemonsqueezy.com/checkout/buy/86f794c7-9a13-46b2-93a3-3082f0fc25a3',
  yearly:   'https://velnot.lemonsqueezy.com/checkout/buy/bdbef23a-5149-479e-89dc-050cf7b5635e',
  lifetime: 'https://velnot.lemonsqueezy.com/checkout/buy/ccf62ba2-72b4-413f-919a-03dd1a2c1991',
};

export default function LicenseView({ onActivated }: { onActivated: () => void }) {
  const { t } = useT();
  const [key, setKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const activate = async () => {
    if (!key.trim()) return;
    setLoading(true);
    setError('');
    const result = await window.api.activateLicense(key.trim());
    setLoading(false);
    if (result.success) {
      onActivated();
    } else {
      setError(localizeError(result.error ?? '', t) || (result.error ?? t.license.activate.btn));
    }
  };

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: '100%', padding: '40px',
    }}>
      <div style={{ maxWidth: '460px', width: '100%' }}>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <h1 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '10px' }}>
            {t.license.expired}
          </h1>
          <p style={{ color: 'var(--ink-3)', fontSize: '14px', lineHeight: '1.7', whiteSpace: 'pre-line' }}>
            {t.license.desc}
          </p>
        </div>

        {/* Activation */}
        <div style={{
          background: 'var(--panel)', borderRadius: '14px', padding: '24px', border: '1px solid var(--line-strong)',
        }}>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink-2)', marginBottom: '12px' }}>
            {t.license.activate.hint}
          </div>
          <input
            type="text"
            value={key}
            onChange={e => setKey(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && activate()}
            placeholder={t.license.activate.placeholder}
            style={{
              width: '100%', padding: '10px 14px', borderRadius: '8px',
              background: 'var(--bg)', border: '1px solid var(--line-strong)',
              color: 'var(--ink)', fontSize: '13px', outline: 'none',
              marginBottom: '10px', boxSizing: 'border-box',
            }}
          />
          {error && (
            <Reveal y={-4}>
              <div role="alert" style={{
                padding: '10px 14px', borderRadius: '8px', marginBottom: '10px',
                background: 'var(--panel-2)', border: '1px solid var(--line-strong)', color: 'var(--danger)', fontSize: '13px',
              }}>
                {error}
              </div>
            </Reveal>
          )}
          <button
            onClick={activate}
            disabled={loading || !key.trim()}
            style={{
              width: '100%', padding: '10px', borderRadius: '8px', border: 'none',
              background: 'var(--cap)', color: 'var(--ink)', fontSize: '13px', fontWeight: 600,
              cursor: loading || !key.trim() ? 'not-allowed' : 'pointer',
              opacity: loading || !key.trim() ? 0.5 : 1,
            }}
          >
            {loading ? t.license.activate.activating : t.license.activate.btn}
          </button>
        </div>

      </div>
    </div>
  );
}
