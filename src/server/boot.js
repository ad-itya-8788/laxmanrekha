// Server-rendered first paint for the two storefront pages whose LCP element
// is an image. React replaces this markup as soon as it mounts, but the image
// and headline paint immediately and crawlers/Lighthouse can discover the LCP
// image in the initial document.

const escapeHtml = value => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const optimized = (src, width) => src
  ? '/img?src=' + encodeURIComponent(src) + '&w=' + width
  : '';

const imageSet = (src, widths) => widths
  .map(width => optimized(src, width) + ' ' + width + 'w')
  .join(', ');

const priceLabel = paise => '₹' + new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: Number(paise) % 100 ? 2 : 0,
  maximumFractionDigits: 2,
}).format(Number(paise || 0) / 100);

function homeHeader(store) {
  const name = store?.storeName || 'LaxmanRekha Accessories';
  const [first, ...rest] = name.split(' ');
  const announcement = store?.announcements?.[0] || 'Free Delivery on Orders Above ₹499';
  return '<header class="lr-header">' +
    '<div class="lr-announcement"><span>' + escapeHtml(announcement) + '</span></div>' +
    '<div class="lr-bar"><a class="lr-logo" href="/">' +
    '<img class="lr-logo-img" src="' + escapeHtml(store?.logoUrl || '/images/logo.png') + '" alt="" width="48" height="48">' +
    '<span>' + escapeHtml(first) + (rest.length ? '<span> ' + escapeHtml(rest.join(' ')) + '</span>' : '') + '</span>' +
    '</a><label class="lr-search"><input type="search" placeholder="Search accessories..." aria-label="Search accessories"></label></div></header>';
}

function storeHeader(store) {
  const name = store?.storeName || 'LaxmanRekha Accessories';
  const [first, ...rest] = name.split(' ');
  return '<header class="store-header"><a class="brand" href="/">' +
    '<img src="' + escapeHtml(store?.logoUrl || '/images/logo.png') + '" alt="' + escapeHtml(name) + '" width="52" height="52" decoding="async">' +
    '<span aria-hidden="true">' + escapeHtml(first) +
    (rest.length ? '<em class="brand-rest"> ' + escapeHtml(rest.join(' ')) + '</em>' : '') +
    '</span></a></header>';
}

function homeBoot(props) {
  const banner = props.banners?.[0];
  const image = banner?.image_url || '/images/hero.webp';
  const mobileImage = banner?.mobile_image_url || '/images/hero-mobile.webp';
  const eyebrow = banner?.eyebrow || 'Premium Accessories';
  const title = banner?.heading || 'Accessories for';
  const accent = banner ? '' : 'Every Occasion';
  const description = banner?.description || 'Elegant & timeless designs for every occasion';
  const cta = banner?.cta_text || 'Shop the Collection';

  return '<div class="lr-app">' + homeHeader(props.store) + '<main><section class="lr-hero"><div class="lr-viewport"><div class="lr-track">' +
    '<div class="lr-slide"><picture class="lr-slide-media">' +
    '<source media="(max-width: 767px)" srcset="' + escapeHtml(imageSet(mobileImage, [480, 640, 800])) + '" sizes="100vw">' +
    '<img src="' + escapeHtml(optimized(image, 1200)) + '" srcset="' + escapeHtml(imageSet(image, [640, 1024, 1200, 1600])) +
    '" sizes="100vw" alt="" width="1600" height="900" fetchpriority="high" loading="eager" decoding="async">' +
    '</picture><div class="lr-slide-copy is-active">' +
    '<small>' + escapeHtml(eyebrow) + '</small>' +
    '<h2>' + escapeHtml(title) + (accent ? '<em>' + escapeHtml(accent) + '</em>' : '') + '</h2>' +
    '<p class="lr-slide-description">' + escapeHtml(description) + '</p>' +
    '<span class="lr-btn">' + escapeHtml(cta) + '</span>' +
    '</div></div></div></div></section></main></div>';
}

function productBoot(props) {
  const product = props.product;
  const photo = product.photos?.[0];
  return '<div class="store">' + storeHeader(props.store) + '<main><div class="detail-wrap lr-product-page"><article class="detail lr-product-detail">' +
    '<div class="gallery lr-product-gallery"><figure class="gallery-frame lr-product-gallery-frame">' +
    (photo
      ? '<img class="main-photo" src="' + escapeHtml(optimized(photo, 800)) + '" srcset="' + escapeHtml(imageSet(photo, [400, 800, 1200])) +
        '" sizes="(max-width: 900px) 100vw, 48vw" alt="' + escapeHtml(product.name) + '" width="800" height="800" fetchpriority="high" loading="eager" decoding="async">'
      : '') +
    '</figure></div>' +
    '<div class="detail-copy lr-product-copy">' +
    (product.category ? '<p class="eyebrow lr-product-category">' + escapeHtml(product.category) + '</p>' : '') +
    '<h1 class="lr-product-title">' + escapeHtml(product.name) + '</h1>' +
    '<div class="lr-product-price-row"><p class="price">' + escapeHtml(priceLabel(product.price_paise)) + '</p></div>' +
    '<p class="description">' + escapeHtml(String(product.description || '').slice(0, 240)) + '</p>' +
    '</div></article></div></main></div>';
}

export function bootShell(component, props = {}) {
  try {
    if (component === 'Store/Home') return homeBoot(props);
    if (component === 'Store/Product' && props.product?.slug) return productBoot(props);
  } catch {
    return '';
  }
  return '';
}
