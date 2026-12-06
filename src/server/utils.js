export const field = value => (typeof value === 'string' ? value.trim() : '');

export const idNumber = value => {
  const text = String(value ?? '');
  return /^\d{1,10}$/.test(text) && Number(text) <= 2147483647 ? Number(text) : 0;
};

export const toPaise = value => {
  const text = typeof value === 'number' ? String(value) : field(value);
  return /^\d{1,9}(?:\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 100) : 0;
};

export const fromPaise = paise => (paise / 100).toFixed(2).replace(/\.00$/, '');

export const money = paise => '₹' + new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: Number(paise) % 100 ? 2 : 0,
  maximumFractionDigits: 2,
}).format(Number(paise) / 100);

export const slugify = value => field(value).normalize('NFKD').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const clampText = (value, max) => field(value).slice(0, max);

export const parseBool = value => value === true || value === 'true' || value === '1' || value === 'on';

export const integer = (value, min = 0, max = 1000000, fallback = 0) => {
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : fallback;
};

export const pageNumber = value => Math.max(1, integer(value, 1, 100000, 1));

export const perPage = (value, fallback = 15) => Math.min(100, Math.max(5, integer(value, 5, 100, fallback)));

export const validEmail = value => value === '' || (value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));

export const escapeCsv = value => {
  let text = value == null ? '' : String(value);
  if (typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(text)) text = "'" + text;
  return /[",\n\r]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
};

export function csv(rows, columns) {
  const head = columns.map(column => escapeCsv(column.label)).join(',');
  const body = rows.map(row => columns.map(column => escapeCsv(column.value(row))).join(','));
  return '\uFEFF' + [head, ...body].join('\r\n');
}

export function sendCsv(res, filename, body) {
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="' + filename + '"',
    'Cache-Control': 'private, no-store',
  });
  res.send(body);
}

export const orderRank = { pending: 0, confirmed: 1, packed: 2, shipped: 3, delivered: 4, cancelled: -1 };
export const openEnquiryStatuses = ['new', 'contacted', 'interested'];
export const confirmedOrderStatuses = ['confirmed', 'packed', 'shipped', 'delivered'];
export const revenueOrderStatuses = [...confirmedOrderStatuses];

export function jsonError(res, status, message, errors) {
  return res.status(status).json({ ok: false, message, errors: errors ?? {} });
}
