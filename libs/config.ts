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


/** Resolve an image path from the DB — replaces any localhost origin with the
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

/** Legacy seed chooses random mixed-brand files. No evidence maps them to listings.
 * Preserve seller-submitted uploads; never use a banner or arbitrary origin as a product photo. */
export function resolveProductPhoto(path?: string | null): string {
  const value = path?.trim() || '';
  if (value === PRODUCT_PHOTO_PLACEHOLDER) return value;
  const resolved = resolveImageUrl(value);
  try {
    const url = new URL(resolved);
    const api = new URL(REACT_APP_API_URL);
    if (!url.username && !url.password && url.origin === api.origin && /^\/uploads\//.test(url.pathname)) return url.href;
  } catch {}
  return PRODUCT_PHOTO_PLACEHOLDER;
}

export function productPhotoAlt(title: string, path?: string | null): string {
  return resolveProductPhoto(path) === PRODUCT_PHOTO_PLACEHOLDER
    ? 'Photo not available for ' + title
    : title + ' (listing photo)';
}

export function productPhotoError(event: { currentTarget: EventTarget }, title: string): void {
  const img = event.currentTarget as HTMLImageElement;
  if (img.getAttribute('src') === PRODUCT_PHOTO_PLACEHOLDER) return;
  img.src = PRODUCT_PHOTO_PLACEHOLDER;
  img.alt = 'Photo not available for ' + title;
}
