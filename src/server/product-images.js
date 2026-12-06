import { del } from '@vercel/blob';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { db } from './db.js';
import { uploadsDir } from './uploads.js';

export async function cleanupImageRows(rows) {
  const local = new Map();
  const blobs = new Set();
  for (const row of rows) {
    if (!row) continue;
    if (/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/(?:products|uploads)\/[a-z0-9.-]+$/i.test(row.blob_url || '')) blobs.add(row.blob_url);
    for (const file of [row.filename, row.thumbnail]) {
      if (/^[0-9a-f-]{36}(?:-thumb)?\.webp$/i.test(file || '')) local.set('/uploads/' + file, file);
    }
  }
  const urls = [...blobs, ...local.keys()];
  if (!urls.length) return;
  let referenced;
  try {
    const result = await db.query(
      `SELECT blob_url AS url FROM product_images WHERE blob_url = ANY($1::text[])
       UNION SELECT '/uploads/' || filename FROM product_images WHERE filename = ANY($2::text[])
       UNION SELECT '/uploads/' || thumbnail FROM product_images WHERE thumbnail = ANY($2::text[])
       UNION SELECT image_url FROM banners WHERE image_url = ANY($1::text[])
       UNION SELECT mobile_image_url FROM banners WHERE mobile_image_url = ANY($1::text[])
       UNION SELECT image_url FROM collections WHERE image_url = ANY($1::text[])
       UNION SELECT thumbnail_url FROM categories WHERE thumbnail_url = ANY($1::text[])
       UNION SELECT value FROM store_settings WHERE key = 'logo_url' AND value = ANY($1::text[])
       UNION SELECT thumbnail_url FROM enquiry_items WHERE thumbnail_url = ANY($1::text[])
       UNION SELECT thumbnail_url FROM order_items WHERE thumbnail_url = ANY($1::text[])`,
      [urls, [...local.values()]],
    );
    referenced = new Set(result.rows.map(row => row.url));
  } catch (error) {
    console.error('Image reference check failed:', error.code || error.name);
    return;
  }
  const unusedBlobs = [...blobs].filter(url => !referenced.has(url));
  if (unusedBlobs.length) await del(unusedBlobs).catch(error => console.error('Blob cleanup failed:', error.code || error.name));
  await Promise.all([...local].filter(([url]) => !referenced.has(url)).map(async ([, file]) => {
    try {
      await unlink(join(uploadsDir, file));
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Local image cleanup failed:', error.message);
    }
  }));
}

export async function duplicateImageRows(client, sourceProductId, targetProductId) {
  const images = (await client.query(
    `SELECT filename, thumbnail, is_demo, blob_url, blob_pathname, sort_order, is_primary
     FROM product_images WHERE product_id = $1 ORDER BY sort_order, id`, [sourceProductId],
  )).rows;
  for (const [index, image] of images.entries()) {
    await client.query(
      `INSERT INTO product_images (product_id, filename, thumbnail, is_demo, blob_url, blob_pathname, sort_order, is_primary)
       VALUES ($1,$2,$3,$4,$5,NULL,$6,$7)`,
      [targetProductId, image.filename, image.thumbnail, image.is_demo, image.blob_url, index, index === 0],
    );
  }
}
