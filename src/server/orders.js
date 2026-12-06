import { randomInt } from 'node:crypto';
import { orderRank } from './utils.js';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export async function uniqueOrderNumber(client) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    let code = '';
    for (let index = 0; index < 6; index += 1) code += alphabet[randomInt(alphabet.length)];
    const number = 'LR-ORD-' + code;
    const found = await client.query('SELECT 1 FROM orders WHERE order_number = $1', [number]);
    if (!found.rowCount) return number;
  }
  return 'LR-ORD-' + Date.now().toString(36).toUpperCase().slice(-6);
}

export async function syncOrderStock(client, orderId) {
  const row = (await client.query(
    'SELECT status, stock_deducted FROM orders WHERE id = $1 FOR UPDATE', [orderId],
  )).rows[0];
  if (!row) return false;
  const stage = (await client.query("SELECT value FROM store_settings WHERE key = 'stock_deduction_stage'")).rows[0]?.value;
  const threshold = stage === 'pending' ? 0 : 1;
  const shouldDeduct = row.status !== 'cancelled' && orderRank[row.status] >= threshold;
  if (shouldDeduct === row.stock_deducted) return false;

  if (shouldDeduct) {
    const { rows: inventory } = await client.query(
      `SELECT p.name, p.stock_quantity, p.in_stock, totals.quantity
       FROM products p JOIN (
         SELECT product_id, sum(quantity)::int AS quantity FROM order_items
         WHERE order_id = $1 AND product_id IS NOT NULL GROUP BY product_id
       ) totals ON totals.product_id = p.id ORDER BY p.id FOR UPDATE OF p`, [orderId],
    );
    const unavailable = inventory.find(item => !item.in_stock || item.stock_quantity < item.quantity);
    if (unavailable) {
      throw Object.assign(new Error('Insufficient stock for ' + unavailable.name + '.'), { status: 409 });
    }
    await client.query(
      `UPDATE products p
       SET stock_quantity = p.stock_quantity - totals.quantity,
           in_stock = p.stock_quantity > totals.quantity,
           updated_at = now()
       FROM (
         SELECT product_id, sum(quantity)::int AS quantity
         FROM order_items WHERE order_id = $1 AND product_id IS NOT NULL GROUP BY product_id
       ) totals
       WHERE p.id = totals.product_id`,
      [orderId],
    );
  } else {
    await client.query(
      `UPDATE products p
       SET stock_quantity = p.stock_quantity + totals.quantity,
           in_stock = true,
           updated_at = now()
       FROM (
         SELECT product_id, sum(quantity)::int AS quantity
         FROM order_items WHERE order_id = $1 AND product_id IS NOT NULL GROUP BY product_id
       ) totals
       WHERE p.id = totals.product_id`,
      [orderId],
    );
  }
  await client.query('UPDATE orders SET stock_deducted = $2, updated_at = now() WHERE id = $1', [orderId, shouldDeduct]);
  return true;
}
