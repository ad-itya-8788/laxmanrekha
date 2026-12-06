import { Router } from 'express';
import { db, transaction } from '../db.js';
import { resolveRange } from '../queries/analytics.js';
import { uniqueOrderNumber, syncOrderStock } from '../orders.js';
import { getSettings } from '../settings.js';
import { sendEnquiryEmailNow } from '../email-outbox.js';
import { csv, field, idNumber, jsonError, pageNumber, perPage, sendCsv } from '../utils.js';

export const enquiriesAdmin = Router();
const statuses = ['new', 'contacted', 'interested', 'confirmed', 'cancelled', 'closed'];
const sources = ['product_page', 'quick_view', 'product_card', 'bag', 'general', 'header', 'footer', 'sticky_bar', 'whatsapp_checkout', 'product_details'];

function enquirySql(range, filters) {
  const values = [range.start, range.end, filters.search, filters.status, filters.source];
  const where = `WHERE e.created_at >= $1 AND e.created_at < $2
    AND ($3 = '' OR e.reference ILIKE '%' || $3 || '%' OR c.name ILIKE '%' || $3 || '%' OR c.phone ILIKE '%' || $3 || '%'
      OR EXISTS (SELECT 1 FROM enquiry_items s WHERE s.enquiry_id = e.id AND s.product_name ILIKE '%' || $3 || '%'))
    AND ($4 = '' OR e.status = $4)
    AND ($5 = '' OR e.source = $5)`;
  return { values, where };
}

enquiriesAdmin.get('/enquiries', async (req, res) => {
  const range = resolveRange({ ...req.query, range: req.query.range || '30d' });
  const filters = {
    search: field(req.query.search).slice(0, 120),
    status: statuses.includes(req.query.status) ? req.query.status : '',
    source: sources.includes(req.query.source) ? req.query.source : '',
  };
  const page = pageNumber(req.query.page);
  const size = perPage(req.query.per_page, 15);
  const { values, where } = enquirySql(range, filters);
  const from = `FROM enquiries e JOIN customers c ON c.id = e.customer_id ${where}`;
  const total = (await db.query('SELECT count(*)::int AS total ' + from, values)).rows[0].total;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pages);
  const rows = (await db.query(
    `SELECT e.id, e.reference, e.status, e.source, e.subtotal_paise, e.total_paise, e.is_read,
       e.whatsapp_redirected_at, e.whatsapp_redirect_count, e.created_at, e.internal_notes,
       c.id AS customer_id, c.name AS customer_name, c.phone, c.city, c.email, c.address,
       (SELECT json_build_object('name', i.product_name, 'quantity', i.quantity, 'thumbnail', i.thumbnail_url,
          'slug', i.product_slug) FROM enquiry_items i WHERE i.enquiry_id = e.id ORDER BY i.id LIMIT 1) AS first_item,
       (SELECT count(*)::int FROM enquiry_items i WHERE i.enquiry_id = e.id) AS item_count,
       (SELECT count(*)::int FROM orders o WHERE o.enquiry_id = e.id) AS order_count,
       (SELECT o.order_number FROM orders o WHERE o.enquiry_id = e.id LIMIT 1) AS order_number
     ${from} ORDER BY e.created_at DESC LIMIT $6 OFFSET $7`,
    [...values, size, (current - 1) * size],
  )).rows;
  const stats = (await db.query(
    `SELECT count(*)::int AS total,
       (count(*) FILTER (WHERE e.status = 'new'))::int AS new_count,
       (count(*) FILTER (WHERE e.status = 'contacted'))::int AS contacted,
       (count(*) FILTER (WHERE e.status = 'interested'))::int AS interested,
       (count(*) FILTER (WHERE e.status = 'confirmed'))::int AS confirmed,
       (count(*) FILTER (WHERE e.status = 'cancelled'))::int AS cancelled,
       (count(*) FILTER (WHERE e.status = 'closed'))::int AS closed,
       (count(*) FILTER (WHERE NOT e.is_read))::int AS unread,
       (count(*) FILTER (WHERE e.whatsapp_redirected_at IS NOT NULL))::int AS redirected,
       coalesce(sum(e.total_paise), 0)::bigint AS value
     FROM enquiries e WHERE e.created_at >= $1 AND e.created_at < $2`,
    [range.start, range.end],
  )).rows[0];
  res.page('Admin/Enquiries', { enquiries: rows, page: current, pages, total, filters, range, stats, sources });
});

enquiriesAdmin.get('/api/enquiries/:id', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Enquiry unavailable.');
  const enquiry = (await db.query(
    `SELECT e.*, c.name AS customer_name, c.phone, c.email, c.city, c.address,
       c.id AS customer_id, c.created_at AS customer_since
     FROM enquiries e JOIN customers c ON c.id = e.customer_id WHERE e.id = $1`, [id],
  )).rows[0];
  if (!enquiry) return jsonError(res, 404, 'Enquiry unavailable.');
  const [items, order, emails] = await Promise.all([
    db.query('SELECT * FROM enquiry_items WHERE enquiry_id = $1 ORDER BY id', [id]),
    db.query('SELECT id, order_number, status, payment_status, total_paise FROM orders WHERE enquiry_id = $1', [id]),
    db.query(    `SELECT email_type, recipient, status, attempts, created_at, updated_at, next_attempt_at, locked_at,
       sent_at, last_error, delivery_log FROM email_outbox WHERE enquiry_id = $1`, [id]),
  ]);
  res.json({ ok: true, enquiry, items: items.rows, order: order.rows[0] ?? null, emails: emails.rows });
});

enquiriesAdmin.post('/enquiries/:id/emails/:type/send', async (req, res) => {
  const id = idNumber(req.params.id);
  const type = req.params.type;
  if (!id || !['owner', 'customer'].includes(type)) return jsonError(res, 404, 'Email unavailable.');
  const result = await sendEnquiryEmailNow(id, type, req.body?.resend === true);
  if (result.error) return jsonError(res, result.status, result.error);
  if (!result.email) return jsonError(res, 404, 'Email unavailable.');
  res.json({ ok: true, email: result.email });
});

enquiriesAdmin.post('/enquiries/:id/read', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Enquiry unavailable.');
  await db.query('UPDATE enquiries SET is_read = true WHERE id = $1', [id]);
  res.json({ ok: true });
});

enquiriesAdmin.post('/enquiries/:id', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Enquiry unavailable.');
  const body = req.body ?? {};
  const updates = [];
  const values = [];
  if (body.status !== undefined) {
    if (!statuses.includes(body.status)) return jsonError(res, 422, 'Choose a valid enquiry status.');
    values.push(body.status);
    updates.push('status = $' + values.length);
  }
  if (body.internal_notes !== undefined) {
    values.push(field(body.internal_notes).slice(0, 4000));
    updates.push('internal_notes = $' + values.length);
  }
  if (!updates.length) return jsonError(res, 422, 'There is nothing to update.');
  values.push(id);
  const result = await db.query(
    `UPDATE enquiries SET ${updates.join(', ')}, is_read = true, updated_at = now() WHERE id = $${values.length} RETURNING id`,
    values,
  );
  if (!result.rowCount) return jsonError(res, 404, 'Enquiry unavailable.');
  res.json({ ok: true, message: 'Enquiry updated.' });
});

enquiriesAdmin.post('/enquiries/:id/convert', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Enquiry unavailable.');
  try {
    const settings = await getSettings();
    const result = await transaction(async client => {
      const enquiry = (await client.query(
        `SELECT e.*, c.name AS customer_name, c.phone, c.city, c.address FROM enquiries e
         JOIN customers c ON c.id = e.customer_id WHERE e.id = $1 FOR UPDATE`, [id],
      )).rows[0];
      if (!enquiry) throw Object.assign(new Error('Enquiry unavailable.'), { status: 404 });
      if (enquiry.status === 'cancelled' || enquiry.status === 'closed') {
        throw Object.assign(new Error('Reopen this enquiry before converting it to an order.'), { status: 409 });
      }
      const existing = (await client.query('SELECT id, order_number FROM orders WHERE enquiry_id = $1', [id])).rows[0];
      if (existing) throw Object.assign(new Error('This enquiry is already linked to order ' + existing.order_number + '.'), { status: 409 });
      const items = (await client.query('SELECT * FROM enquiry_items WHERE enquiry_id = $1 ORDER BY id', [id])).rows;
      if (!items.length) throw Object.assign(new Error('Add products to the enquiry before converting it.'), { status: 409 });

      const subtotal = items.reduce((sum, item) => sum + item.line_total_paise, 0);
      const delivery = settings.free_delivery_threshold_paise > 0 && subtotal >= settings.free_delivery_threshold_paise
        ? 0 : settings.delivery_charge_paise;
      const total = subtotal + delivery;
      if (total > 2147483647) throw Object.assign(new Error('The order exceeds the maximum supported amount.'), { status: 422 });
      const orderNumber = await uniqueOrderNumber(client);
      const order = (await client.query(
        `INSERT INTO orders (order_number, customer_id, enquiry_id, status, payment_status, subtotal_paise,
           discount_paise, delivery_paise, total_paise, paid_paise, payment_method, shipping_name, shipping_phone,
           shipping_address, shipping_city, internal_notes)
         VALUES ($1,$2,$3,'pending','unpaid',$4,0,$5,$6,0,'whatsapp',$7,$8,$9,$10,$11)
         RETURNING id, order_number, total_paise`,
        [orderNumber, enquiry.customer_id, id, subtotal, delivery, total, enquiry.customer_name,
          enquiry.phone, enquiry.address ?? '', enquiry.city ?? '', 'Created from enquiry ' + enquiry.reference],
      )).rows[0];
      for (const item of items) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, product_name, product_slug, thumbnail_url,
             quantity, unit_price_paise, line_total_paise) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [order.id, item.product_id, item.product_name, item.product_slug, item.thumbnail_url,
            item.quantity, item.unit_price_paise, item.line_total_paise],
        );
      }
      await client.query("UPDATE enquiries SET status = 'confirmed', is_read = true, updated_at = now() WHERE id = $1", [id]);
      await syncOrderStock(client, order.id);
      return order;
    });
    res.json({ ok: true, order: result, message: 'Order ' + result.order_number + ' created.' });
  } catch (error) {
    if (error.status) return jsonError(res, error.status, error.message);
    console.error('Convert enquiry failed:', error);
    jsonError(res, 500, 'The order could not be created.');
  }
});

enquiriesAdmin.post('/enquiries/:id/delete', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Enquiry unavailable.');
  const order = (await db.query('SELECT order_number FROM orders WHERE enquiry_id = $1', [id])).rows[0];
  if (order) return jsonError(res, 409, 'This enquiry is linked to order ' + order.order_number + ' and cannot be deleted.');
  await db.query('DELETE FROM enquiries WHERE id = $1', [id]);
  res.json({ ok: true, message: 'Enquiry deleted.' });
});

enquiriesAdmin.get('/enquiries/export.csv', async (req, res) => {
  const range = resolveRange({ ...req.query, range: req.query.range || '30d' });
  const filters = {
    search: field(req.query.search).slice(0, 120),
    status: statuses.includes(req.query.status) ? req.query.status : '',
    source: sources.includes(req.query.source) ? req.query.source : '',
  };
  const { values, where } = enquirySql(range, filters);
  const rows = (await db.query(
    `SELECT e.reference, e.created_at, e.status, e.source, e.total_paise, e.whatsapp_redirect_count,
       e.whatsapp_redirected_at, c.name AS customer_name, c.phone, c.city, c.email, c.address,
       (SELECT string_agg(i.product_name || ' x' || i.quantity, '; ' ORDER BY i.id)
        FROM enquiry_items i WHERE i.enquiry_id = e.id) AS products
     FROM enquiries e JOIN customers c ON c.id = e.customer_id ${where}
     ORDER BY e.created_at DESC`,
    values,
  )).rows;
  sendCsv(res, 'laxmanrekha-enquiries.csv', csv(rows, [
    { label: 'Reference', value: row => row.reference },
    { label: 'Created', value: row => row.created_at?.toISOString?.() ?? '' },
    { label: 'Status', value: row => row.status },
    { label: 'Source', value: row => row.source },
    { label: 'Customer', value: row => row.customer_name },
    { label: 'WhatsApp number', value: row => row.phone },
    { label: 'Address', value: row => row.address },
    { label: 'City', value: row => row.city },
    { label: 'Email', value: row => row.email },
    { label: 'Products', value: row => row.products },
    { label: 'Total (INR)', value: row => (row.total_paise / 100).toFixed(2) },
    { label: 'WhatsApp redirects', value: row => row.whatsapp_redirect_count },
    { label: 'Last redirect', value: row => row.whatsapp_redirected_at?.toISOString?.() ?? '' },
  ]));
});
