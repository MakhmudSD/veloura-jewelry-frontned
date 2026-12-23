const isBrowser = typeof window !== 'undefined';

export const REACT_APP_API_URL =
  (isBrowser ? process.env.NEXT_PUBLIC_API_URL : process.env.REACT_APP_API_URL) ||
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === 'production' ? 'https://veloura-api-rpx7.onrender.com' : 'http://localhost:3004');

export const REACT_APP_API_GRAPHQL_URL =
  (isBrowser ? process.env.NEXT_PUBLIC_API_GRAPHQL_URL : process.env.REACT_APP_API_GRAPHQL_URL) ||
  process.env.NEXT_PUBLIC_API_GRAPHQL_URL ||
  process.env.REACT_APP_API_GRAPHQL_URL ||
  `${REACT_APP_API_URL.replace(/\/+$/, '')}/graphql`;

export const REACT_APP_API_WS =
  (isBrowser ? process.env.NEXT_PUBLIC_API_WS : process.env.REACT_APP_API_WS) ||
  process.env.NEXT_PUBLIC_API_WS ||
  process.env.REACT_APP_API_WS ||
  REACT_APP_API_GRAPHQL_URL;

// Optionally export site origin too
export const NEXT_PUBLIC_SITE_ORIGIN =
  process.env.NEXT_PUBLIC_SITE_ORIGIN || 'http://localhost:3000';

export const availableProductOptions = ['productBarter', 'productLimited'];

const thisYear = new Date().getFullYear();

export const productYears: number[] = [];
export const toDateRangeISOString = (startYear: number, endYear: number) => ({
	start: new Date(startYear, 0, 1).toISOString(),              // Jan 1, startYear 00:00:00
	end: new Date(endYear, 11, 31, 23, 59, 59, 999).toISOString(), // Dec 31, endYear 23:59:59.999
  });

for (let i = 2020; i <= thisYear; i++) {
	productYears.push(i);
}
export const ringSize: number[] = [
	0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
	11, 12, 13, 14, 15, 16, 17, 18, 19,
	20, 21, 22, 23, 24,
];

export const productWeight = [
	1.0, 1.5, 1.8,2.0, 2.2, 2.5, 2.7, 3.0, 3.3, 3.5, 3.8, 4.0, 4.2,
	4.5, 4.7, 5.0, 5.3, 5.5, 5.8, 6.0, 6.3, 6.5, 6.8, 7.0
  ];
export const productPrice: number[] = [];

const maxPrice = 20000000; // max price you want
const step = 50000; // step amount, you can adjust

for (let price = 0; price <= maxPrice; price += step) {
  productPrice.push(price);
}
export const Messages = {
	error1: 'Something went wrong!',
	error2: 'Please login first!',
	error3: 'Please fulfill all inputs!',
	error4: 'Message is empty!',
	error5: 'Only images with jpeg, jpg, png format allowed!',
};

export const topProductRank = 2


/** @deprecated Legacy compatibility only; use resolvePublicMedia/resolveProductPhoto for visitor content.
 * Resolve an image path from the DB — replaces any localhost origin with the
 *  production API URL so dev-uploaded images render correctly in production. */
export const resolveImageUrl = (path: string | undefined | null, fallback = ''): string => {
  const value = path?.trim();
  if (!value || value.startsWith('//') || value.includes('\\')) return fallback;
  const base = REACT_APP_API_URL.replace(/\/+$/, '');
  if (/^https?:\/\//i.test(value)) {
    // Replace any localhost:<port> origin with the real API origin
    return value.replace(/^https?:\/\/localhost:\d+(?=\/|$)/i, base);
  }
  // Catalog records use backend-hosted /img/products/... and /uploads/...;
  // static storefront fallbacks such as /img/banner/... must remain local.
  if (/^\/(?:img\/products|uploads)\//.test(value)) return `${base}${value}`;
  if (value.startsWith('/')) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return fallback;
  return `${base}/${value}`;
};

export const PRODUCT_PHOTO_PLACEHOLDER = '/img/product-photo-unavailable.svg';
export const PUBLIC_MEDIA_PLACEHOLDER = '/img/media-unavailable.svg';
export type PublicUploadKind = 'member' | 'article' | 'product';

/** Public data may reference only actual upload paths on the configured API.
 * Match the backend UUIDv4 filenames, upload targets/extensions, never concatenate arbitrary URLs.
 * Validate the raw path before URL parsing can normalize traversal or separators. */
export function resolvePublicUpload(path?: string | null, kind?: PublicUploadKind): string | null {
  if (typeof path !== 'string') return null;
  const value = path.trim();
  if (!value || /[\s%?#\\]/.test(value) || value.startsWith('//')) return null;
  try {
    if (!/^https?:\/\//i.test(REACT_APP_API_URL)) return null;
    const api = new URL(REACT_APP_API_URL);
    if (!['http:', 'https:'].includes(api.protocol) || api.username || api.password || api.search || api.hash || api.pathname !== '/') return null;
    const absolute = /^https?:\/\//i.test(value);
    const rawPath = absolute
      ? (value.startsWith(api.origin + '/') ? value.slice(api.origin.length) : '')
      : '/' + value.replace(/^\//, '');
    const match = /^\/uploads\/(member|article|product)\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:png|jpe?g|webp)$/i.exec(rawPath);
    if (!match || !['member', 'article', 'product'].includes(match[1]) || (kind && match[1] !== kind) || rawPath.includes('..')) return null;
    return api.origin + rawPath;
  } catch { return null; }
}

/** Neutral local placeholder for missing, malformed, unknown, or external public media. */
export function resolvePublicMedia(path?: string | null, kind?: PublicUploadKind): string {
  return resolvePublicUpload(path, kind) ?? PUBLIC_MEDIA_PLACEHOLDER;
}

/** Legacy seed chooses random mixed-brand files. No evidence maps them to listings.
 * Only genuine backend product uploads may serve as listing photos. */
export function resolveProductPhoto(path?: string | null): string {
  return resolvePublicUpload(path, 'product') ?? PRODUCT_PHOTO_PLACEHOLDER;
}

export function productPhotoAlt(title: string, path?: string | null): string {
  return resolveProductPhoto(path) === PRODUCT_PHOTO_PLACEHOLDER
    ? 'Photo not available for ' + title
    : title + ' (listing photo)';
}

export function publicMediaAlt(label: string, path?: string | null, kind?: PublicUploadKind): string {
  return resolvePublicMedia(path, kind) === PUBLIC_MEDIA_PLACEHOLDER
    ? 'Image not available for ' + label
    : label + ' (uploaded image)';
}

function applyImageFallback(event: { currentTarget: EventTarget }, fallback: string, alt?: string): void {
  const img = event.currentTarget as HTMLImageElement;
  if (img.getAttribute('src') === fallback) return;
  img.removeAttribute?.('srcset');
  img.src = fallback;
  if (alt !== undefined) img.alt = alt;
}

export function publicMediaError(event: { currentTarget: EventTarget }, label?: string): void {
  applyImageFallback(event, PUBLIC_MEDIA_PLACEHOLDER, label ? 'Image not available for ' + label : undefined);
}

export function productPhotoError(event: { currentTarget: EventTarget }, title: string): void {
  applyImageFallback(event, PRODUCT_PHOTO_PLACEHOLDER, 'Photo not available for ' + title);
}
