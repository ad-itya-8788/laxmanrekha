import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { put } from '@vercel/blob';
import { hosted } from './config.js';
import { jsonError } from './utils.js';

export const uploadsDir = resolve(process.env.UPLOADS_DIR || 'uploads');
const maxBytes = 5 * 1024 * 1024;
const formats = new Map([['image/jpeg', 'jpeg'], ['image/png', 'png'], ['image/webp', 'webp']]);

export async function uploadImage(req, res) {
  try {
    const { contentType, data } = req.body ?? {};
    if (!formats.has(contentType)) return jsonError(res, 400, 'Choose a JPEG, PNG or WebP image.');
    if (typeof data !== 'string' || data.length > maxBytes * 1.5) return jsonError(res, 400, 'Images must be 5 MB or smaller.');
    const raw = data.includes(',') ? data.slice(data.indexOf(',') + 1) : data;
    const bytes = Buffer.from(raw, 'base64');
    if (bytes.length < 1 || bytes.length > maxBytes) return jsonError(res, 400, 'Images must be 5 MB or smaller.');

    const image = sharp(bytes, { limitInputPixels: 25_000_000, failOn: 'warning' });
    let full;
    try {
      const metadata = await image.metadata();
      if (metadata.format !== formats.get(contentType) || (metadata.pages ?? 1) > 1) throw new Error('Unsupported image');
      const resized = image.rotate().resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true });
      full = await resized.clone().webp({ quality: 84 }).toBuffer();
      if (full.length > 200 * 1024) {
        full = await resized.webp({ quality: 77, effort: 5 }).toBuffer();
      }
    } catch {
      return jsonError(res, 400, 'The image could not be read. Choose a standard JPEG, PNG or WebP image.');
    }

    const id = randomUUID();
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (hosted && !token) return jsonError(res, 503, 'Image storage is not configured on this deployment.');

    if (token) {
      const fullBlob = await put('uploads/' + id + '.webp', full, {
        access: 'public', token, contentType: 'image/webp', addRandomSuffix: false, allowOverwrite: false,
      });
      return res.json({
        ok: true,
        asset: {
          url: fullBlob.url, thumbUrl: fullBlob.url,
          pathname: fullBlob.pathname, thumbPathname: fullBlob.pathname,
          filename: null, thumbnail: null, remote: true,
        },
      });
    }

    await mkdir(uploadsDir, { recursive: true });
    const thumb = await sharp(full).resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 }).toBuffer();
    await writeFile(join(uploadsDir, id + '.webp'), full);
    await writeFile(join(uploadsDir, id + '-thumb.webp'), thumb);
    res.json({
      ok: true,
      asset: {
        url: '/uploads/' + id + '.webp', thumbUrl: '/uploads/' + id + '-thumb.webp',
        pathname: null, thumbPathname: null,
        filename: id + '.webp', thumbnail: id + '-thumb.webp', remote: false,
      },
    });
  } catch (error) {
    console.error('Image upload failed:', error.code || error.name);
    jsonError(res, 500, 'The image could not be saved. Please try again.');
  }
}
