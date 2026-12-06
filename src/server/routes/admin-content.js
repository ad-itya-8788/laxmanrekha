import { Router } from 'express';
import { db, transaction } from '../db.js';
import { thumbnailSql } from '../queries/products.js';
import { field, idNumber, integer, jsonError, parseBool, slugify } from '../utils.js';

export const contentAdmin = Router();

const allowedImage = value => !value
  || /^\/uploads\/[0-9a-f-]{36}(?:-thumb)?\.webp$/.test(value)
  || /^\/images\/[\w./-]+$/.test(value)
  || /^https:\/\/[^/]+\//.test(value);

contentAdmin.get('/banners', async (_req, res) => {
  const banners = (await db.query('SELECT * FROM banners ORDER BY display_order, id')).rows;
  res.page('Admin/Banners', { banners });
});

contentAdmin.post(['/banners', '/banners/:id'], async (req, res) => {
  const id = idNumber(req.params.id);
  if (req.params.id && !id) return jsonError(res, 404, 'Banner unavailable.');
  const body = req.body ?? {};
  const heading = field(body.heading).slice(0, 160);
  const eyebrow = field(body.eyebrow).slice(0, 80);
  const description = field(body.description).slice(0, 600);
  const image = field(body.image_url).slice(0, 1000);
  const mobileImage = field(body.mobile_image_url).slice(0, 1000);
  const ctaText = field(body.cta_text).slice(0, 60) || 'Shop Now';
  const ctaLink = field(body.cta_link).slice(0, 500) || '/#collection';
  const displayOrder = integer(body.display_order, 0, 100000, 0);
  const isActive = body.is_active === undefined ? true : parseBool(body.is_active);
  const errors = {};
  if (!heading) errors.heading = 'Enter a heading.';
  if (!image) errors.image_url = 'Upload a banner image.';
  if (image && !allowedImage(image)) errors.image_url = 'Upload the banner image again.';
  if (mobileImage && !allowedImage(mobileImage)) errors.mobile_image_url = 'Upload the mobile image again.';
  if (!ctaLink.startsWith('/') && !/^https:\/\//.test(ctaLink)) errors.cta_link = 'Use a store path or an https link.';
  if (Object.keys(errors).length) return jsonError(res, 422, 'Please check the banner details.', errors);
  try {
    if (id) {
      const result = await db.query(
        `UPDATE banners SET eyebrow=$1, heading=$2, description=$3, image_url=$4, mobile_image_url=$5,
           cta_text=$6, cta_link=$7, display_order=$8, is_active=$9, updated_at=now() WHERE id=$10 RETURNING id`,
        [eyebrow, heading, description, image, mobileImage || null, ctaText, ctaLink, displayOrder, isActive, id],
      );
      if (!result.rowCount) return jsonError(res, 404, 'Banner unavailable.');
    } else {
      await db.query(
        `INSERT INTO banners (eyebrow, heading, description, image_url, mobile_image_url, cta_text, cta_link, display_order, is_active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [eyebrow, heading, description, image, mobileImage || null, ctaText, ctaLink, displayOrder, isActive],
      );
    }
    res.json({ ok: true, message: id ? 'Banner updated.' : 'Banner added.' });
  } catch (error) {
    console.error('Banner save failed:', error);
    jsonError(res, 500, 'The banner could not be saved.');
  }
});

contentAdmin.post('/banners/:id/delete', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Banner unavailable.');
  const result = await db.query('DELETE FROM banners WHERE id = $1', [id]);
  if (!result.rowCount) return jsonError(res, 404, 'Banner unavailable.');
  res.json({ ok: true, message: 'Banner deleted.' });
});

contentAdmin.get('/collections', async (_req, res) => {
  const [collections, products] = await Promise.all([
    db.query(`SELECT c.*, coalesce(array_agg(cp.product_id ORDER BY cp.position) FILTER (WHERE cp.product_id IS NOT NULL), '{}') AS product_ids
      FROM collections c LEFT JOIN collection_products cp ON cp.collection_id = c.id
      GROUP BY c.id ORDER BY c.display_order, c.id`),
    db.query(`SELECT p.id, p.name, p.status, p.stock_quantity, ${thumbnailSql}
      FROM products p ORDER BY p.name`),
  ]);
  res.page('Admin/Collections', { collections: collections.rows, products: products.rows });
});

contentAdmin.post(['/collections', '/collections/:id'], async (req, res) => {
  const id = idNumber(req.params.id);
  if (req.params.id && !id) return jsonError(res, 404, 'Collection unavailable.');
  const body = req.body ?? {};
  const name = field(body.name).slice(0, 120);
  const slug = slugify(body.slug || name);
  const description = field(body.description).slice(0, 1000);
  const image = field(body.image_url).slice(0, 1000);
  const displayOrder = integer(body.display_order, 0, 100000, 0);
  const isActive = body.is_active === undefined ? true : parseBool(body.is_active);
  const productIds = Array.isArray(body.product_ids) ? [...new Set(body.product_ids.map(idNumber).filter(Boolean))].slice(0, 200) : [];
  const errors = {};
  if (!name) errors.name = 'Enter a collection name.';
  if (!slug) errors.slug = 'Enter a slug using letters, numbers and dashes.';
  if (image && !allowedImage(image)) errors.image_url = 'Upload the collection image again.';
  if (Object.keys(errors).length) return jsonError(res, 422, 'Please check the collection details.', errors);
  try {
    const collectionId = await transaction(async client => {
      let current = id;
      if (current) {
        const result = await client.query(
          `UPDATE collections SET name=$1, slug=$2, description=$3, image_url=$4, display_order=$5,
             is_active=$6, updated_at=now() WHERE id=$7 RETURNING id`,
          [name, slug, description, image || null, displayOrder, isActive, current],
        );
        if (!result.rowCount) throw Object.assign(new Error('Collection unavailable.'), { status: 404 });
      } else {
        current = (await client.query(
          `INSERT INTO collections (name, slug, description, image_url, display_order, is_active)
           VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
          [name, slug, description, image || null, displayOrder, isActive],
        )).rows[0].id;
      }
      if (productIds.length) {
        const products = await client.query('SELECT id FROM products WHERE id = ANY($1::int[])', [productIds]);
        if (products.rowCount !== productIds.length) {
          throw Object.assign(new Error('One or more products are no longer available.'), { status: 422 });
        }
      }
      await client.query('DELETE FROM collection_products WHERE collection_id = $1', [current]);
      if (productIds.length) {
        await client.query(
          `INSERT INTO collection_products (collection_id, product_id, position)
           SELECT $1, product_id, position - 1 FROM unnest($2::int[]) WITH ORDINALITY AS items(product_id, position)`,
          [current, productIds],
        );
      }
      return current;
    });
    res.json({ ok: true, id: collectionId, message: id ? 'Collection updated.' : 'Collection added.' });
  } catch (error) {
    if (error.status) return jsonError(res, error.status, error.message);
    if (error.code === '23505') return jsonError(res, 409, 'A collection with this slug already exists.', { slug: 'Choose a different slug.' });
    console.error('Collection save failed:', error);
    jsonError(res, 500, 'The collection could not be saved.');
  }
});

contentAdmin.post('/collections/:id/delete', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Collection unavailable.');
  const result = await db.query('DELETE FROM collections WHERE id = $1', [id]);
  if (!result.rowCount) return jsonError(res, 404, 'Collection unavailable.');
  res.json({ ok: true, message: 'Collection deleted.' });
});
