import { startEmailWorker } from './email-outbox.js';
import express from 'express';
import session from 'express-session';
import connectPg from 'connect-pg-simple';
import compression from 'compression';
import { resolve } from 'node:path';
import { db } from './db.js';
import { createInertia } from './inertia.js';
import { csrf, requireAdmin, secureCookie, token, wantsJson, writeCsrfCookie } from './middleware/security.js';
import { store } from './routes/store.js';
import { api } from './routes/api.js';
import { auth } from './routes/auth.js';
import { admin } from './routes/admin.js';
import { uploadImage, uploadsDir } from './uploads.js';
import { ogProduct } from './og.js';
import { optimizedImage } from './images.js';

const hosted = process.env.VERCEL === '1';
const production = hosted || process.argv.includes('--production');
const app = express();
const port = Number(process.env.PORT ?? 3000);
const secret = process.env.SESSION_SECRET;
if (!secret || secret.length < 32) throw new Error('Set SESSION_SECRET to at least 32 characters.');
const sessionMaxAge = process.env.ADMIN_SESSION_MAX_AGE_MS === undefined
  ? 8 * 60 * 60 * 1000
  : Number(process.env.ADMIN_SESSION_MAX_AGE_MS);
if (!Number.isSafeInteger(sessionMaxAge) || sessionMaxAge < 15 * 60 * 1000 || sessionMaxAge > 30 * 24 * 60 * 60 * 1000) {
  throw new Error('ADMIN_SESSION_MAX_AGE_MS must be between 900000 and 2592000000.');
}
const secure = secureCookie;
app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? (hosted ? 1 : 0)));
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'X-DNS-Prefetch-Control': 'on',
    ...(secure ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
  });
  next();
});
app.use(compression({ threshold: 1024, level: 6 }));

const publicDir = production ? resolve('dist') : resolve('public');
app.use('/images', express.static(resolve(publicDir, 'images'), { maxAge: '7d', immutable: false }));
app.use('/icons', express.static(resolve(publicDir, 'icons'), { maxAge: '30d', immutable: false }));
app.use('/uploads', express.static(uploadsDir, { maxAge: '365d', immutable: true, fallthrough: true }));
app.get('/og/products/:file', ogProduct);
app.get('/img', optimizedImage);

let transformHtml;
if (production) app.use('/assets', express.static(resolve('dist/assets'), { immutable: true, maxAge: '1y' }));
else {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  app.use((req, res, next) => {
    const path = new URL(req.path, 'http://localhost').pathname;
    const viteModule = /^\/(?:@vite\/client$|@react-refresh$|src\/client\/|node_modules\/\.vite\/deps\/|node_modules\/vite\/dist\/client\/env\.mjs$)/;
    if (viteModule.test(path) && !/%(?:2f|5c|25)/i.test(path)) {
      return vite.middlewares(req, res, next);
    }
    next();
  });
  transformHtml = (url, html) => vite.transformIndexHtml(url, html);
}
app.use(express.static(publicDir, { maxAge: '7d', index: false, immutable: false }));

app.use('/admin', (_req, res, next) => {
  res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
  next();
});

app.use('/admin', session({
  name: 'lr.sid',
  store: new (connectPg(session))({ pool: db, tableName: 'sessions', ...(hosted ? { pruneSessionInterval: false } : {}) }),
  secret,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: sessionMaxAge },
}));
app.use('/admin', (req, res, next) => {
  if (req.method === 'GET') {
    req.session.csrf ??= token();
    writeCsrfCookie(res, req.session.csrf);
  }
  next();
});

app.post('/admin/uploads/image', requireAdmin, csrf, express.json({ limit: hosted ? '4mb' : '7mb' }), uploadImage);

app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: false, limit: '256kb' }));
app.use(createInertia(production, transformHtml));
app.use('/api', api);
app.use(store);
app.use('/admin', auth, admin);
app.use((_req, res) => res.status(404).page('Error', { message: 'Page unavailable' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = [400, 403, 404, 413].includes(error.status) ? error.status : 500;
  if (status === 500) console.error('Request failed:', req.method, req.route?.path, error.code || error.name);
  const message = {
    400: 'The request could not be read.',
    403: 'This request is not permitted.',
    404: 'The requested resource was not found.',
    413: 'The request is too large. Try a smaller image.',
    500: 'Something went wrong. Please try again.',
  }[status];
  res.set('Cache-Control', 'private, no-store');
  if (wantsJson(req) || req.path.startsWith('/api/')) return res.status(status).json({ ok: false, message });
  if (res.page && !req.path.startsWith('/admin')) return res.status(status).page('Error', { message });
  res.status(status).send(message);
});
if (!hosted) startEmailWorker();
if (!hosted) app.listen(port, () => console.log('Listening at http://localhost:' + port));
export default app;

