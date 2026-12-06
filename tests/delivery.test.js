import test from 'node:test';
import assert from 'node:assert/strict';
import { productDelivery } from '../src/client/lib/delivery.js';

test('shows configured delivery charge below the free-delivery threshold', () => {
  assert.deepEqual(productDelivery(
    { deliveryChargePaise: 5000, freeDeliveryThresholdPaise: 49900 },
    { price_paise: 25000 },
  ), { free: false, label: 'Delivery charge: ₹50' });
});

test('updates to free delivery when the product quantity reaches the threshold', () => {
  assert.deepEqual(productDelivery(
    { deliveryChargePaise: 5000, freeDeliveryThresholdPaise: 49900 },
    { price_paise: 25000 },
    2,
  ), { free: true, label: 'Free delivery' });
});

test('zero threshold keeps the configured delivery charge applied', () => {
  assert.deepEqual(productDelivery(
    { deliveryChargePaise: 5000, freeDeliveryThresholdPaise: 0 },
    { price_paise: 99900 },
  ), { free: false, label: 'Delivery charge: ₹50' });
});

test('zero configured delivery charge is shown as free', () => {
  assert.deepEqual(productDelivery(
    { deliveryChargePaise: 0, freeDeliveryThresholdPaise: 49900 },
    { price_paise: 25000 },
  ), { free: true, label: 'Free delivery' });
});
