import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db } from '../db.js';
import {
  csrf, rejectForm, requireAdmin, safeAdminReturnTo, secureCookie, token, verifyPassword, writeCsrfCookie,
} from '../middleware/security.js';

export const auth = Router();
const loginUrl = returnTo => '/admin/login?returnTo=' + encodeURIComponent(returnTo);
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: false,
  handler: (req, res) => {
    req.session.errors = { email: 'Too many sign-in attempts. Try again in 15 minutes.' };
    res.redirect(303, loginUrl(safeAdminReturnTo(req.body?.returnTo)));
  },
});

auth.get('/login', (req, res) => {
  const returnTo = safeAdminReturnTo(req.query.returnTo);
  if (req.session.adminId) return res.redirect(303, returnTo);
  res.page('Admin/Login', { returnTo });
});

auth.post('/login', csrf, loginLimit, async (req, res) => {
  const returnTo = safeAdminReturnTo(req.body?.returnTo);
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = req.body.password;
  if (!email || email.length > 254 || typeof password !== 'string' || password.length > 256 || !password) {
    return rejectForm(req, res, loginUrl(returnTo), { email: 'Enter your email and password.' });
  }
  const { rows: [account] } = await db.query('SELECT id, email, password_hash FROM admins WHERE email = $1', [email]);
  if (!(await verifyPassword(password, account?.password_hash))) {
    return rejectForm(req, res, loginUrl(returnTo), { email: 'Email or password is incorrect.' });
  }
  await new Promise((accept, reject) => req.session.regenerate(error => error ? reject(error) : accept()));
  req.session.adminId = account.id;
  req.session.adminEmail = account.email;
  req.session.csrf = token();
  writeCsrfCookie(res, req.session.csrf);
  res.redirect(303, returnTo);
});

auth.post('/logout', requireAdmin, csrf, (req, res, next) => {
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie('lr.sid', { httpOnly: true, sameSite: 'lax', secure: secureCookie, path: '/' });
    res.clearCookie('XSRF-TOKEN', { sameSite: 'lax', secure: secureCookie, path: '/' });
    res.redirect(303, '/admin/login');
  });
});
