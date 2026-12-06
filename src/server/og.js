import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { product } from './queries/products.js';
import { getSettings } from './settings.js';
import { ogImageVersion, priceLabel } from './seo.js';
import { loadStoreImage } from './images.js';

const WIDTH = 1200;
const HEIGHT = 630;
const FONT_PATH = fileURLToPath(new URL('./assets/fonts/NotoSans-Variable.ttf', import.meta.url));
const cache = new Map();
const MAX_CACHE = 120;
const FONT_OPTIONS = {
  font: {
    fontFiles: [
      FONT_PATH,
      fileURLToPath(new URL('./assets/fonts/NotoSansDevanagari-Variable.ttf', import.meta.url)),
    ],
    loadSystemFonts: false,
    defaultFontFamily: 'Noto Sans',
  },
};

const cleanText = value => String(value ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const escapeXml = value => cleanText(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

function fit(value, max) {
  const chars = Array.from(value);
  return chars.length <= max ? value : chars.slice(0, max - 1).join('') + '…';
}

function wrap(value, maxChars, maxLines) {
  const words = cleanText(value).split(' ').filter(Boolean);
  const lines = [];
  let current = '';
  let truncated = false;

  for (const original of words) {
    let word = original;
    if (Array.from(word).length > maxChars) {
      word = fit(word, maxChars);
      truncated = true;
    }

    const candidate = current ? current + ' ' + word : word;
    if (Array.from(candidate).length <= maxChars) {
      current = candidate;
      continue;
    }

    if (current) lines.push(current);
    if (lines.length === maxLines) {
      truncated = true;
      current = '';
      break;
    }
    current = word;
  }

  if (current && lines.length < maxLines) lines.push(current);
  if (truncated && lines.length) lines[lines.length - 1] = fit(lines[lines.length - 1], maxChars);
  return lines;
}

function rasterize(svg) {
  return Buffer.from(new Resvg(svg, FONT_OPTIONS).render().asPng());
}

function overlay({ name, price, category, description, brand }) {
  const title = wrap(name, 22, 2);
  const titleLines = title.map((line, index) =>
    '<text x="76" y="' + (226 + index * 64) + '" font-family="Noto Sans" font-size="54" font-weight="600" fill="#fff8ee">' +
    escapeXml(line) + '</text>').join('');
  const descriptionLines = wrap(description, 62, 2);
  const descriptionText = descriptionLines.map((line, index) =>
    '<text x="78" y="' + (370 + index * 30) + '" font-family="Noto Sans" font-size="19" fill="#f4e4d2">' +
    escapeXml(line) + '</text>').join('');
  const brandLine = wrap(brand || 'LaxmanRekha Accessories', 28, 1)[0] || 'LaxmanRekha Accessories';
  const categoryLine = wrap(category || 'PREMIUM ACCESSORIES', 34, 1)[0] || 'PREMIUM ACCESSORIES';
  const priceText = String(price ?? '');
  const priceMarkup = priceText.startsWith('₹')
    ? '<tspan font-family="Noto Sans Devanagari">₹</tspan>' + escapeXml(priceText.slice(1))
    : escapeXml(priceText);

  return rasterize(
    '<svg width="' + WIDTH + '" height="' + HEIGHT + '" viewBox="0 0 ' + WIDTH + ' ' + HEIGHT + '" xmlns="http://www.w3.org/2000/svg">' +
    '<defs>' +
    '<linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#20080e" stop-opacity="0.93"/>' +
    '<stop offset="0.58" stop-color="#20080e" stop-opacity="0.62"/>' +
    '<stop offset="1" stop-color="#20080e" stop-opacity="0.08"/>' +
    '</linearGradient>' +
    '<linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#f0cb87"/><stop offset="1" stop-color="#b87934"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect width="' + WIDTH + '" height="' + HEIGHT + '" fill="url(#shade)"/>' +
    '<rect x="0" y="0" width="8" height="' + HEIGHT + '" fill="url(#gold)"/>' +
    '<text x="76" y="82" font-family="Noto Sans" font-size="34" font-weight="600" fill="#f0cb87">' + escapeXml(brandLine) + '</text>' +
    '<text x="78" y="124" font-family="Noto Sans" font-size="16" letter-spacing="3.5" fill="#e6d3bb">' + escapeXml(categoryLine.toUpperCase()) + '</text>' +
    titleLines +
    descriptionText +
    '<text x="76" y="470" font-family="Noto Sans" font-size="48" font-weight="600" fill="#f0cb87">' + priceMarkup + '</text>' +
    '<rect x="76" y="536" width="250" height="52" rx="26" fill="#f0cb87"/>' +
    '<text x="201" y="570" text-anchor="middle" font-family="Noto Sans" font-size="17" font-weight="700" fill="#3a0d16">ORDER ON WHATSAPP</text>' +
    '</svg>',
  );
}

function fallbackOverlay() {
  return rasterize(
    '<svg width="' + WIDTH + '" height="' + HEIGHT + '" viewBox="0 0 ' + WIDTH + ' ' + HEIGHT + '" xmlns="http://www.w3.org/2000/svg">' +
    '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#4a1018"/><stop offset="0.55" stop-color="#800d25"/><stop offset="1" stop-color="#2a0a11"/>' +
    '</linearGradient></defs>' +
    '<rect width="' + WIDTH + '" height="' + HEIGHT + '" fill="url(#bg)"/>' +
    '<circle cx="980" cy="110" r="260" fill="#c69a4b" opacity="0.16"/>' +
    '<circle cx="1080" cy="540" r="190" fill="#f0cb87" opacity="0.12"/>' +
    '<text x="76" y="270" font-family="Noto Sans" font-size="88" font-weight="600" fill="#fff8ee">LaxmanRekha</text>' +
    '<text x="80" y="330" font-family="Noto Sans" font-size="24" letter-spacing="6" fill="#f0cb87">PREMIUM ACCESSORIES</text>' +
    '<text x="80" y="430" font-family="Noto Sans" font-size="32" fill="#f4e4d2">Elegant pieces for every occasion.</text>' +
    '<text x="80" y="474" font-family="Noto Sans" font-size="21" fill="#e6d3bb">Order easily on WhatsApp · Delivery across India</text>' +
    '</svg>',
  );
}

export async function renderOgImage(details, background = null) {
  const canvas = background
    ? sharp(background)
    : sharp({ create: { width: WIDTH, height: HEIGHT, channels: 4, background: '#4a1018' } });
  return canvas.composite([{ input: overlay(details) }])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

export async function ogProduct(req, res) {
  const file = String(req.params.file || '');
  const slug = file.replace(/\.(?:png|jpe?g)$/i, '');
  if (!/^[a-z0-9-]{1,140}$/.test(slug)) return res.sendStatus(404);
  try {
    const [item, settings] = await Promise.all([product(slug), getSettings()]);
    if (!item) return res.status(404).send('Not found');
    const brand = settings.store_name || 'LaxmanRekha Accessories';
    const version = ogImageVersion(item, brand);
    const key = slug + '|' + version;
    for (const existing of cache.keys()) {
      if (existing.startsWith(slug + '|') && existing !== key) cache.delete(existing);
    }
    let output = cache.get(key);
    if (!output) {
      let base = null;
      try {
        base = await loadStoreImage(item.photos?.[0] || item.thumbs?.[0]);
      } catch {
        base = null;
      }
      const background = base
        ? await sharp(base, { limitInputPixels: 25_000_000, failOn: 'none' })
          .rotate().resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' }).png().toBuffer()
        : null;
      output = await renderOgImage({
        name: item.name,
        price: priceLabel(item.price_paise),
        category: item.category,
        description: item.description,
        brand,
      }, background);
      if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
      cache.set(key, output);
    }
    res.set({
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(output);
  } catch (error) {
    console.error('OG image failed:', error);
    try {
      const output = await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 4, background: '#4a1018' } })
        .composite([{ input: fallbackOverlay() }]).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      res.set('Cache-Control', 'no-store');
      res.type('jpeg').send(output);
    } catch {
      res.sendStatus(500);
    }
  }
}

export async function defaultOgImage() {
  return sharp({ create: { width: WIDTH, height: HEIGHT, channels: 4, background: '#4a1018' } })
    .composite([{ input: fallbackOverlay() }]).png().toBuffer();
}
