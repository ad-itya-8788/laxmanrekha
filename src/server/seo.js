import { createHash } from 'node:crypto';
import { appUrl } from './config.js';

const BRAND = 'LaxmanRekha Accessories';
const origin = appUrl.origin;

const escapeHtml = value => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const absolute = value => {
  if (!value) return '';
  try {
    return new URL(value, origin).toString();
  } catch {
    return '';
  }
};

const optimized = (src, width) => {
  if (!src) return '';
  try {
    return new URL('/img?src=' + encodeURIComponent(src) + '&w=' + width, origin).toString();
  } catch {
    return '';
  }
};

const text = (value, max = 300) => {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() + '…' : clean;
};

const priceLabel = paise => '₹' + new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: Number(paise) % 100 ? 2 : 0,
  maximumFractionDigits: 2,
}).format(Number(paise || 0) / 100);

export function ogImageVersion(product, brand) {
  return createHash('sha256').update(JSON.stringify([
    product.slug,
    product.name,
    product.price_paise,
    product.category,
    product.description,
    product.photos?.[0] || product.thumbs?.[0] || '',
    brand,
  ])).digest('hex').slice(0, 16);
}

const meta = (name, content) => content
  ? '<meta name="' + name + '" content="' + escapeHtml(content) + '">'
  : '';

const property = (key, content) => content
  ? '<meta property="' + key + '" content="' + escapeHtml(content) + '">'
  : '';

const link = (rel, href, extra = '') => href
  ? '<link rel="' + rel + '" href="' + escapeHtml(href) + '"' + extra + '>'
  : '';

function jsonLd(data) {
  return '<script type="application/ld+json">' +
    JSON.stringify(data).replaceAll('<', '\\u003c') + '</script>';
}

function productJsonLd(product, canonical, image) {
  const offer = {
    '@type': 'Offer',
    url: canonical,
    priceCurrency: 'INR',
    price: (Number(product.price_paise || 0) / 100).toFixed(2),
    availability: product.in_stock && Number(product.stock_quantity) > 0
      ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
    seller: { '@type': 'Organization', name: BRAND, url: origin },
  };
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: text(product.description, 600) || ('Shop ' + product.name + ' at ' + BRAND + '.'),
    image: [image].filter(Boolean),
    sku: product.sku || undefined,
    category: product.category || 'Accessories',
    brand: { '@type': 'Brand', name: BRAND },
    url: canonical,
    offers: offer,
  };
}

function breadcrumbJsonLd(product, canonical) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: origin + '/' },
      { '@type': 'ListItem', position: 2, name: product.category || 'Accessories', item: origin + '/#collection' },
      { '@type': 'ListItem', position: 3, name: product.name, item: canonical },
    ],
  };
}

function organizationJsonLd(store) {
  const sameAs = [store?.instagramUrl, store?.facebookUrl, store?.youtubeUrl].filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: store?.storeName || BRAND,
    url: origin + '/',
    logo: absolute(store?.logoUrl || '/images/logo.png'),
    image: absolute('/images/og-default.png'),
    ...(sameAs.length ? { sameAs } : {}),
    ...(store?.contactEmail ? { email: store.contactEmail } : {}),
    ...(store?.storeAddress ? { address: { '@type': 'PostalAddress', streetAddress: store.storeAddress, addressCountry: 'IN' } } : {}),
  };
}

const iconHead = [
  '<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">',
  '<link rel="icon" href="/icons/favicon-32.png" sizes="32x32" type="image/png">',
  '<link rel="icon" href="/icons/favicon-16.png" sizes="16x16" type="image/png">',
  '<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png" sizes="180x180">',
  '<link rel="manifest" href="/manifest.webmanifest">',
  '<meta name="theme-color" content="#4a1018">',
  '<meta name="msapplication-TileColor" content="#4a1018">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
  '<meta name="apple-mobile-web-app-title" content="LaxmanRekha">',
].join('');

export function seoHead({ component = '', props = {}, url = '/' } = {}) {
  const path = String(url).split('?')[0] || '/';
  const store = props.store || {};
  const brand = store.storeName || BRAND;
  const isAdmin = component.startsWith('Admin');
  const isError = component === 'Error';
  const product = props.product;

  let title = brand;
  let description = 'Discover elegant jewellery, bags, bangles, earrings and hair accessories at ' + brand + '. Order easily on WhatsApp with delivery across India.';
  let canonical = origin + path;
  let robots = 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1';
  let ogType = 'website';
  let image = absolute('/images/og-default.png');
  let imageWidth = '1200';
  let imageHeight = '630';
  let imageAlt = brand + ' — premium accessories';
  let structured = [organizationJsonLd(store)];
  let preload = '';
  let price = null;

  if (isAdmin) {
    title = 'Admin · ' + brand;
    description = 'Private administration area.';
    robots = 'noindex,nofollow,noarchive';
    structured = [];
  } else if (isError) {
    title = 'Page unavailable | ' + brand;
    description = 'The page you requested could not be found.';
    robots = 'noindex,follow';
    structured = [];
  } else if (product?.slug) {
    const priceText = priceLabel(product.price_paise);
    title = product.name + ' – ' + priceText + ' | ' + brand;
    description = text(product.description, 155) || ('Discover the ' + product.name + ' at ' + brand + '. Shop beautiful accessories with easy WhatsApp ordering and delivery across India.');
    canonical = origin + '/products/' + encodeURIComponent(product.slug);
    ogType = 'product';
    image = origin + '/og/products/' + encodeURIComponent(product.slug) + '.jpg?v=' + ogImageVersion(product, brand);
    imageAlt = product.name + (product.category ? ' — ' + product.category : '') + ' at ' + brand;
    price = (Number(product.price_paise || 0) / 100).toFixed(2);
    structured = [productJsonLd(product, canonical, image), breadcrumbJsonLd(product, canonical), organizationJsonLd(store)];
    const lcp = product.photos?.[0] ? optimized(product.photos[0], 800) : '';
    if (lcp) preload = '<link rel="preload" as="image" href="' + escapeHtml(lcp) + '" fetchpriority="high">';
  } else if (component === 'Store/Home') {
    const homeTitle = store.metaTitle || brand;
    title = homeTitle.includes(brand) ? homeTitle : homeTitle + ' | ' + brand;
    description = 'Shop ' + brand + ' for elegant jewellery, bags, bangles, earrings and hair accessories. Premium designs, easy WhatsApp ordering and delivery across India.';
    canonical = origin + '/';
    const firstBanner = props.banners?.[0]?.image_url;
    const hero = firstBanner || '/images/hero.webp';
    const heroMobile = props.banners?.[0]?.mobile_image_url || '/images/hero-mobile.webp';
    const mobileSet = [480, 640, 800].map(width => optimized(heroMobile, width) + ' ' + width + 'w').join(', ');
    const desktopSet = [640, 1024, 1200, 1600].map(width => optimized(hero, width) + ' ' + width + 'w').join(', ');
    preload = '<link rel="preload" as="image" media="(max-width: 767px)" href="' +
      escapeHtml(optimized(heroMobile, 640)) + '" imagesrcset="' + escapeHtml(mobileSet) +
      '" imagesizes="100vw" fetchpriority="high">' +
      '<link rel="preload" as="image" media="(min-width: 768px)" href="' +
      escapeHtml(optimized(hero, 1200)) + '" imagesrcset="' + escapeHtml(desktopSet) +
      '" imagesizes="100vw" fetchpriority="high">';
  } else if (component === 'Store/Policy') {
    title = (props.title || 'Store policy') + ' | ' + brand;
    description = text(props.body, 155) || ('Read the ' + (props.title || 'store policy') + ' for ' + brand + '.');
  }

  if (!isAdmin && !isError && path !== '/') canonical = origin + path;

  return [
    '<title>' + escapeHtml(title) + '</title>',
    meta('description', description),
    meta('robots', robots),
    meta('author', brand),
    meta('format-detection', 'telephone=no'),
    link('canonical', canonical),
    iconHead,
    preload,
    property('og:site_name', brand),
    property('og:locale', 'en_IN'),
    property('og:type', ogType),
    property('og:title', title),
    property('og:description', description),
    property('og:url', canonical),
    property('og:image', image),
    property('og:image:width', imageWidth),
    property('og:image:height', imageHeight),
    property('og:image:alt', imageAlt),
    price ? property('product:price:amount', price) : '',
    price ? property('product:price:currency', 'INR') : '',
    meta('twitter:card', 'summary_large_image'),
    meta('twitter:title', title),
    meta('twitter:description', description),
    meta('twitter:image', image),
    meta('twitter:image:alt', imageAlt),
    structured.map(jsonLd).join(''),
  ].filter(Boolean).join('');
}

export { escapeHtml, priceLabel };
