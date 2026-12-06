import React from 'react';
import { Head, Link } from '@inertiajs/react';
import Store from '../../layouts/Store.jsx';
import { StorefrontProvider, useStorefront } from '../../components/Storefront.jsx';

const fallback = {
  privacy: `We collect only the information you share with us — your name, WhatsApp number and, when you choose, your city and email — so we can answer your enquiry and arrange delivery.

We never sell your details. Your information is used only to respond to you, prepare your order and improve our store. You can ask us to correct or delete your details at any time by contacting us on WhatsApp.

We use simple first-party analytics to understand which products and pages are useful. You can decline analytics and still use the store normally.`,

  returns: `Every enquiry is confirmed personally on WhatsApp before dispatch. Delivery timelines and charges are shared with you before your order is confirmed.

If an item arrives damaged or is not as described, contact us on WhatsApp within 7 days of delivery with a photo of the item and packaging. We will arrange a replacement or the best possible resolution.

Sale items, customised pieces and earrings may not be eligible for return for hygiene reasons. Final eligibility is confirmed with you on WhatsApp before purchase.`,
};

export default function Policy(props) {
  return <StorefrontProvider store={props.store}><PolicyView {...props} /></StorefrontProvider>;
}

function PolicyView({ store, categories, title, body, kind }) {
  const { openEnquiry } = useStorefront();
  const content = String(body || '').trim() || fallback[kind] || fallback.privacy;
  const other = kind === 'privacy'
    ? { href: '/returns', label: 'Delivery & returns policy' }
    : { href: '/privacy', label: 'Privacy policy' };

  return <Store categories={categories} store={store}>
    <Head title={title + ' | ' + (store?.storeName || 'LaxmanRekha Accessories')} />
    <div className="policy-wrap">
      <Link className="back-link" href="/">← Back to store</Link>
      <article className="policy-card">
        <p className="eyebrow">{store?.storeName || 'LaxmanRekha Accessories'}</p>
        <h1>{title}</h1>
        <div className="policy-body">
          {content.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
        </div>
        <div className="policy-actions">
          <Link className="button secondary" href={other.href}>{other.label}</Link>
          <button className="button" type="button" disabled={store?.storeAvailable === false}
            onClick={() => openEnquiry({ source: 'footer', general: true })}>Ask us on WhatsApp</button>
        </div>
      </article>
    </div>
  </Store>;
}
