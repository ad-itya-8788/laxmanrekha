import React, { useEffect, useRef, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { toast } from 'sonner';
import {
  ArrowRight, CheckCircle2, Download, Eye, Mail, MessageCircle, MessageSquare, Package,
  Search, ShoppingBag, Trash2, Clock3, MousePointerClick, IndianRupee, Send, BellRing,
} from 'lucide-react';
import Admin from '../../layouts/Admin.jsx';
import {
  Badge, ConfirmDialog, DateRangeFilter, EmptyState, Field, Modal, PageHeader,
  Pagination, Skeleton, Spinner, StatCard,
} from '../../components/AdminUI.jsx';
import { adminApi, whatsappContact } from '../../lib/api.js';
import { dateTime, money, sourceLabel, statusTone, timeAgo } from '../../lib/format.js';

function whatsappMessage(enquiry, items) {
  const products = items.length
    ? items.map(item => item.product_name + ' × ' + item.quantity).join(', ')
    : 'a general enquiry';
  return 'Hello ' + enquiry.customer_name + ', this is LaxmanRekha Accessories.\n\nWe are following up on enquiry ' + enquiry.reference + ' for ' + products + '.\n\nPlease let us know if you would like to confirm your order and share delivery details.';
}

function EnquiryDetail({ id, focusEmail, onClose, onChanged }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retryingEmail, setRetryingEmail] = useState('');
  const [resendType, setResendType] = useState('');
  const emailSection = useRef(null);

  const load = async (markRead = false) => {
    try {
      const result = await adminApi('/admin/api/enquiries/' + id);
      setData(result);
      setNotes(result.enquiry.internal_notes || '');
      if (markRead && !result.enquiry.is_read) {
        await adminApi('/admin/enquiries/' + id + '/read', { method: 'POST', body: {} }).catch(() => {});
        onChanged?.();
      }
    } catch (error) {
      toast.error(error.message);
      onClose();
    } finally { setLoading(false); }
  };
  useEffect(() => { load(true); }, [id]);
  useEffect(() => {
    if (focusEmail && !loading) emailSection.current?.scrollIntoView({ block: 'start' });
  }, [focusEmail, loading]);

  const updateStatus = async status => {
    try {
      setStatusBusy(true);
      const result = await adminApi('/admin/enquiries/' + id, { method: 'POST', body: { status } });
      setData(current => ({ ...current, enquiry: { ...current.enquiry, status } }));
      toast.success(result.message);
      onChanged?.();
    } catch (error) { toast.error(error.message); } finally { setStatusBusy(false); }
  };
  const saveNotes = async () => {
    try {
      setSaving(true);
      const result = await adminApi('/admin/enquiries/' + id, { method: 'POST', body: { internal_notes: notes } });
      toast.success(result.message);
      setData(current => ({ ...current, enquiry: { ...current.enquiry, internal_notes: notes } }));
    } catch (error) { toast.error(error.message); } finally { setSaving(false); }
  };
  const convert = async () => {
    try {
      setBusy(true);
      const result = await adminApi('/admin/enquiries/' + id + '/convert', { method: 'POST', body: {} });
      toast.success(result.message);
      setConvertOpen(false);
      await load();
      onChanged?.();
    } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };
  const remove = async () => {
    try {
      setBusy(true);
      const result = await adminApi('/admin/enquiries/' + id + '/delete', { method: 'POST', body: {} });
      toast.success(result.message);
      setDeleteOpen(false);
      onClose();
      onChanged?.();
    } catch (error) { toast.error(error.message); } finally { setBusy(false); }
  };

  const sendEmailNow = async (type, resend = false) => {
    setRetryingEmail(type);
    try {
      const result = await adminApi('/admin/enquiries/' + id + '/emails/' + type + '/send', { method: 'POST', body: { resend } });
      setData(current => ({
        ...current,
        emails: [...current.emails.filter(email => email.email_type !== type), result.email],
      }));
      setResendType('');
      if (result.email.status === 'sent') toast.success('Accepted by the email server.');
      else if (result.email.status === 'failed') toast.error(result.email.last_error || 'Email delivery failed.');
      else toast.info('Email is queued for delivery or retry.');
    } catch (error) { toast.error(error.message); } finally { setRetryingEmail(''); }
  };

  const enquiry = data?.enquiry;
  const ownerRecipient = data?.emails?.find(email => email.email_type === 'owner')?.recipient;
  const customerRecipient = data?.emails?.find(email => email.email_type === 'customer')?.recipient;
  const sameInbox = ownerRecipient && customerRecipient && ownerRecipient.toLowerCase() === customerRecipient.toLowerCase();
  return <>
    <Modal open onClose={onClose} size="lg" title={loading ? 'Loading enquiry…' : enquiry?.reference}
      subtitle={enquiry ? enquiry.customer_name + ' · ' + dateTime(enquiry.created_at) : ''}
      footer={<>
        <button type="button" className="adm-btn ghost" onClick={onClose}>Close</button>
        {enquiry && !data.order && <button type="button" className="adm-btn secondary" onClick={() => setDeleteOpen(true)}><Trash2 size={15} /> Delete</button>}
        {enquiry && !data.order && <button type="button" className="adm-btn primary" onClick={() => setConvertOpen(true)}><ShoppingBag size={15} /> Convert to order</button>}
        {enquiry && data.order && <Link className="adm-btn primary" href="/admin/orders">View order {data.order.order_number}</Link>}
      </>}>
      {loading ? <Skeleton rows={6} /> : enquiry && <>
        <div className="adm-enquiry-top">
          <div className="adm-enquiry-customer">
            <span className="adm-avatar xl">{enquiry.customer_name?.slice(0, 2).toUpperCase()}</span>
            <div><strong>{enquiry.customer_name}</strong><small>{enquiry.phone}</small>
              {enquiry.email && <small>{enquiry.email}</small>}
              {enquiry.address && <small style={{ overflowWrap: 'anywhere', maxWidth: '360px' }}>Address: {enquiry.address}</small>}
              {!enquiry.address && enquiry.city && <small>City: {enquiry.city}</small>}
            </div>
            <a className="adm-btn tiny secondary" href={whatsappContact(enquiry.phone, whatsappMessage(enquiry, data.items))} target="_blank" rel="noreferrer"><MessageCircle size={14} /> WhatsApp</a>
          </div>
          <div className="adm-enquiry-status">
            <span>Status</span>
            <select value={enquiry.status} onChange={event => updateStatus(event.target.value)} disabled={statusBusy}>
              {['new', 'contacted', 'interested', 'confirmed', 'cancelled', 'closed'].map(status => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
            </select>
            {statusBusy && <Spinner />}
          </div>
        </div>

        <div className="adm-detail-grid">
          <div className="adm-detail-card"><span>Source</span><strong>{sourceLabel(enquiry.source)}</strong></div>
          <div className="adm-detail-card"><span>Enquiry value</span><strong>{money(enquiry.total_paise)}</strong></div>
          <div className="adm-detail-card"><span>WhatsApp redirect</span><strong>{enquiry.whatsapp_redirected_at ? enquiry.whatsapp_redirect_count + '× · ' + timeAgo(enquiry.whatsapp_redirected_at) : 'Not recorded'}</strong></div>
          <div className="adm-detail-card"><span>Linked order</span><strong>{data.order ? data.order.order_number : '—'}</strong></div>
        </div>

        <section>
          <h3 className="adm-section-title"><Package size={16} /> Requested products</h3>
          {data.items.length ? <div className="adm-table-wrap"><table className="adm-table compact">
            <thead><tr><th>Product</th><th>Quantity</th><th>Unit price</th><th>Line total</th></tr></thead>
            <tbody>{data.items.map(item => <tr key={item.id}>
              <td><div className="adm-product-cell">{item.thumbnail_url ? <img src={item.thumbnail_url} alt="" /> : <span className="adm-thumb-fallback"><Package size={14} /></span>}<strong>{item.product_name}</strong></div></td>
              <td>{item.quantity}</td><td>{money(item.unit_price_paise)}</td><td><strong>{money(item.line_total_paise)}</strong></td>
            </tr>)}</tbody>
          </table></div> : <p className="adm-muted">This is a general enquiry without a selected product.</p>}
        </section>

        <section ref={emailSection}>
          <h3 className="adm-section-title"><Send size={16} /> Email delivery</h3>
          {sameInbox && <p className="adm-muted small">The owner alert and customer acknowledgement for this enquiry went to the same address.</p>}
          <div className="adm-detail-grid">
          {['owner', 'customer'].map(type => {
            const email = data.emails.find(entry => entry.email_type === type);
            const status = { pending: 'Pending', processing: 'Sending', sent: 'Accepted by SMTP', failed: 'Failed' }[email?.status];
            const staleProcessing = email?.status === 'processing' && email.locked_at
              && Date.now() - Date.parse(email.locked_at) >= 5 * 60 * 1000;
            return <div className="adm-detail-card" key={type}>
              <span>{type === 'owner' ? 'Owner email' : 'Customer email'}</span>
              <strong>{status || 'No email queued'}</strong>
              {email?.recipient && <small style={{ overflowWrap: 'anywhere' }}>{email.recipient}</small>}
              {email && <small>Attempts {email.attempts}{email.sent_at ? ' · ' + dateTime(email.sent_at) : ''}</small>}
              {email?.last_error && <small role="status">{email.last_error}</small>}
              {email?.status === 'pending' && email.attempts > 0 && <small>Next attempt {dateTime(email.next_attempt_at)}</small>}
              {email?.delivery_log?.length > 0 && <details>
                <summary>Delivery log</summary>
                <ul>{email.delivery_log.map((entry, index) => <li key={index}><small>
                  {dateTime(entry.at)} · Attempt {entry.attempt} · {entry.status === 'sent' ? 'Accepted' : entry.status}
                  {entry.reason && ' · ' + entry.reason}
                </small></li>)}</ul>
              </details>}
              {staleProcessing && <small>The delivery attempt appears interrupted.</small>}
              {!email && type === 'customer' && !enquiry.email && <small>No customer email address is saved.</small>}
              {(type === 'owner' || Boolean(enquiry.email)) && (!email || email.status !== 'processing' || staleProcessing) &&
                <button type="button" className="adm-btn tiny secondary"
                  disabled={Boolean(retryingEmail)} onClick={() => email?.status === 'sent' ? setResendType(type) : sendEmailNow(type)}>
                  {retryingEmail === type ? 'Sending…' : email?.status === 'sent' ? 'Resend email' : staleProcessing ? 'Retry delivery' : 'Send now'}
                </button>}
            </div>;
          })}
          </div>
        </section>

        <section>
          <h3 className="adm-section-title"><MessageSquare size={16} /> Internal notes</h3>
          <textarea className="adm-notes" rows={4} value={notes} maxLength={4000} onChange={event => setNotes(event.target.value)} placeholder="Add follow-up notes visible only to the admin team." />
          <div className="adm-inline-actions"><button type="button" className="adm-btn secondary" onClick={saveNotes} disabled={saving}>{saving ? <Spinner /> : <Send size={15} />} Save notes</button><span className="adm-muted small">{notes.length}/4000</span></div>
        </section>

        <div className="adm-timeline">
          <span><Clock3 size={14} /> Created {dateTime(enquiry.created_at)}</span>
          {enquiry.whatsapp_redirected_at && <span><MousePointerClick size={14} /> WhatsApp redirect recorded {timeAgo(enquiry.whatsapp_redirected_at)}</span>}
          <span className="adm-muted small">A redirect is not proof the customer sent the message. Confirmation remains manual.</span>
        </div>
      </>}
    </Modal>
    <ConfirmDialog open={Boolean(resendType)} onClose={() => setResendType('')} onConfirm={() => sendEmailNow(resendType, true)}
      busy={Boolean(retryingEmail)} title="Resend this email?" confirmLabel="Resend email" danger={false}
      text="The email server already accepted an earlier copy. This sends another copy to the recorded recipient." />
    <ConfirmDialog open={convertOpen} onClose={() => setConvertOpen(false)} onConfirm={convert} busy={busy}
      title="Convert enquiry to order?" confirmLabel="Create order" danger={false}
      text={enquiry ? 'An order will be created for ' + enquiry.customer_name + ' using the saved product snapshots. You can edit shipping details and payment after conversion.' : ''} />
    <ConfirmDialog open={deleteOpen} onClose={() => setDeleteOpen(false)} onConfirm={remove} busy={busy}
      title="Delete enquiry?" confirmLabel="Delete enquiry"
      text="This removes the enquiry and its product snapshots. The customer record is kept. This cannot be undone." />
  </>;
}

export default function Enquiries({ enquiries, page, pages, total, filters, range, stats, sources }) {
  const [search, setSearch] = useState(filters.search);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const params = { search, status: filters.status, source: filters.source, range: range.range, from: range.from, to: range.to };
  const apply = (next = {}) => {
    const query = new URLSearchParams(Object.entries({ ...params, ...next }).filter(([, value]) => value !== '' && value != null));
    router.get('/admin/enquiries', Object.fromEntries(query), {
      preserveState: true, preserveScroll: true,
      onStart: () => setLoading(true), onFinish: () => setLoading(false),
    });
  };
  const openEnquiry = (id, focusEmail = false) => setSelected({ id, focusEmail });
  return <Admin>
    <PageHeader title="Enquiries" eyebrow="Sales" subtitle="Customer requests captured before WhatsApp, with full product snapshots."
      actions={<a className="adm-btn secondary" href={'/admin/enquiries/export.csv?' + new URLSearchParams({ search, status: filters.status, source: filters.source, range: range.range })}><Download size={16} /> Export CSV</a>} />

    <section className="adm-stat-grid compact">
      <StatCard small label="Total enquiries" value={stats.total} icon={MessageSquare} tone="burgundy" hint={range.label} />
      <StatCard small label="New" value={stats.new_count} icon={BellRing} tone="gold" />
      <StatCard small label="Contacted" value={stats.contacted} icon={Send} tone="blue" />
      <StatCard small label="Interested" value={stats.interested} icon={CheckCircle2} tone="violet" />
      <StatCard small label="Confirmed" value={stats.confirmed} icon={CheckCircle2} tone="green" />
      <StatCard small label="WhatsApp redirected" value={stats.redirected} icon={MousePointerClick} tone="green" />
      <StatCard small label="Unread" value={stats.unread} icon={BellRing} tone="red" />
      <StatCard small label="Enquiry value" value={stats.value} icon={IndianRupee} tone="gold" format={value => money(value)} />
    </section>

    <section className="adm-card">
      <div className="adm-toolbar">
        <form className="adm-search" onSubmit={event => { event.preventDefault(); apply({ page: '' }); }}>
          <Search size={16} /><input type="search" placeholder="Search reference, customer or product…" value={search} onChange={event => setSearch(event.target.value)} />
          {loading && <Spinner />}
        </form>
        <select value={filters.status} onChange={event => apply({ status: event.target.value, page: '' })} aria-label="Filter by enquiry status">
          <option value="">All statuses</option>
          {['new', 'contacted', 'interested', 'confirmed', 'cancelled', 'closed'].map(status => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
        </select>
        <select value={filters.source} onChange={event => apply({ source: event.target.value, page: '' })} aria-label="Filter by source">
          <option value="">All sources</option>
          {sources.map(source => <option key={source} value={source}>{sourceLabel(source)}</option>)}
        </select>
        <DateRangeFilter range={range} params={{ search, status: filters.status, source: filters.source }} />
      </div>

      {loading ? <Skeleton rows={7} /> : enquiries.length ? <div className="adm-table-wrap">
        <table className="adm-table enquiries-table">
          <thead><tr>
            <th>Reference</th><th>Customer</th><th>Product</th><th>Qty</th><th>Total</th>
            <th>Source</th><th>WhatsApp</th><th>Status</th><th>Created</th><th className="align-right">Actions</th>
          </tr></thead>
          <tbody>{enquiries.map((enquiry, index) => <tr key={enquiry.id} className={!enquiry.is_read ? 'unread-row' : ''} style={{ animationDelay: index * 18 + 'ms' }}>
            <td><button type="button" className="adm-ref" onClick={() => openEnquiry(enquiry.id)}>{!enquiry.is_read && <i />}{enquiry.reference}</button></td>
            <td><div className="adm-product-cell"><span className="adm-avatar">{enquiry.customer_name?.slice(0, 2).toUpperCase()}</span>
              <div><strong>{enquiry.customer_name}</strong><small>{enquiry.phone}</small></div></div></td>
            <td><div className="adm-product-cell compact">
              {enquiry.first_item?.thumbnail ? <img src={enquiry.first_item.thumbnail} alt="" /> : <span className="adm-thumb-fallback"><Package size={14} /></span>}
              <div><strong>{enquiry.first_item?.name || 'General enquiry'}</strong>{enquiry.item_count > 1 && <small>+{enquiry.item_count - 1} more</small>}</div>
            </div></td>
            <td>{enquiry.first_item?.quantity ?? '—'}</td>
            <td><strong>{money(enquiry.total_paise)}</strong></td>
            <td><span className="adm-muted small">{sourceLabel(enquiry.source)}</span></td>
            <td>{enquiry.whatsapp_redirected_at ? <Badge tone="green" dot>Redirected</Badge> : <Badge tone="grey">Not recorded</Badge>}</td>
            <td><Badge tone={statusTone(enquiry.status)} dot>{enquiry.status}</Badge>{enquiry.order_count > 0 && <small className="adm-order-link">{enquiry.order_number}</small>}</td>
            <td><span className="adm-muted small">{timeAgo(enquiry.created_at)}</span></td>
            <td className="align-right"><div className="adm-row-actions">
              <button type="button" className="adm-btn tiny secondary" title="Email delivery"
                onClick={() => openEnquiry(enquiry.id, true)}><Mail size={14} /> Email</button>
              <button type="button" className="adm-icon-btn" title="View enquiry" onClick={() => openEnquiry(enquiry.id)}><Eye size={15} /></button>
              <a className="adm-icon-btn" title="Contact on WhatsApp" target="_blank" rel="noreferrer"
                href={whatsappContact(enquiry.phone, 'Hello ' + enquiry.customer_name + ', this is LaxmanRekha Accessories. We are following up on enquiry ' + enquiry.reference + '.')}><MessageCircle size={15} /></a>
            </div></td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState icon={MessageSquare} title="No enquiries found" text="Customer enquiries submitted from the storefront will appear here automatically." />}
      <Pagination page={page} pages={pages} total={total} params={params} />
    </section>
    {selected && <EnquiryDetail id={selected.id} focusEmail={selected.focusEmail}
      onClose={() => setSelected(null)} onChanged={() => router.reload({ preserveScroll: true })} />}
  </Admin>;
}
