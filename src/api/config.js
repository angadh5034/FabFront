const DEFAULT_API_BASE_URL = 'http://localhost:8080';
const DEFAULT_API_TIMEOUT = 15000;

function normalizeBaseUrl(rawUrl) {
  if (rawUrl === undefined || rawUrl === null) {
    return DEFAULT_API_BASE_URL;
  }
  const trimmed = String(rawUrl).trim();
  if (!trimmed) {
    return '';
  }
  return trimmed.replace(/\/+$/, '');
}

const parsedTimeout = Number(import.meta.env.VITE_API_TIMEOUT);

export const API_BASE_URL = normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL);
export const API_TIMEOUT =
  Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : DEFAULT_API_TIMEOUT;

export const API_ENDPOINTS = {
  AUTH_CSRF: '/api/auth/csrf',
  LOGIN: '/login',
  AUTH_ME: '/api/auth/me',
  LOGOUT: '/api/auth/logout',
  PUBLIC_CATEGORIES: '/api/public/categories',
  PUBLIC_RECORDS: '/api/public/records',
  PUBLIC_RECORDS_PAGED: '/api/public/records/paged',
  PUBLIC_RECORDS_LATEST: '/api/public/records/latest',
  CATEGORIES: '/api/categories',
  RECORDS: '/api/records',
  PHOTOS: '/api/photos',
};

/**
 * Resolves backend API/media paths against API_BASE_URL while leaving external and static public assets intact.
 */
export function resolveApiUrl(path) {
  if (!path) return '';
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('blob:') ||
    path.startsWith('data:')
  ) {
    return path;
  }
  if (!path.startsWith('/')) {
    return API_BASE_URL ? `${API_BASE_URL}/${path}` : `/${path}`;
  }
  if (path.startsWith('/api/') || path === '/login' || path === '/getAllUsers') {
    return API_BASE_URL ? `${API_BASE_URL}${path}` : path;
  }
  // Static assets under /images/ etc. are served from the frontend origin
  return path;
}
