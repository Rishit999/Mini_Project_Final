import { describe, it, expect, beforeEach } from 'vitest';
import apiClient from './client';
import { useAuthStore } from '../stores/authStore';

describe('apiClient interceptor — no silent mock fallback for live users', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('rejects 500 and 404 Express errors for a logged-in live user instead of returning mock data', async () => {
    useAuthStore.setState({
      token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.live.sig',
      user: { id: 9, email: 'live@gymverse.com', role: 'MEMBER' },
      isAuthenticated: true,
    });

    const handlers = (apiClient.interceptors.response as any).handlers;
    const rejected = handlers[0].rejected;

    await expect(
      rejected({
        config: { method: 'get', url: '/bookings/benefits-status' },
        response: { status: 500, data: { success: false, error: 'Database migration required' } },
      })
    ).rejects.toMatchObject({ response: { status: 500 } });

    await expect(
      rejected({
        config: { method: 'get', url: '/bookings/benefits-status' },
        response: { status: 404, data: { success: false, error: 'Route not found' } },
      })
    ).rejects.toMatchObject({ response: { status: 404 } });
  });

  it('uses mock data when session is in Demo Mode (jwt-token-*)', async () => {
    useAuthStore.setState({
      token: 'jwt-token-demo@gymverse.com-123',
      user: { id: 2, email: 'demo@gymverse.com', role: 'MEMBER' },
      isAuthenticated: true,
    });
    localStorage.setItem(
      'gymverse-auth',
      JSON.stringify({
        state: {
          token: 'jwt-token-demo@gymverse.com-123',
          user: { id: 2, email: 'demo@gymverse.com', role: 'MEMBER' },
          isAuthenticated: true,
        },
      })
    );

    const handlers = (apiClient.interceptors.response as any).handlers;
    const rejected = handlers[0].rejected;

    const res = await rejected({
      config: { method: 'get', url: '/bookings/benefits-status' },
      response: { status: 500, data: '' },
    });

    expect(res.status).toBe(200);
    expect(res.data.data.hasActiveMembership).toBe(true);
    expect(res.data.data.tier).toBe('PREMIUM');

    // Also when Express rejects the Demo Mode token with 401 ("Invalid or expired token"), stay in Demo Mode and do not logout
    const membershipsRes = await rejected({
      config: { method: 'get', url: '/memberships' },
      response: { status: 401, data: { success: false, error: 'Invalid or expired token' } },
    });

    expect(membershipsRes.status).toBe(200);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().token).toBe('jwt-token-demo@gymverse.com-123');
  });

  it('register -> memberships (401 from Express) -> login -> stats (401 from Express) works seamlessly in Demo Mode when MySQL is stopped', async () => {
    useAuthStore.setState({
      token: null,
      user: null,
      member: null,
      isAuthenticated: false,
    });

    const handlers = (apiClient.interceptors.response as any).handlers;
    const rejected = handlers[0].rejected;

    // 1. Register falls back to Demo Mode on 503 DB_UNAVAILABLE
    const regRes = await rejected({
      config: {
        method: 'post',
        url: '/auth/register',
        data: JSON.stringify({
          role: 'MEMBER',
          email: 'freshuser@example.com',
          password: 'password123',
          firstName: 'Fresh',
          lastName: 'User',
          phone: '+91-9876543210',
          dateOfBirth: '2000-01-01',
          gender: 'MALE',
        }),
      },
      response: { status: 503, data: { success: false, error: 'Database unavailable', code: 'DB_UNAVAILABLE' } },
    });
    expect(regRes.status).toBe(201);
    useAuthStore.getState().setAuth(regRes.data.data.token, regRes.data.data.user, regRes.data.data.member);

    // 2. Navigating to /membership triggers /memberships, Express returns 401 for jwt-token-*; Demo Mode must handle it without logging out
    const memRes = await rejected({
      config: { method: 'get', url: '/memberships' },
      response: { status: 401, data: { success: false, error: 'Invalid or expired token' } },
    });
    expect(memRes.status).toBe(200);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    // 3. Logging out and logging back in with the newly registered user works seamlessly
    useAuthStore.getState().logout();
    const loginRes = await rejected({
      config: {
        method: 'post',
        url: '/auth/login',
        data: JSON.stringify({ email: 'freshuser@example.com', password: 'password123' }),
      },
      response: { status: 503, data: { success: false, error: 'Database unavailable', code: 'DB_UNAVAILABLE' } },
    });
    expect(loginRes.status).toBe(200);
    useAuthStore.getState().setAuth(loginRes.data.data.token, loginRes.data.data.user, loginRes.data.data.member);

    // 4. Dashboard stats call with Demo Mode token recovers from Express 401
    const statsRes = await rejected({
      config: { method: 'get', url: `/members/${loginRes.data.data.member.id}/stats` },
      response: { status: 401, data: { success: false, error: 'Invalid or expired token' } },
    });
    expect(statsRes.status).toBe(200);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('falls back to Demo Mode on /auth/login when Express returns 503/500 (MySQL/XAMPP stopped), but not on 401', async () => {
    useAuthStore.setState({
      token: null,
      user: null,
      isAuthenticated: false,
    });

    const handlers = (apiClient.interceptors.response as any).handlers;
    const rejected = handlers[0].rejected;

    const demoLoginRes = await rejected({
      config: {
        method: 'post',
        url: '/auth/login',
        data: JSON.stringify({ email: 'demo@gymverse.com', password: 'member123' }),
      },
      response: { status: 503, data: { success: false, error: 'Database unavailable', code: 'DB_UNAVAILABLE' } },
    });
    expect(demoLoginRes.status).toBe(200);
    expect(demoLoginRes.data.data.token).toMatch(/^jwt-token-/);

    await expect(
      rejected({
        config: {
          method: 'post',
          url: '/auth/login',
          data: JSON.stringify({ email: 'demo@gymverse.com', password: 'wrong' }),
        },
        response: { status: 401, data: { success: false, error: 'Invalid email or password' } },
      })
    ).rejects.toMatchObject({ response: { status: 401 } });
  });

  it('redirects live 401 on an admin route to /admin/login and on a member route to /auth', async () => {
    const handlers = (apiClient.interceptors.response as any).handlers;
    const rejected = handlers[0].rejected;

    const originalLocation = window.location;
    let assignedHref = '';
    let mockPathname = '/admin';
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        get pathname() {
          return mockPathname;
        },
        get href() {
          return assignedHref;
        },
        set href(val: string) {
          assignedHref = val;
        },
      },
    });

    try {
      useAuthStore.setState({
        token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.admin.sig',
        user: { id: 1, email: 'admin@gymverse.com', role: 'ADMIN' },
        isAuthenticated: true,
      });

      await expect(
        rejected({
          config: { method: 'get', url: '/admin/dashboard' },
          response: { status: 401, data: { success: false, error: 'Invalid or expired token' } },
        })
      ).rejects.toBeTruthy();
      expect(assignedHref).toBe('/auth?mode=admin');

      mockPathname = '/dashboard';
      useAuthStore.setState({
        token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.member.sig',
        user: { id: 2, email: 'demo@gymverse.com', role: 'MEMBER' },
        isAuthenticated: true,
      });

      await expect(
        rejected({
          config: { method: 'get', url: '/members/2/stats' },
          response: { status: 401, data: { success: false, error: 'Invalid or expired token' } },
        })
      ).rejects.toBeTruthy();
      expect(assignedHref).toBe('/auth');
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      });
    }
  });
});
