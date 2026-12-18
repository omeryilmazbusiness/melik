const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const FETCH_TIMEOUT_MS = 8_000;

function resolveApiBase(): string {
  if (API_BASE.startsWith('http://') || API_BASE.startsWith('https://')) {
    return API_BASE;
  }

  const path = API_BASE.startsWith('/') ? API_BASE : `/${API_BASE}`;

  // Tarayıcıda göreli yol aynı origin'e gider (API + web tek serviste).
  // Aşağıdaki sunucu çözümlemesi (API_BASE_URL / PORT) tarayıcıda yoktur ve yanlış adrese giderdi.
  if (typeof window !== 'undefined') {
    return path;
  }

  // Build sırasında API yok — hızlı fail (localhost:1 dinlemiyor)
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    return `http://127.0.0.1:1${path}`;
  }

  if (process.env.API_BASE_URL) {
    return `${process.env.API_BASE_URL.replace(/\/$/, '')}${path}`;
  }

  if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}${path}`;
  }

  const port = process.env.PORT || '3000';
  return `http://127.0.0.1:${port}${path}`;
}

async function fetchApi<T>(endpoint: string, options?: RequestInit & { cache?: RequestCache }): Promise<T> {
  const { cache, ...fetchOptions } = options || {};
  const res = await fetch(`${resolveApiBase()}${endpoint}`, {
    ...fetchOptions,
    cache: cache ?? 'default',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      'Content-Type': 'application/json',
      ...fetchOptions?.headers,
    },
  });

  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }

  return res.json();
}

async function fetchApiServer<T>(endpoint: string): Promise<T> {
  const res = await fetch(`${resolveApiBase()}${endpoint}`, {
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }

  return res.json();
}

export async function getCategories() {
  return fetchApiServer<{ data: import('./types').Category[] }>('/categories');
}

export async function getProducts(params?: Record<string, string>) {
  const query = params ? `?${new URLSearchParams(params)}` : '';
  return fetchApiServer<{ data: import('./types').Product[]; meta: { total: number } }>(`/products${query}`);
}

export async function getProductSections() {
  return fetchApiServer<{ data: import('./types').ProductSection[] }>('/products/sections');
}

export async function getLatestProducts(limit = 12) {
  return fetchApiServer<{ data: import('./types').Product[] }>(`/products/latest?limit=${limit}`);
}

export async function getBanner(id: string | number) {
  return fetchApiServer<{ data: import('./types').Banner }>(`/banners/${id}`);
}

export async function getBannerProducts(id: string | number) {
  return fetchApiServer<{
    data: {
      banner: import('./types').Banner;
      products: import('./types').Product[];
    };
  }>(`/banners/${id}/products`);
}

export async function getBanners() {
  return fetchApiServer<{ data: import('./types').Banner[] }>('/banners');
}

export async function getCampaigns() {
  return fetchApiServer<{ data: import('./types').Campaign[] }>('/campaigns');
}

export async function getPromoTiles() {
  return fetchApiServer<{ data: import('./types').PromoTile[] }>('/promo-tiles');
}

export async function searchProducts(params: Record<string, string>) {
  const query = new URLSearchParams(params).toString();
  return fetchApi<{ data: import('./types').Product[]; meta: Record<string, unknown> }>(`/search?${query}`, { cache: 'no-store' });
}

export async function getSearchSuggestions(q: string) {
  return fetchApi<{ data: import('./types').SearchSuggestion[] }>(`/search/suggestions?q=${encodeURIComponent(q)}`, { cache: 'no-store' });
}

export async function getProduct(slug: string) {
  return fetchApiServer<{ data: import('./types').Product }>(`/products/${slug}`);
}

export async function getRelatedProducts(slug: string) {
  return fetchApiServer<{ data: import('./types').RelatedProduct[] }>(`/products/${slug}/related`);
}

export async function getCartSettings() {
  return fetchApi<{ data: import('./cart-rules').CartSettings }>('/settings', { cache: 'no-store' });
}

export async function getProductFresh(slug: string) {
  return fetchApi<{ data: import('./types').Product }>(`/products/${encodeURIComponent(slug)}`, { cache: 'no-store' });
}
