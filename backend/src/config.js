export const IS_PROD = process.env.NODE_ENV === 'production';
export const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
export const PUBLIC_URL = (process.env.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, '');
export const PORT = process.env.PORT || 4000;
export const STATUSES = ['RECEIVED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'];
export const ROLES = ['owner', 'manager', 'kitchen', 'waiter'];
export const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata';

export const CORS_ORIGINS = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim().replace(/\/$/, ''))
  .filter(Boolean);

if (IS_PROD) {
  if (!process.env.JWT_SECRET || JWT_SECRET === 'dev-secret-change-me' || JWT_SECRET.length < 24) {
    throw new Error('FATAL: Set a strong JWT_SECRET (min 24 chars) when NODE_ENV=production');
  }
  if (!process.env.PUBLIC_URL || /localhost|127\.0\.0\.1/i.test(PUBLIC_URL)) {
    throw new Error('FATAL: Set PUBLIC_URL to your production domain when NODE_ENV=production');
  }
}
