import React from 'react';
import { createRoot } from 'react-dom/client';
import { createInertiaApp } from '@inertiajs/react';
import './styles/main.css';
import './styles/responsive.css';
import './lib/store-cache.js';

// Every page is a separate chunk. Storefront visitors never download the admin
// bundle (or its charting/table code), and admin pages never download storefront
// page code. Inertia resolves the promise before rendering the destination.
const pages = import.meta.glob('./pages/**/*.jsx');

createInertiaApp({
  title: title => {
    const brand = 'LaxmanRekha Accessories';
    if (!title) return brand;
    return title.includes(brand) ? title : title + ' | ' + brand;
  },
  resolve: name => pages['./pages/' + name + '.jsx'](),
  setup: ({ el, App, props }) => createRoot(el).render(<App {...props} />),
  progress: { color: '#b88a47', showSpinner: false },
});
