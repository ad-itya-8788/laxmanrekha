import test from 'node:test';
import assert from 'node:assert/strict';
import { productDelivery } from '../src/client/lib/delivery.js';

test('shows configured delivery charge for product subtotal', () => {
  assert.deepEqual(productDelivery(
    { deliveryChargePaise: 5000 },
    { price_paise: 25000 },
  ), { chargePaise: 5000, label: 'Delivery charge: ₹50' });
});

test('always charges delivery even when product subtotal is high', () => {
  assert.deepEqual(productDelivery(
    { deliveryChargePaise: 5000 },
    { price_paise: 990000 },
  ), { chargePaise: 5000, label: 'Delivery charge: ₹50' });
});

test('zero configured delivery charge is shown without a free-delivery promotion', () => {
  assert.deepEqual(productDelivery(
    { deliveryChargePaise: 0 },
    { price_paise: 25000 },
  ), { chargePaise: 0, label: 'Delivery charge: ₹0' });
});
