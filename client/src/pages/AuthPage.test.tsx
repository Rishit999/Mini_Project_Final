import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthPage from './AuthPage';
import { useAuthStore } from '../stores/authStore';
import { authApi } from '../api/auth.api';

describe('AuthPage — Unified sign-in, Remember Me & Member registration', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.restoreAllMocks();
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
          <Route path="/forgot-password" element={<div>Forgot Password Screen</div>} />
        </Routes>
      </MemoryRouter>
    );
  }

  it('has one shared sign-in with no demo buttons, example credentials, or admin registration', () => {
    renderAuth('/auth');

    expect(screen.queryByText(/Try Demo Mode/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/demo@gymverse\.com/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/admin@gymverse\.com/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Choose your account type/i)).not.toBeInTheDocument();

    const emailInput = screen.getByLabelText(/Email Address/i) as HTMLInputElement;
    const passInput = screen.getByLabelText(/^Password$/i) as HTMLInputElement;
    expect(emailInput.getAttribute('autocomplete')).toBe('username');
    expect(passInput.getAttribute('autocomplete')).toBe('current-password');

    const rememberBox = screen.getByLabelText(/Remember me on this device/i) as HTMLInputElement;
    expect(rememberBox.checked).toBe(false);
    expect(screen.getByText(/Leave unchecked on shared or public computers/i)).toBeInTheDocument();

    const forgotLink = screen.getByRole('link', { name: /Forgot password\?/i });
    expect(forgotLink).toHaveAttribute('href', '/forgot-password');
  });

  it('Register tab shows live PasswordStrengthIndicator and creates an ordinary MEMBER', async () => {
    const registerSpy = vi.spyOn(authApi, 'register').mockResolvedValue({
      data: {
        data: {
          user: { id: 42, email: 'johnram3@gmail.com', role: 'MEMBER', canAccessAdmin: false },
          member: { id: 12, firstName: 'John', lastName: 'Ram', phone: '+91-9876543210' },
        },
      },
    } as any);

    renderAuth('/auth?tab=register');

    expect(screen.queryByText(/Choose your account type/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Admin/i })).not.toBeInTheDocument();

    const pwInput = screen.getByPlaceholderText('Create a strong password') as HTMLInputElement;
    expect(pwInput.getAttribute('autocomplete')).toBe('new-password');

    fireEvent.change(pwInput, { target: { value: 'abc' } });
    expect(screen.getByText(/Strength:\s*Weak/i)).toBeInTheDocument();

    fireEvent.change(pwInput, { target: { value: 'StrongGymPass99!' } });
    expect(screen.getByText(/Strength:\s*Strong/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('John'), { target: { value: 'John' } });
    fireEvent.change(screen.getByPlaceholderText('Doe'), { target: { value: 'Ram' } });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'johnram3@gmail.com' } });
    fireEvent.change(screen.getByPlaceholderText('+91-9876543210'), { target: { value: '+91-9876543210' } });
    const dobInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dobInput, { target: { value: '1997-04-10' } });

    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    await waitFor(() => {
      expect(screen.getByText('Membership Page')).toBeInTheDocument();
    });
    expect(registerSpy).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().user?.role).toBe('MEMBER');
    expect(useAuthStore.getState().user?.canAccessAdmin).toBe(false);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('routes approved admin to /admin when redirect=/admin and rejects /admin redirect for non-admins', async () => {
    const loginSpy = vi.spyOn(authApi, 'login');

    // Non-admin logging in with ?redirect=/admin goes to /dashboard
    loginSpy.mockResolvedValueOnce({
      data: {
        data: {
          user: { id: 5, email: 'user@test.com', role: 'MEMBER', canAccessAdmin: false },
          member: { id: 5, firstName: 'Reg', lastName: 'User', phone: '9999999999' },
        },
      },
    } as any);

    renderAuth('/auth?redirect=%2Fadmin');
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'user@test.com' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'StrongPass1!' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Sign In$/i }).at(-1)!);

    await waitFor(() => {
      expect(screen.getByText('Member Dashboard')).toBeInTheDocument();
    });

    // Reset & sign in approved member with canAccessAdmin=true and Remember Me checked
    useAuthStore.getState().logout({ broadcast: false });
    loginSpy.mockResolvedValueOnce({
      data: {
        data: {
          user: { id: 6, email: 'lead@test.com', role: 'MEMBER', canAccessAdmin: true },
          member: { id: 6, firstName: 'Lead', lastName: 'Member', phone: '8888888888' },
        },
      },
    } as any);

    const rendered = renderAuth('/auth?redirect=%2Fadmin');
    fireEvent.change(rendered.getAllByLabelText(/Email Address/i).at(-1)!, { target: { value: 'lead@test.com' } });
    fireEvent.change(rendered.getAllByLabelText(/^Password$/i).at(-1)!, { target: { value: 'StrongPass1!' } });
    fireEvent.click(rendered.getAllByLabelText(/Remember me on this device/i).at(-1)!);
    fireEvent.click(rendered.container.querySelector('button[type="submit"]')!);

    await waitFor(() => {
      expect(screen.getByText('Admin Dashboard')).toBeInTheDocument();
    });
    expect(loginSpy).toHaveBeenLastCalledWith('lead@test.com', 'StrongPass1!', true);
  });
});
