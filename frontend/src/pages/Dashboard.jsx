import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { api } from '../api.js';
import { getDishImage } from '../dishImages.js';
import {
  BrandMark,
  CheckCircleIcon,
  CheckIcon,
  ClipboardListIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  EditIcon,
  ExternalLinkIcon,
  LogOutIcon,
  MinusIcon,
  PlusIcon,
  PrinterIcon,
  QrCodeIcon,
  SearchIcon,
  SettingsIcon,
  SmartphoneIcon,
  TrashIcon,
  UsersIcon,
  UtensilsIcon,
  VegBadge,
  VolumeIcon,
  WalletIcon,
  XIcon,
} from '../components/Icons.jsx';

const NEXT_STATUS = { RECEIVED: 'PREPARING', PREPARING: 'READY', READY: 'SERVED' };
const NEXT_LABEL = { RECEIVED: 'Start Preparing', PREPARING: 'Mark Ready', READY: 'Mark Served' };
const STATUS_BADGE = {
  RECEIVED: 'badge-warn',
  PREPARING: 'badge-info',
  READY: 'badge-veg',
  SERVED: 'badge-neutral',
  CANCELLED: 'badge-danger',
};

function timeAgo(iso) {
  if (!iso) return '';
  const ts = Date.parse(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  if (Number.isNaN(ts)) return '';
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

function downloadCsv(orders) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['Order ID', 'Created At', 'Table', 'Guest', 'Status', 'Payment Method', 'Payment Status', 'Subtotal', 'Service Charge', 'GST', 'Total', 'Items'],
    ...orders.map((o) => [
      o.id,
      o.created_at,
      o.table_label || '',
      o.customer_name || 'Guest',
      o.status,
      o.payment_method,
      o.payment_status,
      o.subtotal ?? o.total,
      o.service_charge ?? 0,
      o.tax_total ?? 0,
      o.total,
      o.items.map((i) => `${i.qty}x ${i.name}${i.note ? ` (${i.note})` : ''}`).join('; '),
    ]),
  ];
  const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `orders-export-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Dashboard() {
  const nav = useNavigate();
  const [tab, setTab] = useState('orders');
  const [me, setMe] = useState(null);
  const [muted, setMuted] = useState(() => localStorage.getItem('kds_muted') === '1');
  const [liveConnected, setLiveConnected] = useState(false);
  const [activeOrderCount, setActiveOrderCount] = useState(0);

  const loadMe = useCallback(() => {
    api('/admin/me', { auth: true })
      .then(setMe)
      .catch(() => {
        localStorage.removeItem('token');
        nav('/admin/login');
      });
  }, [nav]);

  useEffect(() => {
    if (!localStorage.getItem('token')) {
      nav('/admin/login');
      return;
    }
    loadMe();
  }, [loadMe, nav]);

  const toggleMute = () => {
    setMuted((m) => {
      localStorage.setItem('kds_muted', m ? '0' : '1');
      return !m;
    });
  };

  if (!me) {
    return (
      <div className="saas-main" style={{ paddingTop: 48 }}>
        <div className="card"><p className="muted">Loading workspace…</p></div>
      </div>
    );
  }

  const canManage = ['owner', 'manager'].includes(me.user.role);
  const navItems = [
    { id: 'orders', label: 'Live Orders', Icon: ClipboardListIcon, badge: activeOrderCount || null },
    { id: 'menu', label: 'Menu Builder', Icon: UtensilsIcon },
    { id: 'tables', label: 'Tables & QR', Icon: QrCodeIcon },
    ...(canManage ? [{ id: 'staff', label: 'Staff & Roles', Icon: UsersIcon }] : []),
    { id: 'settings', label: 'Settings', Icon: SettingsIcon },
  ];

  const logout = () => {
    localStorage.removeItem('token');
    nav('/admin/login');
  };

  return (
    <div className="saas-shell">
      <aside className="saas-sidebar">
        <div>
          <div className="saas-brand">
            <BrandMark size={28} />
            <div style={{ minWidth: 0 }}>
              <div className="saas-brand-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {me.restaurant.name}
              </div>
              <div className="saas-brand-sub">TableFlow Console</div>
            </div>
          </div>

          <nav className="saas-nav" aria-label="Workspace navigation">
            {navItems.map(({ id, label, Icon, badge }) => (
              <button
                key={id}
                type="button"
                className={`saas-nav-btn ${tab === id ? 'on' : ''}`}
                onClick={() => setTab(id)}
              >
                <span className="saas-nav-left">
                  <Icon size={18} />
                  <span>{label}</span>
                </span>
                {badge != null && <span className="saas-nav-pill num">{badge}</span>}
              </button>
            ))}
          </nav>
        </div>

        <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ padding: '0 8px' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#FFFFFF' }}>{me.user.name || 'Staff'}</div>
            <div style={{ fontSize: '0.75rem', color: '#94A3B8', textTransform: 'capitalize' }}>{me.user.role}</div>
          </div>
          <button type="button" className="saas-nav-btn" onClick={logout}>
            <span className="saas-nav-left">
              <LogOutIcon size={17} />
              <span>Sign out</span>
            </span>
          </button>
        </div>
      </aside>

      <div className="saas-content">
        <header className="saas-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <h1 style={{ fontSize: '1.15rem' }}>
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
            <span className={`badge ${liveConnected ? 'badge-veg' : 'badge-neutral'}`}>
              {liveConnected && <span className="live-dot" aria-hidden="true" />}
              <span>{liveConnected ? 'Live sync' : 'Connecting…'}</span>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>{me.user.role}</span>
            <button
              type="button"
              className="icon-btn"
              title={muted ? 'Unmute new order sound' : 'Mute new order sound'}
              aria-label={muted ? 'Unmute new order sound' : 'Mute new order sound'}
              onClick={toggleMute}
            >
              <VolumeIcon size={18} muted={muted} />
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
              <LogOutIcon size={15} />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <nav className="mobile-tabs" aria-label="Mobile workspace navigation">
          {navItems.map(({ id, label, Icon, badge }) => (
            <button
              key={id}
              type="button"
              className={`mobile-tab ${tab === id ? 'on' : ''}`}
              onClick={() => setTab(id)}
            >
              <Icon size={15} />
              <span>{label}</span>
              {badge != null && <span className="num">({badge})</span>}
            </button>
          ))}
        </nav>

        <main className="saas-main">
          {tab === 'orders' && (
            <Orders
              restaurant={me.restaurant}
              muted={muted}
              onSocketStatus={setLiveConnected}
              onActiveCount={setActiveOrderCount}
            />
          )}
          {tab === 'menu' && <MenuEditor canManage={canManage} />}
          {tab === 'tables' && <Tables canManage={canManage} />}
          {tab === 'staff' && canManage && <StaffManager currentUser={me.user} />}
          {tab === 'settings' && (
            <Settings restaurant={me.restaurant} canManage={canManage} onSaved={loadMe} />
          )}
        </main>
      </div>
    </div>
  );
}

function Orders({ restaurant, muted, onSocketStatus, onActiveCount }) {
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState(null);
  const [statsDays, setStatsDays] = useState(1);
  const [scope, setScope] = useState('active'); // active | all
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [printMode, setPrintMode] = useState('bill'); // bill | kot
  const [composer, setComposer] = useState(null); // null | { mode: 'create' } | { mode: 'edit', order }
  const seen = useRef(new Set());
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const playChime = useCallback(() => {
    if (mutedRef.current) return;
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.28);
    } catch { /* ignore audio policy */ }
  }, []);

  const loadStats = useCallback((days = statsDays) => {
    api(`/admin/stats?days=${days}`, { auth: true }).then(setStats).catch(() => {});
  }, [statsDays]);

  const loadOrders = useCallback((currentScope) => {
    api(`/admin/orders?scope=${currentScope}`, { auth: true }).then((list) => {
      list.forEach((o) => seen.current.add(o.id));
      setOrders(list);
      if (currentScope === 'active') onActiveCount(list.length);
    });
  }, [onActiveCount]);

  useEffect(() => {
    loadOrders(scope);
  }, [scope, loadOrders]);

  useEffect(() => {
    loadStats(statsDays);
  }, [statsDays, loadStats]);

  useEffect(() => {
    const s = io();
    s.on('connect', () => {
      onSocketStatus(true);
      s.emit('join:staff', localStorage.getItem('token'));
    });
    s.on('disconnect', () => onSocketStatus(false));
    s.on('order:update', (o) => {
      if (!seen.current.has(o.id)) {
        seen.current.add(o.id);
        playChime();
      }
      setOrders((cur) => {
        const rest = cur.filter((x) => x.id !== o.id);
        const next =
          scope === 'active' && ['SERVED', 'CANCELLED'].includes(o.status)
            ? rest
            : [o, ...rest];
        if (scope === 'active') onActiveCount(next.length);
        return next;
      });
      loadStats(statsDays);
    });
    return () => {
      onSocketStatus(false);
      s.disconnect();
    };
  }, [scope, statsDays, playChime, loadStats, onSocketStatus, onActiveCount]);

  useEffect(() => {
    if (!receipt) return;
    const onKey = (e) => { if (e.key === 'Escape') setReceipt(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [receipt]);

  const setStatus = async (id, status) => {
    if (status === 'CANCELLED' && !window.confirm(`Cancel order #${id}?`)) return;
    setBusyId(id);
    try {
      await api(`/admin/orders/${id}/status`, { method: 'PATCH', body: { status }, auth: true });
    } finally {
      setBusyId(null);
    }
  };

  const markPaid = async (id) => {
    setBusyId(id);
    try {
      await api(`/admin/orders/${id}/pay`, { method: 'PATCH', auth: true });
    } finally {
      setBusyId(null);
    }
  };

  const visibleOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(o.id).includes(q) ||
        (o.table_label || '').toLowerCase().includes(q) ||
        (o.customer_name || '').toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  const pendingAmount = stats ? Math.max(0, Number(stats.revenue || 0) - Number(stats.collected || 0)) : 0;

  return (
    <>
      {stats && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-label="Sales analytics">
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div className="lang-toggle" role="group" aria-label="Stats time range">
              {[
                { d: 1, label: 'Today' },
                { d: 7, label: '7 Days' },
                { d: 30, label: '30 Days' },
              ].map((x) => (
                <button key={x.d} type="button" className={statsDays === x.d ? 'on' : ''} onClick={() => setStatsDays(x.d)}>
                  {x.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-neutral num">Cash: ₹{stats.cashRevenue ?? 0}</span>
              <span className="badge badge-primary num">UPI: ₹{stats.upiRevenue ?? 0}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={async () => downloadCsv(await api('/admin/orders?scope=all', { auth: true }))}
              >
                <DownloadIcon size={14} />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">Orders ({statsDays === 1 ? 'Today' : `${statsDays}d`})</span>
              <span className="kpi-value num">{stats.orders}</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Gross Sales</span>
              <span className="kpi-value num">₹{stats.revenue}</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Collected</span>
              <span className="kpi-value num" style={{ color: 'var(--color-veg)' }}>₹{stats.collected}</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Pending Payment</span>
              <span className="kpi-value num" style={{ color: pendingAmount > 0 ? 'var(--color-warn)' : 'var(--color-muted)' }}>
                ₹{pendingAmount}
              </span>
            </div>
          </div>
        </section>
      )}

      {stats?.topItems?.length > 0 && (
        <section className="card" style={{ padding: '12px 16px' }}>
          <div className="row" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span className="subtle" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Top Selling
            </span>
            <div className="chip-group">
              {stats.topItems.map((it) => (
                <span key={it.name} className="badge badge-neutral">
                  <span>{it.name}</span>
                  <strong className="num">×{it.qty}</strong>
                </span>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="lang-toggle" role="group" aria-label="Order scope">
            <button type="button" className={scope === 'active' ? 'on' : ''} onClick={() => { setScope('active'); setStatusFilter('ALL'); }}>
              Active Kitchen
            </button>
            <button type="button" className={scope === 'all' ? 'on' : ''} onClick={() => { setScope('all'); setStatusFilter('ALL'); }}>
              All History
            </button>
          </div>

          <div className="chip-group" role="group" aria-label="Filter by status">
            {['ALL', 'RECEIVED', 'PREPARING', 'READY', ...(scope === 'all' ? ['SERVED', 'CANCELLED'] : [])].map((st) => (
              <button
                key={st}
                type="button"
                className={`chip-btn ${statusFilter === st ? 'on' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'ALL' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="search-box" style={{ minWidth: 220 }}>
            <SearchIcon size={15} className="search-icon" />
            <label htmlFor="order-search" className="sr-only">Search orders</label>
            <input
              id="order-search"
              className="input"
              type="search"
              placeholder="Search table, #ID, guest…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setComposer({ mode: 'create' })}
          >
            <PlusIcon size={15} />
            <span>New Order</span>
          </button>
        </div>
      </div>

      {!visibleOrders.length ? (
        <div className="empty-state">
          <ClipboardListIcon size={28} className="subtle" />
          <h3>No orders match this view</h3>
          <p className="muted">New QR orders will appear here automatically with an audio chime.</p>
        </div>
      ) : (
        <div className="kds-grid">
          {visibleOrders.map((o) => (
            <article className={`kds-card s-${o.status}`} key={o.id}>
              <div className="row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: '1.05rem' }}>{o.table_label || 'Walk-in / Counter'}</strong>
                  <span className="subtle mono">#{o.id}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 32, height: 32 }}
                    title="Print KOT / Receipt"
                    aria-label={`Print KOT or receipt for order #${o.id}`}
                    onClick={() => setReceipt(o)}
                  >
                    <PrinterIcon size={14} />
                  </button>
                  <span className={`badge ${STATUS_BADGE[o.status] || 'badge-neutral'}`}>{o.status}</span>
                </div>
              </div>

              <div className="row subtle">
                <span>{o.customer_name || 'Walk-in Guest'}</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <ClockIcon size={13} />
                  {timeAgo(o.created_at)}
                </span>
              </div>

              <div className="kds-items">
                {o.items.map((i, k) => (
                  <div key={k}>
                    <div className="row" style={{ fontSize: '0.92rem' }}>
                      <span><strong className="num">{i.qty} ×</strong> {i.name}</span>
                      <span className="subtle num">₹{i.price * i.qty}</span>
                    </div>
                    {i.note && <div className="kds-note">Note: {i.note}</div>}
                  </div>
                ))}
              </div>

              <div className="row">
                <span className="num" style={{ fontWeight: 800, fontSize: '1.05rem' }}>₹{o.total}</span>
                <span className={`badge ${o.payment_status === 'PAID' ? 'badge-veg' : 'badge-warn'}`}>
                  {o.payment_method} · {o.payment_status}
                </span>
              </div>

              <div className="kds-actions">
                {NEXT_STATUS[o.status] && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ flex: 1 }}
                    disabled={busyId === o.id}
                    onClick={() => setStatus(o.id, NEXT_STATUS[o.status])}
                  >
                    {NEXT_LABEL[o.status]}
                  </button>
                )}
                {!['SERVED', 'CANCELLED'].includes(o.status) && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busyId === o.id}
                    onClick={() => setComposer({ mode: 'edit', order: o })}
                  >
                    <EditIcon size={14} />
                    <span>Modify</span>
                  </button>
                )}
                {o.payment_status !== 'PAID' && o.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busyId === o.id}
                    onClick={() => markPaid(o.id)}
                  >
                    <CheckIcon size={14} />
                    <span>Mark Paid</span>
                  </button>
                )}
                {o.status === 'RECEIVED' && (
                  <button
                    type="button"
                    className="btn btn-danger-soft btn-sm"
                    disabled={busyId === o.id}
                    onClick={() => setStatus(o.id, 'CANCELLED')}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {receipt && (
        <div className="modal-backdrop" onClick={() => setReceipt(null)}>
          <div
            className="modal-card print-area thermal-80mm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="kot-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row no-print">
              <h2 id="kot-title">80mm Thermal Print</h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setReceipt(null)}>
                <XIcon size={18} />
              </button>
            </div>

            <div className="lang-toggle no-print" role="group" aria-label="Print format" style={{ width: '100%' }}>
              <button type="button" style={{ flex: 1 }} className={printMode === 'bill' ? 'on' : ''} onClick={() => setPrintMode('bill')}>
                Customer Bill (80mm)
              </button>
              <button type="button" style={{ flex: 1 }} className={printMode === 'kot' ? 'on' : ''} onClick={() => setPrintMode('kot')}>
                Kitchen KOT (80mm)
              </button>
            </div>

            <div className="thermal-paper">
              <div className="thermal-center">
                <div style={{ fontWeight: 700, fontSize: '14px', textTransform: 'uppercase' }}>
                  {printMode === 'kot' ? 'KITCHEN ORDER TICKET' : receipt.restaurant_name}
                </div>
                {printMode === 'bill' && receipt.gst_number && (
                  <div style={{ fontSize: '11px' }}>GSTIN: {receipt.gst_number}</div>
                )}
                <div style={{ marginTop: 3, fontWeight: 700 }}>
                  {receipt.table_label || 'Walk-in / Counter'} · #{receipt.id}
                </div>
                <div style={{ fontSize: '11px' }}>
                  {receipt.customer_name || 'Guest'} · {new Date((receipt.created_at || '').replace(' ', 'T') + (receipt.created_at?.includes('T') ? '' : 'Z')).toLocaleString()}
                </div>
              </div>

              <hr className="thermal-rule" />

              {printMode === 'kot' ? (
                <div>
                  {receipt.items.map((i, k) => (
                    <div key={k} className="thermal-kot-item">
                      <div>{i.qty} x {i.name}</div>
                      {i.note && <div className="thermal-kot-note">* NOTE: {i.note}</div>}
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <table className="thermal-grid">
                    <thead>
                      <tr>
                        <th>ITEM</th>
                        <th className="c">QTY</th>
                        <th className="r">AMT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {receipt.items.map((i, k) => (
                        <tr key={k}>
                          <td>
                            <div>{i.name}</div>
                            {i.note && <div style={{ fontSize: '10.5px' }}>({i.note})</div>}
                          </td>
                          <td className="c">{i.qty}</td>
                          <td className="r">{Number(i.price * i.qty).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <hr className="thermal-rule" />

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {(receipt.tax_total > 0 || receipt.service_charge > 0) && (
                      <div className="thermal-row">
                        <span>Subtotal</span>
                        <span>{Number(receipt.subtotal ?? receipt.total).toFixed(2)}</span>
                      </div>
                    )}
                    {receipt.service_charge > 0 && (
                      <div className="thermal-row">
                        <span>Service Charge</span>
                        <span>{Number(receipt.service_charge).toFixed(2)}</span>
                      </div>
                    )}
                    {receipt.tax_total > 0 && (
                      <div className="thermal-row">
                        <span>GST</span>
                        <span>{Number(receipt.tax_total).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="thermal-row" style={{ fontWeight: 700, fontSize: '13.5px', paddingTop: 3, borderTop: '1px dashed #333' }}>
                      <span>TOTAL (INR)</span>
                      <span>Rs. {Number(receipt.total).toFixed(2)}</span>
                    </div>
                    <div className="thermal-row" style={{ fontSize: '11px', marginTop: 2 }}>
                      <span>Pay: {receipt.payment_method}</span>
                      <span>Status: {receipt.payment_status}</span>
                    </div>
                  </div>

                  <hr className="thermal-rule" />
                  <div className="thermal-center" style={{ fontSize: '11px' }}>
                    Thank you! Visit again.
                  </div>
                </>
              )}
            </div>

            <div className="row no-print">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReceipt(null)}>Close</button>
              <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => window.print()}>
                <PrinterIcon size={15} />
                <span>Print 80mm {printMode === 'kot' ? 'KOT' : 'Bill'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {composer && (
        <OrderComposerModal
          restaurant={restaurant}
          mode={composer.mode}
          order={composer.order}
          onClose={() => setComposer(null)}
          onSaved={(saved) => {
            seen.current.add(saved.id);
            setComposer(null);
          }}
        />
      )}
    </>
  );
}

function OrderComposerModal({ restaurant, mode, order, onClose, onSaved }) {
  const isEdit = mode === 'edit' && !!order;
  const [menuItems, setMenuItems] = useState([]);
  const [cats, setCats] = useState([]);
  const [tables, setTables] = useState([]);
  const [catFilter, setCatFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [tableId, setTableId] = useState(isEdit && order.table_id ? String(order.table_id) : '');
  const [customerName, setCustomerName] = useState(isEdit ? (order.customer_name || '') : '');
  const [paymentMethod, setPaymentMethod] = useState(isEdit ? (order.payment_method || 'CASH') : 'CASH');
  const [lines, setLines] = useState(() =>
    isEdit
      ? order.items.map((i) => ({
          key: i.menu_item_id ? `id:${i.menu_item_id}` : `name:${i.name}`,
          menuItemId: i.menu_item_id || null,
          name: i.name,
          price: Number(i.price),
          qty: Number(i.qty),
          note: i.note || '',
        }))
      : [],
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    api('/admin/menu-items', { auth: true }).then(setMenuItems);
    api('/admin/categories', { auth: true }).then(setCats);
    api('/admin/tables', { auth: true }).then(setTables);
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const addMenuItem = (item) => {
    const key = `id:${item.id}`;
    setLines((cur) => {
      const idx = cur.findIndex((l) => l.key === key);
      if (idx >= 0) {
        return cur.map((l, k) => (k === idx ? { ...l, qty: Math.min(50, l.qty + 1) } : l));
      }
      return [...cur, { key, menuItemId: item.id, name: item.name, price: Number(item.price), qty: 1, note: '' }];
    });
  };

  const changeQty = (key, delta) => {
    setLines((cur) =>
      cur
        .map((l) => (l.key === key ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0),
    );
  };

  const setNote = (key, note) => {
    setLines((cur) => cur.map((l) => (l.key === key ? { ...l, note } : l)));
  };

  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const subtotal = round2(lines.reduce((s, l) => s + l.price * l.qty, 0));
  const scPct = Number(restaurant?.service_charge_percent || 0);
  const gstPct = Number(restaurant?.gst_percent || 0);
  const serviceCharge = round2(subtotal * (scPct / 100));
  const taxTotal = round2(subtotal * (gstPct / 100));
  const total = round2(subtotal + serviceCharge + taxTotal);

  const visibleMenu = menuItems.filter((m) => {
    if (!m.available) return false;
    if (catFilter !== 'ALL' && String(m.category_id || '') !== String(catFilter)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return m.name.toLowerCase().includes(q) || (m.name_mr || '').toLowerCase().includes(q);
  });

  async function submit(e) {
    e.preventDefault();
    if (!lines.length || busy) return;
    setBusy(true);
    setErr('');
    const payload = {
      tableId: tableId ? Number(tableId) : null,
      customerName: customerName.trim(),
      paymentMethod,
      items: lines.map((l) => ({
        menuItemId: l.menuItemId,
        name: l.name,
        qty: l.qty,
        note: l.note.trim(),
      })),
    };
    try {
      const saved = await api(isEdit ? `/admin/orders/${order.id}` : '/admin/orders', {
        method: isEdit ? 'PUT' : 'POST',
        auth: true,
        body: payload,
      });
      onSaved(saved);
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="composer-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row">
          <div>
            <h2 id="composer-title">{isEdit ? `Modify Order #${order.id}` : 'Take New Order'}</h2>
            <p className="subtle">
              {isEdit ? 'Add, remove, or adjust items—kitchen & guest tracker update live.' : 'Create a walk-in, counter, or table order directly from the console.'}
            </p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <XIcon size={18} />
          </button>
        </div>

        <form className="composer-grid" onSubmit={submit}>
          {/* Left: Menu Picker */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="search-box">
              <SearchIcon size={15} className="search-icon" />
              <label htmlFor="pos-search" className="sr-only">Search menu items</label>
              <input
                id="pos-search"
                className="input"
                type="search"
                placeholder="Search dishes to add…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="chip-group">
              <button type="button" className={`chip-btn ${catFilter === 'ALL' ? 'on' : ''}`} onClick={() => setCatFilter('ALL')}>
                All
              </button>
              {cats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chip-btn ${String(catFilter) === String(c.id) ? 'on' : ''}`}
                  onClick={() => setCatFilter(String(c.id))}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div className="composer-menu-list">
              {!visibleMenu.length ? (
                <p className="muted" style={{ padding: 12 }}>No available dishes match this filter.</p>
              ) : (
                visibleMenu.map((m) => {
                  const inLine = lines.find((l) => l.key === `id:${m.id}`);
                  return (
                    <div
                      key={m.id}
                      className="row"
                      style={{
                        padding: '10px 12px',
                        borderRadius: 12,
                        border: '1px solid var(--color-border)',
                        background: inLine ? 'var(--color-primary-soft)' : 'var(--color-bg)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <VegBadge veg={!!m.veg} label={m.veg ? 'Veg' : 'Non-Veg'} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {m.name}
                          </div>
                          <div className="subtle num">₹{m.price}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="add-btn"
                        style={{ minHeight: 34, minWidth: 70, padding: '4px 10px', fontSize: '0.8rem' }}
                        onClick={() => addMenuItem(m)}
                      >
                        <PlusIcon size={14} />
                        <span>{inLine ? `Add (${inLine.qty})` : 'Add'}</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Order Ticket & Details */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div className="field">
                <label htmlFor="pos-table" className="field-label">Table</label>
                <select id="pos-table" className="select" value={tableId} onChange={(e) => setTableId(e.target.value)}>
                  <option value="">Walk-in / Counter</option>
                  {tables.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="pos-guest" className="field-label">Guest Name</label>
                <input
                  id="pos-guest"
                  className="input"
                  placeholder="Optional"
                  maxLength={60}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <span className="field-label">Payment Method</span>
              <div className="seg-group">
                <button
                  type="button"
                  className={`seg-btn ${paymentMethod === 'CASH' ? 'on' : ''}`}
                  onClick={() => setPaymentMethod('CASH')}
                >
                  <WalletIcon size={16} />
                  <span>Cash</span>
                </button>
                <button
                  type="button"
                  className={`seg-btn ${paymentMethod === 'UPI' ? 'on' : ''}`}
                  onClick={() => setPaymentMethod('UPI')}
                >
                  <SmartphoneIcon size={16} />
                  <span>UPI</span>
                </button>
              </div>
            </div>

            <div
              style={{
                border: '1px solid var(--color-border)',
                borderRadius: 14,
                padding: 12,
                background: 'var(--color-bg)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                maxHeight: 240,
                overflowY: 'auto',
              }}
            >
              {!lines.length ? (
                <p className="muted" style={{ textAlign: 'center', padding: '16px 8px' }}>
                  Select dishes from the left to build the order.
                </p>
              ) : (
                lines.map((l) => (
                  <div key={l.key} style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 8, borderBottom: '1px solid var(--color-border)' }}>
                    <div className="row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{l.name}</div>
                        <div className="subtle num">₹{l.price} × {l.qty} = ₹{l.price * l.qty}</div>
                      </div>
                      <div className="stepper" style={{ padding: 2 }}>
                        <button type="button" style={{ width: 28, height: 28 }} aria-label={`Decrease ${l.name}`} onClick={() => changeQty(l.key, -1)}>
                          <MinusIcon size={13} />
                        </button>
                        <b style={{ fontSize: '0.85rem' }}>{l.qty}</b>
                        <button type="button" style={{ width: 28, height: 28 }} aria-label={`Increase ${l.name}`} onClick={() => changeQty(l.key, 1)}>
                          <PlusIcon size={13} />
                        </button>
                      </div>
                    </div>
                    <input
                      className="input note-input"
                      placeholder="Kitchen note (optional)"
                      maxLength={200}
                      value={l.note}
                      onChange={(e) => setNote(l.key, e.target.value)}
                    />
                  </div>
                ))
              )}
            </div>

            <div className="summary-box">
              {(serviceCharge > 0 || taxTotal > 0) && (
                <div className="row muted"><span>Subtotal</span><span className="num">₹{subtotal}</span></div>
              )}
              {serviceCharge > 0 && (
                <div className="row muted"><span>Service Charge ({scPct}%)</span><span className="num">₹{serviceCharge}</span></div>
              )}
              {taxTotal > 0 && (
                <div className="row muted"><span>GST ({gstPct}%)</span><span className="num">₹{taxTotal}</span></div>
              )}
              <div className="row" style={{ fontWeight: 800, fontSize: '1.05rem' }}>
                <span>Total</span>
                <span className="num">₹{total}</span>
              </div>
            </div>

            {err && <div className="alert-error" role="alert">{err}</div>}

            <div className="row">
              <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn" style={{ flex: 1 }} disabled={!lines.length || busy}>
                {busy ? 'Saving…' : isEdit ? `Save Order Changes · ₹${total}` : `Create Order · ₹${total}`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function MenuEditor({ canManage }) {
  const [cats, setCats] = useState([]);
  const [items, setItems] = useState([]);
  const [cat, setCat] = useState({ name: '', name_mr: '' });
  const blank = { name: '', name_mr: '', description: '', price: '', category_id: '', veg: true, image_url: '' };
  const [it, setIt] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    api('/admin/categories', { auth: true }).then(setCats);
    api('/admin/menu-items', { auth: true }).then(setItems);
  }, []);

  useEffect(() => { load(); }, [load]);

  const addCat = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api('/admin/categories', { method: 'POST', body: cat, auth: true });
      setCat({ name: '', name_mr: '' });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const delCat = async (c) => {
    if (!window.confirm(`Delete category "${c.name}"? Items in it will stay uncategorized.`)) return;
    await api(`/admin/categories/${c.id}`, { method: 'DELETE', auth: true });
    load();
  };

  const addItem = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api('/admin/menu-items', {
        method: 'POST',
        auth: true,
        body: { ...it, category_id: it.category_id || null },
      });
      setIt(blank);
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    if (!editing) return;
    await api(`/admin/menu-items/${editing.id}`, {
      method: 'PUT',
      auth: true,
      body: {
        ...editing,
        category_id: editing.category_id || null,
        veg: editing.veg ? 1 : 0,
      },
    });
    setEditing(null);
    load();
  };

  const toggle = async (i) => {
    await api(`/admin/menu-items/${i.id}`, {
      method: 'PUT',
      auth: true,
      body: { available: i.available ? 0 : 1 },
    });
    load();
  };

  const del = async (i) => {
    if (!window.confirm(`Delete "${i.name}" from menu?`)) return;
    await api(`/admin/menu-items/${i.id}`, { method: 'DELETE', auth: true });
    load();
  };

  const catName = (cid) => cats.find((c) => c.id === cid)?.name || 'Uncategorized';
  const filteredItems = items.filter((i) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      i.name.toLowerCase().includes(q) ||
      (i.name_mr || '').toLowerCase().includes(q) ||
      catName(i.category_id).toLowerCase().includes(q)
    );
  });

  return (
    <>
      {err && <div className="alert-error" role="alert">{err}</div>}

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="row">
          <h2>Categories ({cats.length})</h2>
        </div>

        {canManage && (
          <form className="form-grid" onSubmit={addCat}>
            <div className="field">
              <label htmlFor="cat-en" className="field-label">Category (English)</label>
              <input id="cat-en" className="input" placeholder="e.g. Starters" value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="cat-mr" className="field-label">Category (Marathi)</label>
              <input id="cat-mr" className="input" placeholder="उदा. स्टार्टर्स" value={cat.name_mr} onChange={(e) => setCat({ ...cat, name_mr: e.target.value })} />
            </div>
            <button className="btn">
              <PlusIcon size={16} />
              <span>Add category</span>
            </button>
          </form>
        )}

        <div className="chip-group">
          {cats.map((c) => (
            <span key={c.id} className="badge badge-neutral" style={{ padding: '6px 10px' }}>
              <span>{c.name}{c.name_mr ? ` / ${c.name_mr}` : ''}</span>
              {canManage && (
                <button
                  type="button"
                  aria-label={`Delete ${c.name}`}
                  onClick={() => delCat(c)}
                  style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', color: 'var(--color-muted)', display: 'inline-flex' }}
                >
                  <XIcon size={14} />
                </button>
              )}
            </span>
          ))}
        </div>
      </section>

      {canManage && (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>Add Menu Item</h2>
          <form className="form-grid" onSubmit={addItem}>
            <div className="field">
              <label htmlFor="item-en" className="field-label">Dish name (English)</label>
              <input id="item-en" className="input" placeholder="e.g. Paneer Tikka" value={it.name} onChange={(e) => setIt({ ...it, name: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="item-mr" className="field-label">Dish name (Marathi)</label>
              <input id="item-mr" className="input" placeholder="मराठी नाव" value={it.name_mr} onChange={(e) => setIt({ ...it, name_mr: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="item-price" className="field-label">Price (₹)</label>
              <input id="item-price" className="input" type="number" min="0" step="1" placeholder="120" value={it.price} onChange={(e) => setIt({ ...it, price: e.target.value })} required />
            </div>
            <div className="field">
              <label htmlFor="item-cat" className="field-label">Category</label>
              <select id="item-cat" className="select" value={it.category_id} onChange={(e) => setIt({ ...it, category_id: e.target.value })}>
                <option value="">Uncategorized</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="item-desc" className="field-label">Short description</label>
              <input id="item-desc" className="input" placeholder="Optional ingredients or portion note" value={it.description} onChange={(e) => setIt({ ...it, description: e.target.value })} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: '0.9rem', minHeight: 44, cursor: 'pointer' }}>
                <input type="checkbox" checked={it.veg} onChange={(e) => setIt({ ...it, veg: e.target.checked })} />
                <VegBadge veg={it.veg} label={it.veg ? 'Veg' : 'Non-Veg'} />
                <span>{it.veg ? 'Veg' : 'Non-Veg'}</span>
              </label>
              <button className="btn">
                <PlusIcon size={16} />
                <span>Add item</span>
              </button>
            </div>
          </form>
        </section>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="toolbar">
          <h2>Menu Items ({filteredItems.length})</h2>
          <div className="search-box" style={{ minWidth: 240 }}>
            <SearchIcon size={15} className="search-icon" />
            <label htmlFor="menu-admin-search" className="sr-only">Filter menu items</label>
            <input
              id="menu-admin-search"
              className="input"
              type="search"
              placeholder="Search items or category…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="menu-admin-list">
          {filteredItems.map((i) => (
            <div className="card" key={i.id} style={{ display: 'flex', flexDirection: 'column', gap: 12, opacity: i.available ? 1 : 0.72 }}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <img className="dish-thumb-sm" src={getDishImage(i)} alt={i.name} width="48" height="48" />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <VegBadge veg={!!i.veg} label={i.veg ? 'Veg' : 'Non-Veg'} />
                      <strong style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{i.name}</strong>
                    </div>
                    <div className="subtle">
                      {catName(i.category_id)} {i.name_mr ? `· ${i.name_mr}` : ''}
                    </div>
                  </div>
                </div>
                <strong className="num" style={{ fontSize: '1.05rem' }}>₹{i.price}</strong>
              </div>

              {i.description && <p className="subtle">{i.description}</p>}

              <div className="row" style={{ paddingTop: 8, borderTop: '1px solid var(--color-surface-muted)' }}>
                <span className={`badge ${i.available ? 'badge-veg' : 'badge-danger'}`}>
                  {i.available ? 'Available' : 'Sold Out'}
                </span>
                {canManage && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggle(i)}>
                      {i.available ? 'Mark sold out' : 'Restore'}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 36, height: 36 }}
                      aria-label={`Edit ${i.name}`}
                      onClick={() => setEditing({ ...i, veg: !!i.veg, category_id: i.category_id || '' })}
                    >
                      <EditIcon size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 36, height: 36, color: 'var(--color-danger)' }}
                      aria-label={`Delete ${i.name}`}
                      onClick={() => del(i)}
                    >
                      <TrashIcon size={15} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="edit-item-title" onClick={(e) => e.stopPropagation()}>
            <div className="row">
              <h2 id="edit-item-title">Edit Menu Item</h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setEditing(null)}>
                <XIcon size={18} />
              </button>
            </div>
            <form className="form" style={{ gap: 12 }} onSubmit={saveEdit}>
              <div className="field">
                <label htmlFor="ed-name" className="field-label">Dish name (English)</label>
                <input id="ed-name" className="input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required />
              </div>
              <div className="field">
                <label htmlFor="ed-mr" className="field-label">Dish name (Marathi)</label>
                <input id="ed-mr" className="input" value={editing.name_mr || ''} onChange={(e) => setEditing({ ...editing, name_mr: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="ed-desc" className="field-label">Description</label>
                <input id="ed-desc" className="input" value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="ed-price" className="field-label">Price (₹)</label>
                  <input id="ed-price" className="input" type="number" min="0" value={editing.price} onChange={(e) => setEditing({ ...editing, price: e.target.value })} required />
                </div>
                <div className="field">
                  <label htmlFor="ed-cat" className="field-label">Category</label>
                  <select id="ed-cat" className="select" value={editing.category_id} onChange={(e) => setEditing({ ...editing, category_id: e.target.value })}>
                    <option value="">Uncategorized</option>
                    {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, cursor: 'pointer' }}>
                <input type="checkbox" checked={editing.veg} onChange={(e) => setEditing({ ...editing, veg: e.target.checked })} />
                <VegBadge veg={editing.veg} label={editing.veg ? 'Veg' : 'Non-Veg'} />
                <span>{editing.veg ? 'Vegetarian' : 'Non-Vegetarian'}</span>
              </label>
              <div className="row" style={{ marginTop: 6 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
                <button className="btn" style={{ flex: 1 }}>Save changes</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function Tables({ canManage }) {
  const [tables, setTables] = useState([]);
  const [label, setLabel] = useState('');
  const [qr, setQr] = useState(null);
  const [copied, setCopied] = useState('');

  const load = useCallback(() => {
    api('/admin/tables', { auth: true }).then(setTables);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!qr) return;
    const onKey = (e) => { if (e.key === 'Escape') setQr(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [qr]);

  const add = async (e) => {
    e.preventDefault();
    await api('/admin/tables', { method: 'POST', body: { label }, auth: true });
    setLabel('');
    load();
  };

  const del = async (t) => {
    if (!window.confirm(`Delete "${t.label}"? Its printed QR code will stop working.`)) return;
    await api(`/admin/tables/${t.id}`, { method: 'DELETE', auth: true });
    load();
  };

  const show = async (t) => setQr(await api(`/admin/tables/${t.id}/qr`, { auth: true }));

  const copyUrl = async (url, id) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(id);
      setTimeout(() => setCopied(''), 2000);
    } catch { /* ignore */ }
  };

  return (
    <>
      {canManage && (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2>Add Dining Table</h2>
          <form className="row" style={{ flexWrap: 'wrap' }} onSubmit={add}>
            <label htmlFor="new-table-label" className="sr-only">Table label</label>
            <input
              id="new-table-label"
              className="input"
              style={{ flex: '1 1 220px' }}
              placeholder="e.g. Table 06 or Patio 01"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              required
            />
            <button className="btn">
              <PlusIcon size={16} />
              <span>Create Table &amp; QR</span>
            </button>
          </form>
        </section>
      )}

      <div className="tables-grid">
        {tables.map((t) => (
          <div className="card" key={t.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="row">
              <div>
                <strong style={{ fontSize: '1.05rem' }}>{t.label}</strong>
                <div className="subtle mono">Token: {t.token}</div>
              </div>
              <span className="badge badge-primary">Active QR</span>
            </div>

            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => show(t)}>
                <QrCodeIcon size={15} />
                <span>View &amp; Print QR</span>
              </button>
              {canManage && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 36, height: 36, color: 'var(--color-danger)' }}
                  aria-label={`Delete ${t.label}`}
                  onClick={() => del(t)}
                >
                  <TrashIcon size={15} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {qr && (
        <div className="modal-backdrop" onClick={() => setQr(null)}>
          <div className="modal-card print-area" role="dialog" aria-modal="true" aria-labelledby="qr-modal-title" onClick={(e) => e.stopPropagation()}>
            <div className="row no-print">
              <h2 id="qr-modal-title">Table QR Code</h2>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setQr(null)}>
                <XIcon size={18} />
              </button>
            </div>

            <div className="qr-preview">
              <h2 style={{ fontSize: '1.3rem', marginBottom: 4 }}>{qr.label}</h2>
              <p className="muted" style={{ marginBottom: 12 }}>Scan to browse menu &amp; order</p>
              <img src={qr.dataUrl} alt={`QR code for ${qr.label}`} width="240" height="240" />
              <div className="subtle mono" style={{ marginTop: 10, wordBreak: 'break-all', fontSize: '0.72rem' }}>
                {qr.url}
              </div>
            </div>

            <div className="row no-print" style={{ flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => window.print()}>
                <PrinterIcon size={15} />
                <span>Print</span>
              </button>
              <a className="btn btn-secondary btn-sm" style={{ flex: 1 }} href={qr.dataUrl} download={`${qr.label}.png`}>
                <DownloadIcon size={15} />
                <span>PNG</span>
              </a>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => copyUrl(qr.url, 'modal')}>
                {copied === 'modal' ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
                <span>{copied === 'modal' ? 'Copied' : 'Copy Link'}</span>
              </button>
              <a className="btn btn-secondary btn-sm" href={qr.url} target="_blank" rel="noreferrer">
                <ExternalLinkIcon size={15} />
                <span>Open</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function StaffManager({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [f, setF] = useState({ name: '', email: '', password: '', role: 'kitchen' });
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    api('/admin/users', { auth: true }).then(setUsers);
  }, []);

  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api('/admin/users', { method: 'POST', body: f, auth: true });
      setF({ name: '', email: '', password: '', role: 'kitchen' });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const toggleActive = async (u) => {
    await api(`/admin/users/${u.id}`, { method: 'PATCH', body: { active: !u.active }, auth: true });
    load();
  };

  const del = async (u) => {
    if (!window.confirm(`Remove staff account "${u.name}"?`)) return;
    await api(`/admin/users/${u.id}`, { method: 'DELETE', auth: true });
    load();
  };

  const assignableRoles = currentUser.role === 'owner' ? ['manager', 'kitchen', 'waiter'] : ['kitchen', 'waiter'];

  return (
    <>
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <h2>Invite Team Member</h2>
          <p className="muted">Create restricted logins for kitchen display screens, waiters, or floor managers.</p>
        </div>

        <form className="form-grid" onSubmit={add}>
          <div className="field">
            <label htmlFor="st-name" className="field-label">Full name</label>
            <input id="st-name" className="input" placeholder="e.g. Chef Raj" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          </div>
          <div className="field">
            <label htmlFor="st-email" className="field-label">Email</label>
            <input id="st-email" className="input" type="email" placeholder="chef@restaurant.com" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
          </div>
          <div className="field">
            <label htmlFor="st-pw" className="field-label">Temporary password</label>
            <input id="st-pw" className="input" type="password" minLength={6} placeholder="Min 6 chars" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
          </div>
          <div className="field">
            <label htmlFor="st-role" className="field-label">Role</label>
            <select id="st-role" className="select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
              {assignableRoles.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <button className="btn">
            <PlusIcon size={16} />
            <span>Create Staff</span>
          </button>
        </form>
        {err && <div className="alert-error" role="alert">{err}</div>}
      </section>

      <div className="tables-grid">
        {users.map((u) => (
          <div className="card" key={u.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="row">
              <div>
                <strong>{u.name}</strong>
                <div className="subtle">{u.email}</div>
              </div>
              <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>{u.role}</span>
            </div>
            <div className="row" style={{ paddingTop: 8, borderTop: '1px solid var(--color-surface-muted)' }}>
              <span className={`badge ${u.active ? 'badge-veg' : 'badge-danger'}`}>
                {u.active ? 'Active' : 'Suspended'}
              </span>
              {u.role !== 'owner' && u.id !== currentUser.id && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggleActive(u)}>
                    {u.active ? 'Suspend' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 36, height: 36, color: 'var(--color-danger)' }}
                    aria-label={`Remove ${u.name}`}
                    onClick={() => del(u)}
                  >
                    <TrashIcon size={15} />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Settings({ restaurant, canManage, onSaved }) {
  const [name, setName] = useState(restaurant.name || '');
  const [slug, setSlug] = useState(restaurant.slug || '');
  const [upiId, setUpiId] = useState(restaurant.upi_id || '');
  const [gstNumber, setGstNumber] = useState(restaurant.gst_number || '');
  const [gstPercent, setGstPercent] = useState(restaurant.gst_percent ?? 0);
  const [scPercent, setScPercent] = useState(restaurant.service_charge_percent ?? 0);
  const [timezone, setTimezone] = useState(restaurant.timezone || 'Asia/Kolkata');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  const cleanSlug = slug.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  async function save(e) {
    e.preventDefault();
    setMsg('');
    setErr('');
    if (!cleanSlug) {
      setErr('Public slug must contain letters or numbers.');
      return;
    }
    if (cleanSlug !== restaurant.slug && !window.confirm(`Change public slug from "${restaurant.slug}" to "${cleanSlug}"? Previously printed table QR codes will stop working until reprinted.`)) {
      return;
    }
    setSaving(true);
    try {
      const res = await api('/admin/restaurant', {
        method: 'PUT',
        auth: true,
        body: {
          name: name.trim(),
          slug: cleanSlug,
          upi_id: upiId.trim(),
          gst_number: gstNumber.trim(),
          gst_percent: Number(gstPercent) || 0,
          service_charge_percent: Number(scPercent) || 0,
          timezone,
        },
      });
      if (res.slug) setSlug(res.slug);
      setMsg('Restaurant & tax settings updated.');
      onSaved();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  }

  async function changePw(e) {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    try {
      await api('/auth/change-password', { method: 'POST', auth: true, body: pw });
      setPw({ currentPassword: '', newPassword: '' });
      setPwMsg('Password updated successfully.');
    } catch (e2) {
      setPwErr(e2.message);
    }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, alignItems: 'start' }}>
      {canManage && (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <h2>Restaurant, UPI &amp; Tax Settings</h2>
            <p className="muted">Configure billing, GST, service charge, and regional timezone.</p>
          </div>

          <form className="form" style={{ gap: 12 }} onSubmit={save}>
            <div className="field">
              <label htmlFor="set-name" className="field-label">Restaurant Name</label>
              <input id="set-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>

            <div className="field">
              <label htmlFor="set-slug" className="field-label">Public Slug</label>
              <input
                id="set-slug"
                className="input mono"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="e.g. pb-bistro"
                required
              />
              <span className="subtle">
                QR URL path: <span className="mono">/r/{cleanSlug || 'your-slug'}/t/...</span> · Changing this requires reprinting table QR codes.
              </span>
            </div>

            <div className="field">
              <label htmlFor="set-upi" className="field-label">Merchant UPI ID</label>
              <input
                id="set-upi"
                className="input mono"
                placeholder="e.g. yourshop@okaxis"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
              />
              <span className="subtle">
                {upiId.trim() ? 'UPI checkout is enabled for customers.' : 'Leave blank to accept Cash only.'}
              </span>
            </div>

            <div className="field">
              <label htmlFor="set-gstin" className="field-label">GSTIN (optional)</label>
              <input id="set-gstin" className="input mono" placeholder="27AAAAA0000A1Z5" value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} />
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="set-gst" className="field-label">GST (%)</label>
                <input id="set-gst" className="input num" type="number" min="0" max="28" step="0.5" value={gstPercent} onChange={(e) => setGstPercent(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="set-sc" className="field-label">Service Charge (%)</label>
                <input id="set-sc" className="input num" type="number" min="0" max="25" step="0.5" value={scPercent} onChange={(e) => setScPercent(e.target.value)} />
              </div>
            </div>

            <div className="field">
              <label htmlFor="set-tz" className="field-label">Reporting Timezone</label>
              <select id="set-tz" className="select" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                <option value="Europe/London">Europe/London (GMT/BST)</option>
                <option value="America/New_York">America/New_York (EST)</option>
                <option value="UTC">UTC</option>
              </select>
            </div>

            {err && <div className="alert-error" role="alert">{err}</div>}
            {msg && (
              <div className="alert-success" role="status" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircleIcon size={16} />
                <span>{msg}</span>
              </div>
            )}

            <button className="btn" disabled={saving}>
              {saving ? 'Saving…' : 'Save restaurant settings'}
            </button>
          </form>
        </section>
      )}

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h2>Account Security</h2>
          <p className="muted">Update your sign-in password.</p>
        </div>

        <form className="form" style={{ gap: 12 }} onSubmit={changePw}>
          <div className="field">
            <label htmlFor="cur-pw" className="field-label">Current Password</label>
            <input id="cur-pw" className="input" type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
          </div>
          <div className="field">
            <label htmlFor="new-pw" className="field-label">New Password (min 6 chars)</label>
            <input id="new-pw" className="input" type="password" minLength={6} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
          </div>
          {pwErr && <div className="alert-error" role="alert">{pwErr}</div>}
          {pwMsg && (
            <div className="alert-success" role="status" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircleIcon size={16} />
              <span>{pwMsg}</span>
            </div>
          )}
          <button className="btn btn-secondary">Update password</button>
        </form>
      </section>
    </div>
  );
}
