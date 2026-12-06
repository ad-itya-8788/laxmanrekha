import React, { useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { toast } from 'sonner';
import {
  CheckCircle2, Clock3, ImagePlus, Info, Mail, MapPin, MessageCircle, PackageCheck,
  Phone, Save, ShieldCheck, Sparkles, Truck, X,
} from 'lucide-react';
import Admin from '../../layouts/Admin.jsx';
import { Field, PageHeader, Spinner, Toggle } from '../../components/AdminUI.jsx';
import { adminApi, uploadAdminImage } from '../../lib/api.js';
import { rupees } from '../../lib/format.js';

export default function Settings({ settings }) {
  const [form, setForm] = useState(() => ({
    store_name: settings.store_name ?? '',
    logo_url: settings.logo_url ?? '',
    whatsapp_number: settings.whatsapp_number ?? '',
    contact_email: settings.contact_email ?? '',
    store_address: settings.store_address ?? '',
    meta_title: settings.meta_title ?? '',
    instagram_url: settings.instagram_url ?? '',
    facebook_url: settings.facebook_url ?? '',
    youtube_url: settings.youtube_url ?? '',
    delivery_charge: rupees(settings.delivery_charge_paise ?? 0),
    free_delivery_threshold: rupees(settings.free_delivery_threshold_paise ?? 0),
    stock_deduction_stage: settings.stock_deduction_stage ?? 'confirmed',
    return_policy: settings.return_policy ?? '',
    privacy_policy: settings.privacy_policy ?? '',
    announcement_bar: (settings.announcements ?? []).join('\n'),
    store_available: Boolean(settings.store_available),
  }));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState({});
  const [tab, setTab] = useState('store');
  const fileRef = useRef(null);
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const upload = async file => {
    if (!file) return;
    try {
      setUploading(true);
      const data = await uploadAdminImage(file);
      setForm(current => ({ ...current, logo_url: data.asset.url }));
    } catch (error) { toast.error(error.message); } finally { setUploading(false); }
  };
  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrors({});
    try {
      const body = {
        ...form,
        delivery_charge_paise: Math.round((Number(form.delivery_charge) || 0) * 100),
        free_delivery_threshold_paise: Math.round((Number(form.free_delivery_threshold) || 0) * 100),
      };
      const data = await adminApi('/admin/settings', { method: 'POST', body });
      toast.success(data.message);
      router.reload({ preserveScroll: true });
    } catch (error) {
      setErrors(error.errors || {});
      toast.error(error.message);
      if (Object.keys(error.errors || {}).length) {
        const keys = Object.keys(error.errors);
        if (keys.some(key => ['return_policy', 'privacy_policy', 'announcement_bar'].includes(key))) setTab('content');
        else if (keys.some(key => ['delivery_charge_paise', 'free_delivery_threshold_paise', 'stock_deduction_stage'].includes(key))) setTab('delivery');
        else setTab('store');
      }
    } finally { setSaving(false); }
  };

  const tabs = [
    { id: 'store', label: 'Store identity', icon: Sparkles },
    { id: 'delivery', label: 'Delivery & stock', icon: Truck },
    { id: 'content', label: 'Policies & announcements', icon: ShieldCheck },
  ];

  return <Admin>
    <PageHeader title="Store settings" eyebrow="Configuration"
      subtitle="One source of truth for storefront identity, WhatsApp contact, delivery rules and policies."
      actions={<button type="button" className="adm-btn primary" onClick={submit} disabled={saving}>{saving ? <Spinner /> : <Save size={16} />} Save changes</button>} />

    <form className="adm-settings" onSubmit={submit}>
      <nav className="adm-settings-tabs" aria-label="Settings sections">
        {tabs.map(item => {
          const Icon = item.icon;
          return <button type="button" key={item.id} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}><Icon size={16} /> {item.label}</button>;
        })}
      </nav>

      {tab === 'store' && <div className="adm-settings-panels">
        <section className="adm-card">
          <header className="adm-card-head"><div><h2>Store identity</h2><p>Shown across the storefront, metadata and WhatsApp messages.</p></div></header>
          <div className="adm-form-grid single">
            <div className="adm-form-row">
              <Field label="Store name" required error={errors.store_name}>
                <input value={form.store_name} maxLength={120} onChange={event => set('store_name', event.target.value)} />
              </Field>
              <Field label="Browser title" error={errors.meta_title} hint="Used as the storefront page title.">
                <input value={form.meta_title} maxLength={120} onChange={event => set('meta_title', event.target.value)} />
              </Field>
            </div>
            <div className="adm-form-row">
              <Field label="WhatsApp number" required error={errors.whatsapp_number} hint="Country code, digits only. Example: 917666061472">
                <input value={form.whatsapp_number} inputMode="numeric" maxLength={15} onChange={event => set('whatsapp_number', event.target.value.replace(/\D/g, ''))} />
              </Field>
              <Field label="Contact email" error={errors.contact_email}>
                <input type="email" value={form.contact_email} maxLength={254} onChange={event => set('contact_email', event.target.value)} />
              </Field>
            </div>
            <Field label="Store address" error={errors.store_address}>
              <textarea rows={3} maxLength={8000} value={form.store_address} onChange={event => set('store_address', event.target.value)} placeholder="Shop name, street, city, state, PIN" />
            </Field>
          </div>
        </section>

        <section className="adm-card">
          <header className="adm-card-head"><div><h2>Logo</h2><p>Square image works best. Shown in the storefront header and admin sidebar.</p></div></header>
          <div className="adm-logo-editor">
            {form.logo_url ? <div className="adm-logo-preview"><img src={form.logo_url} alt="Store logo" />
              <div>
                <button type="button" className="adm-btn tiny ghost" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? <Spinner /> : <ImagePlus size={14} />} Replace</button>
                <button type="button" className="adm-btn tiny danger" onClick={() => set('logo_url', '')}><X size={13} /> Remove</button>
              </div>
            </div> : <button type="button" className="adm-upload" onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? <Spinner /> : <ImagePlus size={18} />}<span>Upload logo<small>PNG, JPEG or WebP · max 5 MB</small></span>
            </button>}
            <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }} />
            {errors.logo_url && <p className="adm-field-error">{errors.logo_url}</p>}
          </div>
        </section>

        <section className="adm-card">
          <header className="adm-card-head"><div><h2>Social profiles</h2><p>Full links only. Hidden when left blank.</p></div></header>
          <div className="adm-form-grid single">
            <Field label="Instagram" error={errors.instagram_url}><input value={form.instagram_url} onChange={event => set('instagram_url', event.target.value)} placeholder="https://instagram.com/yourstore" /></Field>
            <Field label="Facebook" error={errors.facebook_url}><input value={form.facebook_url} onChange={event => set('facebook_url', event.target.value)} placeholder="https://facebook.com/yourstore" /></Field>
            <Field label="YouTube" error={errors.youtube_url}><input value={form.youtube_url} onChange={event => set('youtube_url', event.target.value)} placeholder="https://youtube.com/@yourstore" /></Field>
          </div>
        </section>
      </div>}

      {tab === 'delivery' && <div className="adm-settings-panels">
        <section className="adm-card">
          <header className="adm-card-head"><div><h2>Delivery charges</h2><p>Shown on product pages and applied when enquiries are converted into orders.</p></div><Truck size={17} className="adm-gold" /></header>
          <div className="adm-form-row">
            <Field label="Delivery charge (₹)" error={errors.delivery_charge_paise}>
              <input inputMode="decimal" value={form.delivery_charge} onChange={event => set('delivery_charge', event.target.value)} />
            </Field>
            <Field label="Free delivery above (₹)" error={errors.free_delivery_threshold_paise} hint="Set 0 to always charge delivery.">
              <input inputMode="decimal" value={form.free_delivery_threshold} onChange={event => set('free_delivery_threshold', event.target.value)} />
            </Field>
          </div>
          <div className="adm-info-strip"><Info size={16} /><span>Product pages show the configured charge or free delivery above the threshold. The final amount is confirmed on WhatsApp; no online payment is collected.</span></div>
        </section>
        <section className="adm-card">
          <header className="adm-card-head"><div><h2>Stock deduction</h2><p>Choose when order quantities reduce product stock.</p></div><PackageCheck size={17} className="adm-gold" /></header>
          <div className="adm-choice-grid">
            <button type="button" className={'adm-choice' + (form.stock_deduction_stage === 'pending' ? ' active' : '')} onClick={() => set('stock_deduction_stage', 'pending')}>
              <Clock3 size={18} /><strong>Deduct when order is created</strong><small>Reserve stock as soon as an enquiry is converted into an order.</small>
            </button>
            <button type="button" className={'adm-choice' + (form.stock_deduction_stage === 'confirmed' ? ' active' : '')} onClick={() => set('stock_deduction_stage', 'confirmed')}>
              <CheckCircle2 size={18} /><strong>Deduct when order is confirmed</strong><small>Safer default. Stock is reduced only after you confirm the order.</small>
            </button>
          </div>
          {errors.stock_deduction_stage && <p className="adm-field-error">{errors.stock_deduction_stage}</p>}
        </section>
        <section className="adm-card">
          <header className="adm-card-head"><div><h2>Store availability</h2><p>Turn off new enquiries during holidays or stocktaking.</p></div></header>
          <Toggle label="Store is accepting enquiries" description="When off, the storefront shows a temporary unavailable notice and new enquiries are blocked."
            checked={form.store_available} onChange={value => set('store_available', value)} />
        </section>
      </div>}

      {tab === 'content' && <div className="adm-settings-panels">
        <section className="adm-card">
          <header className="adm-card-head"><div><h2>Announcement bar</h2><p>One message per line. The storefront rotates through them.</p></div><MessageCircle size={17} className="adm-gold" /></header>
          <Field label="Announcements" error={errors.announcement_bar} hint="Example: Free delivery above ₹499">
            <textarea rows={4} maxLength={8000} value={form.announcement_bar} onChange={event => set('announcement_bar', event.target.value)} placeholder={'Free delivery above ₹499\\nHandcrafted with care'} />
          </Field>
        </section>
        <section className="adm-card">
          <header className="adm-card-head"><div><h2>Policies</h2><p>Shown on /privacy and /returns and linked from the enquiry form.</p></div><ShieldCheck size={17} className="adm-gold" /></header>
          <Field label="Privacy policy" error={errors.privacy_policy}>
            <textarea rows={8} maxLength={8000} value={form.privacy_policy} onChange={event => set('privacy_policy', event.target.value)} placeholder="How customer details are collected, used and retained." />
          </Field>
          <Field label="Returns & delivery policy" error={errors.return_policy}>
            <textarea rows={8} maxLength={8000} value={form.return_policy} onChange={event => set('return_policy', event.target.value)} placeholder="Delivery timelines, exchange and return conditions." />
          </Field>
        </section>
      </div>}

      <div className="adm-settings-save">
        <div><strong>Save store settings</strong><small>Changes go live on the storefront immediately.</small></div>
        <button type="submit" className="adm-btn primary" disabled={saving}>{saving ? <Spinner /> : <Save size={16} />} Save changes</button>
      </div>
    </form>
  </Admin>;
}
