import { db } from '../db.js';
import { thumbnailSql } from './products.js';

const IST_OFFSET = 330 * 60 * 1000;
const IST = 'Asia/Kolkata';

export function dateInIST(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function shift(dateString, days) {
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function midnightIST(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day) - IST_OFFSET);
}

export function resolveRange(query = {}) {
  const today = dateInIST();
  const requested = ['today', 'yesterday', '7d', '30d', 'custom'].includes(query.range) ? query.range : '7d';
  let range = requested;
  let from = today;
  let to = today;
  if (range === 'yesterday') {
    from = to = shift(today, -1);
  } else if (range === '7d') {
    from = shift(today, -6);
  } else if (range === '30d') {
    from = shift(today, -29);
  } else if (range === 'custom') {
    const valid = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value + 'T00:00:00Z'));
    if (valid(query.from) && valid(query.to)) {
      from = query.from;
      to = query.to;
      if (from > to) [from, to] = [to, from];
      const span = (Date.parse(to) - Date.parse(from)) / 86400000;
      if (span > 366) from = shift(to, -366);
    } else {
      range = '7d';
      from = shift(today, -6);
    }
  }
  const start = midnightIST(from);
  const end = new Date(midnightIST(shift(to, 1)));
  const days = Math.round((end - start) / 86400000);
  const label = range === 'today' ? 'Today'
    : range === 'yesterday' ? 'Yesterday'
      : range === '7d' ? 'Last 7 days'
        : range === '30d' ? 'Last 30 days'
          : from === to ? from : from + ' to ' + to;
  return {
    range, from, to, label, days,
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

async function dashboardStats(range) {
  const [
    { rows: [events] },
    { rows: [customers] },
    { rows: [product] },
    { rows: [enquiries] },
    { rows: [orders] },
  ] = await Promise.all([
    db.query(`SELECT count(DISTINCT visitor_id) FILTER (WHERE visitor_id IS NOT NULL)::int AS visitors,
      count(*) FILTER (WHERE event_type = 'product_view')::int AS product_views,
      count(*) FILTER (WHERE event_type = 'whatsapp_click')::int AS whatsapp_clicks,
      count(*) FILTER (WHERE event_type = 'enquiry_submit')::int AS enquiry_events
      FROM analytics_events WHERE created_at >= $1 AND created_at < $2`, [range.start, range.end]),
    db.query('SELECT count(*)::int AS total FROM customers WHERE anonymized_at IS NULL'),
    db.query(`SELECT count(*)::int AS total,
      (count(*) FILTER (WHERE status = 'published'))::int AS published,
      (count(*) FILTER (WHERE status = 'draft'))::int AS drafts,
      (count(*) FILTER (WHERE stock_quantity <= 0 OR NOT in_stock))::int AS out_of_stock,
      (SELECT count(*)::int FROM categories) AS total_categories
      FROM products`),
    db.query(`SELECT count(*)::int AS total,
      (count(*) FILTER (WHERE status = 'new'))::int AS pending,
      (count(*) FILTER (WHERE status = 'confirmed'))::int AS confirmed
      FROM enquiries WHERE created_at >= $1 AND created_at < $2`, [range.start, range.end]),
    db.query(`SELECT
      (count(*) FILTER (WHERE status IN ('confirmed','packed','shipped','delivered')))::int AS confirmed,
      (count(*) FILTER (WHERE status = 'delivered'))::int AS completed,
      coalesce(sum(total_paise) FILTER (WHERE status IN ('confirmed','packed','shipped','delivered') OR payment_status = 'paid'), 0)::bigint AS revenue
      FROM orders WHERE created_at >= $1 AND created_at < $2`, [range.start, range.end]),
  ]);

  return {
    totalProducts: product.total,
    publishedProducts: product.published,
    draftProducts: product.drafts,
    outOfStockProducts: product.out_of_stock,
    totalCategories: product.total_categories,
    totalCustomers: customers.total,
    uniqueVisitors: events.visitors,
    productViews: events.product_views,
    whatsappClicks: events.whatsapp_clicks,
    totalEnquiries: enquiries.total,
    pendingEnquiries: enquiries.pending,
    confirmedEnquiries: enquiries.confirmed,
    confirmedOrders: orders.confirmed,
    completedOrders: orders.completed,
    confirmedRevenuePaise: Number(orders.revenue),
  };
}

async function dailySeries(range) {
  const [activity, orders] = await Promise.all([
    db.query(`WITH days AS (
        SELECT generate_series($1::timestamptz, $2::timestamptz - interval '1 day', interval '1 day') AS day
      ), ev AS (
        SELECT (created_at AT TIME ZONE 'Asia/Kolkata')::date AS bucket,
          count(DISTINCT visitor_id) FILTER (WHERE visitor_id IS NOT NULL)::int AS visitors,
          count(*) FILTER (WHERE event_type = 'product_view')::int AS product_views,
          count(*) FILTER (WHERE event_type = 'product_impression')::int AS impressions,
          count(*) FILTER (WHERE event_type = 'whatsapp_click')::int AS whatsapp_clicks
        FROM analytics_events WHERE created_at >= $1 AND created_at < $2 GROUP BY 1
      ), en AS (
        SELECT (created_at AT TIME ZONE 'Asia/Kolkata')::date AS bucket, count(*)::int AS enquiries
        FROM enquiries WHERE created_at >= $1 AND created_at < $2 GROUP BY 1
      )
      SELECT to_char(days.day AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS date,
        coalesce(ev.visitors, 0)::int AS visitors, coalesce(ev.product_views, 0)::int AS product_views,
        coalesce(ev.impressions, 0)::int AS impressions,
        coalesce(ev.whatsapp_clicks, 0)::int AS whatsapp_clicks, coalesce(en.enquiries, 0)::int AS enquiries
      FROM days
      LEFT JOIN ev ON ev.bucket = (days.day AT TIME ZONE 'Asia/Kolkata')::date
      LEFT JOIN en ON en.bucket = (days.day AT TIME ZONE 'Asia/Kolkata')::date
      ORDER BY days.day`, [range.start, range.end]),
    db.query(`WITH days AS (
        SELECT generate_series($1::timestamptz, $2::timestamptz - interval '1 day', interval '1 day') AS day
      ), ord AS (
        SELECT (created_at AT TIME ZONE 'Asia/Kolkata')::date AS bucket,
          count(*) FILTER (WHERE status <> 'cancelled')::int AS orders,
          coalesce(sum(total_paise) FILTER (WHERE status IN ('confirmed','packed','shipped','delivered') OR payment_status = 'paid'), 0)::bigint AS revenue
        FROM orders WHERE created_at >= $1 AND created_at < $2 GROUP BY 1
      )
      SELECT to_char(days.day AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS date,
        coalesce(ord.orders, 0)::int AS orders, coalesce(ord.revenue, 0)::bigint AS revenue
      FROM days LEFT JOIN ord ON ord.bucket = (days.day AT TIME ZONE 'Asia/Kolkata')::date
      ORDER BY days.day`, [range.start, range.end]),
  ]);
  return {
    activity: activity.rows.map(row => ({ ...row, visitors: Number(row.visitors), revenue: undefined })),
    orders: orders.rows.map(row => ({ ...row, orders: Number(row.orders), revenue: Number(row.revenue) })),
  };
}

async function ranking(range) {
  const [viewed, enquired, categories, funnel, sources, devices] = await Promise.all([
    db.query(`SELECT p.id, p.name, p.slug, ${thumbnailSql}, count(*)::int AS views
      FROM analytics_events e JOIN products p ON p.id = e.product_id
      WHERE e.event_type = 'product_view' AND e.created_at >= $1 AND e.created_at < $2
      GROUP BY p.id, p.name, p.slug ORDER BY views DESC, p.name ASC LIMIT 8`, [range.start, range.end]),
    db.query(`SELECT coalesce(p.id, i.product_id) AS id, coalesce(p.name, i.product_name) AS name,
        coalesce(p.slug, i.product_slug) AS slug, count(DISTINCT e.id)::int AS enquiries,
        sum(i.quantity)::int AS quantity
      FROM enquiry_items i JOIN enquiries e ON e.id = i.enquiry_id
      LEFT JOIN products p ON p.id = i.product_id
      WHERE e.created_at >= $1 AND e.created_at < $2
      GROUP BY 1, 2, 3 ORDER BY enquiries DESC, quantity DESC LIMIT 8`, [range.start, range.end]),
    db.query(`SELECT c.id, c.name, c.slug, count(*)::int AS views
      FROM analytics_events e JOIN products p ON p.id = e.product_id
      JOIN categories c ON c.id = p.category_id
      WHERE e.event_type IN ('product_view','category_click') AND e.created_at >= $1 AND e.created_at < $2
      GROUP BY c.id, c.name, c.slug ORDER BY views DESC LIMIT 8`, [range.start, range.end]),
    db.query(`WITH ev AS (
        SELECT count(DISTINCT session_id) FILTER (WHERE event_type = 'page_view')::int AS visits,
          count(DISTINCT session_id) FILTER (WHERE event_type = 'product_view')::int AS product_views,
          count(DISTINCT session_id) FILTER (WHERE event_type = 'whatsapp_click')::int AS whatsapp_clicks
        FROM analytics_events WHERE created_at >= $1 AND created_at < $2 AND session_id IS NOT NULL
      ), en AS (
        SELECT count(*)::int AS enquiries FROM enquiries WHERE created_at >= $1 AND created_at < $2
      ), ord AS (
        SELECT count(*) FILTER (WHERE status IN ('confirmed','packed','shipped','delivered'))::int AS confirmed_orders,
          count(*) FILTER (WHERE status = 'delivered')::int AS delivered_orders
        FROM orders WHERE created_at >= $1 AND created_at < $2
      )
      SELECT ev.visits, ev.product_views, ev.whatsapp_clicks, en.enquiries,
        ord.confirmed_orders, ord.delivered_orders
      FROM ev, en, ord`,
    [range.start, range.end]),
    db.query(`SELECT coalesce(nullif(utm_source, ''), CASE
          WHEN referrer IS NULL OR referrer = '' THEN 'Direct'
          WHEN referrer ILIKE '%instagram%' THEN 'Instagram'
          WHEN referrer ILIKE '%google%' THEN 'Google'
          WHEN referrer ILIKE '%facebook%' THEN 'Facebook'
          WHEN referrer ILIKE '%whatsapp%' THEN 'WhatsApp'
          ELSE 'Referral' END) AS source,
        count(*)::int AS visits, count(DISTINCT visitor_id)::int AS visitors
      FROM analytics_events WHERE event_type = 'page_view' AND created_at >= $1 AND created_at < $2
      GROUP BY 1 ORDER BY visits DESC LIMIT 8`, [range.start, range.end]),
    db.query(`SELECT device_category, count(DISTINCT visitor_id)::int AS visitors
      FROM analytics_events WHERE created_at >= $1 AND created_at < $2 AND visitor_id IS NOT NULL
      GROUP BY device_category ORDER BY visitors DESC`, [range.start, range.end]),
  ]);

  const f = funnel.rows[0];
  return {
    topViewed: viewed.rows,
    topEnquired: enquired.rows,
    categories: categories.rows,
    funnel: [
      { step: 'Website Visit', value: f.visits },
      { step: 'Product View', value: f.product_views },
      { step: 'WhatsApp Click', value: f.whatsapp_clicks },
      { step: 'Enquiry Submitted', value: f.enquiries },
      { step: 'Confirmed Order', value: f.confirmed_orders },
      { step: 'Delivered Order', value: f.delivered_orders },
    ],
    sources: sources.rows,
    devices: devices.rows,
  };
}

async function recent(range) {
  const [enquiries, orders, lowStock] = await Promise.all([
    db.query(`SELECT e.id, e.reference, e.status, e.source, e.total_paise, e.is_read, e.created_at,
        c.name AS customer_name, c.phone,
        (SELECT json_build_object('name', i.product_name, 'quantity', i.quantity, 'thumbnail', i.thumbnail_url)
          FROM enquiry_items i WHERE i.enquiry_id = e.id ORDER BY i.id LIMIT 1) AS first_item
      FROM enquiries e JOIN customers c ON c.id = e.customer_id
      ORDER BY e.created_at DESC LIMIT 6`),
    db.query(`SELECT o.id, o.order_number, o.status, o.payment_status, o.total_paise, o.created_at,
        c.name AS customer_name, c.phone
      FROM orders o JOIN customers c ON c.id = o.customer_id
      ORDER BY o.created_at DESC LIMIT 6`),
    db.query(`SELECT p.id, p.name, p.slug, p.stock_quantity, p.low_stock_threshold, p.status, ${thumbnailSql}
      FROM products p WHERE p.stock_quantity <= p.low_stock_threshold
      ORDER BY p.stock_quantity ASC, p.name ASC LIMIT 6`),
  ]);
  return { recentEnquiries: enquiries.rows, recentOrders: orders.rows, lowStock: lowStock.rows };
}

export async function dashboardData(range) {
  const [stats, daily, ranks, fresh] = await Promise.all([
    dashboardStats(range), dailySeries(range), ranking(range), recent(range),
  ]);
  return { stats, daily: daily.activity, ordersDaily: daily.orders, ...ranks, ...fresh };
}

export async function analyticsData(range) {
  const [stats, daily, ranks] = await Promise.all([dashboardStats(range), dailySeries(range), ranking(range)]);
  const visits = (await db.query(`SELECT count(*)::int AS total,
      count(*) FILTER (WHERE event_type = 'product_impression')::int AS impressions
    FROM analytics_events WHERE created_at >= $1 AND created_at < $2`, [range.start, range.end])).rows[0];
  return {
    stats: {
      ...stats,
      totalVisits: visits.total,
      productImpressions: visits.impressions,
    },
    daily: daily.activity,
    ordersDaily: daily.orders,
    ...ranks,
  };
}
