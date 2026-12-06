import { db } from '../db.js';

export const slugify = value => String(value ?? '').normalize('NFKD').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const base = `SELECT c.id, c.name, c.slug, c.description, c.thumbnail_url, c.display_order, c.is_active,
  c.created_at, (SELECT count(*) FROM products p WHERE p.category_id = c.id)::int AS product_count
  FROM categories c`;

export const categories = async () => (await db.query(base + ' ORDER BY c.display_order, c.id')).rows;

export const storeCategories = async () =>
  (await db.query(base + ' WHERE c.is_active ORDER BY c.display_order, c.id')).rows;

export const category = async id =>
  (await db.query(base + ' WHERE c.id = $1', [id])).rows[0];
