import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import useEmblaCarousel from 'embla-carousel-react';
import { Toaster, toast } from 'sonner';
import {
  ArrowDownUp, ArrowRight, ChevronLeft, ChevronRight, Eye, Gift, Heart, Home as HomeIcon,
  LayoutGrid, MessageCircle, Search, ShieldCheck, ShoppingBag, SlidersHorizontal, X,
} from 'lucide-react';
import { StorefrontProvider, useStorefront } from '../../components/Storefront.jsx';
import { StoreHeader, StoreFooter } from '../../layouts/Store.jsx';
import { scrollToId, useRouteLoading } from '../../lib/navigation.js';
import { money } from '../../lib/format.js';
import { imageSet, imageUrl } from '../../lib/images.js';
import { track, trackBatch } from '../../lib/tracking.js';

function useStored(key) {
  const [value, setValue] = useState([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved)) setValue(saved);
    } catch {}
    setReady(true);
  }, [key]);
  useEffect(() => {
    if (ready) try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }, [key, value, ready]);
  return [value, setValue];
}

function Thumb({ slug, src, name }) {
  const [failed, setFailed] = useState(false);
  const url = src || '/images/' + slug + '-thumb.webp';
  return failed ? <span>{name.charAt(0)}</span> : <img src={url} alt="" width="70" height="70" loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}

function Hero({ slides }) {
  const [ref, api] = useEmblaCarousel({ loop: true });
  const [active, setActive] = useState(0);
  const paused = useRef(false);
  useEffect(() => {
    if (!api) return;
    const select = () => setActive(api.selectedScrollSnap());
    api.on('select', select).on('reInit', select);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setInterval(() => !paused.current && !still && api.scrollNext(), 5500);
    return () => { clearInterval(timer); api.off('select', select).off('reInit', select); };
  }, [api]);
  const hold = value => () => { paused.current = value; };
  return <section className="lr-hero" onPointerEnter={hold(true)} onPointerLeave={hold(false)} onFocus={hold(true)} onBlur={hold(false)}>
    <div className="lr-viewport" ref={ref}><div className="lr-track">
      {slides.map((slide, index) => <div className="lr-slide" key={slide.key || slide.href + index} aria-hidden={index !== active}>
        <picture className="lr-slide-media">
          {slide.mobileImage && <source media="(max-width: 767px)" srcSet={imageSet(slide.mobileImage, [480, 640, 800])} sizes="100vw" />}
          <img
            src={imageUrl(slide.image || '/images/hero.webp', 1200)}
            srcSet={imageSet(slide.image || '/images/hero.webp', [640, 1024, 1200, 1600])}
            sizes="100vw"
            alt=""
            width="1600"
            height="900"
            fetchPriority={index === 0 ? 'high' : 'auto'}
            loading={index === 0 ? 'eager' : 'lazy'}
            decoding="async"
          />
        </picture>
        <div className={'lr-slide-copy' + (index === active ? ' is-active' : '')}>
          <small>{slide.eyebrow || 'Premium Accessories'}</small>
          <h2>{slide.title}{slide.accent && <em>{slide.accent}</em>}</h2>
          {slide.description && <p className="lr-slide-description">{slide.description}</p>}
          {slide.price && <strong className="lr-slide-price">{slide.price}</strong>}
          {slide.external
            ? <a className="lr-btn" href={slide.href} target="_blank" rel="noreferrer" tabIndex={index === active ? 0 : -1}>{slide.cta || 'Shop now'} <ArrowRight size={17} /></a>
            : <Link className="lr-btn" href={slide.href || '/#collection'} prefetch="hover" cacheFor="30s" tabIndex={index === active ? 0 : -1}>{slide.cta || 'Shop now'} <ArrowRight size={17} /></Link>}
        </div>
      </div>)}
    </div></div>
    {slides.length > 1 && <>
      <button className="lr-arrow prev" onClick={() => api?.scrollPrev()} aria-label="Previous slide"><ChevronLeft /></button>
      <button className="lr-arrow next" onClick={() => api?.scrollNext()} aria-label="Next slide"><ChevronRight /></button>
      <div className="lr-dots">{slides.map((slide, index) => <button key={slide.key || slide.href + index} aria-current={index === active} aria-label={'Slide ' + (index + 1)} onClick={() => api?.scrollTo(index)} />)}</div>
    </>}
  </section>;
}

function Dialog({ label, className, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { if (!ref.current.open) ref.current.showModal(); }, []);
  return <dialog ref={ref} className={'lr-dialog ' + className} aria-label={label} onClose={onClose}
    onClick={event => event.target === ref.current && ref.current.close()}>
    <div className="lr-dialog-body">
      <button className="lr-close" onClick={() => ref.current.close()} aria-label="Close">×</button>
      {children}
    </div>
  </dialog>;
}

function QuickView({ product, onClose, onAdd, onOrder, liked, onLike, storeAvailable }) {
  const [qty, setQty] = useState(1);
  const max = Math.min(99, product.stock_quantity);
  return <Dialog label={product.name} className="lr-quick" onClose={onClose}>
    {product.thumbnail && <img src={product.thumbnail} alt={product.name} />}
    <div className="lr-quick-info">
      <h3>{product.name}</h3>
      <p className="price">{money(product.price_paise)}</p>
      {product.original_price_paise > product.price_paise && <p className="lr-price-old">MRP {money(product.original_price_paise)}</p>}
      {product.is_demo && <p className="demo-label">Demo item · sample photo and price</p>}
      {product.in_stock && <p className="availability">In stock</p>}
      <div className="lr-qty">
        <button onClick={() => setQty(qty - 1)} disabled={qty <= 1} aria-label="Decrease quantity">−</button>
        <span>{qty}</span>
        <button onClick={() => setQty(qty + 1)} disabled={qty >= max} aria-label="Increase quantity">+</button>
      </div>
      <button className="lr-btn" disabled={!product.in_stock} onClick={() => onAdd(product, qty)}>Add to Bag</button>
      <button className="lr-btn ghost" onClick={onLike}>{liked ? '♥ Wishlisted' : '♡ Add to Wishlist'}</button>
      <button className="lr-btn lr-wa" disabled={!product.in_stock || !storeAvailable} onClick={() => onOrder(product, qty)}>Enquire &amp; Order</button>
      <Link href={'/products/' + product.slug}>View full details →</Link>
    </div>
  </Dialog>;
}

export default function Home(props) {
  return <StorefrontProvider store={props.store}><HomeView {...props} /></StorefrontProvider>;
}

function HomeView({
  categories = [], category = '', collection = '', products = [], store, banners = [], collections = [],
}) {
  const { openEnquiry, consent } = useStorefront();
  const routeLoading = useRouteLoading(180);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('default');
  const [onlyLiked, setOnlyLiked] = useState(false);
  const [likes, setLikes] = useStored('lr-wishlist');
  const [bag, setBag] = useStored('lr-bag');
  const [quick, setQuick] = useState(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [maxPrice, setMaxPrice] = useState(0);
  const [limit, setLimit] = useState(12);

  const storeAvailable = store?.storeAvailable !== false;
  const top = Math.max(0, ...products.map(product => product.price_paise));


  useEffect(() => {
    if (consent !== 'granted' || !products.length) return;
    const key = 'lr.impressions:' + window.location.pathname + window.location.search;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {}
    trackBatch(products.slice(0, 24).map((product, index) => ({
      type: 'product_impression',
      productId: product.id,
      metadata: { position: index + 1, category: product.category_slug || null },
    })));
  }, [consent, products]);

  useEffect(() => {
    const term = search.trim();
    if (consent !== 'granted' || term.length < 2) return;
    const timer = setTimeout(() => track('search', { metadata: { query: term } }), 900);
    return () => clearTimeout(timer);
  }, [search, consent]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = products.filter(product => product.name.toLowerCase().includes(term)
      && (!onlyLiked || likes.includes(product.slug))
      && (!maxPrice || product.price_paise <= maxPrice));
    if (sort === 'low') list.sort((a, b) => a.price_paise - b.price_paise);
    if (sort === 'high') list.sort((a, b) => b.price_paise - a.price_paise);
    return list;
  }, [products, search, sort, onlyLiked, likes, maxPrice]);

  const toggleLike = slug => {
    const has = likes.includes(slug);
    setLikes(has ? likes.filter(item => item !== slug) : [...likes, slug]);
    if (!has) {
      const product = products.find(item => item.slug === slug);
      track('wishlist_add', { productId: product?.id, metadata: { slug } });
    }
    toast.success(has ? 'Removed from wishlist' : 'Added to wishlist');
  };
  const addToBag = (product, qty = 1) => {
    const max = Math.min(99, product.stock_quantity);
    if (max < 1 || (bag.find(item => item.slug === product.slug)?.qty || 0) >= max) {
      toast.info('You already have the available quantity in your bag.');
      return;
    }
    setBag(items => {
      const old = items.find(item => item.slug === product.slug);
      const { slug, name, price_paise, thumbnail, is_demo } = product;
      return old
        ? items.map(item => item.slug === slug ? { ...item, price_paise, stock_quantity: max, qty: Math.min(max, item.qty + qty) } : item)
        : [...items, { slug, name, price_paise, thumbnail, is_demo, stock_quantity: max, qty: Math.min(max, qty) }];
    });
    track('add_to_bag', { productId: product.id, metadata: { slug: product.slug, quantity: qty } });
    toast.success('Added to bag');
  };
  const changeQty = (slug, step) => setBag(items => items
    .map(item => {
      if (item.slug !== slug) return item;
      const max = Math.min(99, products.find(product => product.slug === slug)?.stock_quantity ?? item.stock_quantity ?? 99);
      return { ...item, qty: step > 0 ? Math.min(Math.max(1, max), item.qty + step) : item.qty + step };
    })
    .filter(item => item.qty > 0));

  const items = bag.map(item => ({ ...item, ...products.find(product => product.slug === item.slug), qty: item.qty }));
  const total = items.reduce((sum, item) => sum + item.price_paise * item.qty, 0);
  const count = items.reduce((sum, item) => sum + item.qty, 0);
  const go = scrollToId;

  const filtered = search || onlyLiked || sort !== 'default' || maxPrice;
  const reset = () => { setSearch(''); setOnlyLiked(false); setSort('default'); setMaxPrice(0); };

  const bannerSlides = banners
    .filter(banner => banner.heading || banner.image_url)
    .map(banner => ({
      key: 'banner-' + banner.id,
      image: banner.image_url || '/images/hero.webp',
      mobileImage: banner.mobile_image_url || '',
      eyebrow: banner.eyebrow || 'Premium Accessories',
      title: banner.heading || 'Accessories for Every Occasion',
      description: banner.description || '',
      cta: banner.cta_text || 'Shop the Collection',
      href: banner.cta_link || '/#collection',
      external: /^https?:\/\//i.test(banner.cta_link || ''),
    }));
  const fallbackSlides = [
    {
      key: 'fallback-hero', image: '/images/hero.webp', mobileImage: '/images/hero-mobile.webp', eyebrow: 'Premium Accessories',
      title: 'Accessories for', accent: 'Every Occasion',
      description: 'Elegant & timeless designs for every occasion', href: '/#collection', cta: 'Shop the Collection',
    },
    ...products.filter(product => product.thumbnail && !product.is_demo).slice(0, 3).map(product => ({
      key: 'product-' + product.slug, image: product.thumbnail, eyebrow: 'Featured piece',
      title: product.name, price: money(product.price_paise),
      description: 'Elegant & timeless designs for every occasion',
      href: '/products/' + product.slug, cta: 'View Product',
    })),
  ];
  const slides = bannerSlides.length ? bannerSlides : fallbackSlides;
  const cats = [{ id: 0, name: 'All', slug: '' }, ...categories];
  const catHref = item => item.slug ? '/?category=' + item.slug : '/';
  const activeCollection = collections.find(item => item.slug === collection);
  const addBagToEnquiry = () => { setBagOpen(false); openEnquiry({ items, source: 'bag' }); };

  return <div className="lr-app">
    <Head title={store?.metaTitle || 'Shop accessories'} />
    <Toaster position="top-center" richColors />
    <StoreHeader store={store} categories={categories} currentCategory={category} onMenu={() => setMenu(true)}
      onCategory={slug => track('category_click', { metadata: { category: slug } })}>
        <button className="lr-icon lr-search-toggle" onClick={() => setSearchOpen(open => !open)} aria-label="Search" aria-expanded={searchOpen}><Search /></button>
        <label className={'lr-search' + (searchOpen ? ' is-open' : '')}><Search size={18} />
          <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search accessories..." aria-label="Search accessories" />
        </label>
        <button className="lr-icon lr-wishlist-toggle" onClick={() => { setOnlyLiked(!onlyLiked); go('collection'); }} aria-label={'Wishlist, ' + likes.length + ' saved'}><Heart /><b>{likes.length}</b></button>
        <button className="lr-icon lr-bag-toggle" onClick={() => setBagOpen(true)} aria-label={'Shopping bag, ' + count + ' items'}><ShoppingBag /><b key={count}>{count}</b></button>
    </StoreHeader>

    {!storeAvailable && <div className="lr-unavailable" role="status">
      <ShieldCheck size={17} /> The store is temporarily unavailable. You can browse, but new enquiries are paused.
    </div>}

    <main>
      <Hero slides={slides} />
      <section className="lr-benefits" aria-label="Store highlights">
        <div><Gift /><span>Accessories for<br />Every Occasion</span></div>
        <div><LayoutGrid /><span>Explore by<br />Category</span></div>
        <div><MessageCircle /><span>Order directly<br />on WhatsApp</span></div>
      </section>

      {collections.length > 0 && <section className="lr-collections" aria-label="Curated collections">
        <div className="lr-collections-head">
          <h2>Curated for you</h2>
          <p>Little edits for gifting, festive days and everyday sparkle.</p>
        </div>
        <div className="lr-collection-strip">
          {collections.map(item => <Link key={item.id} href={'/?collection=' + item.slug} prefetch="hover" cacheFor="30s" preserveScroll preserveState
            className={'lr-collection-tile' + (collection === item.slug ? ' active' : '')}
            onClick={() => track('category_click', { metadata: { collection: item.slug } })}>
            <span className="lr-collection-image">{item.image_url ? <img src={imageUrl(item.image_url, 400)} srcSet={imageSet(item.image_url, [240, 400, 640])} sizes="(max-width: 767px) 60vw, 220px" alt="" width="400" height="400" loading="lazy" decoding="async" /> : <LayoutGrid />}</span>
            <span className="lr-collection-copy"><strong>{item.name}</strong><small>{item.product_count} {item.product_count === 1 ? 'product' : 'products'}</small></span>
            <ArrowRight size={16} />
          </Link>)}
        </div>
      </section>}

      <section className="lr-category-section">
        <h2 className="lr-section-title">Shop by Category</h2>
        <nav className="lr-categories" id="categories" aria-label="Filter products">
          {cats.map(item => <Link key={item.id} href={catHref(item)} prefetch="hover" cacheFor="30s" preserveScroll preserveState
            aria-current={(category || '') === item.slug ? 'page' : undefined}
            onClick={() => item.slug && track('category_click', { metadata: { category: item.slug } })}>
            <i>{item.slug ? <Thumb slug={item.slug} src={item.thumbnail_url} name={item.name} /> : <LayoutGrid />}</i>
            {item.name}
          </Link>)}
        </nav>
      </section>

      <section className="lr-collection" id="collection">
        <div className="lr-collection-heading">
          <div>
            <h2>{activeCollection ? activeCollection.name : 'Shop the Collection'}</h2>
            {activeCollection && <div className="lr-active-collection">
              <span>{activeCollection.description || activeCollection.product_count + ' curated products'}</span>
              <Link href="/">Clear collection</Link>
            </div>}
          </div>
          <div className="lr-controls">
            <button className={'lr-control' + (filterOpen ? ' is-active' : '')} onClick={() => setFilterOpen(open => !open)} aria-expanded={filterOpen}>
              <SlidersHorizontal size={18} /> Filter
            </button>
            <label className="lr-control lr-sort-control"><ArrowDownUp size={18} /><select value={sort} onChange={event => setSort(event.target.value)} aria-label="Sort products">
              <option value="default">Sort</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
            </select></label>
          </div>
        </div>
        {filterOpen && <div className="lr-filter-panel">
          {top > 0 && <label>Maximum price <strong>{money(maxPrice || top)}</strong><input type="range" min="0" max={top} step="100" value={maxPrice || top} onChange={event => setMaxPrice(Number(event.target.value) >= top ? 0 : Math.max(1, Number(event.target.value)))} /></label>}
          <button className={onlyLiked ? 'is-active' : ''} onClick={() => setOnlyLiked(value => !value)}><Heart size={16} /> Wishlist only</button>
          {filtered && <button onClick={reset}>Clear filters</button>}
        </div>}
        <div className="lr-grid" aria-busy={routeLoading}>
          {visible.slice(0, limit).map((product, index) => <article key={product.slug} className="lr-card"
            style={{ animationDelay: (index % 4) * 70 + 'ms' }}>
              <div className="lr-photo">
                <Link href={'/products/' + product.slug} prefetch="hover" cacheFor="30s" aria-label={product.name}>{product.thumbnail && <img src={imageUrl(product.thumbnail, 400)} srcSet={imageSet(product.thumbnail, [240, 400, 640])} sizes="(max-width: 640px) 45vw, (max-width: 1100px) 30vw, 300px" alt={product.name} width="400" height="400" loading={index > 3 ? 'lazy' : 'eager'} decoding="async" />}</Link>
                <button className="lr-float like" onClick={() => toggleLike(product.slug)} aria-pressed={likes.includes(product.slug)} aria-label={'Wishlist ' + product.name}><Heart size={18} fill={likes.includes(product.slug) ? 'currentColor' : 'none'} /></button>
                <button className="lr-float eye" onClick={() => setQuick(product)} aria-label={'Quick view ' + product.name}><Eye size={18} /></button>
              </div>
              <Link href={'/products/' + product.slug} prefetch="hover" cacheFor="30s"><h3>{product.name}</h3></Link>
              <div className="lr-facts">
                <p className="price">{money(product.price_paise)}{product.original_price_paise > product.price_paise && <s>{money(product.original_price_paise)}</s>}</p>
                {product.in_stock && <span>In stock</span>}
              </div>
              {product.is_demo && <p className="demo-label">Demo item · sample photo and price</p>}
              <div className="lr-actions">
                <button className="lr-btn ghost" disabled={!product.in_stock} onClick={() => addToBag(product)} aria-label={'Add ' + product.name + ' to bag'}><ShoppingBag size={17} /></button>
                <button className="lr-btn lr-wa" disabled={!product.in_stock || !storeAvailable}
                  onClick={() => openEnquiry({ items: [{ ...product, quantity: 1 }], source: 'product_card' })}>
                  {product.in_stock ? 'Enquire & Order' : 'Unavailable'}
                </button>
              </div>
            </article>)}
        </div>
        {!visible.length && <p className="empty">No products found.</p>}
        {visible.length > limit && <button className="lr-btn lr-more" onClick={() => setLimit(limit + 12)}>Load More</button>}
      </section>
    </main>

    <StoreFooter store={store} categories={categories} />

    <nav className="lr-tabbar" aria-label="App navigation">
      <button onClick={() => { setOnlyLiked(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><HomeIcon />Home</button>
      <button onClick={() => { setOnlyLiked(false); go('categories'); }}><LayoutGrid />Shop</button>
      <button onClick={() => { setOnlyLiked(true); go('collection'); }}><Heart />Wishlist{likes.length > 0 && <b>{likes.length}</b>}</button>
      <button onClick={() => setBagOpen(true)}><ShoppingBag />Bag{count > 0 && <b>{count}</b>}</button>
      <button disabled={!storeAvailable} onClick={() => openEnquiry({ source: 'sticky_bar', general: true })}><MessageCircle />WhatsApp</button>
    </nav>

    {menu && <>
      <div className="lr-shade" onClick={() => setMenu(false)} />
      <aside className="lr-side">
        <button className="lr-icon" onClick={() => setMenu(false)} aria-label="Close menu"><X /></button>
        {cats.map(item => <Link key={item.id} href={catHref(item)} prefetch="hover" cacheFor="30s" preserveState onClick={() => setMenu(false)}>{item.slug ? item.name : 'All products'}<ChevronRight size={18} /></Link>)}
        <button type="button" className="lr-side-wa" disabled={!storeAvailable} onClick={() => { setMenu(false); openEnquiry({ source: 'header', general: true }); }}>
          <MessageCircle size={18} /> Enquire on WhatsApp
        </button>
      </aside>
    </>}

    {quick && <QuickView product={quick} storeAvailable={storeAvailable} onClose={() => setQuick(null)} liked={likes.includes(quick.slug)}
      onLike={() => toggleLike(quick.slug)}
      onOrder={(product, qty) => { setQuick(null); openEnquiry({ items: [{ ...product, quantity: qty }], source: 'quick_view' }); }}
      onAdd={(product, qty) => { addToBag(product, qty); setQuick(null); }} />}

    {bagOpen && <Dialog label="Shopping bag" className="lr-drawer" onClose={() => setBagOpen(false)}>
      <h3>Your Bag ({count})</h3>
      {items.length === 0 && <p className="empty">Your bag is empty.</p>}
      {items.map(item => <div className="lr-item" key={item.slug}>
        {item.thumbnail && <img src={item.thumbnail} alt="" />}
        <div><strong>{item.name}</strong><p>{money(item.price_paise)}</p>
          <div className="lr-qty">
            <button onClick={() => changeQty(item.slug, -1)} aria-label="Decrease quantity">−</button><span>{item.qty}</span>
            <button onClick={() => changeQty(item.slug, 1)} aria-label="Increase quantity">+</button>
            <button onClick={() => changeQty(item.slug, -item.qty)}>Remove</button>
          </div>
        </div>
      </div>)}
      {items.length > 0 && <>
        <p className="lr-total">Subtotal: <b>{money(total)}</b></p>
        <button className="lr-btn lr-wa" onClick={addBagToEnquiry} disabled={!storeAvailable}>Enquire about these items</button>
      </>}
    </Dialog>}
  </div>;
}
