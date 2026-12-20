import { Router } from 'express';
import crypto from 'crypto';
import db from '../db.js';
import { orderLimiter } from '../middleware.js';
import { buildOrderPricing, getOrder, emitOrder, publicView } from '../orders.js';

const r = Router();

// GET menu for the scanned table: /api/public/:slug/menu?table=TOKEN
r.get('/:slug/menu', (req, res) => {
  const rest = db.prepare('SELECT id, name, slug, upi_id, gst_number, gst_percent, service_charge_percent FROM restaurants WHERE slug=?').get(req.params.slug);
  if (!rest) return res.status(404).json({ error: 'Restaurant not found' });
  const table = db.prepare('SELECT id, label FROM tables WHERE restaurant_id=? AND token=?').get(rest.id, String(req.query.table || ''));
  if (!table) return res.status(400).json({ error: 'Invalid or expired table QR code' });

  const items = db.prepare('SELECT id, category_id, name, name_mr, description, price, veg, image_url FROM menu_items WHERE restaurant_id=? AND available=1').all(rest.id);
  const cats = db.prepare('SELECT id, name, name_mr FROM categories WHERE restaurant_id=? ORDER BY sort, id').all(rest.id)
    .map((c) => ({ ...c, items: items.filter((i) => i.category_id === c.id) }));
  const uncategorized = items.filter((i) => !i.category_id);
  if (uncategorized.length) cats.push({ id: 0, name: 'Others', name_mr: 'इतर', items: uncategorized });

  res.json({
    restaurant: {
      name: rest.name,
      slug: rest.slug,
      upiEnabled: !!rest.upi_id,
      gstNumber: rest.gst_number || null,
      gstPercent: Number(rest.gst_percent || 0),
      serviceChargePercent: Number(rest.service_charge_percent || 0),
    },
    table,
    categories: cats.filter((c) => c.items.length),
  });
});

// POST place an order. Prices and taxes always come from the DB, never from the client.
r.post('/:slug/orders', orderLimiter, (req, res) => {
  const { tableToken, items, paymentMethod = 'CASH', customerName, idempotencyKey } = req.body || {};
  const rest = db.prepare('SELECT id, upi_id, gst_percent, service_charge_percent FROM restaurants WHERE slug=?').get(req.params.slug);
  if (!rest) return res.status(404).json({ error: 'Restaurant not found' });
  const table = db.prepare('SELECT id FROM tables WHERE restaurant_id=? AND token=?').get(rest.id, tableToken || '');
  if (!table) return res.status(400).json({ error: 'Invalid table QR code' });
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Cart is empty' });
  if (!['CASH', 'UPI'].includes(paymentMethod)) return res.status(400).json({ error: 'Invalid payment method' });
  if (paymentMethod === 'UPI' && !rest.upi_id) return res.status(400).json({ error: 'UPI not enabled for this restaurant' });

  if (idempotencyKey) {
    const dup = db.prepare('SELECT id FROM orders WHERE idem_key=?').get(`${rest.id}:${idempotencyKey}`);
    if (dup) {
      const o = getOrder(dup.id);
      return res.json(publicView(o));
    }
  }

  const create = db.transaction(() => {
    const { lines, subtotal, serviceCharge, taxTotal, total } = buildOrderPricing(rest, items);

    const publicId = crypto.randomBytes(9).toString('base64url');
    const oid = db.prepare(`INSERT INTO orders (
      public_id, restaurant_id, table_id, customer_name, payment_method, subtotal, tax_total, service_charge, total, idem_key
    ) VALUES (?,?,?,?,?,?,?,?,?,?)`).run(
      publicId,
      rest.id,
      table.id,
      String(customerName || '').slice(0, 60),
      paymentMethod,
      subtotal,
      taxTotal,
      serviceCharge,
      total,
      idempotencyKey ? `${rest.id}:${idempotencyKey}` : null,
    ).lastInsertRowid;

    const ins = db.prepare('INSERT INTO order_items (order_id, menu_item_id, name, price, qty, note) VALUES (?,?,?,?,?,?)');
    lines.forEach((l) => ins.run(oid, l.m.id, l.m.name, l.m.price, l.qty, l.note));
    return oid;
  });

  try {
    const id = create();
    const o = emitOrder(req.app.get('io'), id);
    res.status(201).json(publicView(o));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// GET order status for the customer's tracking page
r.get('/orders/:publicId', (req, res) => {
  const row = db.prepare('SELECT id FROM orders WHERE public_id=?').get(req.params.publicId);
  if (!row) return res.status(404).json({ error: 'Order not found' });
  res.json(publicView(getOrder(row.id)));
});

export default r;
