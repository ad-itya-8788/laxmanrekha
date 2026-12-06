import { money } from './format.js';

export function productDelivery(store) {
  const charge = Number(store?.deliveryChargePaise);
  const chargePaise = Number.isFinite(charge) && charge > 0 ? Math.round(charge) : 0;
  return {
    chargePaise,
    label: 'Delivery charge: ' + money(chargePaise),
  };
}
