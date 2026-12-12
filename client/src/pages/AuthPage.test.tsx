import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthPage from './AuthPage';
import { useAuthStore } from '../stores/authStore';
import { getMockResponse } from '../api/mockData';

vi.mock('../api/auth.api', async () => {
  const { getMockResponse: mockFn } = await import('../api/mockData');
  const callMock = (method: string, url: string, data?: any) => {
    const res = mockFn(method, url, data);
    if (res.status >= 400) {
      return Promise.reject({ response: res });
    }
    return Promise.resolve(res);
  };
  return {
    authApi: {
      login: (email: string, password: string) => callMock('POST', '/api/auth/login', { email, password }),
      adminLogin: (email: string, password: string) =>
        callMock('POST', '/api/auth/admin/login', { email, password }),
      register: (payload: any) => callMock('POST', '/api/auth/register', payload),
      getMe: () => callMock('GET', '/api/auth/me'),
    },
  };
});

describe('AuthPage — Member-only login & registration', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      token: null,
      user: null,
      member: null,
      activeMembership: null,
      isAuthenticated: false,
    });
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  function renderAuth(initialPath = '/auth') {
    return render(
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/dashboard" element={<div>Member Dashboard</div>} />
          <Route path="/membership" element={<div>Membership Page</div>} />
          <Route path="/admin" element={<div>Admin Dashboard</div>} />
        </Routes>
      </MemoryRouter>
    );
  }

  it('does not show Admin demo credentials, account-type cards, or links to /admin/login', () => {
    renderAuth('/auth');

    expect(screen.queryByText(/admin@gymverse\.com/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Choose your account type to continue/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /admin/i })).not.toBeInTheDocument();
    expect(screen.getByText(/demo@gymverse\.com/i)).toBeInTheDocument();
  });

  it('Register tab goes directly to Member form with no account-type cards and registers a MEMBER', async () => {
    renderAuth('/auth?tab=register');

    expect(screen.queryByText(/Choose your account type to continue/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Admin/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('John'), { target: { value: 'John' } });
    fireEvent.change(screen.getByPlaceholderText('Doe'), { target: { value: 'Ram' } });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'johnram3@gmail.com' } });
    fireEvent.change(screen.getByPlaceholderText('Min. 6 characters'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByPlaceholderText('+91-9876543210'), { target: { value: '+91-9876543210' } });
    const dobInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dobInput, { target: { value: '1997-04-10' } });

    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    await waitFor(() => {
      expect(screen.getByText('Membership Page')).toBeInTheDocument();
    });
    expect(useAuthStore.getState().user?.role).toBe('MEMBER');

    // Tampered role field in mockData /auth/register still creates MEMBER
    const tamperedReg = getMockResponse('POST', '/api/auth/register', {
      role: 'ADMIN',
      email: 'hacker@test.com',
      password: 'secret123',
      firstName: 'H',
      lastName: 'K',
    });
    expect(tamperedReg.status).toBe(201);
    expect(tamperedReg.data.data.user.role).toBe('MEMBER');
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('rejects ADMIN login on member /auth page and uses generic error for wrong password', async () => {
    renderAuth('/auth');

    const emailInput = screen.getByPlaceholderText('you@example.com') as HTMLInputElement;
    const passInput = screen.getByPlaceholderText('••••••••') as HTMLInputElement;

    // Wrong password for admin email returns generic Invalid email or password
    fireEvent.change(emailInput, { target: { value: 'admin@gymverse.com' } });
    fireEvent.change(passInput, { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: /Login to GYMVERSE/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    });

    // Valid admin password on member portal instructs user to use admin sign-in page
    fireEvent.change(passInput, { target: { value: 'admin123' } });
    fireEvent.click(screen.getByRole('button', { name: /Login to GYMVERSE/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Please use the admin sign-in page.');
    });

    // Member credentials succeed and navigate to Member Dashboard
    fireEvent.change(emailInput, { target: { value: 'demo@gymverse.com' } });
    fireEvent.change(passInput, { target: { value: 'member123' } });
    fireEvent.click(screen.getByRole('button', { name: /Login to GYMVERSE/i }));

    await waitFor(() => {
      expect(screen.getByText('Member Dashboard')).toBeInTheDocument();
    });
    expect(useAuthStore.getState().user?.role).toBe('MEMBER');
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
