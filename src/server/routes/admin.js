import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { db, transaction } from '../db.js';
import { csrf, requireAdmin } from '../middleware/security.js';
import { categories } from '../queries/categories.js';
import { adminProduct, adminProducts, productStats } from '../queries/products.js';
import { dashboardData, resolveRange } from '../queries/analytics.js';
import { cleanupImageRows, duplicateImageRows } from '../product-images.js';
import { field, idNumber, integer, jsonError, pageNumber, parseBool, perPage, slugify, toPaise } from '../utils.js';
import { customersAdmin } from './admin-customers.js';
import { enquiriesAdmin } from './admin-enquiries.js';
import { ordersAdmin } from './admin-orders.js';
import { analyticsAdmin } from './admin-analytics.js';
import { contentAdmin } from './admin-content.js';
import { settingsAdmin } from './admin-settings.js';

export const admin = Router();

admin.use(requireAdmin);
admin.use((req, res, next) => (['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? next() : csrf(req, res, next)));
admin.use(async (req, res, next) => {
  try {
    if (req.method !== 'GET' || req.path.startsWith('/api/') || req.path === '/notifications' || req.path.endsWith('.csv')) return next();
    if (req.session.adminId && !req.session.adminEmail) {
      const { rows } = await db.query('SELECT email FROM admins WHERE id = $1', [req.session.adminId]);
      req.session.adminEmail = rows[0]?.email ?? 'Owner';
    }
    const unread = (await db.query('SELECT count(*)::int AS count FROM enquiries WHERE is_read = false')).rows[0].count;
    res.locals.shared = { adminEmail: req.session.adminEmail ?? 'Owner', unreadEnquiries: unread };
    next();
  } catch (error) {
    next(error);
  }
});

admin.get('/', async (req, res) => {
  const range = resolveRange(req.query);
  res.page('Admin/Dashboard', { range, ...(await dashboardData(range)) });
});

function productFilters(query) {
  return {
    search: field(query.search).slice(0, 120),
    category: field(query.category).slice(0, 140),
    status: ['draft', 'published'].includes(query.status) ? query.status : '',
    stock: ['in', 'low', 'out'].includes(query.stock) ? query.stock : '',
    flag: ['featured', 'trending', 'new'].includes(query.flag) ? query.flag : '',
    visibility: ['visible', 'hidden'].includes(query.visibility) ? query.visibility : '',
    sort: ['newest', 'oldest', 'name', 'price_asc', 'price_desc', 'stock_asc', 'stock_desc', 'updated'].includes(query.sort) ? query.sort : 'newest',
  };
}

admin.get('/products', async (req, res) => {
  const filters = productFilters(req.query);
  const page = pageNumber(req.query.page);
  const size = perPage(req.query.per_page, 12);
  const [all, listing, stats] = await Promise.all([categories(), adminProducts(filters, page, size), productStats()]);
  res.page('Admin/Products', { ...listing, categories: all, filters, stats, perPage: size });
});

function parseAsset(entry) {
  const url = field(entry?.url);
  const pathname = field(entry?.pathname);
  const filename = field(entry?.filename);
  const thumbnail = field(entry?.thumbnail);
  if (pathname) {
    if (!/^uploads\/[0-9a-f-]{36}\.webp$/.test(pathname)) return null;
    try {
      const image = new URL(url);
      if (image.protocol !== 'https:' || !/^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i.test(image.hostname)
        || image.pathname !== '/' + pathname || image.username || image.password || image.port || image.search || image.hash) return null;
    } catch {
      return null;
    }
    return { remote: true, url, pathname, filename: null, thumbnail: null };
  }
  if (!/^\/uploads\/[0-9a-f-]{36}\.webp$/.test(url)) return null;
  if (url !== '/uploads/' + filename || thumbnail !== filename.replace(/\.webp$/, '-thumb.webp')) return null;
  return { remote: false, url, pathname: null, filename, thumbnail };
}

admin.post(['/products', '/products/:id'], async (req, res) => {
  const productId = idNumber(req.params.id);
  if (req.params.id && !productId) return jsonError(res, 404, 'Product unavailable.');
  const body = req.body ?? {};
  const name = field(body.name).slice(0, 120);
  const categoryId = idNumber(body.category_id);
  const selling = toPaise(body.price);
  const original = body.original_price === '' || body.original_price == null ? null : toPaise(body.original_price);
  const description = field(body.description).slice(0, 4000);
  const status = body.status === 'published' ? 'published' : 'draft';
  const stockQuantity = integer(body.stock_quantity ?? 0, 0, 1000000, null);
  const lowStock = integer(body.low_stock_threshold ?? 5, 0, 1000000, null);
  const sku = field(body.sku).slice(0, 60) || null;
  const isFeatured = parseBool(body.is_featured);
  const isTrending = parseBool(body.is_trending);
  const isNew = parseBool(body.is_new_arrival);
  const isVisible = body.is_visible === undefined ? true : parseBool(body.is_visible);

  const images = Array.isArray(body.images) ? body.images.slice(0, 8) : [];
  const primaryIndex = integer(body.primary, 0, Math.max(0, images.length - 1), 0);
  const errors = {};
  if (name.length < 2) errors.name = 'Enter a product name of at least 2 characters.';
  if (!categoryId || !(await db.query('SELECT 1 FROM categories WHERE id = $1', [categoryId])).rowCount) errors.category_id = 'Choose a category.';
  if (!selling || selling > 2147483647) errors.price = 'Enter a positive selling price.';
  if (original != null && (!original || original < selling || original > 2147483647)) errors.original_price = 'Enter a supported original price at least equal to the selling price.';
  if (stockQuantity === null) errors.stock_quantity = 'Enter a whole stock quantity between 0 and 1,000,000.';
  if (lowStock === null) errors.low_stock_threshold = 'Enter a whole threshold between 0 and 1,000,000.';
  if (body.status !== undefined && !['draft', 'published'].includes(body.status)) errors.status = 'Choose a valid product status.';
  if (Object.keys(errors).length) return jsonError(res, 422, 'Please check the product details.', errors);

  const parsedImages = [];
  for (const entry of images) {
    if (entry?.id) {
      const id = idNumber(entry.id);
      if (!id) return jsonError(res, 422, 'One of the images is invalid.', { images: 'One of the images is invalid.' });
      parsedImages.push({ id });
    } else {
      const asset = parseAsset(entry);
      if (!asset) return jsonError(res, 422, 'Upload the product images again.', { images: 'An image reference is invalid. Upload it again.' });
      parsedImages.push(asset);
    }
  }

  try {
    const result = await transaction(async client => {
      let currentId = productId;
      const inStock = stockQuantity > 0;
      if (currentId) {
        const updated = await client.query(
          `UPDATE products SET name=$1, category_id=$2, price_paise=$3, original_price_paise=$4,
             description=$5, in_stock=$6, stock_quantity=$7, low_stock_threshold=$8, status=$9,
             sku=$10, is_featured=$11, is_trending=$12, is_new_arrival=$13, is_visible=$14, updated_at=now()
           WHERE id=$15 RETURNING id`,
          [name, categoryId, selling, original, description, inStock, stockQuantity, lowStock, status,
            sku, isFeatured, isTrending, isNew, isVisible, currentId],
        );
        if (!updated.rowCount) throw Object.assign(new Error('Product unavailable.'), { status: 404 });
      } else {
        const slug = (slugify(name) || 'product') + '-' + randomUUID().slice(0, 10);
        currentId = (await client.query(
          `INSERT INTO products (name, category_id, price_paise, original_price_paise, description, in_stock,
             stock_quantity, low_stock_threshold, status, sku, is_featured, is_trending, is_new_arrival, is_visible, slug)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
          [name, categoryId, selling, original, description, inStock, stockQuantity, lowStock, status,
            sku, isFeatured, isTrending, isNew, isVisible, slug],
        )).rows[0].id;
      }

      const existing = (await client.query(
        'SELECT id, filename, thumbnail, blob_url, blob_pathname FROM product_images WHERE product_id = $1', [currentId],
      )).rows;
      const existingMap = new Map(existing.map(image => [image.id, image]));
      const keptIds = parsedImages.filter(image => image.id).map(image => image.id);
      if (keptIds.length !== new Set(keptIds).size) throw Object.assign(new Error('Duplicate image selected.'), { status: 422 });
      for (const id of keptIds) {
        if (!existingMap.has(id)) throw Object.assign(new Error('An image does not belong to this product.'), { status: 422 });
      }
      if (parsedImages.length === 0 && status === 'published') {
        throw Object.assign(new Error('Published products need at least one image.'), { status: 422, field: 'images' });
      }

      const removed = existing.filter(image => !keptIds.includes(image.id));
      if (removed.length) {
        await client.query('DELETE FROM product_images WHERE product_id = $1 AND id = ANY($2::int[])', [currentId, removed.map(image => image.id)]);
      }
      await client.query('UPDATE product_images SET is_primary = false WHERE product_id = $1', [currentId]);

      for (const [index, image] of parsedImages.entries()) {
        if (image.id) {
          await client.query('UPDATE product_images SET sort_order = $1, is_primary = $2 WHERE id = $3 AND product_id = $4',
            [index, index === primaryIndex, image.id, currentId]);
        } else {
          await client.query(
            `INSERT INTO product_images (product_id, filename, thumbnail, is_demo, blob_url, blob_pathname, sort_order, is_primary)
             VALUES ($1,$2,$3,false,$4,$5,$6,$7)`,
            [currentId, image.filename, image.thumbnail, image.remote ? image.url : null,
              image.remote ? image.pathname : null, index, index === primaryIndex],
          );
        }
      }
      return { id: currentId, removed };
    });

    await cleanupImageRows(result.removed);
    res.json({ ok: true, id: result.id, message: status === 'published' ? 'Product published.' : 'Draft saved.' });
  } catch (error) {
    if (error.status) return jsonError(res, error.status, error.message, error.field ? { [error.field]: error.message } : {});
    if (error.code === '23505') return jsonError(res, 409, 'A product with these details already exists.', { sku: 'This SKU is already in use.' });
    console.error('Product save failed:', error);
    jsonError(res, 500, 'The product could not be saved. Please try again.');
  }
});

admin.get('/api/products/:id', async (req, res) => {
  const id = idNumber(req.params.id);
  const item = id ? await adminProduct(id) : null;
  if (!item) return jsonError(res, 404, 'Product unavailable.');
  res.json({ ok: true, product: item });
});

admin.post('/products/:id/duplicate', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Product unavailable.');
  try {
    const newId = await transaction(async client => {
      const original = (await client.query('SELECT * FROM products WHERE id = $1', [id])).rows[0];
      if (!original) throw Object.assign(new Error('Product unavailable.'), { status: 404 });
      const slug = (slugify(original.name) || 'product') + '-copy-' + randomUUID().slice(0, 8);
      const copy = (await client.query(
        `INSERT INTO products (name, slug, category_id, price_paise, original_price_paise, description, in_stock,
           status, is_demo, stock_quantity, low_stock_threshold, is_featured, is_trending, is_new_arrival, is_visible, sku)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'draft',$8,$9,$10,$11,$12,$13,$14,NULL) RETURNING id`,
        [original.name + ' (Copy)', slug, original.category_id, original.price_paise, original.original_price_paise,
          original.description, original.in_stock, original.is_demo, original.stock_quantity,
          original.low_stock_threshold, original.is_featured, original.is_trending, original.is_new_arrival, original.is_visible],
      )).rows[0].id;
      await duplicateImageRows(client, id, copy);
      return copy;
    });
    res.json({ ok: true, id: newId, message: 'Product duplicated as a draft.' });
  } catch (error) {
    if (error.status) return jsonError(res, error.status, error.message);
    console.error('Duplicate failed:', error);
    jsonError(res, 500, 'The product could not be duplicated.');
  }
});

async function deleteProducts(ids) {
  const result = await transaction(async client => {
    await client.query('SELECT id FROM products WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE', [ids]);
    const images = (await client.query('SELECT filename, thumbnail, blob_url FROM product_images WHERE product_id = ANY($1::int[])', [ids])).rows;
    const deleted = await client.query('DELETE FROM products WHERE id = ANY($1::int[])', [ids]);
    return { images, count: deleted.rowCount };
  });
  await cleanupImageRows(result.images);
  return result.count;
}

admin.post('/products/bulk', async (req, res) => {
  const action = ['publish', 'unpublish', 'delete'].includes(req.body?.action) ? req.body.action : '';
  const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids.map(idNumber).filter(Boolean))].slice(0, 100) : [];
  if (!action || !ids.length) return jsonError(res, 422, 'Select products and a bulk action.');
  try {
    if (action === 'delete') {
      const count = await deleteProducts(ids);
      if (!count) return jsonError(res, 404, 'No selected products are available.');
      return res.json({ ok: true, message: count + ' product(s) deleted.' });
    }
    if (action === 'publish') {
      const result = await db.query(
        `UPDATE products p SET status = 'published', updated_at = now()
         WHERE p.id = ANY($1::int[]) AND EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id)`,
        [ids],
      );
      const skipped = ids.length - result.rowCount;
      return res.json({
        ok: true,
        message: result.rowCount + ' product(s) published.' + (skipped ? ' ' + skipped + ' without photos were skipped.' : ''),
      });
    }
    const result = await db.query("UPDATE products SET status = 'draft', updated_at = now() WHERE id = ANY($1::int[])", [ids]);
    res.json({ ok: true, message: result.rowCount + ' product(s) unpublished.' });
  } catch (error) {
    console.error('Bulk action failed:', error);
    jsonError(res, 500, 'The bulk action could not be completed.');
  }
});

admin.post('/products/:id/delete', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Product unavailable.');
  if (!(await deleteProducts([id]))) return jsonError(res, 404, 'Product unavailable.');
  res.json({ ok: true, message: 'Product deleted.' });
});

admin.get('/categories', async (req, res) => {
  res.page('Admin/Categories', { categories: await categories() });
});

admin.post(['/categories', '/categories/:id'], async (req, res) => {
  const id = idNumber(req.params.id);
  if (req.params.id && !id) return jsonError(res, 404, 'Category unavailable.');
  const body = req.body ?? {};
  const name = field(body.name).slice(0, 70);
  const slug = slugify(body.slug || name);
  const description = field(body.description).slice(0, 600);
  const thumbnailUrl = field(body.thumbnail_url).slice(0, 1000) || null;
  const displayOrder = integer(body.display_order, 0, 100000, 0);
  const isActive = body.is_active === undefined ? true : parseBool(body.is_active);
  const errors = {};
  if (!name) errors.name = 'Enter a category name.';
  if (!slug) errors.slug = 'Enter a slug using letters, numbers and dashes.';
  if (thumbnailUrl && !(/^\/uploads\/[0-9a-f-]{36}(?:-thumb)?\.webp$/.test(thumbnailUrl) || /^\/images\/[a-z0-9][a-z0-9.-]*\.(?:png|webp|jpe?g)$/i.test(thumbnailUrl) || /^https:\/\/[^/]+\//.test(thumbnailUrl))) {
    errors.thumbnail_url = 'Upload the category image again.';
  }
  if (Object.keys(errors).length) return jsonError(res, 422, 'Please check the category details.', errors);
  try {
    if (id) {
      const result = await db.query(
        `UPDATE categories SET name=$1, slug=$2, description=$3, thumbnail_url=$4,
           display_order=$5, is_active=$6 WHERE id=$7 RETURNING id`,
        [name, slug, description, thumbnailUrl, displayOrder, isActive, id],
      );
      if (!result.rowCount) return jsonError(res, 404, 'Category unavailable.');
    } else {
      await db.query(
        `INSERT INTO categories (name, slug, description, thumbnail_url, display_order, is_active)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [name, slug, description, thumbnailUrl, displayOrder, isActive],
      );
    }
    res.json({ ok: true, message: id ? 'Category updated.' : 'Category added.' });
  } catch (error) {
    if (error.code === '23505') return jsonError(res, 409, 'A category with this name or slug already exists.', { slug: 'Choose a different slug.' });
    console.error('Category save failed:', error);
    jsonError(res, 500, 'The category could not be saved.');
  }
});

admin.post('/categories/:id/delete', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Category unavailable.');
  const used = (await db.query('SELECT count(*)::int AS count FROM products WHERE category_id = $1', [id])).rows[0].count;
  if (used) return jsonError(res, 409, 'Move or delete the ' + used + ' product(s) in this category before deleting it.');
  try {
    const deleted = await db.query('DELETE FROM categories WHERE id = $1', [id]);
    if (!deleted.rowCount) return jsonError(res, 404, 'Category unavailable.');
  } catch (error) {
    if (error.code === '23503') return jsonError(res, 409, 'Move the associated products before deleting this category.');
    throw error;
  }
  res.json({ ok: true, message: 'Category deleted.' });
});

admin.get('/api/categories', async (_req, res) => {
  res.json({ ok: true, categories: await categories() });
});

admin.get('/notifications', async (_req, res) => {
  const [unread, recent] = await Promise.all([
    db.query('SELECT count(*)::int AS count FROM enquiries WHERE is_read = false'),
    db.query(`SELECT e.id, e.reference, e.status, e.created_at, c.name AS customer_name,
        (SELECT i.product_name FROM enquiry_items i WHERE i.enquiry_id = e.id ORDER BY i.id LIMIT 1) AS product_name
      FROM enquiries e JOIN customers c ON c.id = e.customer_id
      ORDER BY e.created_at DESC LIMIT 7`),
  ]);
  res.json({ ok: true, unread: unread.rows[0].count, recent: recent.rows });
});

admin.post('/notifications/read-all', async (_req, res) => {
  await db.query('UPDATE enquiries SET is_read = true WHERE is_read = false');
  res.json({ ok: true, unread: 0, message: 'All enquiries marked as read.' });
});

admin.use(customersAdmin);
admin.use(enquiriesAdmin);
admin.use(ordersAdmin);
admin.use(analyticsAdmin);
admin.use(contentAdmin);
admin.use(settingsAdmin);
