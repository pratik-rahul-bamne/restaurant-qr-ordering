import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import db from './db.js';
import { PUBLIC_URL } from './config.js';

if (db.prepare("SELECT 1 FROM restaurants WHERE slug='rr-bistro'").get()) {
  console.log('Demo data already exists.');
} else {
  const rid = db.prepare("INSERT INTO restaurants (name,slug,upi_id) VALUES ('RR Bistro','rr-bistro','rrbistro@upi')").run().lastInsertRowid;
  db.prepare('INSERT INTO users (restaurant_id,name,email,password_hash,role) VALUES (?,?,?,?,?)')
    .run(rid, 'Owner', 'admin@rrbistro.com', bcrypt.hashSync('admin123', 10), 'owner');
  const cat = (n, m, s) => db.prepare('INSERT INTO categories (restaurant_id,name,name_mr,sort) VALUES (?,?,?,?)').run(rid, n, m, s).lastInsertRowid;
  const item = (c, n, m, p, v) => db.prepare('INSERT INTO menu_items (restaurant_id,category_id,name,name_mr,price,veg) VALUES (?,?,?,?,?,?)').run(rid, c, n, m, p, v);
  const momos = cat('Momos', 'मोमोज', 1), chinese = cat('Chinese', 'चायनीज', 2), cafe = cat('Cafe', 'कॅफे', 3);
  item(momos, 'Veg Steam Momos', 'व्हेज स्टीम मोमोज', 80, 1);
  item(momos, 'Paneer Fried Momos', 'पनीर फ्राईड मोमोज', 110, 1);
  item(momos, 'Chicken Steam Momos', 'चिकन स्टीम मोमोज', 100, 0);
  item(chinese, 'Veg Hakka Noodles', 'व्हेज हक्का नूडल्स', 120, 1);
  item(chinese, 'Chicken Schezwan Rice', 'चिकन शेझवान राईस', 150, 0);
  item(cafe, 'Cold Coffee', 'कोल्ड कॉफी', 90, 1);
  item(cafe, 'Masala Chai', 'मसाला चहा', 25, 1);
  for (let i = 1; i <= 5; i++)
    db.prepare('INSERT INTO tables (restaurant_id,label,token) VALUES (?,?,?)').run(rid, `Table ${String(i).padStart(2, '0')}`, crypto.randomBytes(9).toString('base64url'));
  console.log('Seeded demo restaurant. Login: admin@rrbistro.com / admin123');
}
const rows = db.prepare("SELECT t.label, t.token FROM tables t JOIN restaurants r ON r.id=t.restaurant_id WHERE r.slug='rr-bistro'").all();
rows.forEach((t) => console.log(`${t.label}: ${PUBLIC_URL}/r/rr-bistro/t/${t.token}`));
