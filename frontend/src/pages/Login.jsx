import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import {
  BrandMark,
  ChefHatIcon,
  EyeIcon,
  QrCodeIcon,
  SmartphoneIcon,
  SparklesIcon,
} from '../components/Icons.jsx';

export default function Login() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get('mode') === 'register' ? 'register' : 'login');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    email: 'admin@rrbistro.com',
    password: 'admin123',
    restaurantName: '',
    name: '',
    upiId: '',
  });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const d = await api(mode === 'login' ? '/auth/login' : '/auth/register', {
        method: 'POST',
        body: f,
      });
      localStorage.setItem('token', d.token);
      nav('/admin');
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-brand-panel">
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <BrandMark size={32} />
            <span style={{ fontWeight: 800, fontSize: '1.15rem', letterSpacing: '-0.02em' }}>TableFlow</span>
          </div>
          <h2 style={{ marginTop: 40 }}>
            Run tables, kitchen &amp; UPI payments from one calm workspace.
          </h2>
          <p style={{ color: '#E4DACA', marginTop: 14, maxWidth: 420 }}>
            Built for cafes, boutique bistros, and family dining. Guests scan, order in English or Marathi, and your kitchen sees tickets live.
          </p>

          <div className="auth-feature-list">
            <div className="auth-feature">
              <span className="auth-feature-icon"><QrCodeIcon size={18} /></span>
              <div>
                <strong style={{ color: '#F6F2E9', display: 'block' }}>Tamper-proof Table QR Codes</strong>
                <span className="subtle" style={{ color: '#D7D0C2' }}>Cryptographic table tokens with one-click print cards.</span>
              </div>
            </div>
            <div className="auth-feature">
              <span className="auth-feature-icon"><ChefHatIcon size={18} /></span>
              <div>
                <strong style={{ color: '#F6F2E9', display: 'block' }}>Real-time Kitchen Display</strong>
                <span className="subtle" style={{ color: '#D7D0C2' }}>Instant Socket.IO order syncing with audio alerts and prep states.</span>
              </div>
            </div>
            <div className="auth-feature">
              <span className="auth-feature-icon"><SmartphoneIcon size={18} /></span>
              <div>
                <strong style={{ color: '#F6F2E9', display: 'block' }}>Zero-commission Direct UPI</strong>
                <span className="subtle" style={{ color: '#D7D0C2' }}>Customers pay directly to your restaurant UPI ID or by cash.</span>
              </div>
            </div>
          </div>
        </div>

        <p className="subtle" style={{ color: '#B8C4BC' }}>
          Multi-tenant restaurant operations platform
        </p>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <BrandMark size={28} />
              <div>
                <h1 style={{ fontSize: '1.25rem' }}>
                  {mode === 'login' ? 'Sign in to console' : 'Create restaurant workspace'}
                </h1>
                <p className="subtle">
                  {mode === 'login' ? 'Manage live orders, menu & table QR codes' : 'Launch your QR menu in under a minute'}
                </p>
              </div>
            </div>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'on' : ''}
              onClick={() => { setMode('login'); setErr(''); }}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'on' : ''}
              onClick={() => { setMode('register'); setErr(''); }}
            >
              Create account
            </button>
          </div>

          <form className="form" style={{ gap: 12 }} onSubmit={submit}>
            {mode === 'register' && (
              <>
                <div className="field">
                  <label htmlFor="reg-restaurant" className="field-label">Restaurant name</label>
                  <input
                    id="reg-restaurant"
                    className="input"
                    placeholder="e.g. Spice Garden Bistro"
                    value={f.restaurantName}
                    onChange={set('restaurantName')}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-owner" className="field-label">Your name</label>
                  <input
                    id="reg-owner"
                    className="input"
                    placeholder="e.g. Pratik Sharma"
                    value={f.name}
                    onChange={set('name')}
                  />
                </div>
                <div className="field">
                  <label htmlFor="reg-upi" className="field-label">UPI ID (optional)</label>
                  <input
                    id="reg-upi"
                    className="input"
                    placeholder="e.g. restaurant@upi"
                    value={f.upiId}
                    onChange={set('upiId')}
                  />
                </div>
              </>
            )}

            <div className="field">
              <label htmlFor="auth-email" className="field-label">Work email</label>
              <input
                id="auth-email"
                className="input"
                type="email"
                autoComplete="email"
                placeholder="you@restaurant.com"
                value={f.email}
                onChange={set('email')}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="auth-password" className="field-label">Password</label>
              <div className="pw-wrap">
                <input
                  id="auth-password"
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="Enter password"
                  value={f.password}
                  onChange={set('password')}
                  required
                />
                <button
                  type="button"
                  className="pw-toggle"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPw((s) => !s)}
                >
                  <EyeIcon size={17} off={showPw} />
                </button>
              </div>
            </div>

            {err && <div className="alert-error" role="alert">{err}</div>}

            <button className="btn btn-full" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Sign in to dashboard' : 'Launch workspace'}
            </button>
          </form>

          {mode === 'login' && (
            <div className="summary-box" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <SparklesIcon size={16} style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
                <div className="subtle">
                  Demo: <span className="mono">admin@rrbistro.com</span> / <span className="mono">admin123</span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setF({ ...f, email: 'admin@rrbistro.com', password: 'admin123' })}
              >
                Fill
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
