import React, { useMemo, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { toast } from 'sonner';
import {
  CheckCircle2, Eye, ImagePlus, Layers, Package, Pencil, Plus, Search, Trash2, X,
} from 'lucide-react';
import Admin from '../../layouts/Admin.jsx';
import { Badge, ConfirmDialog, Field, Modal, PageHeader, Spinner, Toggle } from '../../components/AdminUI.jsx';
import { adminApi, uploadAdminImage } from '../../lib/api.js';
import { money, slugify } from '../../lib/format.js';

const empty = {
  name: '', slug: '', description: '', image_url: '', display_order: '0', is_active: true, product_ids: [],
};

function CollectionForm({ collection, products, onClose, onSaved }) {
  const editing = Boolean(collection?.id);
  const [form, setForm] = useState(collection ? {
    name: collection.name ?? '', slug: collection.slug ?? '', description: collection.description ?? '',
    image_url: collection.image_url ?? '', display_order: String(collection.display_order ?? 0),
    is_active: collection.is_active !== false,
    product_ids: (collection.product_ids ?? []).map(Number),
  } : empty);
  const [slugEdited, setSlugEdited] = useState(editing);
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const fileRef = useRef(null);
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter(product => !term || product.name.toLowerCase().includes(term));
  }, [products, search]);
  const selectedSet = new Set(form.product_ids);
  const toggleProduct = id => setForm(current => {
    const has = current.product_ids.includes(id);
    return { ...current, product_ids: has ? current.product_ids.filter(item => item !== id) : [...current.product_ids, id] };
  });
  const move = (id, direction) => setForm(current => {
    const next = [...current.product_ids];
    const index = next.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= next.length) return current;
    [next[index], next[target]] = [next[target], next[index]];
    return { ...current, product_ids: next };
  });

  const upload = async file => {
    if (!file) return;
    try {
      setUploading(true);
      const data = await uploadAdminImage(file);
      setForm(current => ({ ...current, image_url: data.asset.url }));
    } catch (error) { toast.error(error.message); } finally { setUploading(false); }
  };
  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrors({});
    try {
      const data = await adminApi('/admin/collections' + (editing ? '/' + collection.id : ''), {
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
  const selectedProducts = form.product_ids
    .map(id => products.find(product => Number(product.id) === id))
    .filter(Boolean);

  return <Modal open onClose={saving ? undefined : onClose} size="lg"
    title={editing ? 'Edit collection' : 'Add collection'}
    subtitle="Curate products into a themed edit customers can shop from the storefront."
    footer={<>
      <button type="button" className="adm-btn ghost" onClick={onClose} disabled={saving}>Cancel</button>
      <button type="button" className="adm-btn primary" onClick={submit} disabled={saving}>{saving ? <Spinner /> : <CheckCircle2 size={16} />} Save collection</button>
    </>}>
    <form className="adm-form-grid collection-form" onSubmit={submit}>
      <div className="adm-form-main">
        <div className="adm-form-row">
          <Field label="Collection name" required error={errors.name}>
            <input value={form.name} maxLength={120} placeholder="e.g. Festive Edit"
              onChange={event => {
                const value = event.target.value;
                setForm(current => ({ ...current, name: value, slug: slugEdited ? current.slug : slugify(value) }));
              }} />
          </Field>
          <Field label="Slug" required error={errors.slug} hint="Used at /?collection=festive-edit">
            <input value={form.slug} maxLength={120} placeholder="festive-edit"
              onChange={event => { setSlugEdited(true); set('slug', slugify(event.target.value)); }} />
          </Field>
        </div>
        <Field label="Description" error={errors.description}>
          <textarea rows={3} maxLength={1000} value={form.description} placeholder="A short story shown with this collection." onChange={event => set('description', event.target.value)} />
        </Field>
        <div className="adm-form-row">
          <Field label="Display order" error={errors.display_order}>
            <input inputMode="numeric" value={form.display_order} onChange={event => set('display_order', event.target.value)} />
          </Field>
          <div className="adm-toggle-cell">
            <Toggle label="Active on storefront" description="Hidden collections stay saved but are not linked."
              checked={form.is_active} onChange={value => set('is_active', value)} />
          </div>
        </div>

        <section className="adm-picker">
          <div className="adm-picker-head">
            <h3>Products in this collection <span>{form.product_ids.length} selected</span></h3>
            <label className="adm-search small"><Search size={15} /><input type="search" value={search} placeholder="Find a product…" onChange={event => setSearch(event.target.value)} /></label>
          </div>
          {selectedProducts.length > 0 && <div className="adm-selected-products">
            {selectedProducts.map((product, index) => <div className="adm-selected-product" key={product.id}>
              <span>{index + 1}</span>
              {product.thumbnail ? <img src={product.thumbnail} alt="" /> : <i><Package size={13} /></i>}
              <strong>{product.name}</strong>
              {product.status === 'draft' && <Badge tone="grey">Draft</Badge>}
              <div>
                <button type="button" className="adm-icon-btn" onClick={() => move(product.id, -1)} disabled={index === 0} aria-label="Move up">↑</button>
                <button type="button" className="adm-icon-btn" onClick={() => move(product.id, 1)} disabled={index === selectedProducts.length - 1} aria-label="Move down">↓</button>
                <button type="button" className="adm-icon-btn danger" onClick={() => toggleProduct(product.id)} aria-label="Remove product"><X size={13} /></button>
              </div>
            </div>)}
          </div>}
          <div className="adm-product-picker">
            {filtered.slice(0, 80).map(product => <label key={product.id} className={'adm-pick' + (selectedSet.has(Number(product.id)) ? ' selected' : '')}>
              <input type="checkbox" checked={selectedSet.has(Number(product.id))} onChange={() => toggleProduct(Number(product.id))} />
              {product.thumbnail ? <img src={product.thumbnail} alt="" /> : <i><Package size={13} /></i>}
              <span><strong>{product.name}</strong><small>{money(product.price_paise)} · {product.stock_quantity > 0 ? product.stock_quantity + ' in stock' : 'Out of stock'}</small></span>
              {product.status === 'draft' && <Badge tone="grey">Draft</Badge>}
            </label>)}
            {!filtered.length && <p className="adm-muted">No products match your search.</p>}
          </div>
        </section>
      </div>
      <aside className="adm-form-side">
        <div className="adm-side-block">
          <h3>Collection image</h3>
          {form.image_url ? <div className="adm-image-tile wide">
            <img src={form.image_url} alt="Collection" />
            <button type="button" className="remove" onClick={() => set('image_url', '')}><X size={13} /></button>
            <button type="button" className="adm-btn tiny ghost" onClick={() => fileRef.current?.click()} disabled={uploading}>Replace</button>
          </div> : <button type="button" className="adm-upload" onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? <Spinner /> : <ImagePlus size={18} />}
            <span>Upload image<small>Optional cover image</small></span>
          </button>}
          <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }} />
          {errors.image_url && <p className="adm-field-error">{errors.image_url}</p>}
        </div>
        <div className="adm-side-block">
          <h3>How it works</h3>
          <p className="adm-muted small">Active collections appear as a strip on the storefront. Clicking one opens a filtered catalogue at <code className="adm-code">/?collection=slug</code>.</p>
        </div>
      </aside>
    </form>
  </Modal>;
}

export default function Collections({ collections, products }) {
  const [editor, setEditor] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    try {
      setBusy(true);
      const data = await adminApi('/admin/collections/' + confirm.id + '/delete', { method: 'POST', body: {} });
      toast.success(data.message);
      setConfirm(null);
      router.reload({ preserveScroll: true });
    } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };
  return <Admin>
    <PageHeader title="Collections" eyebrow="Storefront"
      subtitle="Group products into curated edits that customers can browse from the storefront."
      actions={<button type="button" className="adm-btn primary" onClick={() => setEditor({})}><Plus size={16} /> Add collection</button>} />

    {collections.length ? <div className="adm-collection-grid">
      {collections.map(collection => <article className={'adm-collection-card' + (collection.is_active ? '' : ' inactive')} key={collection.id}>
        <div className="adm-collection-media">
          {collection.image_url ? <img src={collection.image_url} alt="" /> : <span><Layers size={26} /></span>}
          <Badge tone={collection.is_active ? 'green' : 'grey'} dot>{collection.is_active ? 'Active' : 'Hidden'}</Badge>
        </div>
        <div className="adm-collection-copy">
          <h2>{collection.name}</h2>
          <code className="adm-code">/?collection={collection.slug}</code>
          {collection.description && <p>{collection.description}</p>}
          <div className="adm-collection-meta">
            <span><Package size={14} /> {collection.product_ids?.length ?? 0} products</span>
            <span>Order {collection.display_order}</span>
          </div>
        </div>
        <footer>
          <a className="adm-btn tiny ghost" href={'/?collection=' + collection.slug} target="_blank" rel="noreferrer"><Eye size={14} /> View</a>
          <button type="button" className="adm-btn tiny secondary" onClick={() => setEditor(collection)}><Pencil size={14} /> Edit</button>
          <button type="button" className="adm-icon-btn danger" onClick={() => setConfirm(collection)} title="Delete collection"><Trash2 size={15} /></button>
        </footer>
      </article>)}
    </div> : <div className="adm-card"><div className="adm-empty">
      <span className="adm-empty-icon"><Layers size={26} /></span>
      <strong>No collections yet</strong>
      <p>Create your first curated collection, like a festive or gifting edit.</p>
      <button type="button" className="adm-btn primary" onClick={() => setEditor({})}><Plus size={16} /> Add collection</button>
    </div></div>}

    {editor && <CollectionForm collection={editor.id ? editor : null} products={products} onClose={() => setEditor(null)} onSaved={() => router.reload({ preserveScroll: true })} />}
    <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={remove} busy={busy}
      title="Delete collection?" confirmLabel="Delete collection"
      text={confirm ? '"' + confirm.name + '" will be removed. The products themselves are not deleted.' : ''} />
  </Admin>;
}
