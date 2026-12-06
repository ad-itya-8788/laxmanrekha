import React, { useEffect, useMemo, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { toast } from 'sonner';
import {
  Download, IndianRupee, MessageCircle, Package, PackageCheck, Plus, Search, ShoppingBag,
  Truck, Eye, Trash2, X, Clock3, BadgeCheck,
} from 'lucide-react';
import Admin from '../../layouts/Admin.jsx';
import {
  Badge, DateRangeFilter, EmptyState, Field, Modal, PageHeader, Pagination, Skeleton,
  Spinner, StatCard,
} from '../../components/AdminUI.jsx';
import { adminApi, whatsappContact } from '../../lib/api.js';
import { dateShort, dateTime, money, rupees, statusTone } from '../../lib/format.js';

function rupeesNumber(value) {
  return Math.max(0, Math.round((Number(value) || 0) * 100));
}

function OrderDetail({ id, onClose, onChanged }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [productToAdd, setProductToAdd] = useState('');

  const load = async () => {
    try {
      const result = await adminApi('/admin/api/orders/' + id);
      setData(result);
      setForm({
        status: result.order.status,
        payment_status: result.order.payment_status,
        payment_method: result.order.payment_method || 'whatsapp',
        paid: rupees(result.order.paid_paise),
        discount: rupees(result.order.discount_paise),
        delivery_charge: rupees(result.order.delivery_paise),
        shipping_name: result.order.shipping_name || '',
        shipping_phone: result.order.shipping_phone || '',
        shipping_address: result.order.shipping_address || '',
        shipping_city: result.order.shipping_city || '',
        shipping_state: result.order.shipping_state || '',
        shipping_pincode: result.order.shipping_pincode || '',
        tracking_number: result.order.tracking_number || '',
        internal_notes: result.order.internal_notes || '',
      });
      setItems(result.items.map(item => ({
        id: item.id, product_id: item.product_id, product_name: item.product_name,
        product_slug: item.product_slug, thumbnail_url: item.thumbnail_url,
        quantity: String(item.quantity), unit_price: rupees(item.unit_price_paise),
      })));
    } catch (error) { toast.error(error.message); onClose(); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [id]);

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + Math.round((Number(item.unit_price) || 0) * 100) * (Number(item.quantity) || 0), 0), [items]);
  const total = Math.max(0, subtotal - rupeesNumber(form?.discount || 0) + rupeesNumber(form?.delivery_charge || 0));
  const order = data?.order;

  const products = data?.products ?? [];
  const addProduct = value => {
    setProductToAdd('');
    const product = products.find(item => String(item.id) === String(value));
    if (!product) return;
    setItems(current => [...current, {
      product_id: product.id, product_name: product.name, product_slug: product.slug,
      thumbnail_url: product.thumbnail, quantity: '1', unit_price: rupees(product.price_paise),
    }]);
  };
  const updateItem = (index, key, value) => setItems(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
  const removeItem = index => setItems(current => current.filter((_, itemIndex) => itemIndex !== index));

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setErrors({});
    try {
      const body = {
        ...form,
        ...(order.stock_deducted ? {} : { items }),
      };
      const result = await adminApi('/admin/orders/' + id, { method: 'POST', body });
      toast.success(result.message);
      await load();
      onChanged?.();
    } catch (error) { setErrors(error.errors || {}); toast.error(error.message); } finally { setSaving(false); }
  };

  return <Modal open onClose={onClose} size="lg" title={loading ? 'Loading order…' : order?.order_number}
    subtitle={order ? order.customer_name + ' · ' + dateShort(order.created_at) : ''}
    footer={<>
      <button type="button" className="adm-btn ghost" onClick={onClose}>Close</button>
      {order && <a className="adm-btn secondary" target="_blank" rel="noreferrer" href={whatsappContact(order.shipping_phone || order.phone, 'Hello ' + order.customer_name + ', this is LaxmanRekha Accessories regarding order ' + order.order_number + '.')}><MessageCircle size={15} /> WhatsApp</a>}
      <button type="button" className="adm-btn primary" onClick={save} disabled={saving || !order}>{saving ? <Spinner /> : <BadgeCheck size={15} />} Save order</button>
    </>}>
    {loading ? <Skeleton rows={8} /> : order && <>
      <div className="adm-order-summary">
        <div className="adm-product-cell"><span className="adm-avatar xl">{order.customer_name?.slice(0, 2).toUpperCase()}</span><div><strong>{order.customer_name}</strong><small>{order.phone}{order.email ? ' · ' + order.email : ''}</small>{order.enquiry_reference && <small>Enquiry {order.enquiry_reference}</small>}</div></div>
        <div className="adm-order-total"><span>Order total</span><strong>{money(total)}</strong><small>{order.stock_deducted ? 'Stock deducted' : 'Stock not yet deducted'}</small></div>
      </div>

      <div className="adm-form-row">
        <Field label="Order status"><select value={form.status} onChange={event => set('status', event.target.value)}>{['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].map(status => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></Field>
        <Field label="Payment status"><select value={form.payment_status} onChange={event => set('payment_status', event.target.value)}>{['unpaid', 'partially_paid', 'paid', 'refunded'].map(status => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}</select></Field>
        <Field label="Payment method"><input value={form.payment_method} onChange={event => set('payment_method', event.target.value)} placeholder="whatsapp / upi / cash" /></Field>
        <Field label="Amount paid (₹)"><input inputMode="decimal" value={form.paid} onChange={event => set('paid', event.target.value)} /></Field>
      </div>

      <section>
        <div className="adm-section-head"><h3 className="adm-section-title"><Package size={16} /> Ordered products</h3>{!order.stock_deducted && <div className="adm-add-product"><select value={productToAdd} onChange={event => addProduct(event.target.value)} aria-label="Add product to order"><option value="">+ Add product…</option>{products.map(product => <option key={product.id} value={product.id}>{product.name} · {money(product.price_paise)}</option>)}</select></div>}</div>
        {order.stock_deducted && <p className="adm-note">Product quantities and prices are locked because stock has already been deducted. Change the order status to pending or cancelled to restore stock before editing items.</p>}
        {errors.items && <p className="adm-field-error">{errors.items}</p>}
        <div className="adm-table-wrap"><table className="adm-table compact">
          <thead><tr><th>Product</th><th>Quantity</th><th>Unit price (₹)</th><th>Line total</th><th></th></tr></thead>
          <tbody>{items.map((item, index) => <tr key={item.id ?? 'new-' + index}>
            <td><div className="adm-product-cell">{item.thumbnail_url ? <img src={item.thumbnail_url} alt="" /> : <span className="adm-thumb-fallback"><Package size={14} /></span>}<div><strong>{item.product_name}</strong>{item.product_slug && <small>/{item.product_slug}</small>}</div></div></td>
            <td><input className="adm-inline-input" inputMode="numeric" value={item.quantity} disabled={order.stock_deducted} onChange={event => updateItem(index, 'quantity', event.target.value)} /></td>
            <td><input className="adm-inline-input" inputMode="decimal" value={item.unit_price} disabled={order.stock_deducted} onChange={event => updateItem(index, 'unit_price', event.target.value)} /></td>
            <td><strong>{money(Math.round((Number(item.unit_price) || 0) * 100) * (Number(item.quantity) || 0))}</strong></td>
            <td>{!order.stock_deducted && <button type="button" className="adm-icon-btn danger" onClick={() => removeItem(index)} aria-label="Remove item"><Trash2 size={14} /></button>}</td>
          </tr>)}</tbody>
        </table></div>
      </section>

      <div className="adm-form-row thirds">
        <Field label="Discount (₹)"><input inputMode="decimal" value={form.discount} onChange={event => set('discount', event.target.value)} /></Field>
        <Field label="Delivery charge (₹)"><input inputMode="decimal" value={form.delivery_charge} onChange={event => set('delivery_charge', event.target.value)} /></Field>
        <div className="adm-total-box"><span>Subtotal</span><strong>{money(subtotal)}</strong><span>Total</span><strong>{money(total)}</strong></div>
      </div>

      <div className="adm-form-row">
        <Field label="Shipping name"><input value={form.shipping_name} onChange={event => set('shipping_name', event.target.value)} /></Field>
        <Field label="Shipping phone"><input value={form.shipping_phone} onChange={event => set('shipping_phone', event.target.value)} /></Field>
      </div>
      <Field label="Shipping address"><textarea rows={3} value={form.shipping_address} onChange={event => set('shipping_address', event.target.value)} /></Field>
      <div className="adm-form-row thirds">
        <Field label="City"><input value={form.shipping_city} onChange={event => set('shipping_city', event.target.value)} /></Field>
        <Field label="State"><input value={form.shipping_state} onChange={event => set('shipping_state', event.target.value)} /></Field>
        <Field label="PIN code"><input value={form.shipping_pincode} onChange={event => set('shipping_pincode', event.target.value)} /></Field>
      </div>
      <div className="adm-form-row">
        <Field label="Tracking number"><input value={form.tracking_number} onChange={event => set('tracking_number', event.target.value)} /></Field>
        <Field label="Internal notes"><input value={form.internal_notes} onChange={event => set('internal_notes', event.target.value)} /></Field>
      </div>

      <div className="adm-timeline">
        <span><Clock3 size={14} /> Created {dateTime(order.created_at)}</span>
        {order.confirmed_at && <span><BadgeCheck size={14} /> Confirmed {dateTime(order.confirmed_at)}</span>}
        {order.delivered_at && <span><Truck size={14} /> Delivered {dateTime(order.delivered_at)}</span>}
      </div>
    </>}
  </Modal>;
}

export default function Orders({ orders, page, pages, total, filters, range, stats }) {
  const [search, setSearch] = useState(filters.search);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const params = { search, status: filters.status, payment: filters.payment, range: range.range, from: range.from, to: range.to };
  const apply = (next = {}) => {
    const query = new URLSearchParams(Object.entries({ ...params, ...next }).filter(([, value]) => value !== '' && value != null));
    router.get('/admin/orders', Object.fromEntries(query), {
      preserveState: true, preserveScroll: true,
      onStart: () => setLoading(true), onFinish: () => setLoading(false),
    });
  };
  return <Admin>
    <PageHeader title="Orders" eyebrow="Sales" subtitle="Converted enquiries, fulfilment, payments, stock and delivery tracking."
      actions={<a className="adm-btn secondary" href={'/admin/orders?' + new URLSearchParams({ range: range.range })}><Download size={16} /> Refresh</a>} />
    <section className="adm-stat-grid compact">
      <StatCard small label="Orders" value={stats.total} icon={ShoppingBag} tone="burgundy" hint={range.label} />
      <StatCard small label="Pending" value={stats.pending} icon={Clock3} tone="gold" />
      <StatCard small label="Confirmed" value={stats.confirmed} icon={BadgeCheck} tone="blue" />
      <StatCard small label="Packed" value={stats.packed} icon={Package} tone="violet" />
      <StatCard small label="Shipped" value={stats.shipped} icon={Truck} tone="blue" />
      <StatCard small label="Delivered" value={stats.delivered} icon={PackageCheck} tone="green" />
      <StatCard small label="Revenue" value={stats.revenue} icon={IndianRupee} tone="green" format={value => money(value)} />
      <StatCard small label="Collected" value={stats.collected} icon={IndianRupee} tone="gold" format={value => money(value)} />
    </section>

    <section className="adm-card">
      <div className="adm-toolbar">
        <form className="adm-search" onSubmit={event => { event.preventDefault(); apply({ page: '' }); }}>
          <Search size={16} /><input type="search" placeholder="Search order, customer, phone or tracking…" value={search} onChange={event => setSearch(event.target.value)} />
          {loading && <Spinner />}
        </form>
        <select value={filters.status} onChange={event => apply({ status: event.target.value, page: '' })} aria-label="Filter by order status">
          <option value="">All statuses</option>{['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].map(status => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
        </select>
        <select value={filters.payment} onChange={event => apply({ payment: event.target.value, page: '' })} aria-label="Filter by payment status">
          <option value="">All payment statuses</option>{['unpaid', 'partially_paid', 'paid', 'refunded'].map(status => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
        </select>
        <DateRangeFilter range={range} params={{ search, status: filters.status, payment: filters.payment }} />
      </div>
      {loading ? <Skeleton rows={7} /> : orders.length ? <div className="adm-table-wrap">
        <table className="adm-table orders-table">
          <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Tracking</th><th>Created</th><th className="align-right">Actions</th></tr></thead>
          <tbody>{orders.map((order, index) => <tr key={order.id} style={{ animationDelay: index * 18 + 'ms' }}>
            <td><button type="button" className="adm-ref" onClick={() => setSelected(order.id)}>{order.order_number}</button>{order.stock_deducted && <small className="adm-order-link">Stock deducted</small>}</td>
            <td><div className="adm-product-cell"><span className="adm-avatar">{order.customer_name?.slice(0, 2).toUpperCase()}</span><div><strong>{order.customer_name}</strong><small>{order.phone}{order.city ? ' · ' + order.city : ''}</small></div></div></td>
            <td>{order.item_count}</td>
            <td><strong>{money(order.total_paise)}</strong></td>
            <td><Badge tone={statusTone(order.payment_status)}>{order.payment_status.replaceAll('_', ' ')}</Badge></td>
            <td><Badge tone={statusTone(order.status)} dot>{order.status}</Badge></td>
            <td><span className="adm-muted small">{order.tracking_number || '—'}</span></td>
            <td><span className="adm-muted small">{dateShort(order.created_at)}</span></td>
            <td className="align-right"><div className="adm-row-actions">
              <button type="button" className="adm-icon-btn" title="Open order" onClick={() => setSelected(order.id)}><Eye size={15} /></button>
              <a className="adm-icon-btn" title="Contact customer" target="_blank" rel="noreferrer" href={whatsappContact(order.phone, 'Hello ' + order.customer_name + ', this is LaxmanRekha Accessories regarding order ' + order.order_number + '.')}><MessageCircle size={15} /></a>
            </div></td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState icon={ShoppingBag} title="No orders yet" text="Confirm an enquiry and convert it into an order to start fulfilment." action={<Link className="adm-btn primary" href="/admin/enquiries">Go to enquiries</Link>} />}
      <Pagination page={page} pages={pages} total={total} params={params} />
    </section>
    {selected && <OrderDetail id={selected} onClose={() => setSelected(null)} onChanged={() => router.reload({ preserveScroll: true })} />}
  </Admin>;
}
