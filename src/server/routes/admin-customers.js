import { Router } from 'express';
import { db, transaction } from '../db.js';
import { resolveRange } from '../queries/analytics.js';
import { normalizePhone, phoneDisplay } from '../phone.js';
import { csv, field, idNumber, jsonError, pageNumber, perPage, sendCsv, validEmail } from '../utils.js';

export const customersAdmin = Router();

function customerSql(range, search) {
  const values = [range.start, range.end, search];
  return {
    values,
    withSql: `WITH enq AS (
        SELECT customer_id, count(*)::int AS enquiries, min(created_at) AS first_enquiry
        FROM enquiries GROUP BY customer_id
      ), ord AS (
        SELECT customer_id, count(*)::int AS orders,
          coalesce(sum(total_paise) FILTER (WHERE status IN ('confirmed','packed','shipped','delivered')), 0)::bigint AS confirmed_value
        FROM orders GROUP BY customer_id
      )`,
    fromSql: `FROM customers c
      LEFT JOIN enq ON enq.customer_id = c.id
      LEFT JOIN ord ON ord.customer_id = c.id
      WHERE c.created_at >= $1 AND c.created_at < $2
        AND ($3 = '' OR c.name ILIKE '%' || $3 || '%' OR c.phone ILIKE '%' || $3 || '%'
          OR coalesce(c.email, '') ILIKE '%' || $3 || '%' OR coalesce(c.city, '') ILIKE '%' || $3 || '%')`,
  };
}

customersAdmin.get('/customers', async (req, res) => {
  const range = resolveRange({ ...req.query, range: req.query.range || '30d' });
  const search = field(req.query.search).slice(0, 100);
  const page = pageNumber(req.query.page);
  const size = perPage(req.query.per_page, 15);
  const { withSql, fromSql, values } = customerSql(range, search);
  const total = (await db.query(`${withSql} SELECT count(*)::int AS total ${fromSql}`, values)).rows[0].total;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pages);
  const rows = (await db.query(
    `${withSql} SELECT c.id, c.name, c.phone, c.email, c.city, c.created_at, c.last_activity_at, c.anonymized_at,
       coalesce(enq.enquiries, 0)::int AS enquiries, coalesce(ord.orders, 0)::int AS orders,
       coalesce(ord.confirmed_value, 0)::bigint AS confirmed_value, enq.first_enquiry ${fromSql}
     ORDER BY c.last_activity_at DESC, c.id DESC LIMIT $4 OFFSET $5`,
    [...values, size, (current - 1) * size],
  )).rows;
  const stats = (await db.query(
    `SELECT count(*)::int AS total,
       (count(*) FILTER (WHERE created_at >= $1 AND created_at < $2))::int AS new_customers,
       (count(*) FILTER (WHERE last_activity_at >= $1 AND last_activity_at < $2))::int AS active_customers,
       (SELECT count(DISTINCT customer_id) FROM orders WHERE status IN ('confirmed','packed','shipped','delivered'))::int AS buyers,
       (SELECT coalesce(sum(total_paise) FILTER (WHERE status IN ('confirmed','packed','shipped','delivered')), 0)::bigint FROM orders)::bigint AS revenue
     FROM customers WHERE anonymized_at IS NULL`,
    [range.start, range.end],
  )).rows[0];
  res.page('Admin/Customers', {
    customers: rows.map(row => ({ ...row, phone_display: phoneDisplay(row.phone) })),
    page: current, pages, total, filters: { search }, range, stats,
  });
});

customersAdmin.get('/api/customers/:id', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Customer unavailable.');
  const customer = (await db.query(
    `SELECT c.*,
       (SELECT count(*)::int FROM enquiries WHERE customer_id = c.id) AS enquiries,
       (SELECT count(*)::int FROM orders WHERE customer_id = c.id) AS orders,
       (SELECT coalesce(sum(total_paise) FILTER (WHERE status IN ('confirmed','packed','shipped','delivered')), 0)::bigint FROM orders WHERE customer_id = c.id) AS confirmed_value,
       (SELECT min(created_at) FROM enquiries WHERE customer_id = c.id) AS first_enquiry
     FROM customers c WHERE c.id = $1`, [id],
  )).rows[0];
  if (!customer) return jsonError(res, 404, 'Customer unavailable.');
  const [enquiries, orders] = await Promise.all([
    db.query(`SELECT e.id, e.reference, e.status, e.source, e.total_paise, e.created_at, e.is_read,
        (SELECT json_build_object('name', i.product_name, 'quantity', i.quantity)
          FROM enquiry_items i WHERE i.enquiry_id = e.id ORDER BY i.id LIMIT 1) AS first_item
      FROM enquiries e WHERE e.customer_id = $1 ORDER BY e.created_at DESC LIMIT 50`, [id]),
    db.query(`SELECT o.id, o.order_number, o.status, o.payment_status, o.total_paise, o.created_at,
        (SELECT count(*)::int FROM order_items oi WHERE oi.order_id = o.id) AS item_count
      FROM orders o WHERE o.customer_id = $1 ORDER BY o.created_at DESC LIMIT 50`, [id]),
  ]);
  res.json({
    ok: true,
    customer: { ...customer, phone_display: phoneDisplay(customer.phone) },
    enquiries: enquiries.rows,
    orders: orders.rows,
  });
});

customersAdmin.post('/customers/:id', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Customer unavailable.');
  const body = req.body ?? {};
  const name = field(body.name).slice(0, 120);
  const phone = normalizePhone(body.phone);
  const email = field(body.email).toLowerCase();
  const city = field(body.city).slice(0, 80);
  const errors = {};
  if (name.length < 2) errors.name = 'Enter the customer name.';
  if (!phone) errors.phone = 'Enter a valid WhatsApp number.';
  if (!validEmail(email)) errors.email = 'Enter a valid email or leave it blank.';
  if (Object.keys(errors).length) return jsonError(res, 422, 'Please check the customer details.', errors);
  try {
    const result = await db.query(
      `UPDATE customers SET name=$1, phone=$2, email=$3, city=$4, updated_at=now(), last_activity_at=now()
       WHERE id=$5 AND anonymized_at IS NULL RETURNING id`,
      [name, phone, email || null, city || null, id],
    );
    if (!result.rowCount) return jsonError(res, 404, 'Customer unavailable.');
    res.json({ ok: true, message: 'Customer updated.' });
  } catch (error) {
    if (error.code === '23505') return jsonError(res, 409, 'Another customer already uses this WhatsApp number.', { phone: 'This number belongs to another customer.' });
    console.error(error);
    jsonError(res, 500, 'The customer could not be updated.');
  }
});

customersAdmin.post('/customers/:id/anonymize', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Customer unavailable.');
  await transaction(async client => {
    await client.query(
      `UPDATE customers SET name = 'Deleted customer', phone = 'deleted-' || id || '-' || floor(random() * 1000000)::text,
         email = NULL, city = NULL, anonymized_at = now(), updated_at = now(), last_activity_at = now()
       WHERE id = $1`, [id],
    );
    await client.query(
      `DELETE FROM email_outbox j USING enquiries e WHERE j.enquiry_id = e.id AND e.customer_id = $1`, [id],
    );
  });
  res.json({ ok: true, message: 'Customer personal details anonymized.' });
});

customersAdmin.post('/customers/:id/delete', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Customer unavailable.');
  const orders = (await db.query('SELECT count(*)::int AS count FROM orders WHERE customer_id = $1', [id])).rows[0].count;
  if (orders) return jsonError(res, 409, 'This customer has ' + orders + ' order(s). Anonymize the customer instead to keep accounting records.');
  await db.query('DELETE FROM enquiries WHERE customer_id = $1', [id]);
  await db.query('DELETE FROM customers WHERE id = $1', [id]);
  res.json({ ok: true, message: 'Customer and enquiry data deleted.' });
});

customersAdmin.get('/customers/export.csv', async (req, res) => {
  const range = resolveRange({ ...req.query, range: req.query.range || '30d' });
  const search = field(req.query.search).slice(0, 100);
  const { withSql, fromSql, values } = customerSql(range, search);
  const rows = (await db.query(
    `${withSql} SELECT c.id, c.name, c.phone, c.email, c.city, c.created_at, c.last_activity_at,
       coalesce(enq.enquiries, 0)::int AS enquiries, coalesce(ord.orders, 0)::int AS orders,
       coalesce(ord.confirmed_value, 0)::bigint AS confirmed_value, enq.first_enquiry ${fromSql}
     ORDER BY c.last_activity_at DESC, c.id DESC`,
    values,
  )).rows;
  sendCsv(res, 'laxmanrekha-customers.csv', csv(rows, [
    { label: 'Customer ID', value: row => row.id },
    { label: 'Full name', value: row => row.name },
    { label: 'WhatsApp number', value: row => phoneDisplay(row.phone) },
    { label: 'Email', value: row => row.email },
    { label: 'City', value: row => row.city },
    { label: 'Total enquiries', value: row => row.enquiries },
    { label: 'Total orders', value: row => row.orders },
    { label: 'Confirmed purchase value (INR)', value: row => (row.confirmed_value / 100).toFixed(2) },
    { label: 'First enquiry', value: row => row.first_enquiry?.toISOString?.() ?? '' },
    { label: 'Last activity', value: row => row.last_activity_at?.toISOString?.() ?? '' },
  ]));
});
