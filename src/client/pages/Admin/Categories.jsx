import React, { useRef, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { toast } from 'sonner';
import { ImagePlus, Layers, Package, Pencil, Plus, Tags, Trash2, X, CheckCircle2 } from 'lucide-react';
import Admin from '../../layouts/Admin.jsx';
import { Badge, ConfirmDialog, Field, Modal, PageHeader, Skeleton, Spinner, StatCard } from '../../components/AdminUI.jsx';
import { adminApi, uploadAdminImage } from '../../lib/api.js';
import { slugify } from '../../lib/format.js';

const empty = { name: '', slug: '', description: '', thumbnail_url: '', display_order: '0', is_active: true };

function CategoryForm({ category, onClose, onSaved }) {
  const editing = Boolean(category?.id);
  const [form, setForm] = useState(category ? {
    name: category.name ?? '', slug: category.slug ?? '', description: category.description ?? '',
    thumbnail_url: category.thumbnail_url ?? '', display_order: String(category.display_order ?? 0), is_active: category.is_active !== false,
  } : empty);
  const [slugEdited, setSlugEdited] = useState(editing);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const fileRef = useRef(null);

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const upload = async file => {
    if (!file) return;
    try {
      setUploading(true);
      const data = await uploadAdminImage(file);
      setForm(current => ({ ...current, thumbnail_url: data.asset.url }));
    } catch (error) {
      toast.error(error.message);
    } finally { setUploading(false); }
  };
  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrors({});
    try {
      const data = await adminApi('/admin/categories' + (editing ? '/' + category.id : ''), {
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

  return <Modal open onClose={saving ? undefined : onClose} title={editing ? 'Edit category' : 'Add category'}
    subtitle="Categories organise the storefront and appear in navigation."
    footer={<><button type="button" className="adm-btn ghost" onClick={onClose} disabled={saving}>Cancel</button>
      <button type="button" className="adm-btn primary" onClick={submit} disabled={saving}>{saving ? <Spinner /> : <CheckCircle2 size={16} />} Save category</button></>}>
    <form className="adm-form-grid single" onSubmit={submit}>
      <Field label="Category name" required error={errors.name}>
        <input value={form.name} maxLength={70} onChange={event => {
          const value = event.target.value;
          setForm(current => ({ ...current, name: value, slug: slugEdited ? current.slug : slugify(value) }));
        }} placeholder="e.g. Earrings" />
      </Field>
      <Field label="Slug" required error={errors.slug} hint="Used in the storefront URL: /?category=earrings">
        <input value={form.slug} maxLength={70} onChange={event => { setSlugEdited(true); set('slug', slugify(event.target.value)); }} placeholder="earrings" />
      </Field>
      <Field label="Description" error={errors.description}>
        <textarea rows={3} maxLength={600} value={form.description} onChange={event => set('description', event.target.value)} placeholder="A short line shown with this category." />
      </Field>
      <Field label="Category thumbnail" error={errors.thumbnail_url}>
        <div className="adm-single-image">
          {form.thumbnail_url ? <div className="adm-image-tile"><img src={form.thumbnail_url} alt="Category thumbnail" /><button type="button" className="remove" onClick={() => set('thumbnail_url', '')}><X size={13} /></button></div>
            : <button type="button" className="adm-upload small" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? <Spinner /> : <ImagePlus size={18} />}<span>Upload thumbnail</span></button>}
          {form.thumbnail_url && <button type="button" className="adm-btn tiny ghost" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? <Spinner /> : <ImagePlus size={14} />} Replace</button>}
        </div>
        <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }} />
      </Field>
      <div className="adm-form-row">
        <Field label="Display order" error={errors.display_order}>
          <input inputMode="numeric" value={form.display_order} onChange={event => set('display_order', event.target.value)} />
        </Field>
        <label className="adm-checkbox-row">
          <input type="checkbox" checked={form.is_active} onChange={event => set('is_active', event.target.checked)} />
          <span><strong>Active</strong><small>Show this category on the storefront.</small></span>
        </label>
      </div>
    </form>
  </Modal>;
}

export default function Categories({ categories }) {
  const [editor, setEditor] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const stats = {
    total: categories.length,
    active: categories.filter(item => item.is_active).length,
    products: categories.reduce((sum, item) => sum + item.product_count, 0),
  };
  const remove = async () => {
    try {
      setBusy(true);
      const data = await adminApi('/admin/categories/' + confirm.id + '/delete', { method: 'POST', body: {} });
      toast.success(data.message);
      setConfirm(null);
      router.reload({ preserveScroll: true });
    } catch (error) {
      toast.error(error.message);
    } finally { setBusy(false); }
  };
  return <Admin>
    <PageHeader title="Categories" eyebrow="Catalogue" subtitle="Organise products into the collections customers browse."
      actions={<button type="button" className="adm-btn primary" onClick={() => setEditor({})}><Plus size={16} /> Add category</button>} />
    <section className="adm-stat-grid compact">
      <StatCard small label="Total categories" value={stats.total} icon={Tags} tone="burgundy" />
      <StatCard small label="Active" value={stats.active} icon={CheckCircle2} tone="green" />
      <StatCard small label="Categorised products" value={stats.products} icon={Package} tone="gold" />
    </section>

    <section className="adm-card">
      <div className="adm-card-head"><div><h2>Store categories</h2><p>Products per category and storefront visibility</p></div></div>
      {categories.length ? <div className="adm-table-wrap"><table className="adm-table">
        <thead><tr><th>Category</th><th>Slug</th><th>Products</th><th>Order</th><th>Status</th><th className="align-right">Actions</th></tr></thead>
        <tbody>{categories.map((category, index) => <tr key={category.id} style={{ animationDelay: index * 20 + 'ms' }}>
          <td><div className="adm-product-cell">
            {category.thumbnail_url ? <img src={category.thumbnail_url} alt="" loading="lazy" /> : <span className="adm-thumb-fallback"><Layers size={15} /></span>}
            <div><strong>{category.name}</strong>{category.description && <small>{category.description}</small>}</div>
          </div></td>
          <td><code className="adm-code">{category.slug}</code></td>
          <td><Link className="adm-link" href={'/admin/products?category=' + category.slug}><Package size={14} /> {category.product_count}</Link></td>
          <td>{category.display_order}</td>
          <td><Badge tone={category.is_active ? 'green' : 'grey'} dot>{category.is_active ? 'Active' : 'Inactive'}</Badge></td>
          <td className="align-right"><div className="adm-row-actions">
            <Link className="adm-icon-btn" href={'/?category=' + category.slug} target="_blank" title="View on storefront"><EyeIcon /></Link>
            <button type="button" className="adm-icon-btn" title="Edit category" onClick={() => setEditor(category)}><Pencil size={15} /></button>
            <button type="button" className="adm-icon-btn danger" title="Delete category" onClick={() => setConfirm(category)}><Trash2 size={15} /></button>
          </div></td>
        </tr>)}</tbody>
      </table></div> : <p className="adm-muted">No categories yet. Add your first category to start organising products.</p>}
    </section>
    {editor && <CategoryForm category={editor.id ? editor : null} onClose={() => setEditor(null)} onSaved={() => router.reload({ preserveScroll: true })} />}
    <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={remove} busy={busy}
      title="Delete category?" confirmLabel="Delete category"
      text={confirm ? (confirm.product_count ? '"' + confirm.name + '" contains ' + confirm.product_count + ' product(s). Move those products to another category first.' : '"' + confirm.name + '" will be removed from the storefront.') : ''} />
  </Admin>;
}

function EyeIcon() {
  return <ExternalLinkIcon />;
}

function ExternalLinkIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><path d="M15 3h6v6" /><path d="M10 14 21 3" /></svg>;
}
