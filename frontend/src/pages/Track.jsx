import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { api } from '../api.js';
import { useLang } from '../i18n.js';
import {
  ArrowLeftIcon,
  BellIcon,
  CheckCircleIcon,
  ChefHatIcon,
  ClockIcon,
  SmartphoneIcon,
} from '../components/Icons.jsx';

const STEPS = [
  { key: 'RECEIVED', Icon: ClockIcon },
  { key: 'PREPARING', Icon: ChefHatIcon },
  { key: 'READY', Icon: BellIcon },
  { key: 'SERVED', Icon: CheckCircleIcon },
];

export default function Track() {
  const { publicId } = useParams();
  const { lang, setLang, t } = useLang();
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  const lastTablePath = sessionStorage.getItem('lastTablePath');

  useEffect(() => {
    api(`/public/orders/${publicId}`).then(setO).catch((e) => setErr(e.message));
    const s = io();
    s.on('connect', () => s.emit('join:order', publicId));
    s.on('order:update', setO);
    return () => s.disconnect();
  }, [publicId]);

  if (err) {
    return (
      <div className="track-shell">
        <div className="alert-error" role="alert">{err}</div>
      </div>
    );
  }
  if (!o) {
    return (
      <div className="track-shell">
        <div className="card"><p className="muted">{t('loadingOrder')}</p></div>
      </div>
    );
  }

  const idx = STEPS.findIndex((s) => s.key === o.status);

  return (
    <div className="track-shell">
      <header className="row" style={{ paddingTop: 4 }}>
        <div>
          <h1>{o.restaurantName}</h1>
          <div className="store-meta" style={{ marginTop: 4 }}>
            <span className="badge badge-dark">{t('table')}: {o.tableLabel}</span>
            <span className="badge badge-neutral mono">#{o.publicId.slice(0, 6).toUpperCase()}</span>
          </div>
        </div>
        <div className="lang-toggle" role="group" aria-label="Language">
          <button type="button" aria-pressed={lang === 'en'} className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
          <button type="button" aria-pressed={lang === 'mr'} className={lang === 'mr' ? 'on' : ''} onClick={() => setLang('mr')}>मराठी</button>
        </div>
      </header>

      <section className="card" aria-live="polite">
        <div className="row">
          <h2>{t('status')}</h2>
          <span className="badge badge-veg">
            <span className="live-dot" aria-hidden="true" />
            {t('liveUpdate')}
          </span>
        </div>

        {o.status === 'CANCELLED' ? (
          <div className="alert-error" style={{ marginTop: 12 }}>{t('CANCELLED')}</div>
        ) : (
          <ol className="tracker-steps" style={{ listStyle: 'none', padding: 0 }}>
            {STEPS.map(({ key, Icon }, i) => {
              const isCurrent = i === idx;
              const isDone = i < idx;
              return (
                <li
                  key={key}
                  className={`tracker-step ${isCurrent ? 'current' : isDone ? 'done' : ''}`}
                >
                  <Icon size={18} />
                  <span>{t(key)}</span>
                </li>
              );
            })}
          </ol>
        )}

        <div className="row" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--color-border)' }}>
          {o.paymentStatus === 'PAID' ? (
            <span className="badge badge-veg">
              <CheckCircleIcon size={14} />
              <span>{t('paid')} ({o.paymentMethod})</span>
            </span>
          ) : (
            <span className="badge badge-warn">
              <ClockIcon size={14} />
              <span>{t('pending')} ({o.paymentMethod})</span>
            </span>
          )}
          <span className="num" style={{ fontWeight: 800, fontSize: '1.1rem' }}>₹{o.total}</span>
        </div>

        {o.upiLink && o.paymentStatus !== 'PAID' && o.status !== 'CANCELLED' && (
          <a className="btn btn-full" style={{ marginTop: 12 }} href={o.upiLink}>
            <SmartphoneIcon size={18} />
            <span>{t('payNow')} · ₹{o.total}</span>
          </a>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginBottom: 10 }}>{t('cart')}</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {o.items.map((i, k) => (
            <div key={k} className="row" style={{ alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontWeight: 600 }}>
                  <span className="num">{i.qty} × </span>{i.name}
                </div>
                {i.note && <div className="kds-note">{i.note}</div>}
              </div>
              <span className="num" style={{ fontWeight: 600 }}>₹{i.price * i.qty}</span>
            </div>
          ))}
        </div>
        <div
          style={{
            marginTop: 12,
            paddingTop: 12,
            borderTop: '1px dashed var(--color-border-strong)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          {(o.taxTotal > 0 || o.serviceCharge > 0) && (
            <div className="row muted">
              <span>{t('subtotal')}</span>
              <span className="num">₹{o.subtotal}</span>
            </div>
          )}
          {o.serviceCharge > 0 && (
            <div className="row muted">
              <span>{t('serviceCharge')}</span>
              <span className="num">₹{o.serviceCharge}</span>
            </div>
          )}
          {o.taxTotal > 0 && (
            <div className="row muted">
              <span>{t('gst')}</span>
              <span className="num">₹{o.taxTotal}</span>
            </div>
          )}
          <div className="row" style={{ fontWeight: 800, fontSize: '1.05rem', marginTop: 2 }}>
            <span>{t('total')}</span>
            <span className="num">₹{o.total}</span>
          </div>
          {o.gstNumber && <div className="subtle mono">GSTIN: {o.gstNumber}</div>}
        </div>
      </section>

      {lastTablePath && (
        <Link to={lastTablePath} className="btn btn-secondary btn-full">
          <ArrowLeftIcon size={17} />
          <span>{t('orderMore')}</span>
        </Link>
      )}
    </div>
  );
}
