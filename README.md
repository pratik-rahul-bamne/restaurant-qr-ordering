# QR Restaurant Ordering (multi-tenant)

Customers scan a table QR, browse a bilingual (English/Marathi) menu, order, and pay by Cash or UPI. Kitchen/staff see orders live and update their status; customers see status change live.

**Stack:** React + Vite (frontend) · Node.js + Express + Socket.IO (backend) · SQLite via better-sqlite3 (swap to PostgreSQL for production) · JWT auth · `qrcode` for QR generation.

## Run locally

```bash
# 1. Backend (http://localhost:4000)
cd backend
npm install
npm run seed      # creates demo restaurant "RR Bistro" and prints table URLs
npm run dev

# 2. Frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

- Staff login: http://localhost:5173/admin/login — `admin@rrbistro.com` / `admin123`
- Customer menu: open a table URL printed by `npm run seed` (format `/r/rr-bistro/t/<token>`), or Admin → Tables → View QR and scan it with your phone (use your PC's LAN IP in `PUBLIC_URL` in `backend/.env` so phones can reach it).

## Production (single deploy)

```bash
cd frontend && npm install && npm run build
cd ../backend && npm install && PUBLIC_URL=https://yourdomain.com JWT_SECRET=<long-random> npm start
```
The backend serves `frontend/dist` automatically. Set `PUBLIC_URL` to your real domain *before* generating QR codes.

## End-to-end flow

1. Owner registers → adds categories, menu items (English + Marathi names), UPI ID, tables.
2. Admin → Tables → View QR → print and stick on each table. QR = `PUBLIC_URL/r/{slug}/t/{random token}`.
3. Customer scans → `GET /api/public/:slug/menu?table=TOKEN` → adds items → `POST /api/public/:slug/orders`.
4. Server re-prices from DB, stores order, emits `order:update` over Socket.IO to the staff room (dashboard beeps).
5. Staff advance status RECEIVED → PREPARING → READY → SERVED; customer page updates live.
6. UPI: customer taps "Pay now" (UPI deep link built from the restaurant's UPI ID); staff press "Mark paid" after confirming. Cash: staff press "Mark paid".

## API endpoints

### Auth
| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/api/auth/register` | `restaurantName, email, password, name?, slug?, upiId?` | creates restaurant + owner, returns JWT |
| POST | `/api/auth/login` | `email, password` | returns JWT |

### Public (customer, no login)
| Method | Path | Notes |
|---|---|---|
| GET | `/api/public/:slug/menu?table=TOKEN` | menu grouped by category for the scanned table |
| POST | `/api/public/:slug/orders` | `{tableToken, items:[{menuItemId, qty, note?}], paymentMethod: CASH\|UPI, customerName?, idempotencyKey?}` |
| GET | `/api/public/orders/:publicId` | order status for tracking page |

### Admin (header `Authorization: Bearer <JWT>`)
| Method | Path | Role |
|---|---|---|
| GET | `/api/admin/me` | any |
| PUT | `/api/admin/restaurant` `{name?, upi_id?}` | owner/manager |
| GET / POST | `/api/admin/categories` | POST: owner/manager |
| DELETE | `/api/admin/categories/:id` | owner/manager |
| GET / POST | `/api/admin/menu-items` | POST: owner/manager |
| PUT / DELETE | `/api/admin/menu-items/:id` | owner/manager (PUT `{available:0}` = sold out) |
| GET / POST | `/api/admin/tables` `{label}` | POST: owner/manager |
| DELETE | `/api/admin/tables/:id` | owner/manager |
| GET | `/api/admin/tables/:id/qr` | returns `{url, dataUrl}` PNG QR |
| GET | `/api/admin/orders?scope=active\|all` | any |
| PATCH | `/api/admin/orders/:id/status` `{status}` | any staff |
| PATCH | `/api/admin/orders/:id/pay` | any staff |
| GET | `/api/admin/stats` | today's orders, sales, collected, top items |

### Socket.IO events
- Client → `join:order` (publicId) · `join:staff` (JWT)
- Server → `order:update` (full order for staff, public view for customer)

## Security notes
- Table tokens are random, so tables can't be spoofed by editing `table=1`.
- Prices are always read from the database, never trusted from the client.
- `idempotencyKey` prevents duplicate orders on double-tap/retry.
- Every query is scoped by `restaurant_id` (multi-tenant isolation).
- Change `JWT_SECRET` before deploying. Add rate limiting (`express-rate-limit`) and HTTPS in production.

## Next steps
Razorpay/Cashfree webhooks for auto-confirming UPI, PostgreSQL, image upload (S3/Cloudinary), kitchen user management, coupons, analytics, subscriptions.
