import { router } from '@inertiajs/react';

const VERSION_KEY = 'lr.store.version';

// Inertia already deduplicates prefetched visits. Flush those entries after a
// store mutation, including when the storefront is open in another tab.
export function bumpStoreVersion() {
  router.flushAll();
  try { localStorage.setItem(VERSION_KEY, String(Date.now())); } catch {}
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === VERSION_KEY) router.flushAll();
  });
}
