const WIDTHS = new Set([96, 192, 240, 400, 480, 640, 800, 1200, 1600]);

// Only sources the server-side optimizer accepts. Anything else (arbitrary
// external CDNs, data URLs) is returned untouched.
const OPTIMIZABLE = /^(?:\/uploads\/|\/images\/|https:\/\/[^/]*\.public\.blob\.vercel-storage\.com\/)/i;

export function canOptimize(src) {
  return typeof src === 'string' && OPTIMIZABLE.test(src);
}

export function imageUrl(src, width = 800) {
  if (!src || typeof src !== 'string') return src || '';
  if (!canOptimize(src) || src.startsWith('/img?')) return src;
  const w = WIDTHS.has(Number(width)) ? Number(width) : 800;
  return '/img?src=' + encodeURIComponent(src) + '&w=' + w;
}

export function imageSet(src, widths = [400, 800, 1200]) {
  if (!canOptimize(src)) return undefined;
  const candidates = widths.filter(width => WIDTHS.has(width));
  if (!candidates.length) return undefined;
  return candidates.map(width => imageUrl(src, width) + ' ' + width + 'w').join(', ');
}
