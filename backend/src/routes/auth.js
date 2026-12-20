import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import db from '../db.js';
import { JWT_SECRET } from '../config.js';
import { auth, authLimiter } from '../middleware.js';

const r = Router();
const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cleanEmail = (e) => String(e || '').trim().toLowerCase();
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const sign = (u) => jwt.sign({ id: u.id, rid: u.restaurant_id, role: u.role, name: u.name }, JWT_SECRET, { expiresIn: '7d' });

// Register a new restaurant + owner account
r.post('/register', authLimiter, (req, res) => {
  const { restaurantName, slug, name, email, password, upiId } = req.body || {};
  const normalizedEmail = cleanEmail(email);
  const restName = String(restaurantName || '').trim();
  if (!restName || !isEmail(normalizedEmail) || !password || String(password).length < 6) {
    return res.status(400).json({ error: 'Valid restaurantName, email and password (min 6 chars) are required' });
  }
  let s = slugify(slug || restName);
  if (!s) s = `restaurant-${crypto.randomBytes(3).toString('hex')}`;
  if (db.prepare('SELECT 1 FROM restaurants WHERE slug=?').get(s)) return res.status(409).json({ error: 'Slug already taken' });
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(normalizedEmail)) return res.status(409).json({ error: 'Email already registered' });

  const tx = db.transaction(() => {
    const rid = db.prepare('INSERT INTO restaurants (name, slug, upi_id) VALUES (?,?,?)')
      .run(restName, s, upiId ? String(upiId).trim() : null).lastInsertRowid;
    const uid = db.prepare('INSERT INTO users (restaurant_id,name,email,password_hash,role) VALUES (?,?,?,?,?)')
      .run(rid, String(name || 'Owner').trim(), normalizedEmail, bcrypt.hashSync(String(password), 10), 'owner').lastInsertRowid;
    return db.prepare('SELECT * FROM users WHERE id=?').get(uid);
  });
  const u = tx();
  res.status(201).json({ token: sign(u), user: { name: u.name, role: u.role }, slug: s });
});

r.post('/login', authLimiter, (req, res) => {
  const { email, password } = req.body || {};
  const normalizedEmail = cleanEmail(email);
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(normalizedEmail);
  if (!u || !u.active || !bcrypt.compareSync(String(password || ''), u.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  res.json({ token: sign(u), user: { name: u.name, role: u.role } });
});

r.post('/change-password', auth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!u || !bcrypt.compareSync(String(currentPassword || ''), u.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect' });
  }
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(String(newPassword), 10), u.id);
  res.json({ ok: true });
});

export default r;
