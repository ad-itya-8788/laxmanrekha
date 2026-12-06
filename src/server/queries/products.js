import { db } from '../db.js';

export const imageUrlSql = `coalesce(i.blob_url, CASE WHEN i.is_demo THEN '/images/' || i.thumbnail ELSE '/uploads/' || i.filename END)`;

export const thumbnailSql = `(SELECT ${imageUrlSql} FROM product_images i
  WHERE i.product_id = p.id ORDER BY i.is_primary DESC, i.sort_order, i.id LIMIT 1) AS thumbnail`;

const cardFields = `p.id, p.name, p.slug, p.price_paise, p.original_price_paise, (p.in_stock AND p.stock_quantity > 0) AS in_stock,
  p.stock_quantity, p.is_demo, p.is_featured, p.is_trending, p.is_new_arrival, p.sku`;

export async function catalog({ category = '', collection = '' } = {}) {
  return (await db.query(
    `SELECT ${cardFields}, c.id AS category_id, c.name AS category, c.slug AS category_slug, ${thumbnailSql}
     FROM products p JOIN categories c ON c.id = p.category_id
     WHERE p.status = 'published' AND p.is_visible AND c.is_active
       AND ($1 = '' OR c.slug = $1)
       AND ($2 = '' OR EXISTS (
         SELECT 1 FROM collection_products cp JOIN collections co ON co.id = cp.collection_id
         WHERE cp.product_id = p.id AND co.slug = $2 AND co.is_active
       ))
     ORDER BY p.is_featured DESC, p.is_trending DESC, p.id DESC`,
    [category, collection],
  )).rows;
}

export async function product(slug) {
  const sql = `SELECT ${cardFields}, p.description, p.low_stock_threshold, c.id AS category_id,
    c.name AS category, c.slug AS category_slug,
    coalesce(gallery.photos, '{}') AS photos, coalesce(gallery.thumbs, '{}') AS thumbs
    FROM products p JOIN categories c ON c.id = p.category_id
    LEFT JOIN LATERAL (
      SELECT array_agg(${imageUrlSql} ORDER BY i.is_primary DESC, i.sort_order, i.id) AS photos,
        array_agg(coalesce(i.blob_url, CASE WHEN i.is_demo THEN '/images/' || i.thumbnail ELSE '/uploads/' || i.thumbnail END)
          ORDER BY i.is_primary DESC, i.sort_order, i.id) AS thumbs
      FROM product_images i WHERE i.product_id = p.id
    ) gallery ON true
    WHERE p.status = 'published' AND p.is_visible AND c.is_active AND p.slug = $1`;
  return (await db.query(sql, [slug])).rows[0];
}

export async function productBySlugForEnquiry(slug) {
  return (await db.query(
    `SELECT p.id, p.name, p.slug, p.price_paise, p.in_stock, p.stock_quantity, ${thumbnailSql}
     FROM products p JOIN categories c ON c.id = p.category_id
     WHERE p.status = 'published' AND p.is_visible AND c.is_active AND p.slug = $1`,
    [slug],
  )).rows[0];
}

export function adminWhere(filters) {
  const where = [];
  const values = [];
  const add = (sql, value) => {
    values.push(value);
    where.push(sql.replaceAll('?', '$' + values.length));
  };
  const addSearch = value => {
    values.push(value);
    const at = '$' + values.length;
    where.push(`(p.name ILIKE '%' || ${at} || '%' OR p.sku ILIKE '%' || ${at} || '%')`);
  };
  if (filters.search) addSearch(filters.search);
  if (filters.category) add('c.slug = ?', filters.category);
  if (filters.status) add('p.status = ?', filters.status);
  if (filters.visibility === 'visible') where.push('p.is_visible');
  if (filters.visibility === 'hidden') where.push('NOT p.is_visible');
  if (filters.flag === 'featured') where.push('p.is_featured');
  if (filters.flag === 'trending') where.push('p.is_trending');
  if (filters.flag === 'new') where.push('p.is_new_arrival');
  if (filters.stock === 'out') where.push('(p.stock_quantity <= 0 OR NOT p.in_stock)');
  if (filters.stock === 'low') where.push('p.in_stock AND p.stock_quantity > 0 AND p.stock_quantity <= p.low_stock_threshold');
  if (filters.stock === 'in') where.push('p.in_stock AND p.stock_quantity > p.low_stock_threshold');
  return { sql: where.length ? ' WHERE ' + where.join(' AND ') : '', values };
}

const sorts = {
  newest: 'p.created_at DESC, p.id DESC',
  oldest: 'p.created_at ASC, p.id ASC',
  name: 'p.name ASC, p.id DESC',
  price_asc: 'p.price_paise ASC, p.id DESC',
  price_desc: 'p.price_paise DESC, p.id DESC',
  stock_asc: 'p.stock_quantity ASC, p.id DESC',
  stock_desc: 'p.stock_quantity DESC, p.id DESC',
  updated: 'p.updated_at DESC, p.id DESC',
};

export async function adminProducts(filters, page, size) {
  const { sql, values } = adminWhere(filters);
  const from = `FROM products p JOIN categories c ON c.id = p.category_id${sql}`;
  const total = (await db.query('SELECT count(*)::int AS total ' + from, values)).rows[0].total;
  const pages = Math.max(1, Math.ceil(total / size));
  page = Math.min(Math.max(1, page), pages);
  const rows = (await db.query(
    `SELECT ${cardFields}, p.status, p.is_visible, p.is_demo, p.created_at, p.updated_at,
       c.name AS category, c.slug AS category_slug, ${thumbnailSql} ${from}
     ORDER BY ${sorts[filters.sort] ?? sorts.newest} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, size, (page - 1) * size],
  )).rows;
  return { products: rows, page, pages, total };
}

export async function adminProduct(id) {
  const row = (await db.query(
    `SELECT p.*, c.name AS category, c.slug AS category_slug, ${thumbnailSql}
       , (SELECT json_agg(json_build_object(
            'id', i.id, 'url', ${imageUrlSql}, 'is_primary', i.is_primary,
            'sort_order', i.sort_order, 'is_demo', i.is_demo,
            'filename', i.filename, 'thumbnail', i.thumbnail,
            'blob_url', i.blob_url, 'blob_pathname', i.blob_pathname
          ) ORDER BY i.is_primary DESC, i.sort_order, i.id)
          FROM product_images i WHERE i.product_id = p.id) AS images
     FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = $1`,
    [id],
  )).rows[0];
  return row ?? null;
}

export async function productStats() {
  return (await db.query(`SELECT count(*)::int AS total,
    (count(*) FILTER (WHERE status = 'published'))::int AS published,
    (count(*) FILTER (WHERE status = 'draft'))::int AS drafts,
    (count(*) FILTER (WHERE stock_quantity <= 0 OR NOT in_stock))::int AS out_of_stock,
    (count(*) FILTER (WHERE stock_quantity > 0 AND stock_quantity <= low_stock_threshold))::int AS low_stock,
    (count(*) FILTER (WHERE is_featured))::int AS featured,
    (count(*) FILTER (WHERE is_trending))::int AS trending
    FROM products`)).rows[0];
}

export async function lowStockProducts(limit = 6) {
  return (await db.query(
    `SELECT p.id, p.name, p.slug, p.stock_quantity, p.low_stock_threshold, p.status, ${thumbnailSql}
     FROM products p WHERE p.stock_quantity <= p.low_stock_threshold
     ORDER BY p.stock_quantity ASC, p.name ASC LIMIT $1`,
    [limit],
  )).rows;
}
