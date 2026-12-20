import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_FILE || path.join(dir, '..', 'data.db');

// Ensure the database directory exists
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8'));

// Idempotent column migrations for existing databases
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('restaurants', 'gst_number', 'TEXT');
ensureColumn('restaurants', 'gst_percent', 'REAL NOT NULL DEFAULT 0');
ensureColumn('restaurants', 'service_charge_percent', 'REAL NOT NULL DEFAULT 0');
ensureColumn('restaurants', 'timezone', "TEXT NOT NULL DEFAULT 'Asia/Kolkata'");
ensureColumn('restaurants', 'plan', "TEXT NOT NULL DEFAULT 'trial'");

ensureColumn('users', 'active', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('users', 'created_at', 'TEXT');
db.exec('UPDATE users SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL');

ensureColumn('orders', 'subtotal', 'REAL NOT NULL DEFAULT 0');
ensureColumn('orders', 'tax_total', 'REAL NOT NULL DEFAULT 0');
ensureColumn('orders', 'service_charge', 'REAL NOT NULL DEFAULT 0');
db.exec('UPDATE orders SET subtotal = total WHERE subtotal = 0 AND total > 0');

export default db;
