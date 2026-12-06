import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scrypt);
export const token = () => randomBytes(32).toString('hex');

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
  const message = 'Your session expired. Refresh the page and try again.';
  if (wantsJson(req)) return res.status(403).json({ ok: false, message });
  res.status(403).send(message);
}

export const wantsJson = req => /\bapplication\/json\b/i.test(req.get('accept') || '') && req.get('X-Inertia') !== 'true';

export function requireAdmin(req, res, next) {
  if (req.session.adminId) return next();
  if (wantsJson(req) || req.path.startsWith('/api/')) {
    return res.status(401).json({ ok: false, message: 'Your session expired. Sign in again.' });
  }
  res.redirect(303, '/admin/login');
}

export function rejectForm(req, res, target, errors) {
  req.session.errors = errors;
  res.redirect(303, target);
}
