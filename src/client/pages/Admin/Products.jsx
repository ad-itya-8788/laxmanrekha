import React, { useMemo, useRef, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { toast } from 'sonner';
import {
  Archive, CheckCircle2, Copy, Eye, ExternalLink, ImagePlus, Pencil, Plus, Search,
  Star, Trash2, Upload, X, ChevronLeft, ChevronRight, Package, AlertTriangle, Layers3,
} from 'lucide-react';
import Admin from '../../layouts/Admin.jsx';
import {
  Badge, ConfirmDialog, Field, Modal, PageHeader, Pagination, Skeleton, Spinner,
  StatCard, Toggle,
} from '../../components/AdminUI.jsx';
import { adminApi, uploadAdminImage } from '../../lib/api.js';
import { dateShort, money, rupees, titleCase } from '../../lib/format.js';

const blank = {
  name: '', category_id: '', price: '', original_price: '', description: '', stock_quantity: '0',
  low_stock_threshold: '5', sku: '', status: 'draft', is_featured: false, is_trending: false,
  is_new_arrival: false, is_visible: true,
};

function ProductForm({ product, categories, onClose, onSaved }) {
  const editing = Boolean(product?.id);
  const [form, setForm] = useState(() => product ? {
    name: product.name ?? '',
    category_id: String(product.category_id ?? ''),
    price: product.price_paise ? rupees(product.price_paise) : '',
    original_price: product.original_price_paise ? rupees(product.original_price_paise) : '',
    description: product.description ?? '',
    stock_quantity: String(product.stock_quantity ?? 0),
    low_stock_threshold: String(product.low_stock_threshold ?? 5),
    sku: product.sku ?? '',
    status: product.status ?? 'draft',
    is_featured: Boolean(product.is_featured),
    is_trending: Boolean(product.is_trending),
    is_new_arrival: Boolean(product.is_new_arrival),
    is_visible: product.is_visible !== false,
  } : blank);
  const [images, setImages] = useState(() => (product?.images ?? []).map(image => ({ id: image.id, url: image.url })));
  const [primary, setPrimary] = useState(0);
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState('');
  const [errors, setErrors] = useState({});
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef(null);

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const addFiles = async files => {
    const list = [...files];
    if (!list.length) return;
    if (images.length + list.length > 8) { setUploadError('A product can have up to 8 images.'); return; }
    setUploadError('');
    setUploading(list.length);
    for (const file of list) {
      try {
        const data = await uploadAdminImage(file);
        setImages(current => [...current, { isNew: true, url: data.asset.url, thumbUrl: data.asset.thumbUrl, asset: data.asset }]);
      } catch (error) {
        setUploadError(error.message);
      } finally {
        setUploading(value => Math.max(0, value - 1));
      }
    }
  };
  const move = (index, direction) => {
    const next = [...images];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    if (primary === index) setPrimary(target);
    else if (primary === target) setPrimary(index);
    setImages(next);
  };
  const remove = index => {
    setImages(current => current.filter((_, item) => item !== index));
    if (primary === index) setPrimary(0);
    else if (primary > index) setPrimary(primary - 1);
  };
  const submit = async status => {
    if (saving) return;
    const nextErrors = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Enter a product name.';
    if (!form.category_id) nextErrors.category_id = 'Choose a category.';
    if (!rupeesToNumber(form.price)) nextErrors.price = 'Enter a selling price.';
    if (!images.length && status === 'published') nextErrors.images = 'Published products need at least one image.';
    if (Object.keys(nextErrors).length) { setErrors(nextErrors); return; }
    setSaving(status);
    setErrors({});
    try {
      const payload = {
        ...form,
        status,
        price: form.price,
        original_price: form.original_price,
        images: images.map(image => image.isNew ? image.asset : { id: image.id }),
        primary,
      };
      const data = await adminApi('/admin/products' + (editing ? '/' + product.id : ''), { method: 'POST', body: payload });
      toast.success(data.message || 'Product saved.');
      onSaved?.();
      onClose();
    } catch (error) {
      setErrors(error.errors || {});
      toast.error(error.message);
    } finally {
      setSaving('');
    }
  };

  return <Modal open onClose={saving ? undefined : onClose} size="lg"
    title={editing ? 'Edit product' : 'Add product'}
    subtitle={editing ? product.name : 'Create a new catalogue item and upload photos.'}
    footer={<>
      <button type="button" className="adm-btn ghost" onClick={onClose} disabled={Boolean(saving)}>Cancel</button>
      <button type="button" className="adm-btn secondary" onClick={() => submit('draft')} disabled={Boolean(saving)}>
        {saving === 'draft' ? <Spinner /> : <Archive size={16} />} {form.status === 'published' ? 'Unpublish & save draft' : 'Save as draft'}
      </button>
      <button type="button" className="adm-btn primary" onClick={() => submit('published')} disabled={Boolean(saving)}>
        {saving === 'published' ? <Spinner /> : <CheckCircle2 size={16} />} {form.status === 'published' ? 'Save & publish' : 'Publish'}
      </button>
    </>}>
    <div className="adm-form-grid">
      <div className="adm-form-main">
        <Field label="Product name" required error={errors.name}>
          <input value={form.name} maxLength={120} onChange={event => set('name', event.target.value)} placeholder="e.g. Antique Gold Jhumka Earrings" />
        </Field>
        <div className="adm-form-row">
          <Field label="Category" required error={errors.category_id}>
            <select value={form.category_id} onChange={event => set('category_id', event.target.value)}>
              <option value="">Choose category</option>
              {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </Field>
          <Field label="SKU" error={errors.sku}>
            <input value={form.sku} maxLength={60} onChange={event => set('sku', event.target.value)} placeholder="LR-EAR-001" />
          </Field>
        </div>
        <div className="adm-form-row thirds">
          <Field label="Selling price (₹)" required error={errors.price}>
            <input inputMode="decimal" value={form.price} onChange={event => set('price', event.target.value)} placeholder="349" />
          </Field>
          <Field label="Original price (₹)" error={errors.original_price}>
            <input inputMode="decimal" value={form.original_price} onChange={event => set('original_price', event.target.value)} placeholder="499" />
          </Field>
          <Field label="Stock quantity" error={errors.stock_quantity}>
            <input inputMode="numeric" value={form.stock_quantity} onChange={event => set('stock_quantity', event.target.value)} />
          </Field>
        </div>
        <Field label="Description" error={errors.description}>
          <textarea rows={5} maxLength={4000} value={form.description} onChange={event => set('description', event.target.value)} placeholder="Describe the product, materials and styling." />
        </Field>
        <Field label="Low-stock alert at" error={errors.low_stock_threshold} hint="Products at or below this quantity appear in low-stock reports.">
          <input inputMode="numeric" value={form.low_stock_threshold} onChange={event => set('low_stock_threshold', event.target.value)} />
        </Field>
      </div>
      <aside className="adm-form-side">
        <div className="adm-side-block">
          <h3>Product images</h3>
          <p className="adm-muted small">The first image is the primary storefront image. Upload up to 8.</p>
          {images.length > 0 && <div className="adm-image-grid">
            {images.map((image, index) => <div key={(image.id ?? image.url) + index} className={'adm-image-tile' + (primary === index ? ' primary' : '')}>
              <img src={image.url} alt={'Product image ' + (index + 1)} />
              <button type="button" className="set-primary" title="Set as primary image" onClick={() => setPrimary(index)}><Star size={13} fill={primary === index ? 'currentColor' : 'none'} /></button>
              <button type="button" className="remove" title="Remove image" onClick={() => remove(index)}><X size={13} /></button>
              <div className="move"><button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Move left"><ChevronLeft size={12} /></button><button type="button" onClick={() => move(index, 1)} disabled={index === images.length - 1} aria-label="Move right"><ChevronRight size={12} /></button></div>
              {primary === index && <span className="primary-label">Primary</span>}
            </div>)}
          </div>}
          <input ref={fileRef} type="file" hidden multiple accept="image/jpeg,image/png,image/webp" onChange={event => { addFiles(event.target.files); event.target.value = ''; }} />
          <button type="button" className="adm-upload" onClick={() => fileRef.current?.click()} disabled={images.length >= 8 || uploading > 0}>
            {uploading ? <Spinner /> : <ImagePlus size={18} />}
            <span>{uploading ? 'Uploading ' + uploading + ' image(s)…' : 'Upload images'}<small>JPEG, PNG or WebP · 5 MB each</small></span>
          </button>
          {(uploadError || errors.images) && <p className="adm-field-error">{uploadError || errors.images}</p>}
        </div>
        <div className="adm-side-block">
          <h3>Visibility & badges</h3>
          <Toggle label="Visible on storefront" description="Hidden products stay in the catalogue but are not shown." checked={form.is_visible} onChange={value => set('is_visible', value)} />
          <Toggle label="Featured" description="Shown first in the collection." checked={form.is_featured} onChange={value => set('is_featured', value)} />
          <Toggle label="Trending" description="Highlighted in trending areas." checked={form.is_trending} onChange={value => set('is_trending', value)} />
          <Toggle label="New arrival" description="Marked as a fresh addition." checked={form.is_new_arrival} onChange={value => set('is_new_arrival', value)} />
        </div>
        <div className="adm-side-block status-block">
          <h3>Status</h3>
          <Badge tone={form.status === 'published' ? 'green' : 'grey'} dot>{titleCase(form.status)}</Badge>
          <small>Stock is automatically marked out of stock at zero quantity.</small>
        </div>
        {form.description.length > 0 && <p className="adm-muted small">{form.description.length}/4000 characters</p>}
      </aside>
    </div>
  </Modal>;
}

function rupeesToNumber(value) {
  return /^\d+(?:\.\d{1,2})?$/.test(String(value).trim()) && Number(value) > 0;
}

function ProductView({ product, onClose, onEdit }) {
  const images = product.images ?? [];
  return <Modal open onClose={onClose} title={product.name} subtitle={'/' + product.slug}
    footer={<><button type="button" className="adm-btn ghost" onClick={onClose}>Close</button><button type="button" className="adm-btn primary" onClick={onEdit}><Pencil size={15} /> Edit product</button></>}>
    <div className="adm-product-view">
      <div className="adm-view-gallery">
        {images.length ? images.map((image, index) => <img key={image.id ?? index} src={image.url} alt="" />) : <span className="adm-empty-thumb"><Package size={28} /></span>}
      </div>
      <div className="adm-view-facts">
        <div><span>Price</span><strong>{money(product.price_paise)}</strong>{product.original_price_paise ? <s>{money(product.original_price_paise)}</s> : null}</div>
        <div><span>Stock</span><strong className={product.stock_quantity <= 0 ? 'adm-red' : ''}>{product.stock_quantity} units</strong></div>
        <div><span>Category</span><strong>{product.category}</strong></div>
        <div><span>Status</span><Badge tone={product.status === 'published' ? 'green' : 'grey'}>{titleCase(product.status)}</Badge></div>
        <div><span>Flags</span><div className="adm-chip-row">{product.is_featured && <Badge tone="gold">Featured</Badge>}{product.is_trending && <Badge tone="violet">Trending</Badge>}{product.is_new_arrival && <Badge tone="blue">New</Badge>}{!product.is_visible && <Badge tone="red">Hidden</Badge>}</div></div>
        <div><span>Updated</span><strong>{dateShort(product.updated_at)}</strong></div>
      </div>
      <p className="adm-product-description">{product.description || 'No description yet.'}</p>
    </div>
  </Modal>;
}

export default function Products({ products, page, pages, total, categories, filters, stats, perPage }) {
  const [query, setQuery] = useState(filters);
  const [selected, setSelected] = useState([]);
  const [editor, setEditor] = useState(null);
  const [view, setView] = useState(null);
  const [loadingId, setLoadingId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [listLoading, setListLoading] = useState(false);

  const params = useMemo(() => ({
    ...filters,
    search: query.search,
    per_page: perPage,
  }), [filters, query.search, perPage]);

  const apply = (next = {}) => {
    const merged = { ...filters, ...query, ...next, per_page: perPage };
    const search = new URLSearchParams(Object.entries(merged).filter(([, value]) => value !== '' && value != null));
    router.get('/admin/products', Object.fromEntries(search), {
      preserveState: true, preserveScroll: true,
      onStart: () => setListLoading(true), onFinish: () => setListLoading(false),
    });
  };

  const openEditor = async product => {
    if (!product) { setEditor({ product: null }); return; }
    setLoadingId(product.id);
    try {
      const data = await adminApi('/admin/api/products/' + product.id);
      setEditor({ product: data.product });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoadingId(null);
    }
  };

  const quickStatus = async (product, status) => {
    try {
      setLoadingId(product.id);
      const data = await adminApi('/admin/products/bulk', { method: 'POST', body: { action: status === 'published' ? 'publish' : 'unpublish', ids: [product.id] } });
      toast.success(data.message);
      router.reload({ preserveScroll: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoadingId(null);
    }
  };

  const duplicate = async product => {
    try {
      setLoadingId(product.id);
      const data = await adminApi('/admin/products/' + product.id + '/duplicate', { method: 'POST', body: {} });
      toast.success(data.message);
      router.reload({ preserveScroll: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoadingId(null);
    }
  };

  const remove = async () => {
    try {
      setBusy(true);
      const data = await adminApi('/admin/products/' + confirm.id + '/delete', { method: 'POST', body: {} });
      toast.success(data.message);
      setConfirm(null);
      setSelected(current => current.filter(id => id !== confirm.id));
      router.reload({ preserveScroll: true });
    } catch (error) {
      toast.error(error.message);
    } finally { setBusy(false); }
  };

  const bulk = async action => {
    if (!selected.length) return;
    if (action === 'delete' && !window.confirm('Delete ' + selected.length + ' selected product(s)? This cannot be undone.')) return;
    try {
      setBusy(true);
      const data = await adminApi('/admin/products/bulk', { method: 'POST', body: { action, ids: selected } });
      toast.success(data.message);
      setSelected([]);
      router.reload({ preserveScroll: true });
    } catch (error) {
      toast.error(error.message);
    } finally { setBusy(false); }
  };

  const toggleAll = checked => setSelected(checked ? products.map(item => item.id) : []);
  const toggleOne = id => setSelected(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);

  return <Admin>
    <PageHeader title="Products" eyebrow="Catalogue"
      subtitle="Create, publish and manage every product in your storefront."
      actions={<button type="button" className="adm-btn primary" onClick={() => openEditor(null)}><Plus size={16} /> Add product</button>} />

    <section className="adm-stat-grid compact">
      <StatCard small label="Total products" value={stats.total} icon={Package} tone="burgundy" />
      <StatCard small label="Published" value={stats.published} icon={CheckCircle2} tone="green" />
      <StatCard small label="Drafts" value={stats.drafts} icon={Archive} tone="grey" />
      <StatCard small label="Low stock" value={stats.low_stock} icon={AlertTriangle} tone="gold" />
      <StatCard small label="Out of stock" value={stats.out_of_stock} icon={AlertTriangle} tone="red" />
      <StatCard small label="Featured" value={stats.featured} icon={Star} tone="violet" />
    </section>

    <section className="adm-card">
      <div className="adm-toolbar">
        <form className="adm-search" onSubmit={event => { event.preventDefault(); apply({ page: '' }); }}>
          <Search size={16} />
          <input type="search" placeholder="Search products or SKU…" value={query.search} onChange={event => setQuery({ ...query, search: event.target.value })} />
          {listLoading && <Spinner />}
        </form>
        <select value={query.category} onChange={event => { setQuery({ ...query, category: event.target.value }); apply({ category: event.target.value, page: '' }); }} aria-label="Filter by category">
          <option value="">All categories</option>
          {categories.map(category => <option key={category.id} value={category.slug}>{category.name} ({category.product_count})</option>)}
        </select>
        <select value={query.status} onChange={event => { setQuery({ ...query, status: event.target.value }); apply({ status: event.target.value, page: '' }); }} aria-label="Filter by status">
          <option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option>
        </select>
        <select value={query.stock} onChange={event => { setQuery({ ...query, stock: event.target.value }); apply({ stock: event.target.value, page: '' }); }} aria-label="Filter by stock">
          <option value="">Any stock</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option>
        </select>
        <select value={query.flag} onChange={event => { setQuery({ ...query, flag: event.target.value }); apply({ flag: event.target.value, page: '' }); }} aria-label="Filter by badge">
          <option value="">All badges</option><option value="featured">Featured</option><option value="trending">Trending</option><option value="new">New arrival</option>
        </select>
        <select value={query.sort} onChange={event => { setQuery({ ...query, sort: event.target.value }); apply({ sort: event.target.value, page: '' }); }} aria-label="Sort products">
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option>
          <option value="price_asc">Price low to high</option><option value="price_desc">Price high to low</option>
          <option value="stock_asc">Stock low to high</option><option value="stock_desc">Stock high to low</option>
        </select>
      </div>

      {selected.length > 0 && <div className="adm-bulkbar">
        <span><strong>{selected.length}</strong> selected</span>
        <button type="button" className="adm-btn tiny secondary" onClick={() => bulk('publish')} disabled={busy}><CheckCircle2 size={14} /> Publish</button>
        <button type="button" className="adm-btn tiny secondary" onClick={() => bulk('unpublish')} disabled={busy}><Archive size={14} /> Unpublish</button>
        <button type="button" className="adm-btn tiny danger" onClick={() => bulk('delete')} disabled={busy}><Trash2 size={14} /> Delete</button>
        <button type="button" className="adm-icon-btn" onClick={() => setSelected([])} aria-label="Clear selection"><X size={15} /></button>
      </div>}

      {listLoading ? <Skeleton rows={7} /> : products.length ? <div className="adm-table-wrap">
        <table className="adm-table products-table">
          <thead><tr>
            <th className="check"><input type="checkbox" checked={products.every(item => selected.includes(item.id))} onChange={event => toggleAll(event.target.checked)} aria-label="Select all products" /></th>
            <th>Product</th><th>Price</th><th>Stock</th><th>Badges</th><th>Status</th><th>Updated</th><th className="align-right">Actions</th>
          </tr></thead>
          <tbody>{products.map((product, index) => <tr key={product.id} style={{ animationDelay: index * 18 + 'ms' }}>
            <td className="check"><input type="checkbox" checked={selected.includes(product.id)} onChange={() => toggleOne(product.id)} aria-label={'Select ' + product.name} /></td>
            <td><div className="adm-product-cell">
              {product.thumbnail ? <img src={product.thumbnail} alt="" loading="lazy" /> : <span className="adm-thumb-fallback"><Package size={16} /></span>}
              <div><strong>{product.name}</strong><small>{product.category}{product.sku ? ' · ' + product.sku : ''}{!product.is_visible ? ' · Hidden' : ''}</small></div>
            </div></td>
            <td><strong>{money(product.price_paise)}</strong>{product.original_price_paise ? <small className="strike">{money(product.original_price_paise)}</small> : null}</td>
            <td><span className={'adm-stock ' + (product.stock_quantity <= 0 ? 'out' : product.stock_quantity <= 5 ? 'low' : '')}>{product.stock_quantity <= 0 ? 'Out of stock' : product.stock_quantity + ' in stock'}</span></td>
            <td><div className="adm-chip-row">
              {product.is_featured && <Badge tone="gold">Featured</Badge>}
              {product.is_trending && <Badge tone="violet">Trending</Badge>}
              {product.is_new_arrival && <Badge tone="blue">New</Badge>}
              {!product.is_featured && !product.is_trending && !product.is_new_arrival && <span className="adm-muted">—</span>}
            </div></td>
            <td><button type="button" className="adm-status-button" onClick={() => quickStatus(product, product.status === 'published' ? 'draft' : 'published')} disabled={loadingId === product.id}>
              <Badge tone={product.status === 'published' ? 'green' : 'grey'} dot>{product.status}</Badge>
            </button></td>
            <td><span className="adm-muted small">{dateShort(product.updated_at)}</span></td>
            <td className="align-right"><div className="adm-row-actions">
              {loadingId === product.id ? <Spinner /> : <>
                <button type="button" className="adm-icon-btn" title="View product" onClick={async () => { setLoadingId(product.id); try { const data = await adminApi('/admin/api/products/' + product.id); setView(data.product); } catch (e) { toast.error(e.message); } finally { setLoadingId(null); } }}><Eye size={15} /></button>
                <button type="button" className="adm-icon-btn" title="Edit product" onClick={() => openEditor(product)}><Pencil size={15} /></button>
                <button type="button" className="adm-icon-btn" title="Duplicate product" onClick={() => duplicate(product)}><Copy size={15} /></button>
                {product.status === 'published' && <a className="adm-icon-btn" title="Open in store" href={'/products/' + product.slug} target="_blank" rel="noreferrer"><ExternalLink size={15} /></a>}
                <button type="button" className="adm-icon-btn danger" title="Delete product" onClick={() => setConfirm(product)}><Trash2 size={15} /></button>
              </>}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div> : <div className="adm-empty">
        <span className="adm-empty-icon"><Package size={26} /></span>
        <strong>No products found</strong>
        <p>Adjust the filters or add your first product.</p>
        <button type="button" className="adm-btn primary" onClick={() => openEditor(null)}><Plus size={16} /> Add product</button>
      </div>}
      <Pagination page={page} pages={pages} total={total} params={params} />
    </section>

    {editor && <ProductForm key={editor.product?.id ?? 'new'} product={editor.product} categories={categories}
      onClose={() => setEditor(null)} onSaved={() => router.reload({ preserveScroll: true })} />}
    {view && <ProductView product={view} onClose={() => setView(null)} onEdit={() => { const current = view; setView(null); setEditor({ product: current }); }} />}
    <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={remove} busy={busy}
      title="Delete product?" confirmLabel="Delete product"
      text={confirm ? '"' + confirm.name + '" and its images will be permanently deleted. Existing enquiry and order snapshots are kept.' : ''} />
  </Admin>;
}
