import React from 'react';
import { Head, Link } from '@inertiajs/react';
import Store from '../layouts/Store.jsx';
import { StorefrontProvider } from '../components/Storefront.jsx';

export default function Error({ message, back = '/', store, categories }) {
  return <StorefrontProvider store={store}><Store store={store} categories={categories}>
    <Head title={message} />
    <div className="policy-wrap lr-error-page"><section className="policy-card">
      <h1>{message}</h1>
      <Link className="lr-btn" href={back}>Back to store</Link>
    </section></div>
  </Store></StorefrontProvider>;
}
