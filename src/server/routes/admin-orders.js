import { Router } from 'express';
import { db, transaction } from '../db.js';
import { resolveRange } from '../queries/analytics.js';
import { thumbnailSql } from '../queries/products.js';
import { syncOrderStock } from '../orders.js';
import { field, idNumber, integer, jsonError, orderRank, pageNumber, perPage, toPaise } from '../utils.js';

export const ordersAdmin = Router();
const statuses = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];
const payments = ['unpaid', 'partially_paid', 'paid', 'refunded'];
const maxAmount = 2147483647;

function orderAmount(value, label) {
  const text = typeof value === 'number' ? String(value) : field(value);
  const paise = toPaise(text);
  if (!/^(?:\d{1,9})(?:\.\d{1,2})?$/.test(text || '0') || paise > maxAmount) {
    throw Object.assign(new Error('Enter a valid ' + label + ' amount.'), { status: 422 });
  }
  return paise;
}

function orderSql(range, filters) {
  const values = [range.start, range.end, filters.search, filters.status, filters.payment];
  const where = `WHERE o.created_at >= $1 AND o.created_at < $2
    AND ($3 = '' OR o.order_number ILIKE '%' || $3 || '%' OR c.name ILIKE '%' || $3 || '%'
      OR c.phone ILIKE '%' || $3 || '%' OR o.tracking_number ILIKE '%' || $3 || '%')
    AND ($4 = '' OR o.status = $4)
    AND ($5 = '' OR o.payment_status = $5)`;
  return { values, where };
}

ordersAdmin.get('/orders', async (req, res) => {
  const range = resolveRange({ ...req.query, range: req.query.range || '30d' });
  const filters = {
    search: field(req.query.search).slice(0, 120),
    status: statuses.includes(req.query.status) ? req.query.status : '',
    payment: payments.includes(req.query.payment) ? req.query.payment : '',
  };
  const page = pageNumber(req.query.page);
  const size = perPage(req.query.per_page, 15);
  const { values, where } = orderSql(range, filters);
  const from = `FROM orders o JOIN customers c ON c.id = o.customer_id ${where}`;
  const [countResult, statsResult] = await Promise.all([
    db.query('SELECT count(*)::int AS total ' + from, values),
    db.query(`SELECT count(*)::int AS total,
       (count(*) FILTER (WHERE status = 'pending'))::int AS pending,
       (count(*) FILTER (WHERE status = 'confirmed'))::int AS confirmed,
       (count(*) FILTER (WHERE status = 'packed'))::int AS packed,
       (count(*) FILTER (WHERE status = 'shipped'))::int AS shipped,
       (count(*) FILTER (WHERE status = 'delivered'))::int AS delivered,
       (count(*) FILTER (WHERE status = 'cancelled'))::int AS cancelled,
       coalesce(sum(total_paise) FILTER (WHERE status IN ('confirmed','packed','shipped','delivered')), 0)::bigint AS revenue,
       coalesce(sum(paid_paise), 0)::bigint AS collected
     FROM orders WHERE created_at >= $1 AND created_at < $2`, [range.start, range.end]),
  ]);
  const total = countResult.rows[0].total;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pages);
  const rows = (await db.query(
    `SELECT o.id, o.order_number, o.status, o.payment_status, o.subtotal_paise, o.delivery_paise,
       o.discount_paise, o.total_paise, o.paid_paise, o.tracking_number, o.created_at, o.stock_deducted,
       c.name AS customer_name, c.phone, c.city,
       (SELECT count(*)::int FROM order_items i WHERE i.order_id = o.id) AS item_count
     ${from} ORDER BY o.created_at DESC, o.id DESC LIMIT $6 OFFSET $7`,
    [...values, size, (current - 1) * size],
  )).rows;
  res.page('Admin/Orders', { orders: rows, page: current, pages, total, filters, range, stats: statsResult.rows[0] });
});

ordersAdmin.get('/api/orders/:id', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Order unavailable.');
  const order = (await db.query(
    `SELECT o.*, c.name AS customer_name, c.phone, c.email, c.city,
       e.reference AS enquiry_reference
     FROM orders o JOIN customers c ON c.id = o.customer_id
     LEFT JOIN enquiries e ON e.id = o.enquiry_id WHERE o.id = $1`, [id],
  )).rows[0];
  if (!order) return jsonError(res, 404, 'Order unavailable.');
  const [items, products] = await Promise.all([
    db.query('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [id]),
    order.stock_deducted ? { rows: [] } : db.query(
      `SELECT p.id, p.name, p.slug, p.price_paise, ${thumbnailSql} FROM products p ORDER BY p.name, p.id`,
    ),
  ]);
  res.json({ ok: true, order, items: items.rows, products: products.rows });
});

ordersAdmin.post('/orders/:id', async (req, res) => {
  const id = idNumber(req.params.id);
  if (!id) return jsonError(res, 404, 'Order unavailable.');
  const body = req.body ?? {};
  try {
    const message = await transaction(async client => {
      const current = (await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id])).rows[0];
      if (!current) throw Object.assign(new Error('Order unavailable.'), { status: 404 });

      const status = body.status === undefined ? current.status : body.status;
      const paymentStatus = body.payment_status === undefined ? current.payment_status : body.payment_status;
      if (!statuses.includes(status)) throw Object.assign(new Error('Choose a valid order status.'), { status: 422 });
      if (!payments.includes(paymentStatus)) throw Object.assign(new Error('Choose a valid payment status.'), { status: 422 });

      let items = null;
      if (Array.isArray(body.items)) {
        if (current.stock_deducted) throw Object.assign(new Error('Stock has already been deducted. Revert the order status before editing items.'), { status: 409 });
        if (body.items.length > 50) throw Object.assign(new Error('An order supports up to 50 line items.'), { status: 422 });
        items = body.items.map(item => {
          const quantity = integer(item?.quantity, 1, 100000, 0);
          const price = orderAmount(item?.unit_price, 'unit price');
          const name = field(item?.product_name).slice(0, 200);
          if (!quantity || !name) throw Object.assign(new Error('Each order item needs a name and quantity.'), { status: 422 });
          return {
            product_id: idNumber(item.product_id) || null,
            product_name: name,
            product_slug: field(item.product_slug).slice(0, 140) || null,
            thumbnail_url: field(item.thumbnail_url).slice(0, 1000) || null,
            quantity, unit_price_paise: price, line_total_paise: price * quantity,
          };
        });
        if (!items.length) throw Object.assign(new Error('An order needs at least one item.'), { status: 422 });
      }

      const subtotal = items ? items.reduce((sum, item) => sum + item.line_total_paise, 0) : current.subtotal_paise;
      const discount = body.discount === undefined ? current.discount_paise : orderAmount(body.discount, 'discount');
      const delivery = body.delivery_charge === undefined ? current.delivery_paise : orderAmount(body.delivery_charge, 'delivery');
      if (discount > subtotal) throw Object.assign(new Error('Discount cannot exceed the subtotal.'), { status: 422 });
      const total = subtotal - discount + delivery;
      if (subtotal > maxAmount || total > maxAmount) {
        throw Object.assign(new Error('The order exceeds the maximum supported amount.'), { status: 422 });
      }
      let paid = body.paid === undefined ? current.paid_paise : orderAmount(body.paid, 'payment');
      if (paymentStatus === 'paid') paid = total;
      if (paymentStatus === 'unpaid') paid = 0;
      if (paymentStatus === 'refunded') paid = 0;
      if (paymentStatus === 'partially_paid' && (paid <= 0 || paid >= total)) {
        throw Object.assign(new Error('A partial payment must be greater than zero and less than the order total.'), { status: 422 });
      }

      if (items) {
        await client.query('DELETE FROM order_items WHERE order_id = $1', [id]);
        for (const item of items) {
          await client.query(
            `INSERT INTO order_items (order_id, product_id, product_name, product_slug, thumbnail_url,
               quantity, unit_price_paise, line_total_paise) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [id, item.product_id, item.product_name, item.product_slug, item.thumbnail_url,
              item.quantity, item.unit_price_paise, item.line_total_paise],
          );
        }
      }

      const confirmedAt = orderRank[status] >= 1 && !current.confirmed_at ? new Date() : current.confirmed_at;
      const deliveredAt = status === 'delivered' ? (current.delivered_at ?? new Date()) : (orderRank[status] < 4 ? null : current.delivered_at);
      await client.query(
        `UPDATE orders SET status=$1, payment_status=$2, subtotal_paise=$3, discount_paise=$4, delivery_paise=$5,
           total_paise=$6, paid_paise=$7, payment_method=$8, shipping_name=$9, shipping_phone=$10,
           shipping_address=$11, shipping_city=$12, shipping_state=$13, shipping_pincode=$14,
           tracking_number=$15, internal_notes=$16, confirmed_at=$17, delivered_at=$18, updated_at=now()
         WHERE id=$19`,
        [status, paymentStatus, subtotal, discount, delivery, total, paid,
          field(body.payment_method ?? current.payment_method).slice(0, 60) || 'whatsapp',
          field(body.shipping_name ?? current.shipping_name).slice(0, 120),
          field(body.shipping_phone ?? current.shipping_phone).slice(0, 30),
          field(body.shipping_address ?? current.shipping_address).slice(0, 1000),
          field(body.shipping_city ?? current.shipping_city).slice(0, 120),
          field(body.shipping_state ?? current.shipping_state).slice(0, 120),
          field(body.shipping_pincode ?? current.shipping_pincode).slice(0, 12),
          field(body.tracking_number ?? current.tracking_number).slice(0, 120),
          field(body.internal_notes ?? current.internal_notes).slice(0, 4000),
          confirmedAt, deliveredAt, id],
      );
      await syncOrderStock(client, id);
      return 'Order updated.';
    });
    res.json({ ok: true, message });
  } catch (error) {
    if (error.status) return jsonError(res, error.status, error.message);
    console.error('Order update failed:', error);
    jsonError(res, 500, 'The order could not be updated.');
  }
});

ordersAdmin.post('/orders/:id/status', async (req, res) => {
  const id = idNumber(req.params.id);
  const status = req.body?.status;
  if (!id) return jsonError(res, 404, 'Order unavailable.');
  if (!statuses.includes(status)) return jsonError(res, 422, 'Choose a valid order status.');
  try {
    await transaction(async client => {
      const result = await client.query('UPDATE orders SET status = $1, updated_at = now() WHERE id = $2', [status, id]);
      if (!result.rowCount) throw Object.assign(new Error('Order unavailable.'), { status: 404 });
      if (orderRank[status] >= 1) await client.query('UPDATE orders SET confirmed_at = coalesce(confirmed_at, now()) WHERE id = $1', [id]);
      if (status === 'delivered') await client.query('UPDATE orders SET delivered_at = coalesce(delivered_at, now()) WHERE id = $1', [id]);
      await syncOrderStock(client, id);
    });
    res.json({ ok: true, message: 'Order status updated.' });
  } catch (error) {
    if (error.status) return jsonError(res, error.status, error.message);
    console.error(error);
    jsonError(res, 500, 'The order status could not be updated.');
  }
});
