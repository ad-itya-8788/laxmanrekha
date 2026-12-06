import { Router } from 'express';
import { resolve } from 'node:path';
import { db } from '../db.js';
import { appUrl } from '../config.js';
import { storeCategories } from '../queries/categories.js';
import { catalog, product } from '../queries/products.js';
import { getSettings, publicStore } from '../settings.js';
import { whatsappLink } from '../phone.js';

export const store = Router();
export const uploads = resolve(process.env.UPLOADS_DIR || 'uploads');
const PUBLIC_CACHE = 'public, max-age=30, s-maxage=120, stale-while-revalidate=300';

function contactFor(settings) {
  return {
    whatsapp: whatsappLink(settings.whatsapp_number, "Hi LaxmanRekha Accessories! I'd like to ask about your accessories."),
    phone: settings.whatsapp_number.startsWith('91') && settings.whatsapp_number.length === 12
      ? '+91 ' + settings.whatsapp_number.slice(2) : '+' + settings.whatsapp_number,
  };
}

async function storefront(req) {
  const category = typeof req.query.category === 'string' ? req.query.category.slice(0, 140) : '';
  const collection = typeof req.query.collection === 'string' ? req.query.collection.slice(0, 140) : '';
  // Every query is independent, so issue them together instead of paying a
  // full database round trip per step.
  const [settings, categories, banners, collections, products] = await Promise.all([
    getSettings(),
    storeCategories(),
    db.query(`SELECT id, eyebrow, heading, description, image_url, mobile_image_url, cta_text, cta_link
      FROM banners WHERE is_active ORDER BY display_order, id`),
    db.query(`SELECT c.id, c.name, c.slug, c.description, c.image_url,
        (SELECT count(*)::int FROM collection_products cp WHERE cp.collection_id = c.id) AS product_count
      FROM collections c WHERE c.is_active ORDER BY c.display_order, c.id`),
    catalog({ category, collection }),
  ]);
  return {
    store: publicStore(settings),
    categories,
    category,
    collection,
    banners: banners.rows,
    collections: collections.rows,
    products,
    contact: contactFor(settings),
  };
}

store.get('/', async (req, res) => {
  res.page('Store/Home', await storefront(req));
});

store.get('/products/:slug', async (req, res) => {
  const [item, settings, categories] = await Promise.all([
    product(req.params.slug),
    getSettings(),
    storeCategories(),
  ]);
  if (!item) return res.status(404).page('Error', { message: 'Product unavailable', store: publicStore(settings), categories });
  res.page('Store/Product', {
    product: item,
    store: publicStore(settings),
    categories,
    contact: contactFor(settings),
  });
});

store.get('/privacy', async (_req, res) => {
  const [settings, categories] = await Promise.all([getSettings(), storeCategories()]);
  res.page('Store/Policy', {
    store: publicStore(settings),
    categories,
    contact: contactFor(settings),
    title: 'Privacy Policy',
    body: settings.privacy_policy,
    kind: 'privacy',
  });
});

store.get('/returns', async (_req, res) => {
  const [settings, categories] = await Promise.all([getSettings(), storeCategories()]);
  res.page('Store/Policy', {
    store: publicStore(settings),
    categories,
    contact: contactFor(settings),
    title: 'Returns & Delivery',
    body: settings.return_policy,
    kind: 'returns',
  });
});

// Lightweight public JSON used by the storefront cache. It never includes
// customer, enquiry, order or admin fields, so it is safe to cache publicly.
store.get('/api/store/catalog', async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category.slice(0, 140) : '';
  const collection = typeof req.query.collection === 'string' ? req.query.collection.slice(0, 140) : '';
  const [products, categories] = await Promise.all([catalog({ category, collection }), storeCategories()]);
  res.set('Cache-Control', PUBLIC_CACHE);
  res.json({ ok: true, products, categories, category, collection });
});

store.get('/api/store/products/:slug', async (req, res) => {
  const item = await product(req.params.slug);
  if (!item) return res.status(404).json({ ok: false, message: 'Product unavailable.' });
  res.set('Cache-Control', PUBLIC_CACHE);
  res.json({ ok: true, product: item });
});

store.get('/sitemap.xml', async (_req, res) => {
  const rows = (await db.query(
    `SELECT p.slug, p.updated_at FROM products p JOIN categories c ON c.id = p.category_id
     WHERE p.status = 'published' AND p.is_visible AND c.is_active
     ORDER BY p.updated_at DESC, p.id DESC`,
  )).rows;
  const urls = [
    { loc: '/', priority: '1.0', changefreq: 'daily' },
    { loc: '/privacy', priority: '0.3', changefreq: 'yearly' },
    { loc: '/returns', priority: '0.3', changefreq: 'yearly' },
    ...rows.map(row => ({
      loc: '/products/' + encodeURIComponent(row.slug),
      lastmod: new Date(row.updated_at).toISOString(),
      priority: '0.8',
      changefreq: 'weekly',
    })),
  ];
  const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls.map(item => '<url><loc>' + new URL(item.loc, appUrl.origin).toString() + '</loc>' +
      (item.lastmod ? '<lastmod>' + item.lastmod + '</lastmod>' : '') +
      '<changefreq>' + item.changefreq + '</changefreq><priority>' + item.priority + '</priority></url>').join('') +
    '</urlset>';
  res.set({ 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=3600' });
  res.send(xml);
});

store.get('/robots.txt', (_req, res) => {
  res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(
    'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\nDisallow: /media\n\nSitemap: ' +
    new URL('/sitemap.xml', appUrl.origin).toString() + '\n',
  );
});

store.get('/media/:file', async (req, res, next) => {
  const file = req.params.file;
  if (!/^[\da-f-]{36}(?:-thumb)?\.webp$/.test(file)) return res.sendStatus(404);
  const result = await db.query(`SELECT 1 FROM product_images i JOIN products p ON p.id = i.product_id
    WHERE (i.filename = $1 OR i.thumbnail = $1) AND p.status = 'published'`, [file]);
  if (!result.rowCount) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(file, { root: uploads, cacheControl: false }, error => error && next(error));
});

export const storeAppUrl = appUrl;
