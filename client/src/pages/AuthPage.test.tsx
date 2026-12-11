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
      register: (payload: any) => callMock('POST', '/api/auth/register', payload),
      getMe: () => callMock('GET', '/api/auth/me'),
    },
  };
});

describe('AuthPage — Member & Admin role registration and login', () => {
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

  it('Register tab shows Member and Admin buttons, Back link returns to choice, and Member registers & logs in to Member Dashboard', async () => {
    renderAuth('/auth?tab=register');

    expect(screen.getByRole('button', { name: /Member/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Admin/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Member/i }));
    const backBtn = await screen.findByRole('button', { name: /Back/i });
    expect(backBtn).toBeInTheDocument();

    fireEvent.click(backBtn);
    await screen.findByRole('button', { name: /Admin/i });
    fireEvent.click(screen.getByRole('button', { name: /Member/i }));
    await screen.findByRole('button', { name: /Back/i });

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

    const loginRes = getMockResponse('POST', '/api/auth/login', {
      email: 'johnram3@gmail.com',
      password: 'secret123',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.data.data.user.role).toBe('MEMBER');
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('Admin form has no Admin Access Code field, registers Admin directly, and rejects duplicate email', async () => {
    renderAuth('/auth?tab=register');

    fireEvent.click(screen.getByRole('button', { name: /Admin/i }));
    expect(await screen.findByRole('button', { name: /Back/i })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/admin access code/i)).not.toBeInTheDocument();

    const nameInput = screen.getByPlaceholderText('Admin Name') as HTMLInputElement;
    const emailInput = screen.getByPlaceholderText('admin@example.com') as HTMLInputElement;
    const passInput = screen.getByPlaceholderText('Min. 6 characters') as HTMLInputElement;

    // Duplicate email (existing admin@gymverse.com) shows error and keeps typed values
    fireEvent.change(nameInput, { target: { value: 'Alice Boss' } });
    fireEvent.change(emailInput, { target: { value: 'admin@gymverse.com' } });
    fireEvent.change(passInput, { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Admin Account/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Email already registered');
    });
    expect(nameInput.value).toBe('Alice Boss');
    expect(emailInput.value).toBe('admin@gymverse.com');

    // New admin email succeeds with no access code
    fireEvent.change(emailInput, { target: { value: 'alice@gymverse.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Admin Account/i }));

    await waitFor(() => {
      expect(screen.getByText('Admin Dashboard')).toBeInTheDocument();
    });
    expect(useAuthStore.getState().user?.role).toBe('ADMIN');

    const loginRes = getMockResponse('POST', '/api/auth/login', {
      email: 'alice@gymverse.com',
      password: 'secret123',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.data.data.user.role).toBe('ADMIN');
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('admin@gymverse.com / admin123 logs in to Admin Dashboard and wrong password shows error', async () => {
    renderAuth('/auth');

    const emailInput = screen.getByPlaceholderText('you@example.com') as HTMLInputElement;
    const passInput = screen.getByPlaceholderText('••••••••') as HTMLInputElement;

    fireEvent.change(emailInput, { target: { value: 'admin@gymverse.com' } });
    fireEvent.change(passInput, { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: /Login to GYMVERSE/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    });
    expect(emailInput.value).toBe('admin@gymverse.com');

    fireEvent.change(passInput, { target: { value: 'admin123' } });
    fireEvent.click(screen.getByRole('button', { name: /Login to GYMVERSE/i }));

    await waitFor(() => {
      expect(screen.getByText('Admin Dashboard')).toBeInTheDocument();
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
