import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { api, uid } from '../api.js';
import { useLang } from '../i18n.js';
import { getDishImage } from '../dishImages.js';
import {
  ClockIcon,
  MinusIcon,
  PlusIcon,
  SearchIcon,
  ShoppingBagIcon,
  SmartphoneIcon,
  VegBadge,
  WalletIcon,
  XIcon,
} from '../components/Icons.jsx';

export default function Menu() {
  const { slug, token } = useParams();
  const nav = useNavigate();
  const { lang, setLang, t } = useLang();

  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [cart, setCart] = useState({});
  const [notes, setNotes] = useState({});
  const [pay, setPay] = useState('CASH');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('all'); // all | veg | nonveg
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [key] = useState(uid); // idempotency key prevents duplicate orders on double-tap

  useEffect(() => {
    sessionStorage.setItem('lastTablePath', `/r/${slug}/t/${token}`);
    api(`/public/${slug}/menu?table=${token}`)
      .then((res) => {
        setData(res);
        if (res.categories?.length) setActiveCat(res.categories[0].id);
      })
      .catch((e) => setErr(e.message));
  }, [slug, token]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  const items = useMemo(() => (data ? data.categories.flatMap((c) => c.items) : []), [data]);
  const lines = items.filter((i) => cart[i.id]);
  const itemCount = lines.reduce((s, i) => s + cart[i.id], 0);
  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const subtotal = round2(lines.reduce((s, i) => s + i.price * cart[i.id], 0));
  const serviceChargePct = Number(data?.restaurant?.serviceChargePercent || 0);
  const gstPct = Number(data?.restaurant?.gstPercent || 0);
  const serviceCharge = round2(subtotal * (serviceChargePct / 100));
  const taxTotal = round2(subtotal * (gstPct / 100));
  const total = round2(subtotal + serviceCharge + taxTotal);
  const label = (o) => (lang === 'mr' && o.name_mr) || o.name;

  const { vegCount, nonvegCount } = useMemo(() => {
    let v = 0;
    let nv = 0;
    items.forEach((i) => (i.veg ? (v += 1) : (nv += 1)));
    return { vegCount: v, nonvegCount: nv };
  }, [items]);

  const filteredCategories = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.categories
      .map((c) => {
        const catMatches =
          !q ||
          (c.name || '').toLowerCase().includes(q) ||
          (c.name_mr || '').toLowerCase().includes(q);
        const list = c.items.filter((i) => {
          if (filter === 'veg' && !i.veg) return false;
          if (filter === 'nonveg' && i.veg) return false;
          if (!q || catMatches) return true;
          return (
            (i.name || '').toLowerCase().includes(q) ||
            (i.name_mr || '').toLowerCase().includes(q) ||
            (i.description || '').toLowerCase().includes(q)
          );
        });
        return { ...c, items: list };
      })
      .filter((c) => c.items.length > 0);
  }, [data, filter, query]);

  const change = (id, d) =>
    setCart((c) => {
      const q = Math.max(0, (c[id] || 0) + d);
      const n = { ...c };
      if (q) n[id] = q;
      else delete n[id];
      return n;
    });

  async function place() {
    if (!lines.length || busy) return;
    setBusy(true);
    setErr('');
    try {
      const o = await api(`/public/${slug}/orders`, {
        method: 'POST',
        body: {
          tableToken: token,
          customerName: name.trim(),
          paymentMethod: pay,
          idempotencyKey: key,
          items: lines.map((i) => ({
            menuItemId: i.id,
            qty: cart[i.id],
            note: (notes[i.id] || '').trim(),
          })),
        },
      });
      sessionStorage.setItem(`lastOrder:${slug}`, o.publicId);
      nav(`/order/${o.publicId}`);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  if (err && !data) {
    return (
      <div className="store-main" style={{ paddingTop: 40 }}>
        <div className="alert-error" role="alert">{err}</div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="store-main" style={{ paddingTop: 40 }}>
        <div className="card"><p className="muted">{t('loadingMenu')}</p></div>
      </div>
    );
  }

  return (
    <div className="store-shell">
      <header className="store-header">
        <div className="store-header-inner">
          <div className="store-top">
            <div className="store-brand">
              <h1>{data.restaurant.name}</h1>
              <div className="store-meta">
                <span className="badge badge-dark">{t('table')}: {data.table.label}</span>
                <span className="badge badge-primary">{t('freshKitchen')}</span>
              </div>
            </div>
            <div className="lang-toggle" role="group" aria-label="Language">
              <button type="button" aria-pressed={lang === 'en'} className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
              <button type="button" aria-pressed={lang === 'mr'} className={lang === 'mr' ? 'on' : ''} onClick={() => setLang('mr')}>मराठी</button>
            </div>
          </div>

          <div className="search-box">
            <SearchIcon size={16} className="search-icon" />
            <label htmlFor="menu-search" className="sr-only">{t('searchPlaceholder')}</label>
            <input
              id="menu-search"
              className="input"
              type="search"
              placeholder={t('searchPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                aria-label={t('clearSearch')}
                onClick={() => setQuery('')}
              >
                <XIcon size={15} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="store-main">
        {sessionStorage.getItem(`lastOrder:${slug}`) && (
          <Link to={`/order/${sessionStorage.getItem(`lastOrder:${slug}`)}`} className="active-order-banner">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: '0.9rem' }}>
              <ClockIcon size={16} />
              <span>{t('status')} · #{sessionStorage.getItem(`lastOrder:${slug}`).slice(0, 6).toUpperCase()}</span>
            </span>
            <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{t('liveUpdate')} →</span>
          </Link>
        )}
        <div className="filter-strip" role="group" aria-label="Dietary filter">
          <button
            type="button"
            aria-pressed={filter === 'all'}
            className={`filter-pill all ${filter === 'all' ? 'on' : ''}`}
            onClick={() => setFilter('all')}
          >
            <span>{t('all')}</span>
            <span className="num">({vegCount + nonvegCount})</span>
          </button>
          <button
            type="button"
            aria-pressed={filter === 'veg'}
            className={`filter-pill veg ${filter === 'veg' ? 'on' : ''}`}
            onClick={() => setFilter('veg')}
          >
            <VegBadge veg label={t('veg')} />
            <span>{t('veg')}</span>
            <span className="num">({vegCount})</span>
          </button>
          <button
            type="button"
            aria-pressed={filter === 'nonveg'}
            className={`filter-pill nonveg ${filter === 'nonveg' ? 'on' : ''}`}
            onClick={() => setFilter('nonveg')}
          >
            <VegBadge veg={false} label={t('nonveg')} />
            <span>{t('nonveg')}</span>
            <span className="num">({nonvegCount})</span>
          </button>
        </div>

        {filteredCategories.length > 1 && (
          <nav className="cat-rail" aria-label="Menu categories">
            {filteredCategories.map((c) => (
              <a
                key={c.id}
                href={`#cat-${c.id}`}
                className={`cat-chip ${activeCat === c.id ? 'on' : ''}`}
                onClick={() => setActiveCat(c.id)}
              >
                {label(c)}
              </a>
            ))}
          </nav>
        )}

        {!filteredCategories.length ? (
          <div className="empty-state">
            <SearchIcon size={28} className="subtle" />
            <h3>{t('noResults')}</h3>
            <p className="muted">{t('noResultsHint')}</p>
          </div>
        ) : (
          filteredCategories.map((c) => (
            <section className="menu-group" id={`cat-${c.id}`} key={c.id}>
              <div className="menu-group-head">
                <h2>{label(c)}</h2>
                <span className="menu-group-count num">{c.items.length} {c.items.length === 1 ? t('item') : t('items')}</span>
              </div>

              <div className="dish-list">
                {c.items.map((i) => {
                  const qty = cart[i.id] || 0;
                  return (
                    <article className={`dish-card ${qty ? 'in-cart' : ''}`} key={i.id}>
                      <div className="dish-media">
                        <img
                          src={getDishImage(i)}
                          alt={label(i)}
                          width="94"
                          height="94"
                          loading="lazy"
                        />
                      </div>

                      <div className="dish-info">
                        <div className="dish-title-row">
                          <VegBadge veg={!!i.veg} label={i.veg ? t('veg') : t('nonveg')} />
                          <strong>{label(i)}</strong>
                        </div>
                        {i.description && <p className="dish-desc">{i.description}</p>}
                        <div className="dish-price num">₹{i.price}</div>
                      </div>

                      <div className="dish-cta">
                        {qty ? (
                          <div className="stepper" role="group" aria-label={`${label(i)} quantity`}>
                            <button
                              type="button"
                              aria-label={`Decrease ${label(i)}`}
                              onClick={() => change(i.id, -1)}
                            >
                              <MinusIcon size={16} />
                            </button>
                            <b aria-live="polite">{qty}</b>
                            <button
                              type="button"
                              aria-label={`Increase ${label(i)}`}
                              onClick={() => change(i.id, 1)}
                            >
                              <PlusIcon size={16} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="add-btn"
                            onClick={() => change(i.id, 1)}
                          >
                            <PlusIcon size={15} />
                            <span>{t('add')}</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </main>

      {itemCount > 0 && (
        <div className="cart-bar-wrap">
          <button
            type="button"
            className="cart-bar"
            onClick={() => setSheetOpen(true)}
          >
            <div className="cart-bar-left">
              <span className="cart-bar-count num">
                {itemCount} {itemCount === 1 ? t('item') : t('items')}
              </span>
              <span className="num" style={{ fontWeight: 800, fontSize: '1.05rem' }}>₹{total}</span>
            </div>
            <span className="cart-bar-cta">
              <span>{t('viewCart')}</span>
              <ShoppingBagIcon size={18} />
            </span>
          </button>
        </div>
      )}

      {sheetOpen && (
        <div
          className="backdrop"
          onClick={() => setSheetOpen(false)}
        >
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle" aria-hidden="true" />
            <div className="sheet-head">
              <div>
                <h2 id="cart-sheet-title">{t('reviewOrder')}</h2>
                <p className="subtle">{data.restaurant.name} · {t('table')} {data.table.label}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label={t('close')}
                onClick={() => setSheetOpen(false)}
              >
                <XIcon size={18} />
              </button>
            </div>

            {!lines.length ? (
              <p className="muted">{t('empty')}</p>
            ) : (
              <>
                <div>
                  {lines.map((i) => (
                    <div className="cart-line" key={i.id}>
                      <div className="row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <VegBadge veg={!!i.veg} label={i.veg ? t('veg') : t('nonveg')} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: '0.9375rem' }}>{label(i)}</div>
                            <div className="subtle num">₹{i.price} × {cart[i.id]} = ₹{i.price * cart[i.id]}</div>
                          </div>
                        </div>
                        <div className="stepper">
                          <button type="button" aria-label={`Decrease ${label(i)}`} onClick={() => change(i.id, -1)}>
                            <MinusIcon size={15} />
                          </button>
                          <b>{cart[i.id]}</b>
                          <button type="button" aria-label={`Increase ${label(i)}`} onClick={() => change(i.id, 1)}>
                            <PlusIcon size={15} />
                          </button>
                        </div>
                      </div>
                      <label htmlFor={`note-${i.id}`} className="sr-only">{t('notePlaceholder')}</label>
                      <input
                        id={`note-${i.id}`}
                        className="input note-input"
                        placeholder={t('notePlaceholder')}
                        maxLength={200}
                        value={notes[i.id] || ''}
                        onChange={(e) => setNotes({ ...notes, [i.id]: e.target.value })}
                      />
                    </div>
                  ))}
                </div>

                <div className="field">
                  <label htmlFor="customer-name" className="field-label">{t('name')}</label>
                  <input
                    id="customer-name"
                    className="input"
                    placeholder={t('namePlaceholder')}
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="field">
                  <span className="field-label">{t('paymentMethod')}</span>
                  <div className="seg-group" role="group" aria-label={t('paymentMethod')}>
                    <button
                      type="button"
                      aria-pressed={pay === 'CASH'}
                      className={`seg-btn ${pay === 'CASH' ? 'on' : ''}`}
                      onClick={() => setPay('CASH')}
                    >
                      <WalletIcon size={17} />
                      <span>{t('cash')}</span>
                    </button>
                    {data.restaurant.upiEnabled && (
                      <button
                        type="button"
                        aria-pressed={pay === 'UPI'}
                        className={`seg-btn ${pay === 'UPI' ? 'on' : ''}`}
                        onClick={() => setPay('UPI')}
                      >
                        <SmartphoneIcon size={17} />
                        <span>{t('upi')}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="summary-box">
                  <div className="row">
                    <span className="muted">{t('subtotal')} ({itemCount})</span>
                    <span className="num">₹{subtotal}</span>
                  </div>
                  {serviceCharge > 0 && (
                    <div className="row">
                      <span className="muted">{t('serviceCharge')} ({serviceChargePct}%)</span>
                      <span className="num">₹{serviceCharge}</span>
                    </div>
                  )}
                  {taxTotal > 0 && (
                    <div className="row">
                      <span className="muted">{t('gst')} ({gstPct}%)</span>
                      <span className="num">₹{taxTotal}</span>
                    </div>
                  )}
                  <div className="row" style={{ fontWeight: 800, fontSize: '1.0625rem', paddingTop: 4, borderTop: '1px dashed var(--color-border-strong)' }}>
                    <span>{t('total')}</span>
                    <span className="num">₹{total}</span>
                  </div>
                </div>

                {err && <div className="alert-error" role="alert">{err}</div>}

                <button
                  type="button"
                  className="btn btn-full"
                  disabled={busy}
                  onClick={place}
                >
                  {busy ? t('placing') : `${t('place')} · ₹${total}`}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
