import axios from 'axios';
import { API_BASE_URL, API_ENDPOINTS, API_TIMEOUT } from './config';

let unauthorizedHandler = null;
let csrfTokenCache = null;
let csrfHeaderCache = 'X-XSRF-TOKEN';
let csrfFetchPromise = null;

const UNSAFE_HTTP_METHODS = new Set(['post', 'put', 'patch', 'delete']);

function readCookieValue(name) {
  if (typeof document === 'undefined' || !document.cookie) {
    return null;
  }
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT,
  withCredentials: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  withXSRFToken: true,
  headers: {
    Accept: 'application/json',
  },
});

async function ensureCsrfToken() {
  const cookieToken = readCookieValue('XSRF-TOKEN');
  if (cookieToken) {
    return cookieToken;
  }
  if (csrfTokenCache) {
    return csrfTokenCache;
  }
  if (!csrfFetchPromise) {
    csrfFetchPromise = apiClient
      .get(API_ENDPOINTS.AUTH_CSRF)
      .then((res) => {
        const cookieAfterFetch = readCookieValue('XSRF-TOKEN');
        if (res?.data?.headerName) {
          csrfHeaderCache = res.data.headerName;
        }
        csrfTokenCache = cookieAfterFetch || res?.data?.token || null;
        return csrfTokenCache;
      })
      .finally(() => {
        csrfFetchPromise = null;
      });
  }
  return csrfFetchPromise;
}

apiClient.interceptors.request.use(
  async (config) => {
    const nextConfig = { ...config };
    nextConfig.headers = { ...(nextConfig.headers || {}) };

    if (nextConfig.data instanceof FormData) {
      // Let browser assign multipart/form-data boundary automatically
      delete nextConfig.headers['Content-Type'];
    } else if (nextConfig.data !== undefined && !nextConfig.headers['Content-Type']) {
      nextConfig.headers['Content-Type'] = 'application/json';
    }

    const method = String(nextConfig.method || 'get').toLowerCase();
    const requestUrl = String(nextConfig.url || '');
    if (UNSAFE_HTTP_METHODS.has(method) && !requestUrl.includes(API_ENDPOINTS.AUTH_CSRF)) {
      const token = await ensureCsrfToken();
      if (token && !nextConfig.headers[csrfHeaderCache]) {
        nextConfig.headers[csrfHeaderCache] = token;
      }
    }

    return nextConfig;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => {
    const requestUrl = String(response?.config?.url || '');
    if (requestUrl.includes(API_ENDPOINTS.LOGIN) || requestUrl.includes(API_ENDPOINTS.LOGOUT)) {
      csrfTokenCache = null;
    }
    return response;
  },
  (error) => {
    const status = error?.response?.status ?? null;
    const isTimeout = error?.code === 'ECONNABORTED';
    const isNetworkError = !error?.response;
    const requestUrl = error?.config?.url || '';

    const normalizedMessage =
      error?.response?.data?.message ||
      (isTimeout
        ? 'Request timed out. Please try again.'
        : isNetworkError
          ? 'Unable to reach the backend server. Please check if the server is running.'
          : error?.message || 'Request failed.');

    error.userMessage = normalizedMessage;
    error.statusCode = status;
    error.isNetworkError = isNetworkError;

    if (
      status === 401 &&
      unauthorizedHandler &&
      !requestUrl.includes('/api/auth/me') &&
      !requestUrl.includes('/login')
    ) {
      unauthorizedHandler(error);
    }

    return Promise.reject(error);
  }
);

export function extractErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.userMessage) {
    return error.userMessage;
  }
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
}

export { apiClient };
export default apiClient;
