import { Router } from 'express';
import { getSettings, saveSettings, settingKeys } from '../settings.js';
import { field, jsonError, validEmail } from '../utils.js';

export const settingsAdmin = Router();

settingsAdmin.get('/settings', async (_req, res) => {
  res.page('Admin/Settings', { settings: await getSettings() });
});

settingsAdmin.post('/settings', async (req, res) => {
  const body = req.body ?? {};
  const values = {};
  for (const key of settingKeys) {
    if (body[key] !== undefined) values[key] = typeof body[key] === 'boolean' ? body[key] : field(String(body[key]));
  }
  const current = await getSettings();
  const merged = { ...current, ...values };
  const errors = {};

  if (!merged.store_name || merged.store_name.length > 120) errors.store_name = 'Enter a store name of up to 120 characters.';
  const whatsapp = String(merged.whatsapp_number || '').replace(/\D/g, '');
  if (!/^\d{8,15}$/.test(whatsapp)) errors.whatsapp_number = 'Enter the WhatsApp number with country code, 8–15 digits.';
  if (!validEmail(String(merged.contact_email || ''))) errors.contact_email = 'Enter a valid contact email or leave it blank.';
  for (const key of ['instagram_url', 'facebook_url', 'youtube_url']) {
    const value = String(merged[key] || '');
    if (value && !/^https:\/\/[^\s]+$/i.test(value)) errors[key] = 'Use a full https:// link.';
  }
  for (const key of ['delivery_charge_paise', 'free_delivery_threshold_paise']) {
    const value = Number(merged[key]);
    if (!Number.isInteger(value) || value < 0 || value > 100000000) errors[key] = 'Enter a valid amount of zero or more.';
  }
  if (!['pending', 'confirmed'].includes(merged.stock_deduction_stage)) errors.stock_deduction_stage = 'Choose a stock deduction stage.';
  for (const key of ['return_policy', 'privacy_policy', 'announcement_bar', 'store_address']) {
    if (String(merged[key] || '').length > 8000) errors[key] = 'This field is too long.';
  }
  const logo = String(merged.logo_url || '');
  if (logo && !(/^\/uploads\/[0-9a-f-]{36}(?:-thumb)?\.webp$/.test(logo) || /^\/images\/[\w./-]+$/.test(logo) || /^https:\/\/[^/]+\//.test(logo))) {
    errors.logo_url = 'Upload the logo again.';
  }
  if (Object.keys(errors).length) return jsonError(res, 422, 'Please check the store settings.', errors);

  values.whatsapp_number = whatsapp;
  values.logo_url = logo;
  values.store_available = String(merged.store_available);
  await saveSettings({ ...merged, ...values });
  res.json({ ok: true, message: 'Store settings saved.' });
});
