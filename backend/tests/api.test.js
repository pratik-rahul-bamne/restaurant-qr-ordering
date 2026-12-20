import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const tmpDb = path.join(os.tmpdir(), `qr-test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
process.env.DB_FILE = tmpDb;
process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/server.js');
const { server } = createApp();

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/api`;

async function req(p, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${p}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test.after(() => {
  server.close();
  [tmpDb, `${tmpDb}-shm`, `${tmpDb}-wal`].forEach((f) => {
    try { fs.unlinkSync(f); } catch {}
  });
});

test('health check returns ok', async () => {
  const r = await req('/health');
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
});

test('multi-tenant isolation, GST/service-charge pricing, idempotency, and RBAC', async () => {
  // 1. Register Tenant A and Tenant B
  const regA = await req('/auth/register', {
    method: 'POST',
    body: { restaurantName: 'Cafe Alpha', email: 'Alpha@Example.com', password: 'password123', upiId: 'alpha@upi' },
  });
  assert.equal(regA.status, 201);
  const tokenA = regA.data.token;

  const regB = await req('/auth/register', {
    method: 'POST',
    body: { restaurantName: 'Cafe Beta', email: 'beta@example.com', password: 'password123' },
  });
  assert.equal(regB.status, 201);
  const tokenB = regB.data.token;

  // Login normalizes email case
  const loginA = await req('/auth/login', {
    method: 'POST',
    body: { email: '  alpha@example.com ', password: 'password123' },
  });
  assert.equal(loginA.status, 200);

  // 2. Configure 5% GST + 10% Service Charge on Tenant A
  const cfg = await req('/admin/restaurant', {
    method: 'PUT',
    token: tokenA,
    body: { gst_percent: 5, service_charge_percent: 10, gst_number: '27AAAAA0000A1Z5' },
  });
  assert.equal(cfg.status, 200);

  // 3. Tenant A adds category, menu item (₹200), and table
  const cat = await req('/admin/categories', { method: 'POST', token: tokenA, body: { name: 'Snacks' } });
  const item = await req('/admin/menu-items', {
    method: 'POST',
    token: tokenA,
    body: { name: 'Paneer Wrap', price: 200, category_id: cat.data.id, veg: true },
  });
  const table = await req('/admin/tables', { method: 'POST', token: tokenA, body: { label: 'T1' } });
  assert.equal(item.status, 201);
  assert.equal(table.status, 201);

  // 4. Tenant B cannot modify Tenant A's item or table
  const crossEdit = await req(`/admin/menu-items/${item.data.id}`, {
    method: 'PUT',
    token: tokenB,
    body: { price: 1 },
  });
  assert.equal(crossEdit.status, 404);

  // 5. Customer places order with idempotency key (qty 2 × ₹200 = ₹400 subtotal, ₹40 SC, ₹20 GST = ₹460)
  const orderBody = {
    tableToken: table.data.token,
    paymentMethod: 'UPI',
    customerName: 'Riya',
    idempotencyKey: 'idem-001',
    items: [{ menuItemId: item.data.id, qty: 2, note: 'Extra spicy' }],
  };
  const o1 = await req('/public/cafe-alpha/orders', { method: 'POST', body: orderBody });
  assert.equal(o1.status, 201);
  assert.equal(o1.data.subtotal, 400);
  assert.equal(o1.data.serviceCharge, 40);
  assert.equal(o1.data.taxTotal, 20);
  assert.equal(o1.data.total, 460);
  assert.ok(o1.data.upiLink.includes('am=460.00'));

  // Retry with same idempotencyKey returns same order without duplicating
  const o2 = await req('/public/cafe-alpha/orders', { method: 'POST', body: orderBody });
  assert.equal(o2.data.publicId, o1.data.publicId);

  // 6. Staff RBAC: Owner creates kitchen user; kitchen can advance order but cannot edit menu/staff
  const staff = await req('/admin/users', {
    method: 'POST',
    token: tokenA,
    body: { name: 'Chef Raj', email: 'chef@alpha.com', password: 'password123', role: 'kitchen' },
  });
  assert.equal(staff.status, 201);

  const loginChef = await req('/auth/login', {
    method: 'POST',
    body: { email: 'chef@alpha.com', password: 'password123' },
  });
  const chefToken = loginChef.data.token;

  const chefOrders = await req('/admin/orders', { token: chefToken });
  assert.equal(chefOrders.status, 200);
  assert.equal(chefOrders.data.length, 1);

  const chefAdvance = await req(`/admin/orders/${chefOrders.data[0].id}/status`, {
    method: 'PATCH',
    token: chefToken,
    body: { status: 'PREPARING' },
  });
  assert.equal(chefAdvance.status, 200);
  assert.equal(chefAdvance.data.status, 'PREPARING');

  const chefForbiddenMenu = await req('/admin/menu-items', {
    method: 'POST',
    token: chefToken,
    body: { name: 'Hack', price: 1 },
  });
  assert.equal(chefForbiddenMenu.status, 403);

  const chefForbiddenStaff = await req('/admin/users', { token: chefToken });
  assert.equal(chefForbiddenStaff.status, 403);

  // 7. Staff takes a walk-in order & modifies an existing active order
  const item2 = await req('/admin/menu-items', {
    method: 'POST',
    token: tokenA,
    body: { name: 'Masala Chai', price: 50, category_id: cat.data.id, veg: true },
  });
  const staffOrder = await req('/admin/orders', {
    method: 'POST',
    token: chefToken,
    body: {
      customerName: 'Walk-in Guest',
      paymentMethod: 'CASH',
      items: [{ menuItemId: item.data.id, qty: 1, note: 'No onion' }],
    },
  });
  assert.equal(staffOrder.status, 201);
  assert.equal(staffOrder.data.subtotal, 200);
  assert.equal(staffOrder.data.total, 230); // 200 + 20 SC + 10 GST

  // Cross-tenant cannot modify Tenant A's order
  const crossOrderEdit = await req(`/admin/orders/${staffOrder.data.id}`, {
    method: 'PUT',
    token: tokenB,
    body: { items: [{ menuItemId: item.data.id, qty: 1 }] },
  });
  assert.equal(crossOrderEdit.status, 404);

  // Chef modifies the active order: qty 1 -> 2 + adds Masala Chai + switches to UPI
  const modified = await req(`/admin/orders/${staffOrder.data.id}`, {
    method: 'PUT',
    token: chefToken,
    body: {
      tableId: table.data.id,
      customerName: 'Walk-in Updated',
      paymentMethod: 'UPI',
      items: [
        { menuItemId: item.data.id, qty: 2, note: 'Extra hot' },
        { menuItemId: item2.data.id, qty: 2, note: '' },
      ],
    },
  });
  assert.equal(modified.status, 200);
  assert.equal(modified.data.table_label, 'T1');
  assert.equal(modified.data.payment_method, 'UPI');
  assert.equal(modified.data.subtotal, 500); // 2*200 + 2*50
  assert.equal(modified.data.total, 575); // 500 + 50 SC + 25 GST

  // Cannot modify after SERVED
  await req(`/admin/orders/${staffOrder.data.id}/status`, {
    method: 'PATCH',
    token: chefToken,
    body: { status: 'SERVED' },
  });
  const editServed = await req(`/admin/orders/${staffOrder.data.id}`, {
    method: 'PUT',
    token: chefToken,
    body: { items: [{ menuItemId: item.data.id, qty: 1 }] },
  });
  assert.equal(editServed.status, 400);

  // 8. Owner can edit public slug with uniqueness & validity checks
  const dupSlug = await req('/admin/restaurant', {
    method: 'PUT',
    token: tokenA,
    body: { slug: 'cafe-beta' },
  });
  assert.equal(dupSlug.status, 409);

  const badSlug = await req('/admin/restaurant', {
    method: 'PUT',
    token: tokenA,
    body: { slug: '!!!' },
  });
  assert.equal(badSlug.status, 400);

  const okSlug = await req('/admin/restaurant', {
    method: 'PUT',
    token: tokenA,
    body: { slug: 'Alpha Bistro!' },
  });
  assert.equal(okSlug.status, 200);
  assert.equal(okSlug.data.slug, 'alpha-bistro');

  const newMenu = await req(`/public/alpha-bistro/menu?table=${table.data.token}`);
  assert.equal(newMenu.status, 200);
  const oldMenu = await req(`/public/cafe-alpha/menu?table=${table.data.token}`);
  assert.equal(oldMenu.status, 404);
});
