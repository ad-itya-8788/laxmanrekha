import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { seoHead } from './seo.js';
import { bootShell } from './boot.js';

// Read the manifest through a mtime check so a rebuild that happens while the
// server is running never leaves pages pointing at deleted asset hashes.
function createManifestReader(file) {
  let cached = null;
  return () => {
    let mtime;
    try {
      mtime = statSync(file).mtimeMs;
    } catch {
      return null;
    }
    if (cached && cached.mtime === mtime) return cached;
    const raw = readFileSync(file, 'utf8');
    const entry = JSON.parse(raw)['src/client/app.jsx'];
    cached = { raw, entry, mtime, version: createHash('sha256').update(raw).digest('hex') };
    return cached;
  };
}

export function createInertia(production, transformHtml) {
  const readManifest = production ? createManifestReader('dist/.vite/manifest.json') : () => null;

  return (req, res, next) => {
    res.vary('X-Inertia');
    const isAdmin = req.path.startsWith('/admin');
    const cacheable = !isAdmin && !req.path.startsWith('/api/') && ['GET', 'HEAD'].includes(req.method);
    res.set('Cache-Control', cacheable ? 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' : 'private, no-store');
    const current = readManifest();
    const entry = current?.entry;
    const version = current?.version ?? 'dev';
    const tags = entry
      ? [...(entry.css ?? []).map(css => '<link rel="stylesheet" href="/' + css + '">'), '<script type="module" src="/' + entry.file + '"></script>'].join('')
      : '<script type="module" src="/src/client/app.jsx"></script>';
    const inertia = req.get('X-Inertia') === 'true';
    const clientVersion = req.get('X-Inertia-Version');
    if (inertia && req.method === 'GET' && clientVersion && clientVersion !== version) {
      return res.set('X-Inertia-Location', req.originalUrl).status(409).end();
    }
    res.page = async (component, props = {}) => {
      const errors = req.session?.errors ?? {};
      const notice = req.session?.notice ?? null;
      if (req.session) {
        delete req.session.errors;
        delete req.session.notice;
      }
      const page = {
        component,
        props: { ...(res.locals.shared ?? {}), ...props, errors, notice },
        url: req.originalUrl,
        version,
      };
      if (inertia) return res.set({ 'X-Inertia': 'true', 'Cache-Control': 'private, no-store' }).json(page);
      if (res.statusCode >= 400) res.set('Cache-Control', 'private, no-store');
      const head = seoHead({ component, props: page.props, url: req.originalUrl });
      const payload = JSON.stringify(page).replaceAll('<', '\\u003c');
      const boot = bootShell(component, page.props);
      const html = '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
        head + tags + '</head><body><script type="application/json" data-page="app">' + payload +
        '</script><div id="app">' + boot + '</div><noscript><p style="padding:24px;font-family:Georgia,serif;text-align:center">' +
        'Please enable JavaScript to browse the LaxmanRekha store, or contact us on WhatsApp.</p></noscript></body></html>';
      try {
        res.type('html').send(transformHtml ? await transformHtml(req.originalUrl, html) : html);
      } catch (error) {
        next(error);
      }
    };
    next();
  };
}
