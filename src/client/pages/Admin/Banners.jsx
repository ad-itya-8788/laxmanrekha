import React, { useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { toast } from 'sonner';
import { Eye, Image as ImageIcon, ImagePlus, Pencil, Plus, Trash2, X, CheckCircle2, Monitor, Smartphone } from 'lucide-react';
import Admin from '../../layouts/Admin.jsx';
import { Badge, ConfirmDialog, Field, Modal, PageHeader, Spinner, Toggle } from '../../components/AdminUI.jsx';
import { adminApi, uploadAdminImage } from '../../lib/api.js';

const empty = {
  eyebrow: 'New season', heading: '', description: '', image_url: '', mobile_image_url: '',
  cta_text: 'Shop the Collection', cta_link: '/#collection', display_order: '0', is_active: true,
};

function BannerForm({ banner, onClose, onSaved }) {
  const editing = Boolean(banner?.id);
  const [form, setForm] = useState(banner ? {
    eyebrow: banner.eyebrow ?? '', heading: banner.heading ?? '', description: banner.description ?? '',
    image_url: banner.image_url ?? '', mobile_image_url: banner.mobile_image_url ?? '',
    cta_text: banner.cta_text ?? '', cta_link: banner.cta_link ?? '', display_order: String(banner.display_order ?? 0),
    is_active: banner.is_active !== false,
  } : empty);
  const [uploading, setUploading] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const imageRef = useRef(null);
  const mobileRef = useRef(null);
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const upload = async (file, key) => {
    if (!file) return;
    try {
      setUploading(key);
      const data = await uploadAdminImage(file);
      setForm(current => ({ ...current, [key]: data.asset.url }));
    } catch (error) { toast.error(error.message); } finally { setUploading(''); }
  };
  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrors({});
    try {
      const data = await adminApi('/admin/banners' + (editing ? '/' + banner.id : ''), {
        method: 'POST', body: { ...form, display_order: Number(form.display_order) || 0 },
      });
      toast.success(data.message);
      onSaved?.();
      onClose();
    } catch (error) {
      setErrors(error.errors || {});
      toast.error(error.message);
    } finally { setSaving(false); }
  };

  return <Modal open onClose={saving ? undefined : onClose} size="lg"
    title={editing ? 'Edit hero banner' : 'Add hero banner'}
    subtitle="Hero slides appear at the top of the storefront. Keep the copy short and impactful."
    footer={<>
      <button type="button" className="adm-btn ghost" onClick={onClose} disabled={saving}>Cancel</button>
      <button type="button" className="adm-btn primary" onClick={submit} disabled={saving}>{saving ? <Spinner /> : <CheckCircle2 size={16} />} {editing ? 'Save banner' : 'Add banner'}</button>
    </>}>
    <form className="adm-form-grid banner-form" onSubmit={submit}>
      <div className="adm-form-main">
        <div className="adm-form-row">
          <Field label="Eyebrow" error={errors.eyebrow} hint="Small label above the heading.">
            <input value={form.eyebrow} maxLength={80} onChange={event => set('eyebrow', event.target.value)} placeholder="New season" />
          </Field>
          <Field label="Display order" error={errors.display_order}>
            <input inputMode="numeric" value={form.display_order} onChange={event => set('display_order', event.target.value)} />
          </Field>
        </div>
        <Field label="Heading" required error={errors.heading}>
          <input value={form.heading} maxLength={160} onChange={event => set('heading', event.target.value)} placeholder="Accessories for Every Occasion" />
        </Field>
        <Field label="Description" error={errors.description}>
          <textarea rows={3} maxLength={600} value={form.description} onChange={event => set('description', event.target.value)} placeholder="Elegant, timeless designs for every celebration." />
        </Field>
        <div className="adm-form-row">
          <Field label="Button text" error={errors.cta_text}>
            <input value={form.cta_text} maxLength={60} onChange={event => set('cta_text', event.target.value)} placeholder="Shop the Collection" />
          </Field>
          <Field label="Button link" error={errors.cta_link} hint="Use a store path like /#collection or a full https link.">
            <input value={form.cta_link} maxLength={500} onChange={event => set('cta_link', event.target.value)} placeholder="/#collection" />
          </Field>
        </div>
        <Toggle label="Active on storefront" description="Inactive banners stay saved but are hidden from customers."
          checked={form.is_active} onChange={value => set('is_active', value)} />
      </div>
      <aside className="adm-form-side">
        <div className="adm-side-block">
          <h3><Monitor size={15} /> Desktop image</h3>
          {form.image_url ? <div className="adm-banner-preview">
            <img src={form.image_url} alt="Banner preview" />
            <div>
              <button type="button" className="adm-btn tiny ghost" onClick={() => imageRef.current?.click()} disabled={uploading === 'image_url'}>
                {uploading === 'image_url' ? <Spinner /> : <ImagePlus size={14} />} Replace
              </button>
              <button type="button" className="adm-btn tiny danger" onClick={() => set('image_url', '')}><X size={13} /> Remove</button>
            </div>
          </div> : <button type="button" className="adm-upload" onClick={() => imageRef.current?.click()} disabled={uploading === 'image_url'}>
            {uploading === 'image_url' ? <Spinner /> : <ImagePlus size={18} />}
            <span>Upload desktop image<small>Wide image, 1600px or larger · max 5 MB</small></span>
          </button>}
          <input ref={imageRef} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event => { upload(event.target.files?.[0], 'image_url'); event.target.value = ''; }} />
          {errors.image_url && <p className="adm-field-error">{errors.image_url}</p>}
        </div>
        <div className="adm-side-block">
          <h3><Smartphone size={15} /> Mobile image <em>optional</em></h3>
          {form.mobile_image_url ? <div className="adm-banner-preview">
            <img src={form.mobile_image_url} alt="Mobile banner preview" />
            <div>
              <button type="button" className="adm-btn tiny ghost" onClick={() => mobileRef.current?.click()} disabled={uploading === 'mobile_image_url'}>
                {uploading === 'mobile_image_url' ? <Spinner /> : <ImagePlus size={14} />} Replace
              </button>
              <button type="button" className="adm-btn tiny danger" onClick={() => set('mobile_image_url', '')}><X size={13} /> Remove</button>
            </div>
          </div> : <button type="button" className="adm-upload small" onClick={() => mobileRef.current?.click()} disabled={uploading === 'mobile_image_url'}>
            {uploading === 'mobile_image_url' ? <Spinner /> : <ImagePlus size={18} />}
            <span>Upload mobile image<small>Square or portrait crop</small></span>
          </button>}
          <input ref={mobileRef} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event => { upload(event.target.files?.[0], 'mobile_image_url'); event.target.value = ''; }} />
          {errors.mobile_image_url && <p className="adm-field-error">{errors.mobile_image_url}</p>}
        </div>
      </aside>
    </form>
  </Modal>;
}

export default function Banners({ banners }) {
  const [editor, setEditor] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    try {
      setBusy(true);
      const data = await adminApi('/admin/banners/' + confirm.id + '/delete', { method: 'POST', body: {} });
      toast.success(data.message);
      setConfirm(null);
      router.reload({ preserveScroll: true });
    } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };
  return <Admin>
    <PageHeader title="Hero banners" eyebrow="Storefront"
      subtitle="Manage the first thing customers see. Slides rotate automatically on the storefront."
      actions={<button type="button" className="adm-btn primary" onClick={() => setEditor({})}><Plus size={16} /> Add banner</button>} />

    {banners.length ? <div className="adm-banner-grid">
      {banners.map(banner => <article className={'adm-banner-card' + (banner.is_active ? '' : ' inactive')} key={banner.id}>
        <div className="adm-banner-media">
          {banner.image_url ? <img src={banner.image_url} alt="" /> : <span><ImageIcon size={28} /></span>}
          <Badge tone={banner.is_active ? 'green' : 'grey'} dot>{banner.is_active ? 'Active' : 'Hidden'}</Badge>
          <span className="adm-banner-order">#{banner.display_order}</span>
        </div>
        <div className="adm-banner-copy">
          {banner.eyebrow && <small>{banner.eyebrow}</small>}
          <h2>{banner.heading}</h2>
          {banner.description && <p>{banner.description}</p>}
          <div className="adm-banner-cta"><span>{banner.cta_text}</span><code>{banner.cta_link}</code></div>
        </div>
        <footer>
          <a className="adm-btn tiny ghost" href="/" target="_blank" rel="noreferrer"><Eye size={14} /> Preview store</a>
          <button type="button" className="adm-btn tiny secondary" onClick={() => setEditor(banner)}><Pencil size={14} /> Edit</button>
          <button type="button" className="adm-icon-btn danger" onClick={() => setConfirm(banner)} title="Delete banner"><Trash2 size={15} /></button>
        </footer>
      </article>)}
    </div> : <div className="adm-card"><div className="adm-empty">
      <span className="adm-empty-icon"><ImageIcon size={26} /></span>
      <strong>No hero banners yet</strong>
      <p>Add a banner to replace the default storefront hero with your own campaign imagery.</p>
      <button type="button" className="adm-btn primary" onClick={() => setEditor({})}><Plus size={16} /> Add banner</button>
    </div></div>}

    {editor && <BannerForm banner={editor.id ? editor : null} onClose={() => setEditor(null)} onSaved={() => router.reload({ preserveScroll: true })} />}
    <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={remove} busy={busy}
      title="Delete banner?" confirmLabel="Delete banner"
      text={confirm ? '"' + confirm.heading + '" will be removed from the storefront immediately.' : ''} />
  </Admin>;
}
