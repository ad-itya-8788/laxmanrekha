import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scrypt);
export const token = () => randomBytes(32).toString('hex');
export const secureCookie = process.env.VERCEL === '1' || process.env.COOKIE_SECURE === 'true';
export function trustedProxyHops(hosted, configured = process.env.TRUST_PROXY) {
  if (hosted) return 1;
  const hops = Number(configured ?? 0);
  if (!Number.isSafeInteger(hops) || hops < 0) throw new Error('TRUST_PROXY must be a non-negative integer.');
  return hops;
}
const adminPages = new Set([
  '/admin', '/admin/products', '/admin/categories', '/admin/customers', '/admin/enquiries',
  '/admin/orders', '/admin/analytics', '/admin/banners', '/admin/collections', '/admin/settings',
]);

export function safeAdminReturnTo(value) {
  if (typeof value !== 'string' || value.length > 2048) return '/admin';
  try {
    const url = new URL(value, 'https://admin.invalid');
    if (url.origin !== 'https://admin.invalid' || !adminPages.has(url.pathname)) return '/admin';
    return url.pathname + url.search;
  } catch {
    return '/admin';
  }
}

export function writeCsrfCookie(res, value) {
  res.cookie('XSRF-TOKEN', value, { sameSite: 'lax', secure: secureCookie, path: '/' });
}

export async function hashPassword(password, salt = token()) {
  const key = await deriveKey(password, salt, 64);
  return salt + ':' + key.toString('hex');
}

export async function verifyPassword(password, hash) {
  const candidate = await hashPassword(password, hash?.split(':')[0]);
  return Boolean(hash && equal(candidate, hash));
}

function equal(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function csrf(req, res, next) {
  const supplied = req.get('X-XSRF-TOKEN');
  if (req.session.csrf && supplied && equal(req.session.csrf, supplied)) return next();
  const message = 'Your security token expired. Please try again.';
  req.session.csrf = token();
  writeCsrfCookie(res, req.session.csrf);
  if (wantsJson(req)) {
    return res.status(419).json({ ok: false, code: 'CSRF_TOKEN_EXPIRED', message });
  }
  const authenticated = Boolean(req.session.adminId);
  if (authenticated) req.session.errors = { auth: message };
  else req.session.errors = { email: 'This sign-in page expired. Please try again.' };
  const target = authenticated
    ? safeAdminReturnTo(req.get('referer'))
    : '/admin/login?returnTo=' + encodeURIComponent(safeAdminReturnTo(req.body?.returnTo));
  res.redirect(303, target);
}

export const wantsJson = req => /\bapplication\/json\b/i.test(req.get('accept') || '') && req.get('X-Inertia') !== 'true';

export function requireAdmin(req, res, next) {
  if (req.session.adminId) return next();
  if (wantsJson(req) || req.path.startsWith('/api/')) {
    return res.status(401).json({ ok: false, code: 'AUTH_REQUIRED', message: 'Your admin session expired. Sign in again.' });
  }
  res.redirect(303, '/admin/login?returnTo=' + encodeURIComponent(safeAdminReturnTo(req.originalUrl)));
}

export function rejectForm(req, res, target, errors) {
  req.session.errors = errors;
  res.redirect(303, target);
}
