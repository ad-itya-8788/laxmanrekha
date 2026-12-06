import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { uploadsDir } from './uploads.js';

// On-demand responsive image pipeline. Product photos are stored as a single
// high-resolution file (local WebP or Vercel Blob). This endpoint resizes them
// to the exact width the layout needs and serves WebP or JPEG with a long-lived,
// immutable CDN cache. It only accepts known upload hosts and local folders, so
// it cannot be used as an open proxy.
const production = process.env.VERCEL === '1' || process.argv.includes('--production');
const publicDir = resolve(production ? 'dist' : 'public');
const widths = new Set([96, 192, 240, 400, 480, 640, 800, 1200, 1600]);
const cache = new Map();
const inflight = new Map();
const MAX_CACHE = 240;

function sourceFor(src) {
  if (typeof src !== 'string' || !src || src.length > 2048) return null;
  if (src.startsWith('/uploads/')) {
    const file = src.slice('/uploads/'.length);
    if (!/^[\da-f-]{36}(?:-thumb)?\.webp$/i.test(file)) return null;
    return { local: resolve(uploadsDir, file) };
  }
  if (src.startsWith('/images/')) {
    const file = src.slice('/images/'.length);
    if (!/^[a-z0-9][a-z0-9-]*\.(?:webp|png|jpe?g)$/i.test(file)) return null;
    return { local: resolve(publicDir, 'images', file) };
  }
  let url;
  try {
    url = new URL(src);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (!/(^|\.)public\.blob\.vercel-storage\.com$/i.test(url.hostname)) return null;
  if (!/^\/(?:products|uploads)\//.test(url.pathname)) return null;
  return { remote: url.toString() };
}

export function emailImagePath(src) {
  if (!sourceFor(src)) return '';
  return '/img?' + new URLSearchParams({ src, w: '240', format: 'jpeg' });
}

async function load(source) {
  if (source.local) return readFile(source.local);
  const response = await fetch(source.remote, {
    redirect: 'error',
    signal: AbortSignal.timeout(9000),
    headers: { Accept: 'image/*' },
  });
  if (!response.ok) throw new Error('Source returned ' + response.status);
  const type = response.headers.get('content-type') || '';
  if (!type.startsWith('image/')) throw new Error('Source is not an image');
  const limit = 8 * 1024 * 1024;
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Image source was empty');
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error('Image source is too large');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}

export function loadStoreImage(src) {
  const source = sourceFor(src);
  return source ? load(source) : null;
}

export async function optimizedImage(req, res) {
  const width = Number(req.query.w);
  const source = sourceFor(String(req.query.src || ''));
  if (!widths.has(width) || !source) return res.sendStatus(400);
  const jpeg = req.query.format === 'jpeg';

  const key = (jpeg ? 'jpeg' : 'webp') + '|' + width + '|' + (source.remote || source.local);
  let output = cache.get(key);
  if (!output) {
    let task = inflight.get(key);
    if (!task) {
      task = (async () => {
        const bytes = await load(source);
        const image = sharp(bytes, { limitInputPixels: 30_000_000, failOn: 'none' })
          .rotate()
          .resize({ width, withoutEnlargement: true });
        return (jpeg ? image.flatten({ background: '#FFF9F2' }).jpeg({ quality: 85 })
          : image.webp({ quality: 80, effort: 4 })).toBuffer();
      })().finally(() => inflight.delete(key));
      inflight.set(key, task);
    }
    try {
      output = await task;
    } catch (error) {
      console.error('Image optimize failed:', error.message);
      return res.sendStatus(404);
    }
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
    cache.set(key, output);
  }

  res.set({
    'Content-Type': jpeg ? 'image/jpeg' : 'image/webp',
    'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(output);
}
