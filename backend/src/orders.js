import db from './db.js';

export const roundMoney = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/**
 * Resolves line items against the database (never trusting client prices) and
 * computes subtotal, service charge, GST, and grand total.
 */
export function buildOrderPricing(rest, items, { allowUnavailable = false, fallbackLines = [] } = {}) {
  let subtotal = 0;
  const lines = items.map((i) => {
    const qty = Math.min(50, Math.max(1, parseInt(i.qty, 10) || 0));
    let m = null;
    if (i.menuItemId) {
      const sql = allowUnavailable
        ? 'SELECT id, name, price FROM menu_items WHERE id=? AND restaurant_id=?'
        : 'SELECT id, name, price FROM menu_items WHERE id=? AND restaurant_id=? AND available=1';
      m = db.prepare(sql).get(i.menuItemId, rest.id);
    }
    if (!m && fallbackLines.length) {
      const prev = fallbackLines.find((f) => f.name === i.name);
      if (prev) m = { id: prev.menu_item_id || null, name: prev.name, price: prev.price };
    }
    if (!m) throw new Error(`Item ${i.menuItemId || i.name || ''} is unavailable`);
    subtotal += m.price * qty;
    return { m, qty, note: String(i.note || '').slice(0, 200) };
  });

  subtotal = roundMoney(subtotal);
  const serviceCharge = roundMoney(subtotal * (Number(rest.service_charge_percent || 0) / 100));
  const taxTotal = roundMoney(subtotal * (Number(rest.gst_percent || 0) / 100));
  const total = roundMoney(subtotal + serviceCharge + taxTotal);
  return { lines, subtotal, serviceCharge, taxTotal, total };
}

export function getOrder(id) {
  const o = db.prepare(`SELECT o.*, t.label AS table_label,
    r.name AS restaurant_name, r.upi_id, r.gst_number
    FROM orders o
    LEFT JOIN tables t ON t.id=o.table_id
    JOIN restaurants r ON r.id=o.restaurant_id
    WHERE o.id=?`).get(id);
  if (!o) return null;
  o.items = db.prepare('SELECT menu_item_id, name, price, qty, note FROM order_items WHERE order_id=?').all(id);
  return o;
}

export function upiLink(o) {
  if (o.payment_method !== 'UPI' || !o.upi_id) return null;
  const q = new URLSearchParams({
    pa: o.upi_id,
    pn: o.restaurant_name,
    am: Number(o.total).toFixed(2),
    cu: 'INR',
    tn: `Order ${o.public_id.slice(0, 6)}`,
  });
  return `upi://pay?${q.toString()}`;
}

// Push the latest order state to staff dashboards and to the customer's tracking page
export function emitOrder(io, id) {
  const o = getOrder(id);
  if (!o) return null;
  if (io) {
    io.to(`restaurant:${o.restaurant_id}`).emit('order:update', o);
    io.to(`order:${o.public_id}`).emit('order:update', publicView(o));
  }
  return o;
}

export function publicView(o) {
  return {
    publicId: o.public_id,
    status: o.status,
    paymentMethod: o.payment_method,
    paymentStatus: o.payment_status,
    subtotal: o.subtotal ?? o.total,
    taxTotal: o.tax_total ?? 0,
    serviceCharge: o.service_charge ?? 0,
    total: o.total,
    gstNumber: o.gst_number || null,
    tableLabel: o.table_label,
    restaurantName: o.restaurant_name,
    items: o.items,
    createdAt: o.created_at,
    upiLink: upiLink(o),
  };
}
