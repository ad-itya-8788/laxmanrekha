import test from 'node:test';
import assert from 'node:assert/strict';
import { csrf, requireAdmin, safeAdminReturnTo } from '../src/server/middleware/security.js';

function response() {
  return {
    cookies: {},
    cookie(name, value, options) { this.cookies[name] = { value, options }; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    redirect(code, location) { this.statusCode = code; this.location = location; return this; },
  };
}

function request({ accept = 'application/json', inertia = 'false', path = '/api/items', url, session = {}, body = {}, referer } = {}) {
  const headers = { accept, 'X-Inertia': inertia, referer };
  return {
    session, body, path, originalUrl: url ?? '/admin' + path,
    get(name) { return headers[name.toLowerCase()] ?? headers[name] ?? ''; },
  };
}

test('only known admin pages can be used as post-login destinations', () => {
  assert.equal(safeAdminReturnTo('/admin/products?status=draft'), '/admin/products?status=draft');
  assert.equal(safeAdminReturnTo('https://example.com/admin'), '/admin');
  assert.equal(safeAdminReturnTo('/admin/logout'), '/admin');
});

test('a stale JSON CSRF token returns 419 and refreshes the readable cookie', () => {
  const req = request({ session: { csrf: 'old-token', adminId: 7 } });
  const res = response();
  let continued = false;

  csrf(req, res, () => { continued = true; });

  assert.equal(continued, false);
  assert.equal(res.statusCode, 419);
  assert.equal(res.body.code, 'CSRF_TOKEN_EXPIRED');
  assert.equal(req.session.csrf, res.cookies['XSRF-TOKEN'].value);
  assert.notEqual(req.session.csrf, 'old-token');
});

test('an authenticated Inertia request gets a clean sign-in error instead of an error page', () => {
  const req = request({
    accept: 'text/html',
    inertia: 'true',
    session: { csrf: 'old-token', adminId: 7 },
    referer: '/admin/products',
  });
  const res = response();

  csrf(req, res, () => assert.fail('stale CSRF token must not continue'));

  assert.equal(res.statusCode, 303);
  assert.equal(res.location, '/admin/products');
  assert.match(req.session.errors.auth, /security token expired/i);
});

test('an Inertia login CSRF failure redirects back with a readable form error', () => {
  const req = request({
    accept: 'text/html',
    inertia: 'true',
    path: '/login',
    url: '/admin/login',
    body: { returnTo: '/admin/products' },
    session: { csrf: 'old-token' },
  });
  const res = response();

  csrf(req, res, () => assert.fail('stale CSRF token must not continue'));

  assert.equal(res.statusCode, 303);
  assert.equal(res.location, '/admin/login?returnTo=%2Fadmin%2Fproducts');
  assert.match(req.session.errors.email, /expired/i);
});

test('protected pages redirect to login while JSON requests return 401', () => {
  const pageResponse = response();
  requireAdmin(request({ accept: 'text/html', path: '/products', url: '/admin/products?status=draft' }), pageResponse, () => {
    assert.fail('unauthenticated request must not continue');
  });
  assert.equal(pageResponse.statusCode, 303);
  assert.equal(pageResponse.location, '/admin/login?returnTo=%2Fadmin%2Fproducts%3Fstatus%3Ddraft');

  const apiResponse = response();
  requireAdmin(request({ path: '/api/items', url: '/admin/api/items' }), apiResponse, () => {
    assert.fail('unauthenticated request must not continue');
  });
  assert.equal(apiResponse.statusCode, 401);
  assert.equal(apiResponse.body.code, 'AUTH_REQUIRED');
});
