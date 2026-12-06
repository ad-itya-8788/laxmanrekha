import React, { useEffect, useState } from 'react';
import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Menu, MessageCircle } from 'lucide-react';
import MenuDrawer from '../components/MenuDrawer.jsx';
import { useStorefront } from '../components/Storefront.jsx';
import { money } from '../lib/format.js';

export { money };

const defaultBrand = 'LaxmanRekha Accessories';

function BrandText({ name }) {
  const [first, ...rest] = name.split(' ');
  return <>{first}{rest.length > 0 && <span> {rest.join(' ')}</span>}</>;
}

const categoryHref = item => item.slug ? '/?category=' + encodeURIComponent(item.slug) : '/';

export function StoreHeader({ store, categories, currentCategory, onMenu, onCategory, children }) {
  const { openEnquiry } = useStorefront();
  const [announcementIndex, setAnnouncementIndex] = useState(0);
  const announcements = store?.announcements?.length ? store.announcements
    : store?.freeDeliveryThresholdPaise ? ['Free delivery on orders above ' + money(store.freeDeliveryThresholdPaise)] : [];
  const announcement = announcements.length ? announcements[announcementIndex % announcements.length] : null;
  useEffect(() => {
    if (announcements.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setAnnouncementIndex(index => (index + 1) % announcements.length), 4500);
    return () => clearInterval(timer);
  }, [announcements.length]);

  const links = [{ id: 0, slug: '', name: 'Home' }, ...categories];
  return <header className="lr-header">
    {announcement && <div className="lr-announcement">
      {announcements.length > 1 && <button type="button" className="lr-announcement-nav"
        aria-label="Previous announcement"
        onClick={() => setAnnouncementIndex(index => (index - 1 + announcements.length) % announcements.length)}>
        <ChevronLeft size={18} aria-hidden="true" />
      </button>}
      <span key={announcement} aria-live="polite">{announcement}</span>
      {announcements.length > 1 && <button type="button" className="lr-announcement-nav next"
        aria-label="Next announcement"
        onClick={() => setAnnouncementIndex(index => (index + 1) % announcements.length)}>
        <ChevronRight size={18} aria-hidden="true" />
      </button>}
    </div>}
    <div className="lr-bar">
      {onMenu
        ? <button className="lr-icon lr-menu" type="button" onClick={onMenu} aria-label="Open menu"><Menu /></button>
        : <MenuDrawer label="Store menu" triggerClass="lr-icon lr-menu" trigger={<Menu />}>{close => <>
          {links.map(item => <Link key={item.id} href={categoryHref(item)} onClick={close}>{item.name}</Link>)}
          <Link href="/privacy" onClick={close}>Privacy policy</Link>
          <Link href="/returns" onClick={close}>Delivery &amp; returns</Link>
          <button className="lr-btn" type="button" disabled={store?.storeAvailable === false}
            onClick={() => { close(); openEnquiry({ source: 'header', general: true }); }}>Enquire on WhatsApp</button>
        </>}</MenuDrawer>}
      <div className="lr-brand-lockup">
        <Link href="/" className="lr-logo-mark" prefetch="hover" cacheFor="30s"
          aria-label={(store?.storeName || defaultBrand) + ' home'}>
          <img className="lr-logo-img" src={store?.logoUrl || '/images/logo.png'} alt="" width="48" height="48" />
        </Link>
        <Link href="/" className="lr-logo lr-brand-name-link" prefetch="hover" cacheFor="30s">
          <span className="lr-brand-name"><BrandText name={store?.storeName || defaultBrand} /></span>
        </Link>
      </div>
      <nav aria-label="Main">{links.slice(0, 5).map(item => <Link key={item.id} href={categoryHref(item)}
        prefetch="hover" cacheFor="30s" preserveState={Boolean(onMenu)} preserveScroll={Boolean(onMenu)}
        onClick={() => item.slug && onCategory?.(item.slug)}
        aria-current={currentCategory === item.slug ? 'page' : undefined}>{item.name}</Link>)}</nav>
      {children || <button type="button" className="lr-icon" aria-label="Enquire on WhatsApp"
        disabled={store?.storeAvailable === false} onClick={() => openEnquiry({ source: 'header', general: true })}><MessageCircle /></button>}
    </div>
  </header>;
}

export function StoreFooter({ store, categories }) {
  const { openEnquiry } = useStorefront();
  const brandName = store?.storeName || defaultBrand;
  return <footer className="lr-footer" id="contact">
    <div>
      <p className="lr-logo"><BrandText name={brandName} /></p>
      <p>Women's accessories for every occasion.</p>
      {store?.storeAddress && <p className="lr-footer-address">{store.storeAddress}</p>}
    </div>
    <div><h4>Shop</h4>
      <Link href="/" prefetch="hover" cacheFor="30s">All products</Link>
      {categories.map(item => <Link key={item.id} href={categoryHref(item)} prefetch="hover" cacheFor="30s">{item.name}</Link>)}
    </div>
    <div><h4>Contact</h4>
      <button type="button" className="lr-footer-wa" disabled={store?.storeAvailable === false}
        onClick={() => openEnquiry({ source: 'footer', general: true })}>
        <MessageCircle size={17} /> {store?.whatsappDisplay || '+91 7666061472'}
      </button>
      {store?.contactEmail && <a href={'mailto:' + store.contactEmail}>{store.contactEmail}</a>}
      <Link href="/privacy">Privacy policy</Link>
      <Link href="/returns">Delivery &amp; returns</Link>
    </div>
    <p className="lr-copy">© {new Date().getFullYear()} {brandName}</p>
  </footer>;
}

export default function Store({ store, categories = [], children, orderBar }) {
  return <div className={'store lr-app lr-inner-page' + (orderBar ? ' has-order-bar' : '')}>
    <StoreHeader store={store} categories={categories} />
    {store?.storeAvailable === false && <div className="lr-unavailable" role="status">
      The store is temporarily unavailable. You can browse, but new enquiries are paused.
    </div>}
    <main>{children}</main>
    <StoreFooter store={store} categories={categories} />
    {orderBar}
  </div>;
}
