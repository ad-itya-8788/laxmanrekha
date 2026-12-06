import React, { cloneElement, useEffect, useId, useRef, useState } from 'react';
import { Link, router, useForm } from '@inertiajs/react';
import Admin from '../layouts/Admin.jsx';
import { money } from '../layouts/Store.jsx';

function Field({ label, error, children }) {
  const id = useId();
  return <label>
    <span id={id}>{label}</span>
    {cloneElement(children, { 'aria-labelledby': id, 'aria-describedby': error ? id + '-error' : undefined })}
    {error && <span id={id + '-error'} className="field-error" role="alert">{error}</span>}
  </label>;
}

function Preview({ file, remove, index }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return <div className="photo-preview">
    {url && <img src={url} alt={'New photo ' + (index + 1)} />}
    <button type="button" aria-label={'Remove new photo ' + (index + 1)} onClick={remove}>×</button>
  </div>;
}

function Editor({ editor, categories, base }) {
  const form = useForm({
    name: editor.name ?? '',
    category_id: editor.category_id ?? '',
    price: editor.price_paise ? (editor.price_paise / 100).toFixed(2).replace(/\.00$/, '') : '',
    description: editor.description ?? '',
    in_stock: editor.in_stock ?? true,
    remove: [],
    photos: [],
  });
  const heading = useRef(null);
  const lock = useRef(false);
  const uploaded = useRef(new Map());
  const request = useRef(null);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadError, setUploadError] = useState('');
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => () => request.current?.abort(), []);
  const existing = (editor.photos ?? []).filter(photo => !form.data.remove.includes(photo.id));
  const field = name => ({
    value: form.data[name],
    onChange: e => form.setData(name, e.target.value),
    'aria-invalid': Boolean(form.errors[name]),
  });
  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    const status = event.nativeEvent.submitter?.value || 'draft';
    const url = '/admin/products' + (editor.id ? '/' + editor.id : '') + (base === '/admin' ? '?from=dashboard' : '');
    setUploadError('');
    const controller = new AbortController();
    request.current = controller;
    const { photos, ...fields } = form.data;
    try {
      const paths = [];
      for (const photo of photos) {
        let result = uploaded.current.get(photo);
        if (!result) {
          const number = paths.length + 1;
          const csrf = document.cookie.split('; ').find(cookie => cookie.startsWith('XSRF-TOKEN='))?.slice(11);
          setUploadProgress({ number, total: photos.length, percentage: 0 });
          const response = await fetch('/admin/uploads/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf ?? '' },
            body: JSON.stringify({ size: photo.size, contentType: photo.type }),
            signal: controller.signal,
          });
          const token = await response.json().catch(() => null);
          if (!response.ok || !token?.clientToken) throw new Error(token?.error ?? 'Could not start the upload. Try again.');
          const { put } = await import('@vercel/blob/client');
          result = await put(token.pathname, photo, {
            access: 'public',
            contentType: photo.type,
            token: token.clientToken,
            abortSignal: controller.signal,
            onUploadProgress: ({ percentage }) => setUploadProgress(progress =>
              request.current === controller && progress?.number === number ? { ...progress, percentage } : progress),
          });
          uploaded.current.set(photo, result);
        }
        paths.push(result.pathname);
      }
      setUploadProgress(null);
      form.transform(() => ({ ...fields, status, uploads: paths }));
      form.post(url, { preserveScroll: true, onFinish: () => { lock.current = false; } });
    } catch (error) {
      if (controller.signal.aborted) return;
      setUploadError(error.message || 'The upload failed. Try again.');
      setUploadProgress(null);
      lock.current = false;
    }
  }
  const busy = uploadProgress !== null || form.processing;
  return <form className="panel editor" onSubmit={submit}>
    <div className="panel-heading"><h2 ref={heading} tabIndex={-1}>{editor.id ? 'Edit product' : 'Add product'}</h2><Link className="close" href={base} aria-label="Close product form">×</Link></div>
    <Field label="Product name" error={form.errors.name}><input required maxLength={120} {...field('name')} /></Field>
    <Field label="Category" error={form.errors.category_id}><select required {...field('category_id')}><option value="">Choose category</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
    {!categories.length && <p><Link href="/admin/categories">Add a category first</Link></p>}
    <Field label="Price (₹)" error={form.errors.price}><input required inputMode="decimal" placeholder="349" {...field('price')} /></Field>
    <Field label="Description" error={form.errors.description}><textarea required rows={4} maxLength={4000} {...field('description')} /></Field>
    <fieldset className="photo-field">
      <legend>Photos</legend>
      <div className="photo-grid">
        {existing.length + form.data.photos.length < 6 && <label className="upload">
          <span aria-hidden="true">↑</span> Upload photos <small>JPEG, PNG, WebP · 5 MB each</small>
          <input type="file" aria-label="Upload photos" accept="image/jpeg,image/png,image/webp" multiple onChange={event => {
            const files = Array.from(event.target.files);
            event.target.value = '';
            if (files.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 5 * 1024 * 1024)) {
              setUploadError('Choose JPEG, PNG, or WebP photos of 5 MB or less.');
              return;
            }
            if (files.length + form.data.photos.length + existing.length > 6) {
              setUploadError('Choose up to six photos per product.');
              return;
            }
            setUploadError('');
            form.setData('photos', [...form.data.photos, ...files]);
          }} />
        </label>}
        {existing.map((photo, index) => <div key={photo.id} className="photo-preview">
          <img src={photo.url} alt={'Existing photo ' + (index + 1)} />
          <button type="button" aria-label={'Remove existing photo ' + (index + 1)} onClick={() => form.setData('remove', [...form.data.remove, photo.id])}>×</button>
        </div>)}
        {form.data.photos.map((file, index) => <Preview key={index + ':' + file.name} file={file} index={index} remove={() => { uploaded.current.delete(file); setUploadError(''); form.setData('photos', form.data.photos.filter((_, i) => i !== index)); }} />)}
      </div>
      {(uploadError || form.errors.photos) && <p className="field-error" role="alert">{uploadError || form.errors.photos}</p>}
    </fieldset>
    <label className="checkbox"><input type="checkbox" checked={form.data.in_stock} onChange={e => form.setData('in_stock', e.target.checked)} /> In stock</label>
    {form.errors.status && <p className="field-error" role="alert">{form.errors.status}</p>}
    {uploadProgress && <div className="upload-progress" role="status">
      Uploading photo {uploadProgress.number} of {uploadProgress.total}
      <progress max="100" value={uploadProgress.percentage} aria-label="Photo upload progress" />
    </div>}
    <div className="form-actions editor-actions">
      <button type="submit" value="draft" className="button secondary" disabled={busy}>{editor.status === 'published' ? 'Unpublish' : 'Save as draft'}</button>
      <button type="submit" value="published" className="button" disabled={busy}>{editor.status === 'published' ? 'Save & publish' : 'Publish'}</button>
    </div>
    {form.processing && <p className="saving" role="status">Saving product…</p>}
  </form>;
}

function ProductList({ base, categories, filters, products, page, pages }) {
  const [query, setQuery] = useState(filters);
  const [loading, setLoading] = useState(false);
  function url(params) {
    const search = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
    return base + (search.size ? '?' + search : '');
  }
  function search(event) {
    event.preventDefault();
    router.get(url(query), {}, { preserveScroll: true, onStart: () => setLoading(true), onFinish: () => setLoading(false) });
  }
  return <section className="panel list-panel" aria-busy={loading}>
    <h2>Products</h2>
    <form className="filters" onSubmit={search}>
      <input aria-label="Search products" placeholder="Search products…" value={query.search} onChange={e => setQuery({ ...query, search: e.target.value })} />
      <select aria-label="Category filter" value={query.category} onChange={e => setQuery({ ...query, category: e.target.value })}>
        <option value="">All categories</option>{categories.map(c => <option key={c.id} value={c.slug}>{c.name}</option>)}
      </select>
      <select aria-label="Status filter" value={query.status} onChange={e => setQuery({ ...query, status: e.target.value })}>
        <option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option>
      </select>
      <button className="button secondary small" disabled={loading}>{loading ? 'Loading…' : 'Filter'}</button>
    </form>
    {products.length ? <div className="table-scroll"><table>
      <thead><tr><th scope="col">Product</th><th scope="col">Price</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
      <tbody>{products.map(item => <tr key={item.id}>
        <td><div className="product-cell">
          {item.thumbnail && <img src={item.thumbnail.startsWith('/media/') ? '/admin' + item.thumbnail : item.thumbnail} alt="" loading="lazy" />}
          <div><strong>{item.name}</strong><small>{item.category}{item.is_demo ? ' · Demo' : ''}</small></div>
        </div></td>
        <td className="list-price"><strong>{money(item.price_paise)}</strong></td>
        <td className="list-status"><span className={'badge ' + item.status}>{item.status === 'published' ? 'Published' : 'Draft'}</span></td>
        <td className="list-action"><Link className="button secondary small" href={url({ ...filters, page, edit: item.id })}>Edit<span className="visually-hidden"> {item.name}</span></Link></td>
      </tr>)}</tbody>
    </table></div> : <p className="empty">No products match your filters.</p>}
    {pages > 1 && <nav className="pagination" aria-label="Product pages">
      {page > 1 && <Link href={url({ ...filters, page: page - 1 })}>← Previous</Link>}
      <span>Page {page} of {pages}</span>
      {page < pages && <Link href={url({ ...filters, page: page + 1 })}>Next →</Link>}
    </nav>}
  </section>;
}

export default function ProductWorkspace({ title, stats, editor, ...props }) {
  const add = <Link className="button" href={props.base + '?add=1'}><span aria-hidden="true">＋</span> Add product</Link>;
  return <Admin title={title} action={add} editorOpen={Boolean(editor)}>
    <div className={'admin-columns' + (editor ? ' with-editor' : '')}>
      <div className="product-overview">
        {stats && <div className="stats">
          {[['Total products', stats.total, '◇'], ['Published', stats.published, '✓'], ['Drafts', stats.drafts, '▤']].map(([label, count, icon]) => <div className="panel stat" key={label}><span className="stat-icon" aria-hidden="true">{icon}</span><div>{label}<strong>{count}</strong></div></div>)}
        </div>}
        <ProductList key={JSON.stringify(props.filters)} {...props} />
      </div>
      {editor && <Editor key={editor.id ?? 'new'} editor={editor} categories={props.categories} base={props.base} />}
    </div>
  </Admin>;
}
