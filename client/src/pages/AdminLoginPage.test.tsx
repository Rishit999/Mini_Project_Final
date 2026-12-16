import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import AdminLoginPage from './AdminLoginPage';
import { useAuthStore } from '../stores/authStore';

function AuthLocationEcho() {
  const loc = useLocation();
  return <div data-testid="auth-target">{`${loc.pathname}${loc.search}`}</div>;
}

describe('AdminLoginPage — legacy URL delegates to unified sign-in and /admin access control', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    useAuthStore.setState({
      token: null,
      user: null,
      member: null,
      trainer: null,
      activeMembership: null,
      isAuthenticated: false,
      authChecked: true,
    });
  });

  it('redirects signed-out visitors to /auth?redirect=%2Fadmin without any standalone admin login form', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/login']}>
        <Routes>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/auth" element={<AuthLocationEcho />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-target')).toHaveTextContent('/auth?redirect=%2Fadmin');
    });
  });

  it('routes already signed-in users from /admin/login to /admin', async () => {
    useAuthStore.setState({
      user: { id: 1, email: 'member@test.com', role: 'MEMBER', canAccessAdmin: false },
      isAuthenticated: true,
      authChecked: true,
    });

    render(
      <MemoryRouter initialEntries={['/admin/login']}>
        <Routes>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<div>Admin Route Target</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Admin Route Target')).toBeInTheDocument();
    });
  });
});
