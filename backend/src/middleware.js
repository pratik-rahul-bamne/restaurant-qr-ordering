import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import db from './db.js';
import { JWT_SECRET } from './config.js';

export function auth(req, res, next) {
  const h = req.headers.authorization || '';
  try {
    const payload = jwt.verify(h.startsWith('Bearer ') ? h.slice(7) : '', JWT_SECRET);
    const u = db.prepare('SELECT id, restaurant_id, role, name, active FROM users WHERE id=?').get(payload.id);
    if (!u || !u.active) return res.status(401).json({ error: 'Account inactive or not found' });
    req.user = { id: u.id, rid: u.restaurant_id, role: u.role, name: u.name };
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

export const role = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Forbidden' });

const skipTest = () => process.env.NODE_ENV === 'test';

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipTest,
  message: { error: 'Too many authentication attempts. Please try again in a few minutes.' },
});

export const orderLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipTest,
  message: { error: 'Too many orders from this device. Please wait a moment.' },
});
