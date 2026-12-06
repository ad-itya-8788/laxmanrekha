import { bumpStoreVersion } from './store-cache.js';

function csrf() {
  const entry = document.cookie.split(';').map(cookie => cookie.trim()).find(cookie => cookie.startsWith('XSRF-TOKEN='));
  if (!entry) return '';
  try {
    return decodeURIComponent(entry.slice('XSRF-TOKEN='.length));
  } catch {
    return '';
  }
}

function redirectToLogin() {
  if (typeof window === 'undefined' || window.location.pathname === '/admin/login') return;
  const returnTo = window.location.pathname + window.location.search;
  window.location.replace('/admin/login?returnTo=' + encodeURIComponent(returnTo));
}

export class ApiError extends Error {
  constructor(message, errors = {}, status = 0) {
    super(message);
    this.errors = errors;
    this.status = status;
  }
}

export async function adminApi(url, { method = 'GET', body, csrfRetried = false } = {}) {
  const requestMethod = method.toUpperCase();
  let response;
  try {
    response = await fetch(url, {
    method: requestMethod,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      'X-XSRF-TOKEN': csrf(),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(/\/emails\/[^/]+\/send$/.test(url) ? 70000 : 30000),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(error.name === 'TimeoutError'
      ? 'The request timed out. Check the current record before trying again.'
      : 'Could not connect to the store. Check your connection and try again.');
  }
  const data = await response.json().catch(() => null);
  if (response.status === 401 || (response.redirected && new URL(response.url).pathname === '/admin/login')) {
    redirectToLogin();
    throw new ApiError('Your admin session expired. Redirecting to sign in.', {}, 401);
  }
  if (response.status === 419) {
    if (requestMethod === 'GET' && !csrfRetried) {
      return adminApi(url, { method: requestMethod, body, csrfRetried: true });
    }
    throw new ApiError(data?.message || 'Your security token was refreshed. Please retry this action.', data?.errors, 419);
  }
  if (!response.ok || data?.ok !== true) {
    throw new ApiError(data?.message || 'The server returned an unexpected response. Please try again.', data?.errors, response.status);
  }
  if (requestMethod !== 'GET' && /^\/admin\/(?:products|categories|collections|banners|settings)/.test(url)) {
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
