import sharp from 'sharp';
import { product } from './queries/products.js';
import { priceLabel } from './seo.js';
import { loadStoreImage } from './images.js';

const WIDTH = 1200;
const HEIGHT = 630;
const cache = new Map();
const MAX_CACHE = 120;

const escapeXml = value => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

function wrap(value, max = 26, lines = 2) {
  const words = String(value ?? '').split(/\s+/).filter(Boolean);
  const output = [];
  let current = '';
  for (const word of words) {
    if (!current) current = word;
    else if ((current + ' ' + word).length <= max) current += ' ' + word;
    else {
      output.push(current);
      current = word;
      if (output.length === lines - 1) break;
    }
  }
  if (current && output.length < lines) output.push(current);
  return output.slice(0, lines);
}

function overlay({ name, price, category }) {
  const title = wrap(name, 24, 2);
  const titleLines = title.map((line, index) =>
    '<text x="76" y="' + (330 + index * 88) + '" font-family="Georgia, \'Times New Roman\', serif" font-size="76" font-weight="600" fill="#fff8ee">' +
    escapeXml(line) + '</text>').join('');
  return Buffer.from(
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
    '<text x="76" y="96" font-family="Georgia, serif" font-size="38" font-weight="600" fill="#f0cb87">LaxmanRekha</text>' +
    '<text x="76" y="134" font-family="Arial, sans-serif" font-size="18" letter-spacing="5" fill="#e6d3bb">' + escapeXml(String(category || 'PREMIUM ACCESSORIES').toUpperCase()) + '</text>' +
    titleLines +
    '<text x="76" y="' + (330 + title.length * 88 + 34) + '" font-family="Georgia, serif" font-size="56" font-weight="600" fill="#f0cb87">' + escapeXml(price) + '</text>' +
    '<rect x="76" y="' + (HEIGHT - 94) + '" width="250" height="54" rx="27" fill="#f0cb87"/>' +
    '<text x="201" y="' + (HEIGHT - 58) + '" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="#3a0d16">ORDER ON WHATSAPP</text>' +
    '</svg>',
  );
}

function fallbackOverlay() {
  return Buffer.from(
    '<svg width="' + WIDTH + '" height="' + HEIGHT + '" viewBox="0 0 ' + WIDTH + ' ' + HEIGHT + '" xmlns="http://www.w3.org/2000/svg">' +
    '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#4a1018"/><stop offset="0.55" stop-color="#800d25"/><stop offset="1" stop-color="#2a0a11"/>' +
    '</linearGradient></defs>' +
    '<rect width="' + WIDTH + '" height="' + HEIGHT + '" fill="url(#bg)"/>' +
    '<circle cx="980" cy="110" r="260" fill="#c69a4b" opacity="0.16"/>' +
    '<circle cx="1080" cy="540" r="190" fill="#f0cb87" opacity="0.12"/>' +
    '<text x="76" y="270" font-family="Georgia, serif" font-size="96" font-weight="600" fill="#fff8ee">LaxmanRekha</text>' +
    '<text x="80" y="330" font-family="Arial, sans-serif" font-size="26" letter-spacing="7" fill="#f0cb87">PREMIUM ACCESSORIES</text>' +
    '<text x="80" y="430" font-family="Georgia, serif" font-size="34" fill="#f4e4d2">Elegant pieces for every occasion.</text>' +
    '<text x="80" y="474" font-family="Arial, sans-serif" font-size="22" fill="#e6d3bb">Order easily on WhatsApp · Delivery across India</text>' +
    '</svg>',
  );
}

export async function ogProduct(req, res) {
  const file = String(req.params.file || '');
  const slug = file.replace(/\.(?:png|jpe?g)$/i, '');
  if (!/^[a-z0-9-]{1,140}$/.test(slug)) return res.sendStatus(404);
  try {
    const item = await product(slug);
    if (!item) return res.status(404).send('Not found');
    const key = slug + '|' + item.name + '|' + item.price_paise + '|' + (item.photos?.[0] || '');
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
      const canvas = background
        ? sharp(background)
        : sharp({ create: { width: WIDTH, height: HEIGHT, channels: 4, background: '#4a1018' } });
      output = await canvas.composite([
        { input: overlay({ name: item.name, price: priceLabel(item.price_paise), category: item.category }) },
      ]).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
      cache.set(key, output);
    }
    res.set({
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(output);
  } catch (error) {
    console.error('OG image failed:', error);
    try {
      const output = await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 4, background: '#4a1018' } })
        .composite([{ input: fallbackOverlay() }]).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      res.set('Cache-Control', 'public, max-age=300');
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
