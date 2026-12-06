import { money } from './format.js';

export function productDelivery(store, product, quantity = 1) {
  const charge = Number(store?.deliveryChargePaise);
  const threshold = Number(store?.freeDeliveryThresholdPaise);
  const price = Number(product?.price_paise);
  const count = Number(quantity);
  const chargePaise = Number.isFinite(charge) && charge > 0 ? Math.round(charge) : 0;
  const thresholdPaise = Number.isFinite(threshold) && threshold > 0 ? Math.round(threshold) : 0;
  const subtotalPaise = (Number.isFinite(price) && price > 0 ? price : 0) *
    (Number.isFinite(count) && count > 0 ? count : 1);
  const free = chargePaise === 0 || (thresholdPaise > 0 && subtotalPaise >= thresholdPaise);
  return {
    free,
    label: free ? 'Free delivery' : 'Delivery charge: ' + money(chargePaise),
  };
}
