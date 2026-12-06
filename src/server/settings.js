import { db } from './db.js';
import { envWhatsapp } from './config.js';

export const settingDefaults = {
  store_name: 'LaxmanRekha Accessories',
  logo_url: '/images/logo.png',
  whatsapp_number: envWhatsapp,
  contact_email: '',
  store_address: '',
  instagram_url: '',
  facebook_url: '',
  youtube_url: '',
  delivery_charge_paise: '0',
  free_delivery_threshold_paise: '49900',
  stock_deduction_stage: 'confirmed',
  return_policy: '',
  privacy_policy: '',
  announcement_bar: '',
  store_available: 'true',
  meta_title: 'LaxmanRekha Accessories',
};

export const settingKeys = Object.keys(settingDefaults);

let cachedSettings = null;
let cachedAt = 0;
let loadingSettings = null;
const SETTINGS_TTL = 15_000;

export function invalidateSettings() {
  cachedSettings = null;
  cachedAt = 0;
  loadingSettings = null;
}

export async function getSettings() {
  if (cachedSettings && Date.now() - cachedAt < SETTINGS_TTL) return cachedSettings;
  if (loadingSettings) return loadingSettings;
  const request = db.query('SELECT key, value FROM store_settings WHERE key = ANY($1::text[])', [settingKeys])
    .then(({ rows }) => {
      const values = { ...settingDefaults };
      for (const row of rows) values[row.key] = row.value;
      if (!/^\d{8,15}$/.test(values.whatsapp_number)) values.whatsapp_number = envWhatsapp;
      const settings = normalizeSettings(values);
      if (loadingSettings === request) {
        cachedSettings = settings;
        cachedAt = Date.now();
      }
      return settings;
    }).finally(() => {
      if (loadingSettings === request) loadingSettings = null;
    });
  loadingSettings = request;
  return request;
}

export function normalizeSettings(values) {
  const deliveryCharge = Number(values.delivery_charge_paise);
  const freeThreshold = Number(values.free_delivery_threshold_paise);
  return {
    ...values,
    delivery_charge_paise: Number.isFinite(deliveryCharge) && deliveryCharge >= 0 ? Math.round(deliveryCharge) : 0,
    free_delivery_threshold_paise: Number.isFinite(freeThreshold) && freeThreshold >= 0 ? Math.round(freeThreshold) : 0,
    store_available: values.store_available === 'true',
    stock_deduction_stage: values.stock_deduction_stage === 'pending' ? 'pending' : 'confirmed',
    announcements: String(values.announcement_bar || '').split(/\r?\n|\|/).map(item => item.trim()).filter(Boolean),
  };
}

export function publicStore(settings) {
  const whatsapp = settings.whatsapp_number;
  return {
    storeName: settings.store_name,
    logoUrl: settings.logo_url || '/images/logo.png',
    whatsappNumber: whatsapp,
    whatsappDisplay: whatsapp.startsWith('91') && whatsapp.length === 12 ? '+91 ' + whatsapp.slice(2) : '+' + whatsapp,
    contactEmail: settings.contact_email,
    storeAddress: settings.store_address,
    instagramUrl: settings.instagram_url,
    facebookUrl: settings.facebook_url,
    youtubeUrl: settings.youtube_url,
    deliveryChargePaise: settings.delivery_charge_paise,
    freeDeliveryThresholdPaise: settings.free_delivery_threshold_paise,
    returnPolicy: settings.return_policy,
    privacyPolicy: settings.privacy_policy,
    announcements: settings.announcements,
    storeAvailable: settings.store_available,
    metaTitle: settings.meta_title || settings.store_name,
  };
}

export async function saveSettings(values) {
  const entries = settingKeys.map(key => {
    let value = typeof values[key] === 'boolean' ? String(values[key]) : String(values[key] ?? '');
    if (key === 'whatsapp_number') value = value.replace(/\D/g, '');
    return [key, value];
  });
  const placeholders = entries.map((_, index) => `($${index * 2 + 1}, $${index * 2 + 2}, now())`).join(',');
  await db.query(
    `INSERT INTO store_settings (key, value, updated_at) VALUES ${placeholders}
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    entries.flat(),
  );
  invalidateSettings();
}
