import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import QRCode from 'qrcode';
import db from '../db.js';
import { auth, role } from '../middleware.js';
import { DEFAULT_TIMEZONE, PUBLIC_URL, ROLES, STATUSES } from '../config.js';
import { buildOrderPricing, getOrder, emitOrder } from '../orders.js';

const r = Router();
r.use(auth);
const rid = (req) => req.user.rid;
const manage = role('owner', 'manager');
const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Compute UTC boundary string ('YYYY-MM-DD HH:MM:SS') for start of N-day window in restaurant timezone
function windowStartUtc(timezone, days = 1) {
  const tz = timezone || DEFAULT_TIMEZONE;
  const now = new Date();
  let localYmd;
  let offsetMs = 0;
  try {
    localYmd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
    const tzDate = new Date(now.toLocaleString('en-US', { timeZone: tz }));
    const utcDate = new Date(now.toLocaleString('en-US', { timeZone: 'UTC' }));
    offsetMs = tzDate.getTime() - utcDate.getTime();
  } catch {
    localYmd = now.toISOString().slice(0, 10);
  }
  const [y, m, d] = localYmd.split('-').map(Number);
  const localMidnightAsUtc = Date.UTC(y, m - 1, d - Math.max(0, days - 1), 0, 0, 0);
  const utcStart = new Date(localMidnightAsUtc - offsetMs);
  return utcStart.toISOString().slice(0, 19).replace('T', ' ');
}

r.get('/me', (req, res) => {
  const restaurant = db.prepare('SELECT id, name, slug, upi_id, gst_number, gst_percent, service_charge_percent, timezone, plan FROM restaurants WHERE id=?').get(rid(req));
  res.json({ user: req.user, restaurant });
});

r.put('/restaurant', manage, (req, res) => {
  const { name, slug, upi_id, gst_number, gst_percent, service_charge_percent, timezone } = req.body || {};
  const cur = db.prepare('SELECT * FROM restaurants WHERE id=?').get(rid(req));
  if (!cur) return res.status(404).json({ error: 'Not found' });

  let nextSlug = cur.slug;
  if (slug !== undefined) {
    nextSlug = slugify(slug);
    if (!nextSlug) return res.status(400).json({ error: 'Invalid slug. Use letters or numbers.' });
    if (nextSlug !== cur.slug && db.prepare('SELECT 1 FROM restaurants WHERE slug=? AND id!=?').get(nextSlug, cur.id)) {
      return res.status(409).json({ error: 'Slug already taken' });
    }
  }

  const nextGst = gst_percent === undefined ? cur.gst_percent : Math.min(28, Math.max(0, Number(gst_percent) || 0));
  const nextSc = service_charge_percent === undefined ? cur.service_charge_percent : Math.min(25, Math.max(0, Number(service_charge_percent) || 0));

  db.prepare(`UPDATE restaurants SET
    name=?, slug=?, upi_id=?, gst_number=?, gst_percent=?, service_charge_percent=?, timezone=?
    WHERE id=?`).run(
    name !== undefined ? String(name).trim() || cur.name : cur.name,
    nextSlug,
    upi_id !== undefined ? (String(upi_id).trim() || null) : cur.upi_id,
    gst_number !== undefined ? (String(gst_number).trim().toUpperCase() || null) : cur.gst_number,
    nextGst,
    nextSc,
    timezone !== undefined ? (String(timezone).trim() || cur.timezone) : cur.timezone,
    rid(req),
  );
  res.json({ ok: true, slug: nextSlug });
});

// ---- Staff & Roles (owner / manager)
r.get('/users', manage, (req, res) => {
  const users = db.prepare('SELECT id, name, email, role, active, created_at FROM users WHERE restaurant_id=? ORDER BY id').all(rid(req));
  res.json(users);
});

r.post('/users', manage, (req, res) => {
  const { name, email, password, role: staffRole = 'kitchen' } = req.body || {};
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || !password || String(password).length < 6) {
    return res.status(400).json({ error: 'Valid name, email, and password (min 6 chars) are required' });
  }
  const allowed = req.user.role === 'owner' ? ROLES.filter((x) => x !== 'owner') : ['kitchen', 'waiter'];
  if (!allowed.includes(staffRole)) return res.status(403).json({ error: 'Cannot assign this role' });
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(normalizedEmail)) {
    return res.status(409).json({ error: 'Email already registered' });
  }
  const id = db.prepare('INSERT INTO users (restaurant_id,name,email,password_hash,role) VALUES (?,?,?,?,?)')
    .run(rid(req), String(name).trim(), normalizedEmail, bcrypt.hashSync(String(password), 10), staffRole).lastInsertRowid;
  res.status(201).json(db.prepare('SELECT id, name, email, role, active, created_at FROM users WHERE id=?').get(id));
});

r.patch('/users/:id', manage, (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id=? AND restaurant_id=?').get(req.params.id, rid(req));
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.role === 'owner') return res.status(403).json({ error: 'Cannot modify owner account' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'Cannot modify your own account here' });

  const { role: nextRole, active, password } = req.body || {};
  if (nextRole !== undefined) {
    const allowed = req.user.role === 'owner' ? ROLES.filter((x) => x !== 'owner') : ['kitchen', 'waiter'];
    if (!allowed.includes(nextRole)) return res.status(403).json({ error: 'Invalid role' });
  }
  if (password !== undefined && String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  db.prepare('UPDATE users SET role=?, active=?, password_hash=? WHERE id=?').run(
    nextRole ?? target.role,
    active === undefined ? target.active : (active ? 1 : 0),
    password ? bcrypt.hashSync(String(password), 10) : target.password_hash,
    target.id,
  );
  res.json(db.prepare('SELECT id, name, email, role, active, created_at FROM users WHERE id=?').get(target.id));
});

r.delete('/users/:id', manage, (req, res) => {
  const target = db.prepare('SELECT id, role FROM users WHERE id=? AND restaurant_id=?').get(req.params.id, rid(req));
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.role === 'owner' || target.id === req.user.id) return res.status(403).json({ error: 'Cannot delete this account' });
  db.prepare('DELETE FROM users WHERE id=? AND restaurant_id=?').run(target.id, rid(req));
  res.json({ ok: true });
});

// ---- Categories
r.get('/categories', (req, res) => res.json(db.prepare('SELECT * FROM categories WHERE restaurant_id=? ORDER BY sort, id').all(rid(req))));
r.post('/categories', manage, (req, res) => {
  const { name, name_mr, sort = 0 } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name required' });
  const id = db.prepare('INSERT INTO categories (restaurant_id,name,name_mr,sort) VALUES (?,?,?,?)').run(rid(req), String(name).trim(), name_mr || null, sort).lastInsertRowid;
  res.status(201).json(db.prepare('SELECT * FROM categories WHERE id=?').get(id));
});
r.delete('/categories/:id', manage, (req, res) => {
  db.prepare('DELETE FROM categories WHERE id=? AND restaurant_id=?').run(req.params.id, rid(req));
  res.json({ ok: true });
});

// ---- Menu items
r.get('/menu-items', (req, res) => res.json(db.prepare('SELECT * FROM menu_items WHERE restaurant_id=? ORDER BY category_id, id').all(rid(req))));
r.post('/menu-items', manage, (req, res) => {
  const b = req.body || {};
  if (!b.name || !(Number(b.price) >= 0)) return res.status(400).json({ error: 'name and valid price required' });
  const id = db.prepare(`INSERT INTO menu_items (restaurant_id,category_id,name,name_mr,description,price,veg,image_url)
    VALUES (?,?,?,?,?,?,?,?)`).run(rid(req), b.category_id || null, String(b.name).trim(), b.name_mr || null, b.description || null, Number(b.price), b.veg === false || b.veg === 0 ? 0 : 1, b.image_url || null).lastInsertRowid;
  res.status(201).json(db.prepare('SELECT * FROM menu_items WHERE id=?').get(id));
});
r.put('/menu-items/:id', manage, (req, res) => {
  const cur = db.prepare('SELECT * FROM menu_items WHERE id=? AND restaurant_id=?').get(req.params.id, rid(req));
  if (!cur) return res.status(404).json({ error: 'Not found' });
  const b = { ...cur, ...req.body };
  db.prepare(`UPDATE menu_items SET category_id=?, name=?, name_mr=?, description=?, price=?, veg=?, available=?, image_url=? WHERE id=?`)
    .run(b.category_id, b.name, b.name_mr, b.description, Number(b.price), b.veg ? 1 : 0, b.available ? 1 : 0, b.image_url, cur.id);
  res.json(db.prepare('SELECT * FROM menu_items WHERE id=?').get(cur.id));
});
r.delete('/menu-items/:id', manage, (req, res) => {
  db.prepare('DELETE FROM menu_items WHERE id=? AND restaurant_id=?').run(req.params.id, rid(req));
  res.json({ ok: true });
});

// ---- Tables + QR codes
r.get('/tables', (req, res) => res.json(db.prepare('SELECT * FROM tables WHERE restaurant_id=? ORDER BY id').all(rid(req))));
r.post('/tables', manage, (req, res) => {
  const { label } = req.body || {};
  if (!label) return res.status(400).json({ error: 'label required' });
  const token = crypto.randomBytes(9).toString('base64url');
  const id = db.prepare('INSERT INTO tables (restaurant_id,label,token) VALUES (?,?,?)').run(rid(req), String(label).trim(), token).lastInsertRowid;
  res.status(201).json(db.prepare('SELECT * FROM tables WHERE id=?').get(id));
});
r.delete('/tables/:id', manage, (req, res) => {
  db.prepare('DELETE FROM tables WHERE id=? AND restaurant_id=?').run(req.params.id, rid(req));
  res.json({ ok: true });
});
r.get('/tables/:id/qr', async (req, res) => {
  const t = db.prepare('SELECT * FROM tables WHERE id=? AND restaurant_id=?').get(req.params.id, rid(req));
  if (!t) return res.status(404).json({ error: 'Not found' });
  const slug = db.prepare('SELECT slug FROM restaurants WHERE id=?').get(rid(req)).slug;
  const url = `${PUBLIC_URL}/r/${slug}/t/${t.token}`;
  res.json({ label: t.label, url, dataUrl: await QRCode.toDataURL(url, { width: 600, margin: 2 }) });
});

// ---- Orders
r.get('/orders', (req, res) => {
  const active = req.query.scope !== 'all';
  const rows = db.prepare(`SELECT id FROM orders WHERE restaurant_id=? ${active ? "AND status NOT IN ('SERVED','CANCELLED')" : ''}
    ORDER BY id DESC LIMIT 200`).all(rid(req));
  res.json(rows.map((x) => getOrder(x.id)));
});

function resolveStaffTable(restaurantId, tableId) {
  if (tableId === undefined || tableId === null || tableId === '') return null;
  const t = db.prepare('SELECT id FROM tables WHERE id=? AND restaurant_id=?').get(Number(tableId), restaurantId);
  if (!t) throw new Error('Invalid table selected');
  return t.id;
}

r.post('/orders', (req, res) => {
  const { tableId, items, paymentMethod = 'CASH', customerName } = req.body || {};
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Add at least one item' });
  if (!['CASH', 'UPI'].includes(paymentMethod)) return res.status(400).json({ error: 'Invalid payment method' });

  const rest = db.prepare('SELECT id, gst_percent, service_charge_percent FROM restaurants WHERE id=?').get(rid(req));
  const create = db.transaction(() => {
    const validTableId = resolveStaffTable(rest.id, tableId);
    const { lines, subtotal, serviceCharge, taxTotal, total } = buildOrderPricing(rest, items);
    const publicId = crypto.randomBytes(9).toString('base64url');
    const oid = db.prepare(`INSERT INTO orders (
      public_id, restaurant_id, table_id, customer_name, payment_method, subtotal, tax_total, service_charge, total
    ) VALUES (?,?,?,?,?,?,?,?,?)`).run(
      publicId,
      rest.id,
      validTableId,
      String(customerName || '').trim().slice(0, 60),
      paymentMethod,
      subtotal,
      taxTotal,
      serviceCharge,
      total,
    ).lastInsertRowid;
    const ins = db.prepare('INSERT INTO order_items (order_id, menu_item_id, name, price, qty, note) VALUES (?,?,?,?,?,?)');
    lines.forEach((l) => ins.run(oid, l.m.id, l.m.name, l.m.price, l.qty, l.note));
    return oid;
  });

  try {
    const id = create();
    res.status(201).json(emitOrder(req.app.get('io'), id));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

r.put('/orders/:id', (req, res) => {
  const cur = db.prepare('SELECT * FROM orders WHERE id=? AND restaurant_id=?').get(req.params.id, rid(req));
  if (!cur) return res.status(404).json({ error: 'Order not found' });
  if (['SERVED', 'CANCELLED'].includes(cur.status)) {
    return res.status(400).json({ error: 'Cannot modify a served or cancelled order' });
  }

  const { tableId, items, paymentMethod, customerName } = req.body || {};
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Order must have at least one item' });
  const nextMethod = paymentMethod ?? cur.payment_method;
  if (!['CASH', 'UPI'].includes(nextMethod)) return res.status(400).json({ error: 'Invalid payment method' });

  const rest = db.prepare('SELECT id, gst_percent, service_charge_percent FROM restaurants WHERE id=?').get(rid(req));
  const prevLines = db.prepare('SELECT menu_item_id, name, price FROM order_items WHERE order_id=?').all(cur.id);

  const update = db.transaction(() => {
    const validTableId = tableId === undefined ? cur.table_id : resolveStaffTable(rest.id, tableId);
    const { lines, subtotal, serviceCharge, taxTotal, total } = buildOrderPricing(rest, items, {
      allowUnavailable: true,
      fallbackLines: prevLines,
    });

    db.prepare(`UPDATE orders SET
      table_id=?, customer_name=?, payment_method=?, subtotal=?, tax_total=?, service_charge=?, total=?
      WHERE id=? AND restaurant_id=?`).run(
      validTableId,
      customerName === undefined ? cur.customer_name : String(customerName || '').trim().slice(0, 60),
      nextMethod,
      subtotal,
      taxTotal,
      serviceCharge,
      total,
      cur.id,
      rest.id,
    );
    db.prepare('DELETE FROM order_items WHERE order_id=?').run(cur.id);
    const ins = db.prepare('INSERT INTO order_items (order_id, menu_item_id, name, price, qty, note) VALUES (?,?,?,?,?,?)');
    lines.forEach((l) => ins.run(cur.id, l.m.id, l.m.name, l.m.price, l.qty, l.note));
  });

  try {
    update();
    res.json(emitOrder(req.app.get('io'), cur.id));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
r.patch('/orders/:id/status', (req, res) => {
  const { status } = req.body || {};
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const info = db.prepare('UPDATE orders SET status=? WHERE id=? AND restaurant_id=?').run(status, req.params.id, rid(req));
  if (!info.changes) return res.status(404).json({ error: 'Not found' });
  res.json(emitOrder(req.app.get('io'), Number(req.params.id)));
});
r.patch('/orders/:id/pay', (req, res) => {
  const info = db.prepare("UPDATE orders SET payment_status='PAID' WHERE id=? AND restaurant_id=?").run(req.params.id, rid(req));
  if (!info.changes) return res.status(404).json({ error: 'Not found' });
  res.json(emitOrder(req.app.get('io'), Number(req.params.id)));
});

// ---- Stats (timezone-aware window: default 1 day = today in restaurant timezone)
r.get('/stats', (req, res) => {
  const days = Math.min(90, Math.max(1, parseInt(req.query.days, 10) || 1));
  const rest = db.prepare('SELECT timezone FROM restaurants WHERE id=?').get(rid(req));
  const since = windowStartUtc(rest?.timezone, days);
  const s = db.prepare(`SELECT
    COUNT(*) orders,
    COALESCE(SUM(total),0) revenue,
    COALESCE(SUM(CASE WHEN payment_status='PAID' THEN total END),0) collected,
    COALESCE(SUM(CASE WHEN payment_method='CASH' THEN total END),0) cashRevenue,
    COALESCE(SUM(CASE WHEN payment_method='UPI' THEN total END),0) upiRevenue
    FROM orders
    WHERE restaurant_id=? AND created_at>=? AND status!='CANCELLED'`).get(rid(req), since);

  const top = db.prepare(`SELECT oi.name, SUM(oi.qty) qty FROM order_items oi
    JOIN orders o ON o.id=oi.order_id
    WHERE o.restaurant_id=? AND o.created_at>=? AND o.status!='CANCELLED'
    GROUP BY oi.name ORDER BY qty DESC LIMIT 5`).all(rid(req), since);
  res.json({ ...s, days, topItems: top });
});

export default r;
