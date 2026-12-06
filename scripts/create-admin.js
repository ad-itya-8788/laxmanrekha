import { db } from '../src/server/db.js';
import { hashPassword } from '../src/server/middleware/security.js';

try {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email ?? '') || !password || password.length > 256) {
    throw new Error('Set a valid ADMIN_EMAIL and a nonempty ADMIN_PASSWORD of up to 256 characters.');
  }
  const result = await db.query('INSERT INTO admins (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING', [email, await hashPassword(password)]);
  console.log(result.rowCount ? 'Admin created.' : 'Admin already exists.');
} finally {
  await db.end();
}
