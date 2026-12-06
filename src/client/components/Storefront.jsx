import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { Link } from '@inertiajs/react';
import { toast } from 'sonner';
import {
  ArrowRight, CheckCircle2, Loader2, Mail, MessageCircle, Package,
  ShieldCheck, Sparkles, Truck, UserRound, X,
} from 'lucide-react';
import { money } from '../lib/format.js';
import { productDelivery } from '../lib/delivery.js';
import {
  consentState, getSessionId, getVisitorId, idempotencyKey, markPageView,
  rememberCustomer, savedCustomer, setConsent, track,
} from '../lib/tracking.js';

const StorefrontContext = createContext({ store: null, consent: 'pending', openEnquiry: () => {} });
export const useStorefront = () => useContext(StorefrontContext);

function phoneDigits(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

const validPhone = value => /^[6-9]\d{9}$/.test(phoneDigits(value));
const validEmail = value => value.length <= 254
  && /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(value)
  && value.split('@')[0].length <= 64;

function cleanItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter(item => item && item.slug)
    .map(item => ({
      id: item.id ?? null,
      slug: String(item.slug),
      name: String(item.name || 'Product'),
      category: item.category || item.category_name || 'Accessories',
      price_paise: Number(item.price_paise) || 0,
      thumbnail: item.thumbnail || item.photos?.[0] || item.image_url || '',
      quantity: Math.max(1, Math.min(99, Number(item.quantity ?? item.qty) || 1)),
    }));
}

function openWhatsApp(url) {
  try {
    const popup = window.open(url, '_blank', 'noopener,noreferrer');
    if (popup) return true;
  } catch {}
  if (window.matchMedia('(pointer: coarse)').matches) {
    window.location.href = url;
    return true;
  }
  return false;
}

function EnquiryModal({ request, store, onClose }) {
  const remembered = useMemo(() => savedCustomer(), []);
  const [form, setForm] = useState(() => ({
    name: remembered?.name || '',
    phone: phoneDigits(remembered?.phone || ''),
    email: remembered?.email || '',
    address: remembered?.address || '',
  }));
  const [items, setItems] = useState(() => cleanItems(request.items));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);
  const keyRef = useRef(request.key || idempotencyKey());
  const nameRef = useRef(null);
  const phoneRef = useRef(null);
  const emailRef = useRef(null);
  const addressRef = useRef(null);
  const cardRef = useRef(null);
  const total = items.reduce((sum, item) => sum + item.price_paise * item.quantity, 0);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const general = request.general || items.length === 0;
  const delivery = productDelivery(store, { price_paise: total });

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focus = window.setTimeout(() => nameRef.current?.focus(), 120);
    const key = event => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', key);
    return () => {
      window.clearTimeout(focus);
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', key);
    };
  }, [busy, onClose]);

  useEffect(() => {
    if (!sent) return undefined;
    const timer = window.setTimeout(onClose, 6000);
    return () => window.clearTimeout(timer);
  }, [sent, onClose]);

  const changeQty = (slug, amount) => setItems(current => current.map(item => (
    item.slug === slug
      ? { ...item, quantity: Math.max(1, Math.min(99, item.quantity + amount)) }
      : item
  )));

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2 || form.name.trim().length > 120) next.name = 'Enter your full name (2–120 characters).';
    if (!validPhone(form.phone)) next.phone = 'Enter a valid 10-digit WhatsApp mobile number.';
    if (!validEmail(form.email.trim())) next.email = 'Enter a valid email address.';
    if (form.address.trim().length < 8 || form.address.trim().length > 500) {
      next.address = 'Enter your complete address (8–500 characters).';
    }
    setErrors(next);
    const firstInvalid = next.name ? nameRef : next.phone ? phoneRef : next.email ? emailRef : next.address ? addressRef : null;
    firstInvalid?.current?.focus();
    return Object.keys(next).length === 0;
  };

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    if (!validate()) return;
    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: phoneDigits(form.phone),
        email: form.email.trim().toLowerCase(),
        address: form.address.trim(),
        source: request.source || 'general',
        idempotencyKey: keyRef.current,
        visitorId: getVisitorId(),
        sessionId: getSessionId(),
        items: items.map(item => ({ slug: item.slug, quantity: item.quantity })),
      };
      const response = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 422 && data.errors) setErrors(data.errors);
        throw new Error(data.message || 'We could not save your enquiry. Please try again.');
      }
      rememberCustomer({
        name: form.name.trim(), phone: '91' + phoneDigits(form.phone),
        email: form.email.trim().toLowerCase(), address: form.address.trim(),
      });
      setSent({
        reference: data.reference,
        whatsappUrl: data.whatsappUrl,
        totalPaise: data.totalPaise,
        duplicate: Boolean(data.duplicate),
      });
      track('whatsapp_click', {
        productId: items[0]?.id,
        metadata: { reference: data.reference, source: request.source || 'general' },
      });
      track('whatsapp_redirect', {
        productId: items[0]?.id,
        metadata: { reference: data.reference, source: request.source || 'general' },
      });
      fetch('/api/enquiries/' + encodeURIComponent(data.reference) + '/redirected', {
        method: 'POST', keepalive: true, headers: { Accept: 'application/json' },
      }).catch(() => {});
      const opened = openWhatsApp(data.whatsappUrl);
      if (!opened) toast.success('Enquiry saved. Tap Continue on WhatsApp to send it.');
      else toast.success('Enquiry saved. Continue in WhatsApp.');
    } catch (error) {
      toast.error(error.message || 'We could not save your enquiry. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const editAgain = () => {
    keyRef.current = idempotencyKey();
    setSent(null);
    setErrors({});
    window.setTimeout(() => nameRef.current?.focus(), 80);
  };

  return <div className="lr-enq">
    <button type="button" className="lr-enq-shade" aria-label="Close enquiry" onClick={busy ? undefined : onClose} />
    <div ref={cardRef} className="lr-enq-card" role="dialog" aria-modal="true" aria-labelledby="lr-enq-title">
      <button type="button" className="lr-enq-close" onClick={busy ? undefined : onClose} aria-label="Close enquiry"><X /></button>

      {sent ? <div className="lr-enq-success">
        <span className="lr-enq-check"><CheckCircle2 /></span>
        <span className="lr-enq-eyebrow"><Sparkles size={14} /> Enquiry saved</span>
        <h2 id="lr-enq-title">{sent.duplicate ? 'Your enquiry is already saved' : 'Almost done — continue on WhatsApp'}</h2>
        <p>Your reference is <strong>{sent.reference}</strong>. We’ve saved your enquiry and sent it to our team. This window will close shortly.</p>
        {items.length > 0 && <div className="lr-enq-success-summary">
          {items.map(item => <span key={item.slug}>{item.quantity} × {item.name}</span>)}
          <b>Total {money(sent.totalPaise ?? total)}</b>
        </div>}
        <a className="lr-enq-wa" href={sent.whatsappUrl} target="_blank" rel="noreferrer">
          <MessageCircle /> Continue on WhatsApp <ArrowRight />
        </a>
        <p className="lr-enq-success-note">WhatsApp opens with your enquiry details already written. Just tap send there.</p>
        <button type="button" className="lr-enq-edit" onClick={editAgain}>Edit details and submit again</button>
      </div> : <>
        <header className="lr-enq-head">
          <span className="lr-enq-eyebrow"><ShieldCheck size={14} /> Secure enquiry · {store?.storeName || 'LaxmanRekha Accessories'}</span>
          <h2 id="lr-enq-title">{general ? 'How can we help you?' : 'Complete your enquiry'}</h2>
          <p>Share your details once. We save your enquiry safely and open WhatsApp with everything filled in.</p>
        </header>

        <div className="lr-enq-body">
          <section className="lr-enq-summary" aria-label="Enquiry summary">
            <div className="lr-enq-summary-head">
              <span><Package size={16} /> {general ? 'General enquiry' : count + (count === 1 ? ' item' : ' items')}</span>
              {!general && <b>{money(total)}</b>}
            </div>
            {general ? <div className="lr-enq-general">
              <MessageCircle />
              <p>Ask about availability, delivery, styling or anything else. We usually reply on WhatsApp within store hours.</p>
            </div> : <div className="lr-enq-items">
              {items.map(item => <div className="lr-enq-item" key={item.slug}>
                <span className="lr-enq-thumb">{item.thumbnail ? <img src={item.thumbnail} alt="" /> : <Package size={18} />}</span>
                <div className="lr-enq-item-copy">
                  <strong>{item.name}</strong>
                  <small>{item.category} · {money(item.price_paise)}</small>
                  <div className="lr-enq-qty">
                    <button type="button" onClick={() => changeQty(item.slug, -1)} aria-label={'Decrease ' + item.name + ' quantity'}>−</button>
                    <b>{item.quantity}</b>
                    <button type="button" onClick={() => changeQty(item.slug, 1)} aria-label={'Increase ' + item.name + ' quantity'}>+</button>
                  </div>
                </div>
                <b className="lr-enq-line">{money(item.price_paise * item.quantity)}</b>
              </div>)}
            </div>}
            {!general && <p className="lr-enq-delivery-charge" role="status"><Truck size={15} aria-hidden="true" /><span>{delivery.label}</span></p>}
            <p className="lr-enq-delivery"><ShieldCheck size={15} /> No payment is collected online. Delivery and payment are confirmed with you on WhatsApp.</p>
          </section>

          <form className="lr-enq-form" onSubmit={submit} noValidate>
            {remembered?.name && <p className="lr-enq-remembered"><Sparkles size={14} /> We remembered your details from last time. You can edit them below.</p>}

            <label className={'lr-enq-field' + (errors.name ? ' invalid' : '')}>
              <span>Full name <em aria-hidden="true">*</em></span>
              <div><UserRound /><input ref={nameRef} value={form.name} maxLength={120} autoComplete="name" required
                aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'lr-enq-name-error' : undefined}
                placeholder="Enter your full name" onChange={event => set('name', event.target.value)} /></div>
              {errors.name && <small id="lr-enq-name-error" className="lr-enq-error">{errors.name}</small>}
            </label>

            <label className={'lr-enq-field' + (errors.phone ? ' invalid' : '')}>
              <span>Mobile number <em aria-hidden="true">*</em></span>
              <div className="lr-enq-phone"><i>+91</i><input ref={phoneRef} value={form.phone} type="tel" inputMode="numeric" required
                aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'lr-enq-phone-error' : undefined}
                autoComplete="tel-national" maxLength={10} placeholder="10-digit WhatsApp number"
                onChange={event => set('phone', event.target.value.replace(/\D/g, '').slice(0, 10))} /></div>
              {errors.phone && <small id="lr-enq-phone-error" className="lr-enq-error">{errors.phone}</small>}
            </label>

            <label className={'lr-enq-field' + (errors.email ? ' invalid' : '')}>
              <span>Email address <em aria-hidden="true">*</em></span>
              <div><Mail /><input ref={emailRef} value={form.email} type="email" maxLength={254} autoComplete="email" required
                aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'lr-enq-email-error' : 'lr-enq-email-help'}
                placeholder="you@example.com" onChange={event => set('email', event.target.value)} /></div>
              <small id="lr-enq-email-help">We’ll send your enquiry confirmation to this email address.</small>
              {errors.email && <small id="lr-enq-email-error" className="lr-enq-error">{errors.email}</small>}
            </label>

            <label className={'lr-enq-field' + (errors.address ? ' invalid' : '')}>
              <span>Complete address <em aria-hidden="true">*</em></span>
              <textarea ref={addressRef} value={form.address} maxLength={500} autoComplete="street-address" rows={3} required
                aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? 'lr-enq-address-error' : 'lr-enq-address-help'}
                placeholder="House/flat, street, locality, landmark and PIN code"
                onChange={event => set('address', event.target.value)} />
              <small id="lr-enq-address-help">Include your street, area and PIN code for delivery.</small>
              {errors.address && <small id="lr-enq-address-error" className="lr-enq-error">{errors.address}</small>}
            </label>

            <p className="lr-enq-privacy">
              By continuing you agree that we may contact you about this enquiry by email or WhatsApp. Your details are used only to
              answer your enquiry, are never sold, and can be deleted on request. Read our <Link href="/privacy" prefetch="hover" cacheFor="1m">privacy policy</Link> and <Link href="/returns" prefetch="hover" cacheFor="1m">delivery &amp; returns policy</Link>.
            </p>

            <button type="submit" className="lr-enq-submit" disabled={busy}>
              {busy ? <Loader2 className="lr-spin" /> : <MessageCircle />}
              {busy ? 'Saving your enquiry…' : 'Save & continue on WhatsApp'}
              {!busy && <ArrowRight />}
            </button>
            <p className="lr-enq-safe">Safe to retry. Your enquiry is saved once, even if the connection drops.</p>
          </form>
        </div>
      </>}
    </div>
  </div>;
}

function ConsentBanner({ state, onChoose }) {
  if (state !== 'pending') return null;
  return <aside className="lr-consent" role="region" aria-label="Privacy choices">
    <p>Privacy-first analytics only. No ad tracking. <Link href="/privacy" prefetch="hover" cacheFor="1m">Details</Link></p>
    <div className="lr-consent-actions">
      <button type="button" onClick={() => onChoose('denied')}>Decline</button>
      <button type="button" className="accept" onClick={() => onChoose('granted')}>Accept</button>
    </div>
  </aside>;
}

export function StorefrontProvider({ store, children }) {
  const [request, setRequest] = useState(null);
  const [consent, setConsentValue] = useState(() => consentState());

  const openEnquiry = useCallback(options => {
    if (store && store.storeAvailable === false) {
      toast.error('The store is temporarily unavailable. Please try again later.');
      return;
    }
    const items = cleanItems(options?.items);
    const source = options?.source || (items.length ? 'product_card' : 'general');
    track('enquiry_open', {
      productId: items[0]?.id,
      metadata: { source, items: items.length, general: options?.general === true || !items.length },
    });
    setRequest({ items, source, general: options?.general === true || items.length === 0, key: idempotencyKey() });
  }, [store]);

  useEffect(() => {
    if (consent === 'granted') markPageView();
  }, [consent]);

  const chooseConsent = value => {
    setConsent(value);
    setConsentValue(value);
    if (value === 'granted') markPageView();
  };

  const value = useMemo(() => ({ store: store || null, consent, openEnquiry }), [store, consent, openEnquiry]);

  return <StorefrontContext.Provider value={value}>
    {children}
    {request && <EnquiryModal key={request.key} request={request} store={store} onClose={() => setRequest(null)} />}
    <ConsentBanner state={consent} onChoose={chooseConsent} />
  </StorefrontContext.Provider>;
}
