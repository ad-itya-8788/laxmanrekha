import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve('.');
const publicDir = resolve(root, 'public');
const iconsDir = resolve(publicDir, 'icons');
const logo = resolve(publicDir, 'images/logo.png');
const brand = '#4a1018';
const gold = '#f0cb87';

await mkdir(iconsDir, { recursive: true });

async function icon(size, padding = 0) {
  const inner = Math.round(size * (1 - padding * 2));
  const mark = await sharp(logo).resize(inner, inner, { fit: 'contain' }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: brand } })
    .composite([{ input: mark, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function save(name, buffer) {
  await writeFile(resolve(iconsDir, name), buffer);
  return { name, bytes: buffer.length };
}

const saved = [];
saved.push(await save('favicon-16.png', await icon(16)));
saved.push(await save('favicon-32.png', await icon(32)));
saved.push(await save('apple-touch-icon-180.png', await icon(180, 0.05)));
saved.push(await save('icon-192.png', await icon(192)));
saved.push(await save('icon-512.png', await icon(512)));
saved.push(await save('maskable-512.png', await icon(512, 0.16)));

// SVG favicon embeds the existing logo so the brand mark is preserved.
const logoBase64 = (await sharp(logo).resize(128, 128).png().toBuffer()).toString('base64');
await writeFile(resolve(iconsDir, 'favicon.svg'),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">' +
  '<rect width="128" height="128" rx="26" fill="' + brand + '"/>' +
  '<image href="data:image/png;base64,' + logoBase64 + '" x="10" y="10" width="108" height="108"/>' +
  '</svg>');

// ICO container with an embedded 32x32 PNG (supported by all modern browsers).
const icoPng = await icon(32);
const ico = Buffer.alloc(22);
ico.writeUInt16LE(0, 0);       // reserved
ico.writeUInt16LE(1, 2);       // type: icon
ico.writeUInt16LE(1, 4);       // one image
ico.writeUInt8(32, 6);         // width
ico.writeUInt8(32, 7);         // height
ico.writeUInt8(0, 8);          // palette
ico.writeUInt8(0, 9);          // reserved
ico.writeUInt16LE(1, 10);      // planes
ico.writeUInt16LE(32, 12);     // bits per pixel
ico.writeUInt32LE(icoPng.length, 14);
ico.writeUInt32LE(22, 18);     // offset
await writeFile(resolve(publicDir, 'favicon.ico'), Buffer.concat([ico, icoPng]));

const manifest = {
  name: 'LaxmanRekha Accessories',
  short_name: 'LaxmanRekha',
  description: 'Premium jewellery, bags, bangles, earrings and hair accessories. Order easily on WhatsApp.',
  id: '/',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#fbf5ef',
  theme_color: brand,
  lang: 'en-IN',
  dir: 'ltr',
  categories: ['shopping', 'lifestyle'],
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
await writeFile(resolve(publicDir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

// Branded 1200x630 fallback for social previews when a product has no photo.
const logoLarge = await sharp(logo).resize(330, 330, { fit: 'contain' }).png().toBuffer();
const ogSvg = Buffer.from(
  '<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">' +
  '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
  '<stop offset="0" stop-color="#4a1018"/><stop offset="0.55" stop-color="#800d25"/><stop offset="1" stop-color="#2a0a11"/>' +
  '</linearGradient></defs>' +
  '<rect width="1200" height="630" fill="url(#bg)"/>' +
  '<circle cx="1010" cy="90" r="260" fill="#c69a4b" opacity="0.16"/>' +
  '<circle cx="1100" cy="560" r="190" fill="#f0cb87" opacity="0.12"/>' +
  '<rect x="0" y="0" width="10" height="630" fill="' + gold + '"/>' +
  '<text x="440" y="250" font-family="Georgia, serif" font-size="92" font-weight="600" fill="#fff8ee">LaxmanRekha</text>' +
  '<text x="444" y="304" font-family="Arial, sans-serif" font-size="25" letter-spacing="8" fill="' + gold + '">ACCESSORIES</text>' +
  '<text x="444" y="400" font-family="Georgia, serif" font-size="34" fill="#f4e4d2">Elegant pieces for every occasion.</text>' +
  '<text x="444" y="446" font-family="Arial, sans-serif" font-size="22" fill="#e6d3bb">Order easily on WhatsApp · Delivery across India</text>' +
  '</svg>',
);
await sharp({ create: { width: 1200, height: 630, channels: 4, background: brand } })
  .composite([{ input: ogSvg }, { input: logoLarge, left: 76, top: 150 }])
  .png({ compressionLevel: 9 })
  .toFile(resolve(publicDir, 'images/og-default.png'));

console.log('Generated brand assets:');
console.log(saved.map(item => '  icons/' + item.name + ' (' + item.bytes + ' bytes)').join('\n'));
console.log('  icons/favicon.svg');
console.log('  favicon.ico');
console.log('  manifest.webmanifest');
console.log('  images/og-default.png');
