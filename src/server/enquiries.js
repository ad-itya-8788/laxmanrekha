import { randomInt } from 'node:crypto';
import { money } from './utils.js';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function referenceCode() {
  let text = '';
  for (let index = 0; index < 6; index += 1) text += alphabet[randomInt(alphabet.length)];
  return text;
}

export async function uniqueReference(client) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const value = 'LR-' + referenceCode();
    const found = await client.query('SELECT 1 FROM enquiries WHERE reference = $1', [value]);
    if (!found.rowCount) return value;
  }
  return 'LR-' + Date.now().toString(36).toUpperCase().slice(-6);
}

export function buildEnquiryMessage({ reference, customerName, items = [], general = false, appUrl, note = '' }) {
  const lines = ['Hello LaxmanRekha!', ''];
  if (general || !items.length) {
    lines.push(
      'Enquiry ID: ' + reference,
      'Customer Name: ' + customerName,
      '',
      'I have a general enquiry. Please assist me.',
    );
  } else if (items.length === 1) {
    const item = items[0];
    lines.push(
      'I am interested in ordering the following product:',
      '',
      'Enquiry ID: ' + reference,
      'Customer Name: ' + customerName,
      'Product: ' + item.product_name,
      'Quantity: ' + item.quantity,
      'Price: ' + money(item.unit_price_paise),
      'Total: ' + money(item.line_total_paise),
      'Product Link: ' + new URL('/products/' + item.product_slug, appUrl),
    );
  } else {
    lines.push('I am interested in ordering the following products:', '');
    items.forEach((item, index) => {
      lines.push(
        (index + 1) + '. Product: ' + item.product_name,
        '   Quantity: ' + item.quantity,
        '   Price: ' + money(item.unit_price_paise),
        '   Total: ' + money(item.line_total_paise),
        '   Product Link: ' + new URL('/products/' + item.product_slug, appUrl),
      );
    });
    lines.push(
      '',
      'Enquiry ID: ' + reference,
      'Customer Name: ' + customerName,
      'Order Total: ' + money(items.reduce((sum, item) => sum + item.line_total_paise, 0)),
    );
  }
  if (note) lines.push('Note: ' + note);
  lines.push('', 'Please confirm availability and delivery details.');
  return lines.join('\n');
}
