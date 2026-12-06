const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
export const appUrl = new URL(process.env.APP_URL || (vercelHost ? 'https://' + vercelHost : 'http://localhost:3000'));
export const envWhatsapp = process.env.STORE_WHATSAPP_NUMBER || '917666061472';
export const hosted = process.env.VERCEL === '1';

if (!['http:', 'https:'].includes(appUrl.protocol) || !/^\d{8,15}$/.test(envWhatsapp)) {
  throw new Error('Check APP_URL and STORE_WHATSAPP_NUMBER.');
}
