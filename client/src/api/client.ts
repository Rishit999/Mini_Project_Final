import axios from 'axios';
import { useAuthStore } from '../stores/authStore';
import { getMockResponse } from './mockData';

const DEMO_MODE_STORAGE_KEY = 'gymverse_demo_mode';
const CSRF_COOKIE_NAME = 'gymverse_csrf';
const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

export function isExplicitDemoModeEnabled(): boolean {
  try {
    if ((import.meta as any).env?.VITE_DEMO_MODE === 'true') {
      return true;
    }
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(DEMO_MODE_STORAGE_KEY) === '1') {
      return true;
    }
  } catch {}
  return false;
}

export function setExplicitDemoMode(enabled: boolean): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (enabled) {
        sessionStorage.setItem(DEMO_MODE_STORAGE_KEY, '1');
      } else {
        sessionStorage.removeItem(DEMO_MODE_STORAGE_KEY);
      }
    }
  } catch {}
}

function readCookie(name: string): string | null {
  try {
    if (typeof document === 'undefined' || !document.cookie) return null;
    for (const part of document.cookie.split(';')) {
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      if (part.slice(0, eq).trim() === name) {
        return decodeURIComponent(part.slice(eq + 1).trim());
      }
    }
  } catch {}
  return null;
}

const apiClient = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
  timeout: 5000,
});

// Attach CSRF double-submit header on mutating cookie-authenticated requests
apiClient.interceptors.request.use((config) => {
  const method = String(config.method || 'get').toLowerCase();
  if (MUTATING_METHODS.has(method)) {
    const csrf = readCookie(CSRF_COOKIE_NAME);
    if (csrf) {
      config.headers['X-CSRF-Token'] = csrf;
    }
  }
  return config;
});

// Interceptor: use isolated Demo Mock response ONLY when explicitly enabled in dev/tests.
// Never silently fall back to Demo Mode on live API outages or auth failures.
apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    const reqUrl = String(err.config?.url || '');
    const isAuthAttempt =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/register') ||
      reqUrl.includes('/auth/forgot-password') ||
      reqUrl.includes('/auth/reset-password');

    const token = useAuthStore.getState().token;
    const isDemoSession = typeof token === 'string' && token.startsWith('jwt-token-');
    const isExplicitDemoEnv = isExplicitDemoModeEnabled();

    if (err.response?.status === 401 && !isAuthAttempt && !isDemoSession) {
      useAuthStore.getState().logout();
      if (
        typeof window !== 'undefined' &&
        !window.location.pathname.startsWith('/auth') &&
        !window.location.pathname.startsWith('/reset-password') &&
        !window.location.pathname.startsWith('/forgot-password') &&
        !window.location.pathname.startsWith('/check-email')
      ) {
        window.location.href = '/auth';
      }
      return Promise.reject(err);
    }

    const shouldUseMock = isDemoSession || isExplicitDemoEnv;

    if (shouldUseMock) {
      console.warn(`[GYMVERSE Demo Mode] Using mock response for: ${err.config?.url}`);
      let reqData = err.config?.data;
      if (typeof reqData === 'string') {
        try {
          reqData = JSON.parse(reqData);
        } catch {}
      }
      if (!reqData && err.config?.params) {
        reqData = err.config.params;
      }
      const mockRes = getMockResponse(err.config?.method || 'get', err.config?.url || '', reqData);
      if (mockRes && typeof mockRes.status === 'number' && mockRes.status >= 400) {
        return Promise.reject({ response: mockRes, config: err.config, isMockError: true });
      }
      return Promise.resolve(mockRes);
    }

    return Promise.reject(err);
  }
);

export default apiClient;
