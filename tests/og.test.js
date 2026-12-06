import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { renderOgImage } from '../src/server/og.js';
import { ogImageVersion, seoHead } from '../src/server/seo.js';

const product = {
  slug: 'gold-plated-stone-earrings',
  name: 'Gold Plated Stone Earrings',
  price_paise: 149900,
  category: 'Earrings',
  description: 'Elegant earrings with a clear finish and comfortable everyday wear.',
  photos: ['/images/earrings.webp'],
};

test('product Open Graph metadata is dynamic and cache-versioned', () => {
  const html = seoHead({
    component: 'Store/Product',
    props: { product, store: { storeName: 'LaxmanRekha Accessories' } },
    url: '/products/' + product.slug,
  });

  assert.match(html, /property="og:title" content="Gold Plated Stone Earrings – ₹1,499 \| LaxmanRekha Accessories"/);
  assert.match(html, /property="og:description" content="Elegant earrings with a clear finish/);
  assert.match(html, new RegExp('/og/products/' + product.slug + '\\.jpg\\?v=[a-f0-9]{16}'));
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
});

test('OG image version changes with rendered product or brand details', () => {
  const version = ogImageVersion(product, 'LaxmanRekha Accessories');
  for (const changed of [
    { ...product, name: 'Gold Plated Pearl Earrings' },
    { ...product, price_paise: 159900 },
    { ...product, category: 'Jewellery' },
    { ...product, description: 'A new product description.' },
    { ...product, photos: ['/images/new-earrings.webp'] },
  ]) {
    assert.notEqual(ogImageVersion(changed, 'LaxmanRekha Accessories'), version);
  }
  assert.notEqual(ogImageVersion(product, 'New Store Name'), version);
});

test('server-side OG image uses the bundled font and exact preview dimensions', async () => {
  const image = await renderOgImage({
    name: product.name,
    price: '₹1,499',
    category: product.category,
    description: product.description,
    brand: 'LaxmanRekha Accessories',
  });
  const metadata = await sharp(image).metadata();

  assert.equal(metadata.format, 'jpeg');
  assert.equal(metadata.width, 1200);
  assert.equal(metadata.height, 630);
});
