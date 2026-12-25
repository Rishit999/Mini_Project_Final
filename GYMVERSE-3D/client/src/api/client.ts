import axios from 'axios';
import { useAuthStore } from '../stores/authStore';
import { getMockResponse } from './mockData';

const apiClient = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 3000,
});

// Attach token to every request
apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Interceptor: use Demo Mock response ONLY when the app is in Demo Mode or backend is unreachable (never for live authenticated API errors)
apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    const reqUrl = String(err.config?.url || '');
    const isAuthAttempt =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/admin/login') ||
      reqUrl.includes('/auth/register');

    const token = useAuthStore.getState().token;
    const isDemoSession = typeof token === 'string' && token.startsWith('jwt-token-');
    const isLiveAuthenticatedUser = Boolean(token && !isDemoSession);

    // If backend 401 Unauthorized (never reload for Demo Mode tokens or during login/register)
    if (err.response?.status === 401 && !isAuthAttempt && !isDemoSession) {
      const isAdminPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
      const isAdminUser = useAuthStore.getState().user?.role === 'ADMIN';
      useAuthStore.getState().logout();
      window.location.href = isAdminPath || isAdminUser ? '/auth?mode=admin' : '/auth';
      return Promise.reject(err);
    }

    // Express API errors always return a JSON object with `success: false` (or `error`).
    // Vite's proxy offline error returns 500 with an empty or non-JSON body.
    const hasExpressJsonError = Boolean(
      err.response?.data &&
      typeof err.response.data === 'object' &&
      ('success' in err.response.data || 'error' in err.response.data)
    );

    const isNetworkOffline =
      !err.response ||
      err.code === 'ERR_NETWORK' ||
      err.code === 'ECONNABORTED' ||
      (err.response.status >= 500 && !hasExpressJsonError);

    const isDbUnavailableForAuth =
      isAuthAttempt &&
      Boolean(
        err.response &&
        err.response.status >= 500
      );

    // Never silently switch a logged-in live user to mock data on 404 or 500 responses.
    // When unauthenticated on login/register and DB/server is down (e.g. XAMPP not started), fall back seamlessly to Demo Mode.
    const shouldUseMock =
      isDemoSession || (!isLiveAuthenticatedUser && (isNetworkOffline || isDbUnavailableForAuth));

    if (shouldUseMock) {
      console.warn(`[GYMVERSE Demo Mode] Using mock response for: ${err.config?.url}`);
      let reqData = err.config?.data;
      if (typeof reqData === 'string') {
        try { reqData = JSON.parse(reqData); } catch {}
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
