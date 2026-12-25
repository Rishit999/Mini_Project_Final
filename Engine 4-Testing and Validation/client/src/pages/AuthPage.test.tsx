import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import AuthPage from './AuthPage';
import MemberDashboard from './MemberDashboard';
import MembershipPage from './MembershipPage';
import Navbar from '../components/layout/Navbar';
import { useAuthStore } from '../stores/authStore';
import { getMockResponse } from '../api/mockData';

vi.mock('../api/gym.api', async () => {
  const { getMockResponse: mockFn } = await import('../api/mockData');
  const callMock = (method: string, url: string, data?: any) => {
    const res = mockFn(method, url, data);
    if (res.status >= 400) {
      return Promise.reject({ response: res });
    }
    return Promise.resolve(res);
  };
  return {
    memberApi: {
      getStats: (id: number) => callMock('GET', `/api/members/${id}/stats`),
    },
    membershipApi: {
      getMemberships: () => callMock('GET', '/api/memberships'),
    },
    achievementApi: {
      getMember: (memberId: number) => callMock('GET', `/api/achievements/member/${memberId}`),
    },
  };
});

vi.mock('../api/booking.api', async () => {
  const { getMockResponse: mockFn } = await import('../api/mockData');
  return {
    bookingApi: {
      getBookings: () => Promise.resolve(mockFn('GET', '/api/bookings')),
    },
  };
});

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

describe('AuthPage — Member auth + top-right Admin Sign In toggle', () => {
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
          <Route
            path="/"
            element={
              <div>
                <Navbar />
                <div>Landing Page</div>
              </div>
            }
          />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/admin/login" element={<Navigate to="/auth?mode=admin" replace />} />
          <Route
            path="/dashboard"
            element={
              <div>
                <Navbar />
                <div>Member Dashboard</div>
              </div>
            }
          />
          <Route path="/membership" element={<div>Membership Page</div>} />
          <Route
            path="/admin"
            element={
              <div>
                <Navbar />
                <div>Admin Dashboard</div>
              </div>
            }
          />
        </Routes>
      </MemoryRouter>
    );
  }

  it('shows Admin button in top-right, switches to Admin Sign In form, and returns via Back to Member Login', async () => {
    renderAuth('/auth');

    expect(screen.queryByText(/admin@gymverse\.com/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Choose your account type to continue/i)).not.toBeInTheDocument();
    expect(screen.getByText(/demo@gymverse\.com/i)).toBeInTheDocument();

    const adminBtn = screen.getByRole('button', { name: /Admin/i });
    fireEvent.click(adminBtn);

    expect(await screen.findByRole('heading', { name: /Admin Sign In/i })).toBeInTheDocument();
    expect(screen.getByText(/Authorized staff only/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Register/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Back to Member Login/i }));
    expect(await screen.findByRole('button', { name: /Login to GYMVERSE/i })).toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('Landing header shows Admin button to logged-out visitors and opens /auth in admin mode; hidden when logged in', async () => {
    const { unmount } = renderAuth('/');
    const headerAdminLink = screen.getByRole('link', { name: /Admin/i });
    expect(headerAdminLink).toHaveAttribute('href', '/auth?mode=admin');

    fireEvent.click(headerAdminLink);
    expect(await screen.findByRole('heading', { name: /Admin Sign In/i })).toBeInTheDocument();
    unmount();

    // Logged-in member does not see the header Admin button
    useAuthStore.setState({
      token: 'jwt-token-demo@gymverse.com-1',
      user: { id: 2, email: 'demo@gymverse.com', role: 'MEMBER' },
      member: { id: 2, firstName: 'Demo', lastName: 'Member', phone: '+91-9876543210' },
      isAuthenticated: true,
    });
    renderAuth('/');
    expect(screen.queryByRole('link', { name: /Admin/i })).not.toBeInTheDocument();
  });

  it('redirects legacy /admin/login route to /auth in admin mode', async () => {
    renderAuth('/admin/login');
    expect(await screen.findByRole('heading', { name: /Admin Sign In/i })).toBeInTheDocument();
    expect(screen.getByText(/Authorized staff only/i)).toBeInTheDocument();
  });

  it('Register tab uses anti-suggestion password masking, goes straight to Login tab without Save popup or auto-login, and keeps Login form untouched', async () => {
    renderAuth('/auth?tab=register');

    expect(screen.queryByText(/Choose your account type to continue/i)).not.toBeInTheDocument();

    const firstNameInput = screen.getByPlaceholderText('John') as HTMLInputElement;
    const lastNameInput = screen.getByPlaceholderText('Doe') as HTMLInputElement;
    const emailInput = screen.getByPlaceholderText('you@example.com') as HTMLInputElement;
    const passInput = screen.getByPlaceholderText('Min. 6 characters') as HTMLInputElement;

    expect(firstNameInput.value).toBe('');
    expect(lastNameInput.value).toBe('');
    expect(emailInput.value).toBe('');
    expect(passInput.value).toBe('');
    expect(firstNameInput).toHaveAttribute('autocomplete', 'off');
    expect(lastNameInput).toHaveAttribute('autocomplete', 'off');
    expect(emailInput).toHaveAttribute('autocomplete', 'off');
    expect(passInput).toHaveAttribute('autocomplete', 'off');
    expect(passInput).toHaveAttribute('autocorrect', 'off');
    expect(passInput).toHaveAttribute('autocapitalize', 'none');
    expect(passInput).toHaveAttribute('spellcheck', 'false');
    expect(passInput.getAttribute('name')).toBe('new-secret');
    // jsdom does not support -webkit-text-security, so fallback keeps type="password"
    expect(passInput.type).toBe('password');

    // Eye toggle reveals/hides password
    fireEvent.click(screen.getByRole('button', { name: /Show password/i }));
    expect(passInput.type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: /Hide password/i }));
    expect(passInput.type).toBe('password');

    fireEvent.change(firstNameInput, { target: { value: 'John' } });
    fireEvent.change(lastNameInput, { target: { value: 'Ram' } });
    fireEvent.change(emailInput, { target: { value: 'johnram3@gmail.com' } });
    fireEvent.change(passInput, { target: { value: 'secret123' } });
    fireEvent.change(screen.getByPlaceholderText('+91-9876543210'), { target: { value: '+91-9876543210' } });
    const dobInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dobInput, { target: { value: '1997-04-10' } });

    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    // Straight to Login tab with no Save password? popup and no auto-login
    expect(await screen.findByText('Account created. Please log in.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Save password?')).not.toBeInTheDocument();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().token).toBeNull();
    expect(screen.queryByText('Member Dashboard')).not.toBeInTheDocument();

    const loginEmailInput = screen.getByPlaceholderText('you@example.com') as HTMLInputElement;
    const loginPassInput = screen.getByPlaceholderText('••••••••') as HTMLInputElement;
    expect(loginEmailInput.value).toBe('johnram3@gmail.com');
    expect(loginPassInput.value).toBe('');
    expect(loginEmailInput).toHaveAttribute('autocomplete', 'username');
    expect(loginPassInput).toHaveAttribute('autocomplete', 'current-password');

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

  it('uses type="text" with -webkit-text-security: disc on Register password when supported and toggles with eye button', () => {
    const origCss = (globalThis as any).CSS;
    (globalThis as any).CSS = { supports: (prop: string, val: string) => prop === '-webkit-text-security' && val === 'disc' };
    try {
      renderAuth('/auth?tab=register');
      const passInput = screen.getByPlaceholderText('Min. 6 characters') as HTMLInputElement;
      expect(passInput.type).toBe('text');
      expect((passInput.style as any).webkitTextSecurity || passInput.style.getPropertyValue('-webkit-text-security')).toBe('disc');

      fireEvent.click(screen.getByRole('button', { name: /Show password/i }));
      expect(passInput.type).toBe('text');
      expect((passInput.style as any).webkitTextSecurity || passInput.style.getPropertyValue('-webkit-text-security')).toBe('none');
    } finally {
      (globalThis as any).CSS = origCss;
    }
  });

  it('registers a new member -> straight to Login tab -> logs in -> lands on MemberDashboard with empty membership state -> Get Membership opens MembershipPage', async () => {
    render(
      <MemoryRouter initialEntries={['/auth?tab=register']}>
        <Routes>
          <Route
            path="/"
            element={
              <div>
                <Navbar />
                <div>Landing Page</div>
              </div>
            }
          />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/dashboard" element={<MemberDashboard />} />
          <Route path="/membership" element={<MembershipPage />} />
          <Route path="/admin" element={<div>Admin Dashboard</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText('John'), { target: { value: 'Alex' } });
    fireEvent.change(screen.getByPlaceholderText('Doe'), { target: { value: 'Roy' } });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'alexroy@gmail.com' } });
    fireEvent.change(screen.getByPlaceholderText('Min. 6 characters'), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByPlaceholderText('+91-9876543210'), { target: { value: '+91-9876543210' } });
    const dobInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dobInput, { target: { value: '1999-05-12' } });

    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    expect(await screen.findByText('Account created. Please log in.')).toBeInTheDocument();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);

    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /Login to GYMVERSE/i }));

    expect(await screen.findByText('No active membership')).toBeInTheDocument();
    const getMemBtn = screen.getByRole('button', { name: /Get Membership/i });
    fireEvent.click(getMemBtn);

    expect(await screen.findByRole('heading', { name: /Membership Plans/i })).toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('rejects ADMIN on member login, rejects MEMBER on admin form, and authenticates valid admin & member', async () => {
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

    // Valid admin password on member form instructs user to use Admin button
    fireEvent.change(passInput, { target: { value: 'admin123' } });
    fireEvent.click(screen.getByRole('button', { name: /Login to GYMVERSE/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Please use the Admin button to sign in.');
    });

    // Switch to Admin Sign In form
    fireEvent.click(screen.getByRole('button', { name: /Admin/i }));
    const adminEmail = await screen.findByPlaceholderText('staff@gymverse.com');
    const adminPass = screen.getByPlaceholderText('••••••••');

    // Member account rejected on admin form
    fireEvent.change(adminEmail, { target: { value: 'demo@gymverse.com' } });
    fireEvent.change(adminPass, { target: { value: 'member123' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Access denied. This page is for authorized staff only.'
      );
    });

    // Unlisted random email rejected with Invalid email or password
    fireEvent.change(adminEmail, { target: { value: 'unknown@gymverse.com' } });
    fireEvent.change(adminPass, { target: { value: 'anything' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    });

    // Valid admin signs in -> Admin Dashboard (Book Slot hidden in Navbar), Logout returns to /auth?mode=admin
    fireEvent.change(adminEmail, { target: { value: 'admin@gymverse.com' } });
    fireEvent.change(adminPass, { target: { value: 'admin123' } });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByText('Admin Dashboard')).toBeInTheDocument();
    });
    expect(useAuthStore.getState().user?.role).toBe('ADMIN');
    expect(screen.queryByRole('link', { name: /Book Slot/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Logout/i }));
    expect(await screen.findByRole('heading', { name: /Admin Sign In/i })).toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
