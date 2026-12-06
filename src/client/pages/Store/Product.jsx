import React, { useEffect, useRef, useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, Expand, Heart, MessageCircle, Minus, Plus, ShieldCheck, Truck, X } from 'lucide-react';
import Store, { money } from '../../layouts/Store.jsx';
import { StorefrontProvider, useStorefront } from '../../components/Storefront.jsx';
import ShareProduct from '../../components/Share.jsx';
import { imageSet, imageUrl } from '../../lib/images.js';
import { track } from '../../lib/tracking.js';
import { productDelivery } from '../../lib/delivery.js';

function Gallery({ photos, thumbs, name, wishlisted, onToggleWishlist }) {
  const [active, setActive] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const touch = useRef(null);
  const viewer = useRef(null);
  const full = photos[active];
  function step(amount) {
    if (photos.length > 1) setActive(current => (current + amount + photos.length) % photos.length);
  }
  useEffect(() => {
    if (fullscreen && viewer.current && !viewer.current.open) viewer.current.showModal();
  }, [fullscreen]);
  if (!photos.length) return <div className="gallery lr-product-gallery lr-gallery-missing"><div className="gallery-frame lr-gallery-empty" /></div>;
  return <div className="gallery lr-product-gallery" onKeyDown={event => {
    if (photos.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  }} tabIndex={0} aria-label={name + ' image gallery'}>
    <div className="gallery-frame lr-product-gallery-frame"
      onTouchStart={event => { touch.current = [event.touches[0].clientX, event.touches[0].clientY]; }}
      onTouchEnd={event => {
        if (!touch.current || photos.length < 2) return;
        const [x, y] = touch.current;
        const dx = event.changedTouches[0].clientX - x;
        const dy = event.changedTouches[0].clientY - y;
        touch.current = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
      }}>
      <img key={full} className="main-photo" src={imageUrl(full, 800)}
        srcSet={imageSet(full, [480, 800, 1200, 1600])}
        sizes="(max-width: 719px) 100vw, (max-width: 1200px) 55vw, 760px"
        alt={name + ' · Photo ' + (active + 1) + ' of ' + photos.length}
        width="760" height="760" fetchPriority="high" decoding="async" />
      <button type="button" className="lr-gallery-heart" onClick={onToggleWishlist} aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={wishlisted}>
        <Heart size={20} fill={wishlisted ? 'currentColor' : 'none'} />
      </button>
      {photos.length > 1 && <>
        <button type="button" className="lr-gallery-arrow prev" onClick={() => step(-1)} aria-label="Previous photo"><ArrowLeft size={20} /></button>
        <button type="button" className="lr-gallery-arrow next" onClick={() => step(1)} aria-label="Next photo"><ArrowRight size={20} /></button>
      </>}
      <button type="button" className="lr-gallery-expand" onClick={() => setFullscreen(true)} aria-label="View photo fullscreen"><Expand size={18} /></button>
    </div>
    {photos.length > 1 && <div className="gallery-options">
      {photos.map((file, index) => <button key={file + index} type="button" onClick={() => setActive(index)}
        aria-pressed={index === active} aria-label={'Show photo ' + (index + 1)}><img src={imageUrl(thumbs?.[index] || file, 240)} srcSet={imageSet(thumbs?.[index] || file, [96, 240])} sizes="74px" alt="" width="74" height="92" loading="lazy" decoding="async" /></button>)}
    </div>}
    {fullscreen && <dialog ref={viewer} className="lr-image-viewer" aria-label={name + ' fullscreen image'}
      onClose={() => setFullscreen(false)} onClick={event => event.target === viewer.current && viewer.current.close()}>
      <button type="button" className="lr-viewer-close" onClick={() => viewer.current?.close()} aria-label="Close fullscreen"><X /></button>
      {photos.length > 1 && <button type="button" className="lr-viewer-arrow prev" onClick={() => step(-1)} aria-label="Previous photo"><ArrowLeft /></button>}
      <img src={imageUrl(photos[active], 1600)} alt={name + ' · Photo ' + (active + 1) + ' of ' + photos.length} />
      {photos.length > 1 && <button type="button" className="lr-viewer-arrow next" onClick={() => step(1)} aria-label="Next photo"><ArrowRight /></button>}
      <span>{active + 1} / {photos.length}</span>
    </dialog>}
  </div>;
}

export default function Product(props) {
  return <StorefrontProvider store={props.store}><ProductView {...props} /></StorefrontProvider>;
}

function ProductView({ product, categories, store }) {
  const { openEnquiry } = useStorefront();
  const available = store?.storeAvailable !== false;
  const maxQuantity = Math.min(99, Math.max(0, Number(product.stock_quantity) || 0));
  const inStock = product.in_stock === true && maxQuantity > 0;
  const canEnquire = inStock && available;
  const photos = Array.isArray(product.photos) ? product.photos.filter(Boolean) : [];
  const thumbs = Array.isArray(product.thumbs) ? product.thumbs : [];
  const [selectedQuantity, setQuantity] = useState(1);
  const quantity = Math.min(selectedQuantity, Math.max(1, maxQuantity));
  const delivery = productDelivery(store, product, quantity);
  const [wishlist, setWishlist] = useState([]);
  const wishlisted = wishlist.includes(product.slug);
  const toggleWishlist = () => {
    let current = [];
    try {
      const saved = JSON.parse(localStorage.getItem('lr-wishlist'));
      if (Array.isArray(saved)) current = saved;
    } catch {}
    const next = current.includes(product.slug)
      ? current.filter(slug => slug !== product.slug)
      : [...current, product.slug];
    try { localStorage.setItem('lr-wishlist', JSON.stringify(next)); } catch {}
    setWishlist(next);
  };
  const enquire = () => openEnquiry({
    items: [{ ...product, thumbnail: photos[0], quantity }],
    source: 'product_page',
  });

  useEffect(() => {
    setQuantity(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    track('product_view', { productId: product.id, metadata: { slug: product.slug, category: product.category_slug } });
  }, [product.id, product.slug, product.category_slug]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('lr-wishlist'));
      setWishlist(Array.isArray(saved) ? saved : []);
    } catch {
      setWishlist([]);
    }
  }, [product.slug]);

  const orderBar = <aside className="mobile-order-bar" aria-label="Product enquiry">
    <span className="price">{money(product.price_paise)}</span>
    <div className="lr-product-qty compact" aria-label="Quantity">
      <button type="button" onClick={() => setQuantity(value => Math.max(1, value - 1))} disabled={!canEnquire} aria-label="Decrease quantity"><Minus size={14} /></button>
      <span>{quantity}</span>
      <button type="button" onClick={() => setQuantity(quantity + 1)} disabled={!canEnquire || quantity >= maxQuantity} aria-label="Increase quantity"><Plus size={14} /></button>
    </div>
    <button className="button lr-product-order" type="button" disabled={!canEnquire} onClick={enquire}>
      <MessageCircle size={18} />{!available ? 'Enquiries paused' : inStock ? 'Order on WhatsApp' : 'Out of stock'}<ArrowRight size={17} />
    </button>
  </aside>;

  return <Store categories={categories} store={store} orderBar={orderBar}>
    <Head title={product.name + ' – ' + money(product.price_paise)} />
    <div className="detail-wrap lr-product-page">
      <Link className="back-link lr-product-back" href="/" prefetch="hover" cacheFor="30s"><ArrowLeft size={16} /> Back to Collection</Link>
      <article className="detail lr-product-detail">
        <Gallery key={product.slug} photos={photos} thumbs={thumbs} name={product.name} wishlisted={wishlisted} onToggleWishlist={toggleWishlist} />
        <div className="detail-copy lr-product-copy">
          <p className="eyebrow lr-product-category">{product.category}</p>
          <h1>{product.name}</h1>
          <div className="lr-product-price-row">
            <p className="price">{money(product.price_paise)}
              {product.original_price_paise > product.price_paise && <s className="lr-price-old">{money(product.original_price_paise)}</s>}
            </p>
            <span className={'lr-stock-badge ' + (inStock ? 'in-stock' : 'out-stock')}>{inStock ? 'In Stock' : 'Out of Stock'}</span>
          </div>
          <p className="lr-product-delivery" role="status"><Truck size={16} aria-hidden="true" /><span>{delivery.label}</span></p>
          <ShareProduct product={product} />
          {product.is_demo && <p className="demo-label">Demo item · sample photos and price</p>}
          <p className="description">{product.description}</p>
          {product.sku && <p className="lr-product-sku">SKU <span>{product.sku}</span></p>}
          <div className="lr-product-qty" aria-label="Quantity">
            <strong>Quantity</strong>
            <div>
              <button type="button" onClick={() => setQuantity(value => Math.max(1, value - 1))} disabled={!canEnquire} aria-label="Decrease quantity"><Minus size={15} /></button>
              <span>{quantity}</span>
              <button type="button" onClick={() => setQuantity(quantity + 1)} disabled={!canEnquire || quantity >= maxQuantity} aria-label="Increase quantity"><Plus size={15} /></button>
            </div>
          </div>
          <div className="detail-order">
            <button className="button lr-product-order" type="button" disabled={!canEnquire} onClick={enquire}>
              <MessageCircle size={20} />{!available ? 'Enquiries paused' : inStock ? 'Order on WhatsApp' : 'Out of Stock'}<ArrowRight size={18} />
            </button>
          </div>
          <p className="detail-note"><strong>How it works:</strong> share your name and WhatsApp number, then send the pre-filled message. We confirm availability, delivery and payment on WhatsApp.</p>
          <div className="detail-links"><Link href="/privacy">Privacy policy</Link><Link href="/returns">Delivery &amp; returns</Link></div>
        </div>
      </article>
      <section className="lr-product-services" aria-label="Ordering information">
        <div><MessageCircle /><span>WhatsApp Support<small>Ask about your order</small></span></div>
        <div><Truck /><span>Delivery Details<small>Confirmed with you on WhatsApp</small></span></div>
        <div><ShieldCheck /><span>No Online Payment<small>Payment is confirmed directly</small></span></div>
      </section>
    </div>
  </Store>;
}
