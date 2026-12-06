import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db } from '../db.js';
import { csrf, rejectForm, requireAdmin, token, verifyPassword } from '../middleware/security.js';

export const auth = Router();
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: false,
  handler: (_req, res) => res.status(429).send('Too many sign-in attempts. Try again in 15 minutes.'),
});

auth.get('/login', (req, res) => {
  if (req.session.adminId) return res.redirect(303, '/admin');
  res.page('Admin/Login');
});

auth.post('/login', csrf, loginLimit, async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = req.body.password;
  if (!email || email.length > 254 || typeof password !== 'string' || password.length > 256 || !password) {
    return rejectForm(req, res, '/admin/login', { email: 'Enter your email and password.' });
  }
  const { rows: [account] } = await db.query('SELECT id, email, password_hash FROM admins WHERE email = $1', [email]);
  if (!(await verifyPassword(password, account?.password_hash))) {
    return rejectForm(req, res, '/admin/login', { email: 'Email or password is incorrect.' });
  }
  await new Promise((accept, reject) => req.session.regenerate(error => error ? reject(error) : accept()));
  req.session.adminId = account.id;
  req.session.adminEmail = account.email;
  req.session.csrf = token();
  res.redirect(303, '/admin');
});

auth.post('/logout', requireAdmin, csrf, (req, res, next) => {
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie('lr.sid');
    res.clearCookie('XSRF-TOKEN');
    res.redirect(303, '/admin/login');
  });
});
