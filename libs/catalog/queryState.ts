import type { ProductsInquiry } from '../types/product/product.input';

export function catalogState(loading: boolean, failed: boolean, count: number): 'loading' | 'error' | 'empty' | 'ready' {
  if (failed) return 'error';
  if (loading && count === 0) return 'loading';
  return count === 0 ? 'empty' : 'ready';
}

/** Ignore malformed links and enforce bounded search input before querying. */
export function readCatalogInput(raw: unknown, fallback: ProductsInquiry): ProductsInquiry {
  if (typeof raw !== 'string' || raw.length > 8000) return fallback;
  try {
    const input = JSON.parse(raw);
    if (!input || typeof input !== 'object' || !input.search || typeof input.search !== 'object' || Array.isArray(input.search)) return fallback;
    if (!Number.isSafeInteger(input.page) || input.page < 1 || input.page > 10000 ||
        !Number.isSafeInteger(input.limit) || input.limit < 1 || input.limit > 100) return fallback;
    if (input.sort && !['createdAt', 'productPrice', 'productLikes', 'productViews', 'productRank'].includes(input.sort)) return fallback;
    if (input.direction && !['ASC', 'DESC'].includes(input.direction)) return fallback;
    const search = { ...input.search };
    for (const key of ['locationList', 'categoryList', 'materialList', 'genderList', 'options', 'weightList']) {
      if (search[key] !== undefined && (!Array.isArray(search[key]) || search[key].length > 100)) return fallback;
    }
    if (search.text !== undefined) {
      if (typeof search.text !== 'string') return fallback;
      search.text = search.text.slice(0, 100);
    }
    for (const key of ['brand', 'colorList', 'originList']) {
      if (search[key] !== undefined && (typeof search[key] !== 'string' || search[key].length > 100)) return fallback;
    }
    return { page: input.page, limit: input.limit, sort: input.sort, direction: input.direction, search };
  } catch { return fallback; }
}
