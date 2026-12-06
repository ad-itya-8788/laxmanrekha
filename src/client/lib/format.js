export const money = paise => '₹' + new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: Number(paise) % 100 ? 2 : 0,
  maximumFractionDigits: 2,
}).format(Number(paise || 0) / 100);

export const rupees = paise => (Number(paise || 0) / 100).toFixed(2).replace(/\.00$/, '');

export const dateShort = value => value
  ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  : '—';

export const dateTime = value => value
  ? new Date(value).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
  : '—';

export const timeAgo = value => {
  if (!value) return '—';
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + 'm ago';
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + 'h ago';
  const days = Math.round(hours / 24);
  if (days < 30) return days + 'd ago';
  return dateShort(value);
};

export const titleCase = value => String(value || '')
  .replaceAll('_', ' ')
  .replace(/\b\w/g, letter => letter.toUpperCase());

export const statusTone = value => ({
  new: 'gold', contacted: 'blue', interested: 'violet', confirmed: 'green',
  cancelled: 'red', closed: 'grey', pending: 'gold', packed: 'blue', shipped: 'violet',
  delivered: 'green', unpaid: 'red', partially_paid: 'gold', paid: 'green', refunded: 'grey',
  published: 'green', draft: 'grey', active: 'green', inactive: 'grey',
}[value] ?? 'grey');

export const sourceLabel = value => ({
  product_page: 'Product page', quick_view: 'Quick view', product_card: 'Product card',
  bag: 'Shopping bag', general: 'General', header: 'Header', footer: 'Footer',
  sticky_bar: 'Sticky bar', whatsapp_checkout: 'WhatsApp checkout', product_details: 'Product details',
}[value] ?? titleCase(value));

export const slugify = value => String(value || '').normalize('NFKD').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2)
  .map(part => part[0]?.toUpperCase()).join('');

export const clampPercent = (value, max) => max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
