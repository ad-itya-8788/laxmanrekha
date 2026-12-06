import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEnquiryMessage } from '../src/server/enquiries.js';

const item = {
  product_name: 'Everyday Tote',
  product_slug: 'everyday-tote',
  quantity: 2,
  unit_price_paise: 12500,
  line_total_paise: 25000,
};

test('WhatsApp product enquiry includes item values, delivery charge, and final total', () => {
  const message = buildEnquiryMessage({
    reference: 'LR-ABC234',
    customerName: 'Asha',
    items: [item],
    appUrl: 'https://shop.example',
    deliveryPaise: 5000,
  });

  assert.match(message, /Order value: ₹250/);
  assert.match(message, /Delivery charge: ₹50/);
  assert.match(message, /\*Total: ₹300\*/);
  assert.match(message, /Quantity: 2 × ₹125 = ₹250/);
  assert.match(message, /https:\/\/shop\.example\/products\/everyday-tote/);
});

test('general WhatsApp enquiry does not show an order summary', () => {
  const message = buildEnquiryMessage({
    reference: 'LR-ABC234',
    customerName: 'Asha',
    general: true,
    appUrl: 'https://shop.example',
    deliveryPaise: 5000,
  });

  assert.match(message, /general enquiry/);
  assert.doesNotMatch(message, /Delivery charge|Order value|\*Total:/);
});
