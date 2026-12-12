import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AdminLoginPage from './AdminLoginPage';
import Navbar from '../components/layout/Navbar';
import { useAuthStore } from '../stores/authStore';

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

describe('AdminLoginPage & role-based logout redirects', () => {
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

  function renderAdminLogin(initialPath = '/admin/login') {
    return render(
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/" element={<div>Landing Page</div>} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route
            path="/admin"
            element={
              <div>
                <Navbar />
                <div>Admin Dashboard</div>
              </div>
            }
          />
          <Route
            path="/dashboard"
            element={
              <div>
                <Navbar />
                <div>Member Dashboard</div>
              </div>
            }
          />
        </Routes>
      </MemoryRouter>
    );
  }

  it('shows Admin Sign In UI with no Register tab or account-type cards, and logs in admin@gymverse.com', async () => {
    renderAdminLogin();

    expect(screen.getByRole('heading', { name: /Admin Sign In/i })).toBeInTheDocument();
    expect(screen.getByText(/Authorized staff only/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Register/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Choose your account type/i)).not.toBeInTheDocument();

    const emailInput = screen.getByPlaceholderText('staff@gymverse.com') as HTMLInputElement;
    const passInput = screen.getByPlaceholderText('••••••••') as HTMLInputElement;

    // Member account rejected on admin portal
    fireEvent.change(emailInput, { target: { value: 'demo@gymverse.com' } });
    fireEvent.change(passInput, { target: { value: 'member123' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Access denied. This page is for authorized staff only.'
      );
    });

    // Wrong password shows generic error
    fireEvent.change(emailInput, { target: { value: 'admin@gymverse.com' } });
    fireEvent.change(passInput, { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    });

    // Valid admin credentials reach Admin Dashboard and Logout goes to /admin/login
    fireEvent.change(passInput, { target: { value: 'admin123' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByText('Admin Dashboard')).toBeInTheDocument();
    });
    expect(useAuthStore.getState().user?.role).toBe('ADMIN');
    expect(screen.getByRole('link', { name: /Dashboard/i })).toHaveAttribute('href', '/admin');
    expect(screen.getByRole('link', { name: /History/i })).toHaveAttribute('href', '/history');
    expect(screen.getByRole('link', { name: /Live Gym/i })).toHaveAttribute('href', '/occupancy');
    expect(screen.queryByRole('link', { name: /Book Slot/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Logout/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Admin Sign In/i })).toBeInTheDocument();
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('redirects already logged-in admin to /admin and already logged-in member to /dashboard', async () => {
    useAuthStore.setState({
      token: 'jwt-token-admin@gymverse.com-1',
      user: { id: 1, email: 'admin@gymverse.com', role: 'ADMIN' },
      member: null,
      isAuthenticated: true,
    });
    const { unmount } = renderAdminLogin('/admin/login');
    await waitFor(() => {
      expect(screen.getByText('Admin Dashboard')).toBeInTheDocument();
    });
    unmount();

    useAuthStore.setState({
      token: 'jwt-token-demo@gymverse.com-1',
      user: { id: 2, email: 'demo@gymverse.com', role: 'MEMBER' },
      member: { id: 2, firstName: 'Demo', lastName: 'Member', phone: '+91-9876543210' },
      isAuthenticated: true,
    });
    renderAdminLogin('/admin/login');
    await waitFor(() => {
      expect(screen.getByText('Member Dashboard')).toBeInTheDocument();
    });

    // Member logout goes to landing page '/'
    expect(screen.getByRole('link', { name: /Dashboard/i })).toHaveAttribute('href', '/dashboard');
    expect(screen.getByRole('link', { name: /Book Slot/i })).toHaveAttribute('href', '/book');
    fireEvent.click(screen.getByRole('button', { name: /Logout/i }));
    await waitFor(() => {
      expect(screen.getByText('Landing Page')).toBeInTheDocument();
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
