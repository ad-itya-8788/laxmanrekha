import React, { useEffect, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { toast } from 'sonner';
import {
  Download, Edit3, ExternalLink, MessageCircle, Search, ShoppingBag, Trash2,
  UserRound, Users, UserCheck, IndianRupee, MessageSquare, Eye,
} from 'lucide-react';
import Admin from '../../layouts/Admin.jsx';
import {
  Badge, DateRangeFilter, EmptyState, Field, Modal, PageHeader, Pagination, Skeleton, Spinner, StatCard,
} from '../../components/AdminUI.jsx';
import { adminApi, whatsappContact } from '../../lib/api.js';
import { dateShort, dateTime, money, sourceLabel, statusTone } from '../../lib/format.js';

function customerId(id) {
  return 'C-' + String(id).padStart(4, '0');
}

function CustomerDetail({ id, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const result = await adminApi('/admin/api/customers/' + id);
      setData(result);
      setForm({
        name: result.customer.name, phone: result.customer.phone,
        email: result.customer.email ?? '', city: result.customer.city ?? '',
      });
    } catch (error) {
      toast.error(error.message);
      onClose();
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [id]);

  const save = async event => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const result = await adminApi('/admin/customers/' + id, { method: 'POST', body: form });
      toast.success(result.message);
      setEditing(false);
      await load();
      router.reload({ preserveScroll: true });
    } catch (error) {
      setErrors(error.errors || {});
      toast.error(error.message);
    } finally { setSaving(false); }
  };

  const anonymize = async () => {
    if (!window.confirm('Anonymize this customer? Personal details will be removed but order history stays for accounting.')) return;
    try {
      setBusy(true);
      const result = await adminApi('/admin/customers/' + id + '/anonymize', { method: 'POST', body: {} });
      toast.success(result.message);
      onClose();
      router.reload({ preserveScroll: true });
    } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!window.confirm('Delete this customer and all enquiry records? Orders must not exist. This cannot be undone.')) return;
    try {
      setBusy(true);
      const result = await adminApi('/admin/customers/' + id + '/delete', { method: 'POST', body: {} });
      toast.success(result.message);
      onClose();
      router.reload({ preserveScroll: true });
    } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };

  const customer = data?.customer;

  return <Modal open onClose={onClose} size="lg" title={loading ? 'Loading customer…' : customer?.name}
    subtitle={customer ? customerId(customer.id) + ' · Customer since ' + dateShort(customer.created_at) : ''}
    footer={<>
      <button type="button" className="adm-btn ghost" onClick={onClose}>Close</button>
      {customer && <a className="adm-btn secondary" href={whatsappContact(customer.phone, 'Hello ' + customer.name + ', this is LaxmanRekha Accessories. We are following up on your enquiry.')} target="_blank" rel="noreferrer"><MessageCircle size={15} /> WhatsApp customer</a>}
      {customer && <button type="button" className="adm-btn secondary" onClick={() => setEditing(value => !value)}><Edit3 size={15} /> {editing ? 'Cancel edit' : 'Edit details'}</button>}
    </>}>
    {loading ? <Skeleton rows={6} /> : customer && <>
      {editing ? <form className="adm-form-grid single" onSubmit={save}>
        <div className="adm-form-row">
          <Field label="Full name" required error={errors.name}><input value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></Field>
          <Field label="WhatsApp number" required error={errors.phone}><input value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></Field>
        </div>
        <div className="adm-form-row">
          <Field label="Email" error={errors.email}><input type="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></Field>
          <Field label="City" error={errors.city}><input value={form.city} onChange={event => setForm({ ...form, city: event.target.value })} /></Field>
        </div>
        <div className="adm-inline-actions"><button type="submit" className="adm-btn primary" disabled={saving}>{saving ? <Spinner /> : <UserCheck size={15} />} Save changes</button></div>
      </form> : <>
        <div className="adm-customer-hero">
          <span className="adm-avatar xl">{customer.name?.slice(0, 2).toUpperCase()}</span>
          <div><strong>{customer.name}</strong><small>{customer.phone_display || customer.phone}{customer.city ? ' · ' + customer.city : ''}</small>{customer.email && <small>{customer.email}</small>}</div>
          <div className="adm-customer-metrics">
            <span><b>{customer.enquiries}</b>Enquiries</span>
            <span><b>{customer.orders}</b>Orders</span>
            <span><b>{money(customer.confirmed_value)}</b>Confirmed value</span>
          </div>
        </div>
        <div className="adm-detail-grid">
          <div className="adm-detail-card"><span>First enquiry</span><strong>{customer.first_enquiry ? dateShort(customer.first_enquiry) : '—'}</strong></div>
          <div className="adm-detail-card"><span>Last activity</span><strong>{dateTime(customer.last_activity_at)}</strong></div>
          <div className="adm-detail-card"><span>WhatsApp</span><strong>{customer.phone_display || customer.phone}</strong></div>
          <div className="adm-detail-card"><span>Email</span><strong>{customer.email || '—'}</strong></div>
        </div>
      </>}

      <div className="adm-detail-columns">
        <section>
          <h3 className="adm-section-title"><MessageSquare size={16} /> Enquiry history</h3>
          {data.enquiries.length ? <div className="adm-table-wrap"><table className="adm-table compact">
            <thead><tr><th>Reference</th><th>Product</th><th>Status</th><th>Value</th><th>Date</th></tr></thead>
            <tbody>{data.enquiries.map(item => <tr key={item.id}>
              <td><strong>{item.reference}</strong><small>{sourceLabel(item.source)}</small></td>
              <td>{item.first_item ? item.first_item.name + ' ×' + item.first_item.quantity : 'General'}</td>
              <td><Badge tone={statusTone(item.status)}>{item.status}</Badge></td>
              <td>{money(item.total_paise)}</td>
              <td><span className="adm-muted small">{dateShort(item.created_at)}</span></td>
            </tr>)}</tbody>
          </table></div> : <p className="adm-muted">No enquiries recorded.</p>}
        </section>
        <section>
          <h3 className="adm-section-title"><ShoppingBag size={16} /> Order history</h3>
          {data.orders.length ? <div className="adm-table-wrap"><table className="adm-table compact">
            <thead><tr><th>Order</th><th>Status</th><th>Payment</th><th>Total</th><th>Date</th></tr></thead>
            <tbody>{data.orders.map(item => <tr key={item.id}>
              <td><strong>{item.order_number}</strong><small>{item.item_count} item(s)</small></td>
              <td><Badge tone={statusTone(item.status)}>{item.status}</Badge></td>
              <td><Badge tone={statusTone(item.payment_status)}>{item.payment_status.replaceAll('_', ' ')}</Badge></td>
              <td>{money(item.total_paise)}</td>
              <td><span className="adm-muted small">{dateShort(item.created_at)}</span></td>
            </tr>)}</tbody>
          </table></div> : <p className="adm-muted">No orders yet. Convert a confirmed enquiry from the Enquiries page.</p>}
        </section>
      </div>

      <div className="adm-danger-zone">
        <div><strong>Privacy controls</strong><small>Anonymize personal details while keeping accounting records, or delete the customer when no orders exist.</small></div>
        <div>
          <button type="button" className="adm-btn tiny secondary" onClick={anonymize} disabled={busy}>Anonymize</button>
          <button type="button" className="adm-btn tiny danger" onClick={remove} disabled={busy}><Trash2 size={13} /> Delete</button>
        </div>
      </div>
    </>}
  </Modal>;
}

export default function Customers({ customers, page, pages, total, filters, range, stats }) {
  const [search, setSearch] = useState(filters.search);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const params = { search, range: range.range, from: range.from === range.to ? '' : range.from, to: range.from === range.to ? '' : range.to };
  const apply = (next = {}) => {
    const query = new URLSearchParams(Object.entries({ ...params, ...next }).filter(([, value]) => value !== '' && value != null));
    router.get('/admin/customers', Object.fromEntries(query), {
      preserveState: true, preserveScroll: true,
      onStart: () => setLoading(true), onFinish: () => setLoading(false),
    });
  };
  return <Admin>
    <PageHeader title="Customers" eyebrow="People" subtitle="Every customer who submitted an enquiry, with order history and lifetime value."
      actions={<a className="adm-btn secondary" href={'/admin/customers/export.csv?' + new URLSearchParams({ search, range: range.range })}><Download size={16} /> Export CSV</a>} />
    <section className="adm-stat-grid compact">
      <StatCard small label="Customers" value={stats.total} icon={Users} tone="burgundy" />
      <StatCard small label="New in period" value={stats.new_customers} icon={UserRound} tone="gold" hint={range.label} />
      <StatCard small label="Active in period" value={stats.active_customers} icon={UserCheck} tone="blue" hint={range.label} />
      <StatCard small label="Buyers" value={stats.buyers} icon={ShoppingBag} tone="green" />
      <StatCard small label="Confirmed value" value={stats.revenue} icon={IndianRupee} tone="green" format={value => money(value)} />
    </section>

    <section className="adm-card">
      <div className="adm-toolbar">
        <form className="adm-search" onSubmit={event => { event.preventDefault(); apply({ page: '' }); }}>
          <Search size={16} /><input type="search" placeholder="Search name, number, email or city…" value={search} onChange={event => setSearch(event.target.value)} />
          {loading && <Spinner />}
        </form>
        <DateRangeFilter range={range} params={{ search }} />
      </div>
      {loading ? <Skeleton rows={7} /> : customers.length ? <div className="adm-table-wrap">
        <table className="adm-table customers-table">
          <thead><tr>
            <th>Customer</th><th>WhatsApp</th><th>City</th><th>Enquiries</th><th>Orders</th>
            <th>Confirmed value</th><th>First enquiry</th><th>Last activity</th><th className="align-right">Actions</th>
          </tr></thead>
          <tbody>{customers.map((customer, index) => <tr key={customer.id} style={{ animationDelay: index * 18 + 'ms' }}>
            <td><div className="adm-product-cell"><span className="adm-avatar">{customer.name?.slice(0, 2).toUpperCase()}</span>
              <div><strong>{customer.name}</strong><small>{customerId(customer.id)}{customer.email ? ' · ' + customer.email : ''}</small></div></div></td>
            <td><span className="adm-phone">{customer.phone_display || customer.phone}</span></td>
            <td>{customer.city || <span className="adm-muted">—</span>}</td>
            <td><Link className="adm-link" href="/admin/enquiries">{customer.enquiries}</Link></td>
            <td><Link className="adm-link" href="/admin/orders">{customer.orders}</Link></td>
            <td><strong>{money(customer.confirmed_value)}</strong></td>
            <td><span className="adm-muted small">{customer.first_enquiry ? dateShort(customer.first_enquiry) : '—'}</span></td>
            <td><span className="adm-muted small">{dateShort(customer.last_activity_at)}</span></td>
            <td className="align-right"><div className="adm-row-actions">
              <button type="button" className="adm-icon-btn" title="View customer" onClick={() => setSelected(customer.id)}><Eye size={15} /></button>
              <a className="adm-icon-btn" title="Contact on WhatsApp" href={whatsappContact(customer.phone, 'Hello ' + customer.name + ', this is LaxmanRekha Accessories.')} target="_blank" rel="noreferrer"><MessageCircle size={15} /></a>
              <button type="button" className="adm-icon-btn" title="Open details to edit" onClick={() => setSelected(customer.id)}><Edit3 size={15} /></button>
            </div></td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState icon={Users} title="No customers found" text="Customer records are created automatically when someone submits an enquiry." />}
      <Pagination page={page} pages={pages} total={total} params={params} />
    </section>
    {selected && <CustomerDetail id={selected} onClose={() => setSelected(null)} />}
  </Admin>;
}
