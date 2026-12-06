const VISITOR_KEY = 'lr.visitor';
const SESSION_KEY = 'lr.session';
const CONSENT_KEY = 'lr.consent';

function randomId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function getVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!/^[a-f0-9]{32}$/.test(id || '')) {
      id = randomId();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

export function getSessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!/^[a-f0-9]{32}$/.test(id || '')) {
      id = randomId();
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

export function consentState() {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value === 'granted' || value === 'denied' ? value : 'pending';
  } catch {
    return 'pending';
  }
}

export function setConsent(value) {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {}
}

export function track(type, data = {}) {
  if (consentState() !== 'granted') return;
  const visitorId = getVisitorId();
  const sessionId = getSessionId();
  if (!visitorId || !sessionId) return;
  const url = new URL(window.location.href);
  const payload = {
    events: [{
      type,
      productId: data.productId || null,
      path: data.path || window.location.pathname,
      referrer: data.referrer ?? document.referrer,
      utmSource: url.searchParams.get('utm_source') || '',
      utmMedium: url.searchParams.get('utm_medium') || '',
      utmCampaign: url.searchParams.get('utm_campaign') || '',
      metadata: data.metadata || null,
    }],
    visitorId,
    sessionId,
  };
  fetch('/api/analytics/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {});
}

export function trackBatch(events) {
  if (consentState() !== 'granted' || !events.length) return;
  const visitorId = getVisitorId();
  const sessionId = getSessionId();
  if (!visitorId || !sessionId) return;
  const url = new URL(window.location.href);
  fetch('/api/analytics/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      events: events.map(event => ({
        type: event.type,
        productId: event.productId || null,
        path: event.path || window.location.pathname,
        referrer: document.referrer,
        utmSource: url.searchParams.get('utm_source') || '',
        utmMedium: url.searchParams.get('utm_medium') || '',
        utmCampaign: url.searchParams.get('utm_campaign') || '',
        metadata: event.metadata || null,
      })),
      visitorId,
      sessionId,
    }),
    keepalive: true,
  }).catch(() => {});
}

export function markPageView(page = window.location.pathname) {
  if (consentState() !== 'granted') return;
  const key = 'lr.viewed:' + page;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {}
  track('page_view', { path: page });
}

export function rememberCustomer(customer) {
  try {
    localStorage.setItem('lr.customer', JSON.stringify(customer));
  } catch {}
}

export function savedCustomer() {
  try {
    const value = JSON.parse(localStorage.getItem('lr.customer') || 'null');
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

export function forgetCustomer() {
  try {
    localStorage.removeItem('lr.customer');
  } catch {}
}

export function idempotencyKey() {
  if (crypto.randomUUID) return crypto.randomUUID().replaceAll('-', '');
  return randomId() + randomId();
}
