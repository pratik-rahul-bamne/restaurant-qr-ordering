import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import http from 'http';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import { CORS_ORIGINS, IS_PROD, JWT_SECRET, PORT, PUBLIC_URL } from './config.js';
import db from './db.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  const app = express();
  const server = http.createServer(app);

  const allowedOrigins = new Set([...CORS_ORIGINS, PUBLIC_URL]);
  const corsOrigin = (origin, cb) => {
    if (!origin || !IS_PROD || allowedOrigins.has(origin)) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  };

  const io = new Server(server, { cors: { origin: corsOrigin } });
  app.set('io', io);

  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  }));
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: '256kb' }));

  io.on('connection', (socket) => {
    // Customer tracking page joins a room keyed by the unguessable public order id
    socket.on('join:order', (publicId) => socket.join(`order:${publicId}`));
    // Staff dashboard joins their restaurant room (JWT required + active check)
    socket.on('join:staff', (token) => {
      try {
        const p = jwt.verify(token, JWT_SECRET);
        const u = db.prepare('SELECT restaurant_id, active FROM users WHERE id=?').get(p.id);
        if (u && u.active) socket.join(`restaurant:${u.restaurant_id}`);
      } catch { /* ignore */ }
    });
  });

  app.get('/api/health', (_req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // Serve the built frontend in production (single deployable)
  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use((err, _req, res, _next) => {
    if (err?.message === 'Not allowed by CORS') return res.status(403).json({ error: 'CORS blocked' });
    console.error('[server error]', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, server, io };
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  const { server } = createApp();
  server.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
}
