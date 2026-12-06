import { bumpStoreVersion } from './store-cache.js';

function csrf() {
  return document.cookie.split('; ').find(cookie => cookie.startsWith('XSRF-TOKEN='))?.slice(11) ?? '';
}

export class ApiError extends Error {
  constructor(message, errors = {}, status = 0) {
    super(message);
    this.errors = errors;
    this.status = status;
  }
}

export async function adminApi(url, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf() } : { 'X-XSRF-TOKEN': csrf() }),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(/\/emails\/[^/]+\/send$/.test(url) ? 70000 : 30000),
    });
  } catch (error) {
    throw new ApiError(error.name === 'TimeoutError'
      ? 'The request timed out. Check the current record before trying again.'
      : 'Could not connect to the store. Check your connection and try again.');
  }
  if (response.redirected && new URL(response.url).pathname === '/admin/login') {
    throw new ApiError('Your session expired. Sign in again.', {}, 401);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.ok !== true) {
    throw new ApiError(data?.message || 'The server returned an unexpected response. Please try again.', data?.errors, response.status);
  }
  if (method !== 'GET' && /^\/admin\/(?:products|categories|collections|banners|settings)/.test(url)) {
    bumpStoreVersion();
  }
  return data;
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadAdminImage(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP image.');
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('Images must be 5 MB or smaller.');
  let image = file;
  // JSON base64 adds 33% overhead. Leave room for the request envelope.
  const transportLimit = 2_850_000;
  if (file.size > transportLimit) {
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      image = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.84));
    } catch {
      throw new Error('The image could not be compressed. Try a smaller JPEG or WebP.');
    } finally {
      bitmap?.close();
    }
    if (!image || image.size > transportLimit) throw new Error('Try a smaller image to upload it from this device.');
  }
  const data = await fileToDataUrl(image);
  return adminApi('/admin/uploads/image', { method: 'POST', body: { contentType: image.type, data } });
}

export function whatsappContact(phone, message) {
  return 'https://wa.me/' + String(phone).replace(/\D/g, '') + '?text=' + encodeURIComponent(message);
}
