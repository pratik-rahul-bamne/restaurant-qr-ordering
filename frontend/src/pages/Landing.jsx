import { Link } from 'react-router-dom';
import {
  BrandMark,
  CheckIcon,
  ChefHatIcon,
  QrCodeIcon,
  SmartphoneIcon,
  UtensilsIcon,
} from '../components/Icons.jsx';

export default function Landing() {
  return (
    <div className="landing-shell">
      <header className="landing-nav">
        <div className="landing-wrap row">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <BrandMark size={28} />
            <strong style={{ fontSize: '1.1rem', letterSpacing: '-0.02em' }}>TableFlow</strong>
          </div>
          <nav style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link to="/admin/login" className="btn btn-ghost btn-sm">Sign in</Link>
            <Link to="/admin/login?mode=register" className="btn btn-sm">Start free</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-wrap">
            <span className="badge badge-accent" style={{ marginBottom: 16 }}>
              Contemporary Bistro QR &amp; Kitchen Suite
            </span>
            <h1 className="landing-title">
              Turn every dining table into a fast, zero-commission ordering counter.
            </h1>
            <p className="landing-sub">
              Guests scan a table QR, browse your bilingual English/Marathi menu, add cooking notes, and pay directly via UPI or Cash—while your kitchen tracks tickets live.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center', marginTop: 24 }}>
              <Link to="/admin/login?mode=register" className="btn">
                Create restaurant workspace
              </Link>
              <Link to="/admin/login" className="btn btn-secondary">
                Try demo console
              </Link>
            </div>
          </div>
        </section>

        <section className="landing-section">
          <div className="landing-wrap">
            <div className="landing-grid-3">
              <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span className="badge badge-primary" style={{ width: 'fit-content' }}><QrCodeIcon size={15} /> QR Storefront</span>
                <h3>Tamper-proof Table QRs</h3>
                <p className="muted">
                  Each table receives a cryptographic token with one-click print cards. No app install required for guests.
                </p>
              </article>
              <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span className="badge badge-info" style={{ width: 'fit-content' }}><ChefHatIcon size={15} /> Kitchen Sync</span>
                <h3>Live KDS &amp; Staff Roles</h3>
                <p className="muted">
                  Instant Socket.IO order updates with audio alerts, role-based access for kitchen &amp; waiters, and thermal KOT printouts.
                </p>
              </article>
              <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span className="badge badge-veg" style={{ width: 'fit-content' }}><SmartphoneIcon size={15} /> Direct UPI &amp; GST</span>
                <h3>Zero Commission Checkout</h3>
                <p className="muted">
                  Server-verified prices, configurable GST &amp; service charge, and direct UPI deep-link checkout straight to your merchant ID.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="landing-section" style={{ paddingTop: 0 }}>
          <div className="landing-wrap">
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <h2 style={{ fontSize: '1.5rem' }}>Simple, transparent SaaS pricing</h2>
              <p className="muted" style={{ marginTop: 4 }}>Start with a 14-day free trial. Upgrade only as your outlets grow.</p>
            </div>
            <div className="landing-grid-3">
              <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <h3>Starter Cafe</h3>
                  <div className="num" style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: 6 }}>₹499<span className="subtle"> / month</span></div>
                </div>
                <ul className="pricing-list">
                  <li><CheckIcon size={15} /> Up to 10 dining tables</li>
                  <li><CheckIcon size={15} /> Bilingual menu (EN / मराठी)</li>
                  <li><CheckIcon size={15} /> Direct UPI &amp; Cash checkout</li>
                </ul>
                <Link to="/admin/login?mode=register" className="btn btn-secondary btn-full" style={{ marginTop: 'auto' }}>Start Starter</Link>
              </article>

              <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, borderColor: 'var(--color-primary)', borderWidth: 2 }}>
                <div className="row">
                  <h3>Growth Kitchen</h3>
                  <span className="badge badge-primary">Popular</span>
                </div>
                <div className="num" style={{ fontSize: '1.75rem', fontWeight: 800 }}>₹1,299<span className="subtle"> / month</span></div>
                <ul className="pricing-list">
                  <li><CheckIcon size={15} /> Unlimited tables &amp; menu items</li>
                  <li><CheckIcon size={15} /> Staff accounts (Manager, Kitchen, Waiter)</li>
                  <li><CheckIcon size={15} /> GST billing, KOT print &amp; CSV reports</li>
                </ul>
                <Link to="/admin/login?mode=register" className="btn btn-full" style={{ marginTop: 'auto' }}>Start 14-day free trial</Link>
              </article>

              <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <h3>Multi-Outlet</h3>
                  <div className="num" style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: 6 }}>₹2,999<span className="subtle"> / month</span></div>
                </div>
                <ul className="pricing-list">
                  <li><CheckIcon size={15} /> Dedicated PostgreSQL &amp; backups</li>
                  <li><CheckIcon size={15} /> Custom domain &amp; branded QRs</li>
                  <li><CheckIcon size={15} /> Priority onboarding support</li>
                </ul>
                <Link to="/admin/login?mode=register" className="btn btn-secondary btn-full" style={{ marginTop: 'auto' }}>Contact &amp; Onboard</Link>
              </article>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-wrap row" style={{ flexWrap: 'wrap', gap: 12 }}>
          <span className="subtle" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <UtensilsIcon size={14} /> TableFlow — Multi-Tenant QR Ordering SaaS
          </span>
          <Link to="/admin/login" className="subtle" style={{ textDecoration: 'none', fontWeight: 600 }}>Staff Console →</Link>
        </div>
      </footer>
    </div>
  );
}
