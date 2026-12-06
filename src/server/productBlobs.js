import { randomUUID } from 'node:crypto';
import { head, list } from '@vercel/blob';
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';
import sharp from 'sharp';
import { db } from './db.js';

const maxBytes = 5 * 1024 * 1024;
const formats = new Map([
  ['image/jpeg', 'jpeg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

export async function issueProductUpload(req, res) {
  const { contentType, size } = req.body ?? {};
  const format = formats.get(contentType);
  if (!format || !Number.isInteger(size) || size < 1 || size > maxBytes) {
    return res.status(400).json({ ok: false, message: 'Choose a JPEG, PNG, or WebP photo of 5 MB or less.' });
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(503).json({ ok: false, message: 'Product photo storage is unavailable.' });
  }
  const pathname = 'products/' + randomUUID() + '.' + format;
  const clientToken = await generateClientTokenFromReadWriteToken({
    pathname,
    allowedContentTypes: [contentType],
    maximumSizeInBytes: maxBytes,
    validUntil: Date.now() + 5 * 60 * 1000,
    addRandomSuffix: false,
    allowOverwrite: false,
  });
  await db.query(`INSERT INTO pending_product_uploads (pathname, admin_id, content_type, expires_at)
    VALUES ($1, $2, $3, now() + interval '24 hours')`, [pathname, req.session.adminId, contentType]);
  res.json({ ok: true, pathname, clientToken });
}

export async function verifyProductUploads(pathnames, adminId) {
  if (!pathnames.length) return [];
  if (!pathnames.every(path => typeof path === 'string' && /^products\/[a-f0-9-]{36}\.(jpeg|png|webp)$/.test(path))) {
    throw new Error('Invalid upload reference');
  }
  const { rows } = await db.query(`SELECT pathname, content_type FROM pending_product_uploads
    WHERE pathname=ANY($1::text[]) AND admin_id=$2 AND expires_at > now()`, [pathnames, adminId]);
  if (rows.length !== pathnames.length) throw new Error('The upload references are no longer valid');
  const verified = new Map();
  for (const { pathname, content_type: contentType } of rows) {
    const { blobs } = await list({ prefix: pathname, limit: 1 });
    const blob = blobs.find(item => item.pathname === pathname);
    if (!blob) throw new Error('Upload has not completed');
    const info = await head(blob.url);
    if (info.size < 1 || info.size > maxBytes || info.contentType !== contentType) throw new Error('Invalid upload metadata');
    const response = await fetch(blob.url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('Photo is unavailable');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length !== info.size) throw new Error('Incomplete photo');
    const image = sharp(bytes, { limitInputPixels: 25_000_000, failOn: 'warning' });
    const metadata = await image.metadata();
    if (metadata.format !== formats.get(contentType) || (metadata.pages ?? 1) > 1) throw new Error('Invalid photo format');
    await image.resize({ width: 96, height: 96, fit: 'inside', withoutEnlargement: true }).webp().toBuffer();
    verified.set(pathname, { pathname, url: blob.url });
  }
  return pathnames.map(pathname => verified.get(pathname));
}
