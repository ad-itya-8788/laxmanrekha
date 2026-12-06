import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db, transaction } from '../db.js';
import { appUrl } from '../config.js';
import { buildEnquiryMessage, uniqueReference } from '../enquiries.js';
import { normalizePhone, phoneDisplay, whatsappLink } from '../phone.js';
import { getSettings } from '../settings.js';
import { field, integer, jsonError, validEmail } from '../utils.js';
import { enqueueEnquiryEmails, processEnquiryEmails } from '../email-outbox.js';

export const api = Router();

const enquiryLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => jsonError(res, 429, 'Too many enquiries were submitted. Please wait a few minutes and try again.'),
});
const redirectLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => jsonError(res, 429, 'Too many requests.'),
});
const analyticsLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 240,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ ok: false }),
});

const sources = new Set([
  'product_page', 'quick_view', 'product_card', 'bag', 'general',
  'header', 'footer', 'sticky_bar', 'whatsapp_checkout', 'product_details',
]);

const eventTypes = new Set([
  'page_view', 'product_view', 'product_impression', 'category_click', 'search',
  'wishlist_add', 'add_to_bag', 'whatsapp_click', 'enquiry_open', 'enquiry_submit',
  'whatsapp_redirect', 'general_contact',
]);

function deviceCategory(userAgent = '') {
  if (/ipad|tablet|playbook|silk/i.test(userAgent)) return 'tablet';
  if (/mobi|iphone|ipod|android.*mobile/i.test(userAgent)) return 'mobile';
  return 'desktop';
}

const identifier = value => typeof value === 'string' && /^[A-Za-z0-9_-]{8,80}$/.test(value) ? value : null;
const short = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

api.post('/analytics/events', analyticsLimit, async (req, res) => {
  const events = Array.isArray(req.body?.events) ? req.body.events.slice(0, 30) : [];
  if (!events.length) return res.status(204).end();
  const visitor = identifier(req.body?.visitorId);
  const session = identifier(req.body?.sessionId);
  if (!visitor || !session) return res.status(204).end();
  const device = deviceCategory(req.get('user-agent'));
  const rows = [];
  for (const event of events) {
    const type = short(event?.type, 40);
    if (!eventTypes.has(type)) continue;
    const productId = integer(event?.productId, 1, 2147483647, 0);
    const metadata = event?.metadata && typeof event.metadata === 'object' ? JSON.stringify(event.metadata).slice(0, 2000) : null;
    rows.push([
      visitor, session, type, productId || null, short(event?.path, 300) || null,
      short(event?.referrer, 500) || null, short(event?.utmSource, 100) || null,
      short(event?.utmMedium, 100) || null, short(event?.utmCampaign, 100) || null,
      device, metadata,
    ]);
  }
  if (!rows.length) return res.status(204).end();
  const placeholders = rows.map((_, row) => '(' + row * 11 + 1 + ',$' + (row * 11 + 11) + ')');
  const values = [];
  rows.forEach((row, index) => {
    row.forEach((value, column) => values.push(value));
    placeholders[index] = '(' + row.map((_, column) => '$' + (index * 11 + column + 1)).join(',') + ')';
  });
  await db.query(
    `INSERT INTO analytics_events (visitor_id, session_id, event_type, product_id, page_path, referrer,
      utm_source, utm_medium, utm_campaign, device_category, metadata)
     VALUES ${placeholders.join(',')}`,
    values,
  );
  res.status(204).end();
});

api.post('/enquiries', enquiryLimit, async (req, res) => {
  const body = req.body ?? {};
  const name = field(body.name);
  const phone = normalizePhone(body.phone);
  const email = field(body.email).toLowerCase();
  const address = field(body.address);
  const customerMessage = field(body.message).slice(0, 2000);
  const source = sources.has(body.source) ? body.source : 'general';
  const idempotencyKey = field(body.idempotencyKey);
  const visitorId = identifier(body.visitorId);
  const sessionId = identifier(body.sessionId);
  const items = Array.isArray(body.items) ? body.items.slice(0, 20) : [];

  const errors = {};
  if (name.length < 2 || name.length > 120) errors.name = 'Enter your full name (2–120 characters).';
  if (!phone) errors.phone = 'Enter a valid WhatsApp mobile number.';
  if (!validEmail(email)
    || !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(email)
    || email.split('@')[0].length > 64) errors.email = 'Enter a valid email address.';
  if (address.length < 8 || address.length > 500) errors.address = 'Enter your complete address (8–500 characters).';
  if (Array.isArray(body.items) && body.items.length > 20) errors.items = 'Choose up to 20 product lines per enquiry.';
  if (!/^[A-Za-z0-9_-]{8,120}$/.test(idempotencyKey)) errors.idempotencyKey = 'Refresh the page and try again.';
  if (!items.length && source !== 'general' && !['header', 'footer', 'sticky_bar'].includes(source)) {
    errors.items = 'Select at least one product.';
  }
  const quantities = new Map();
  for (const item of items) {
    const slug = field(item?.slug);
    const quantity = integer(item?.quantity, 1, 99, 0);
    if (!/^[a-z0-9-]{1,140}$/.test(slug) || !quantity) {
      errors.items = 'One of the selected products is invalid.';
      break;
    }
    const combined = (quantities.get(slug) ?? 0) + quantity;
    if (combined > 99) {
      errors.items = 'Choose up to 99 units per product.';
      break;
    }
    quantities.set(slug, combined);
  }
  if (Object.keys(errors).length) return jsonError(res, 422, 'Please check the highlighted details.', errors);

  try {
    const settings = await getSettings();
    if (!settings.store_available) return jsonError(res, 503, 'The store is temporarily unavailable. Please try again later.');
    const result = await transaction(async client => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [idempotencyKey]);

      const existing = (await client.query(
        `SELECT e.id, e.reference, e.total_paise,
           c.id AS customer_id, c.name AS customer_name, c.phone AS customer_phone,
           c.email AS customer_email, c.address AS customer_address
         FROM enquiries e JOIN customers c ON c.id = e.customer_id WHERE e.idempotency_key = $1`,
        [idempotencyKey],
      )).rows[0];
      if (existing) {
        if (existing.customer_phone !== phone) {
          throw Object.assign(new Error('This enquiry key already belongs to another submission.'), { status: 409 });
        }
        if (existing.customer_email !== email || existing.customer_address !== address) {
          throw Object.assign(new Error('This enquiry was already submitted with different contact details. Start a new enquiry to change them.'), { status: 409 });
        }
        const existingItems = (await client.query(
          `SELECT product_name, product_slug, quantity, unit_price_paise, line_total_paise
           FROM enquiry_items WHERE enquiry_id = $1 ORDER BY id`, [existing.id],
        )).rows;
        if (existingItems.length !== quantities.size || existingItems.some(item => quantities.get(item.product_slug) !== item.quantity)) {
          throw Object.assign(new Error('Start a new enquiry to change the selected products.'), { status: 409 });
        }
        return {
          path: 'existing',
          enquiry: existing,
          items: existingItems,
          customer: { id: existing.customer_id, name: existing.customer_name, phone: existing.customer_phone },
        };
      }

      const slugs = [...quantities.keys()];
      const products = slugs.length
        ? (await client.query(
          `SELECT p.id, p.name, p.slug, p.price_paise, p.description, p.in_stock, p.stock_quantity,
             c.name AS category, i.url AS thumbnail
           FROM products p JOIN categories c ON c.id = p.category_id
           LEFT JOIN LATERAL (
             SELECT coalesce(pi.blob_url, CASE WHEN pi.is_demo THEN '/images/' || pi.thumbnail ELSE '/uploads/' || pi.filename END) AS url
             FROM product_images pi WHERE pi.product_id = p.id
             ORDER BY pi.is_primary DESC, pi.sort_order, pi.id LIMIT 1
           ) i ON true
           WHERE p.status = 'published' AND p.is_visible AND c.is_active AND p.slug = ANY($1::text[])`,
          [slugs],
        )).rows
        : [];
      if (products.length !== slugs.length) throw Object.assign(new Error('One of the selected products is no longer available.'), { status: 422 });
      const productMap = new Map(products.map(product => [product.slug, product]));
      const lines = slugs.map(slug => {
        const product = productMap.get(slug);
        const quantity = quantities.get(slug);
        if (!product.in_stock || quantity > product.stock_quantity) {
          throw Object.assign(new Error('There is insufficient stock for ' + product.name + '. Adjust the quantity and try again.'), { status: 422 });
        }
        return {
          product_id: product.id,
          product_name: product.name,
          product_slug: product.slug,
          thumbnail_url: product.thumbnail,
          quantity,
          unit_price_paise: product.price_paise,
          line_total_paise: product.price_paise * quantity,
          description: product.description,
          category: product.category,
        };
      });
      const total = lines.reduce((sum, line) => sum + line.line_total_paise, 0);
      if (total > 2147483647) throw Object.assign(new Error('This enquiry exceeds the supported amount. Split it into smaller enquiries.'), { status: 422 });

      const customer = (await client.query(
        `INSERT INTO customers (name, phone, email, address, last_activity_at, updated_at)
         VALUES ($1, $2, $3, $4, now(), now())
         ON CONFLICT (phone) DO UPDATE SET
           name = EXCLUDED.name,
           email = COALESCE(NULLIF(EXCLUDED.email, ''), customers.email),
           address = EXCLUDED.address,
           anonymized_at = NULL,
           last_activity_at = now(), updated_at = now()
         RETURNING id, name, phone, email, address`,
        [name, phone, email, address],
      )).rows[0];

      const reference = await uniqueReference(client);
      const enquiry = (await client.query(
        `INSERT INTO enquiries (reference, customer_id, source, subtotal_paise, total_paise,
          idempotency_key, visitor_id, session_id)
         VALUES ($1, $2, $3, $4, $4, $5, $6, $7)
         RETURNING id, reference, total_paise, created_at`,
        [reference, customer.id, source, total, idempotencyKey, visitorId, sessionId],
      )).rows[0];

      if (lines.length) {
        await client.query(
          `INSERT INTO enquiry_items (enquiry_id, product_id, product_name, product_slug, thumbnail_url,
            quantity, unit_price_paise, line_total_paise)
           SELECT $1, * FROM unnest($2::int[], $3::text[], $4::text[], $5::text[], $6::int[], $7::int[], $8::int[])`,
          [
            enquiry.id,
            lines.map(line => line.product_id),
            lines.map(line => line.product_name),
            lines.map(line => line.product_slug),
            lines.map(line => line.thumbnail_url),
            lines.map(line => line.quantity),
            lines.map(line => line.unit_price_paise),
            lines.map(line => line.line_total_paise),
          ],
        );
      }

      await enqueueEnquiryEmails(client, enquiry.id, email, {
        reference, source, createdAt: enquiry.created_at, storePhone: settings.whatsapp_number,
        name, phone, email, address, message: customerMessage, lines,
      });

      if (visitorId || sessionId) {
        await client.query(
          `UPDATE analytics_events SET customer_id = $1
           WHERE customer_id IS NULL AND (visitor_id = $2 OR ($3::text IS NOT NULL AND session_id = $3))
           AND created_at >= now() - interval '90 days'`,
          [customer.id, visitorId, sessionId],
        );
        await client.query(
          `INSERT INTO analytics_events (visitor_id, session_id, customer_id, event_type, page_path, device_category, metadata)
           VALUES ($1,$2,$3,'enquiry_submit',$4,$5,$6)`,
          [visitorId, sessionId, customer.id, '/' + (source === 'product_page' ? 'products/' + (lines[0]?.product_slug ?? '') : ''),
            deviceCategory(req.get('user-agent')), JSON.stringify({ reference, source })],
        );
      }

      return {
        path: 'created',
        customer,
        enquiry: { ...enquiry, reference, total_paise: total },
        items: lines,
      };
    });

    try {
      const delivery = await processEnquiryEmails(result.enquiry.id);
      if (!delivery.configured) {
        console.error('Enquiry emails are not configured; delivery remains queued for retry.');
      }
    } catch (error) {
      console.error('Enquiry email delivery could not be processed:', error.code || error.name);
    }

    const itemsForMessage = result.items.map(item => ({
      product_name: item.product_name,
      product_slug: item.product_slug,
      quantity: item.quantity,
      unit_price_paise: item.unit_price_paise,
      line_total_paise: item.line_total_paise,
    }));
    const message = buildEnquiryMessage({
      reference: result.enquiry.reference,
      customerName: result.customer.name,
      items: itemsForMessage,
      general: itemsForMessage.length === 0,
      appUrl,
      deliveryPaise: settings.delivery_charge_paise,
    });
    res.status(result.path === 'existing' ? 200 : 201).json({
      ok: true,
      duplicate: result.path === 'existing',
      reference: result.enquiry.reference,
      whatsappUrl: whatsappLink(settings.whatsapp_number, message),
      totalPaise: result.enquiry.total_paise,
      customer: {
        id: result.customer.id,
        name: result.customer.name,
        phoneDisplay: phoneDisplay(result.customer.phone),
      },
    });
  } catch (error) {
    if (error.status === 422) return jsonError(res, 422, error.message, { items: error.message });
    if (error.status === 409) return jsonError(res, 409, error.message);
    console.error('Enquiry failed:', error.code || error.name);
    return jsonError(res, 500, 'We could not save your enquiry. Please check your connection and try again.');
  }
});

api.post('/enquiries/:reference/redirected', redirectLimit, async (req, res) => {
  const reference = String(req.params.reference || '');
  if (!/^LR-[A-Z0-9]{4,10}$/.test(reference)) return res.status(404).json({ ok: false });
  const result = await db.query(
    `UPDATE enquiries SET whatsapp_redirected_at = coalesce(whatsapp_redirected_at, now()),
       whatsapp_redirect_count = whatsapp_redirect_count + 1
     WHERE reference = $1 RETURNING id`,
    [reference],
  );
  res.json({ ok: result.rowCount > 0 });
});
