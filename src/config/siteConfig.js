const DEFAULT_DEV_SITE_URL = 'http://localhost:5173';
const DEFAULT_PROD_SITE_URL = 'https://www.bannagarefabrication.com';

function normalizeSiteUrl(rawUrl, fallbackUrl) {
  const candidate = rawUrl === undefined || rawUrl === null ? '' : String(rawUrl).trim();
  const base = candidate || fallbackUrl;
  return base.replace(/\/+$/, '');
}

const defaultSiteUrl = import.meta.env.PROD ? DEFAULT_PROD_SITE_URL : DEFAULT_DEV_SITE_URL;

/**
 * Centralized frontend website base URL (separate from backend VITE_API_BASE_URL).
 * Configured via VITE_APP_BASE_URL in .env.development / .env.production.
 */
export const SITE_BASE_URL = normalizeSiteUrl(import.meta.env.VITE_APP_BASE_URL, defaultSiteUrl);

function extractBasename(siteUrl) {
  try {
    const pathname = new URL(siteUrl).pathname.replace(/\/+$/, '');
    return pathname || '/';
  } catch {
    return '/';
  }
}

/**
 * React Router basename derived from SITE_BASE_URL ('/' for root-domain deployments).
 */
export const APP_BASENAME = extractBasename(SITE_BASE_URL);

/**
 * Builds an absolute frontend URL from a relative route path.
 * Example: getAppUrl('/admin/products') -> 'https://www.bannagarefabrication.com/admin/products'
 */
export function getAppUrl(path = '') {
  if (!path) return SITE_BASE_URL;
  const trimmed = String(path).trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${SITE_BASE_URL}${normalizedPath}`;
}
