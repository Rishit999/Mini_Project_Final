/**
 * Client UI Regression Suite
 * Covers: U01-U12, F10, F12, F14, F15, F18, F19, T19, T20
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { isEligibleForWelcomeGift, hasCelebratedPayment, markPaymentCelebrated } from '../config/celebrationConfig';
import MemberDashboard from '../pages/MemberDashboard';
import BookingHistoryPage from '../pages/BookingHistoryPage';
import SlotBookingPage from '../pages/SlotBookingPage';
import AdminDashboard from '../pages/AdminDashboard';
import AuthPage from '../pages/AuthPage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import CheckEmailPage from '../pages/CheckEmailPage';
import ResetPasswordPage from '../pages/ResetPasswordPage';
import SecuritySettingsPage from '../pages/SecuritySettingsPage';
import AdminAccessSection from '../components/dashboard/AdminAccessSection';
import { memberApi, membershipApi, achievementApi, gymApi, adminApi } from '../api/gym.api';
import { bookingApi, slotApi } from '../api/booking.api';
import { authApi } from '../api/auth.api';

vi.mock('../components/layout/Navbar', () => ({
  default: () => <nav data-testid="navbar" />,
}));

vi.mock('qrcode.react', () => ({
  QRCodeSVG: ({ value }: { value: string }) => <div data-testid="qr-code" data-value={value} />,
}));

describe('Client UI Regression Suite (U01-U12, F10, F12, F14, F15, F18, F19)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    useAuthStore.setState({ token: null, user: null, member: null, activeMembership: null, isAuthenticated: false });
    window.scrollTo = vi.fn();
    vi.useFakeTimers({ toFake: ['Date'] });
    // Freeze at 15:00 IST on 13 Dec 2026
    vi.setSystemTime(new Date('2026-12-13T15:00:00+05:30'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('U01 & U02: Plan ending today is active through today at 15:00 IST; 06:00-07:00 confirmed session excluded from upcoming', async () => {
    useAuthStore.setState({
      token: 'live-tok',
      user: { id: 1, email: 'u01@test.com', role: 'MEMBER' },
      member: { id: 1, firstName: 'Asha', lastName: 'Rao', phone: '9999999999' },
      activeMembership: null,
      isAuthenticated: true,
    });

    vi.spyOn(memberApi, 'getStats').mockResolvedValue({
      data: { data: { completedWorkouts: 1, workoutStreak: 1, totalXp: 50, benefitsSummary: null } },
    } as any);
    vi.spyOn(membershipApi, 'getMemberships').mockResolvedValue({
      data: {
        data: [
          {
            id: 10,
            tier: 'PREMIUM',
            status: 'ACTIVE',
            startDate: '2026-11-13T00:00:00.000Z',
            endDate: '2026-12-13T00:00:00.000Z',
            monthlyFee: 2999,
          },
        ],
      },
    } as any);
    vi.spyOn(achievementApi, 'getMember').mockResolvedValue({ data: { data: [] } } as any);
    vi.spyOn(bookingApi, 'getBookings').mockResolvedValue({
      data: {
        data: [
          {
            id: 501,
            status: 'CONFIRMED',
            slot: { date: '2026-12-13T00:00:00.000Z', startTime: '06:00', endTime: '07:00', section: { name: 'Cardio Zone' } },
          },
        ],
      },
    } as any);

    render(
      <MemoryRouter>
        <MemberDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Active through today \(last day\)/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/^Expired$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Upcoming Booked Sessions/i)).not.toBeInTheDocument();
  });

  it('U03 & F12: History hides Cancel button for 06:00-07:00 session at 15:00 IST and renders canonical GYMVERSE_ENTRY_PASS QR', async () => {
    vi.spyOn(bookingApi, 'getBookings').mockResolvedValue({
      data: {
        data: [
          {
            id: 601,
            status: 'CONFIRMED',
            qrToken: 'GYMVERSE-BK-PAST',
            bookedAt: '2026-12-12T10:00:00.000Z',
            slot: { date: '2026-12-13T00:00:00.000Z', startTime: '06:00', endTime: '07:00', section: { name: 'Cardio Zone' } },
          },
          {
            id: 602,
            status: 'CONFIRMED',
            qrToken: 'GYMVERSE-BK-FUTURE',
            bookedAt: '2026-12-13T10:00:00.000Z',
            slot: { date: '2026-12-14T00:00:00.000Z', startTime: '18:00', endTime: '19:00', section: { name: 'Yoga Studio' } },
          },
        ],
      },
    } as any);

    render(
      <MemoryRouter>
        <BookingHistoryPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Cardio Zone')).toBeInTheDocument();
    });

    // Card 601 (06:00-07:00 today at 15:00 IST) is Expired (no Cancel button, read-only View ticket)
    expect(screen.getByText('Expired')).toBeInTheDocument();
    // Only future tomorrow booking 602 has Cancel Booking and Show QR Code button
    const cancelBtns = screen.getAllByRole('button', { name: /Cancel Booking/i });
    expect(cancelBtns).toHaveLength(1);

    const qrButtons = screen.getAllByTitle('Show QR Code');
    expect(qrButtons).toHaveLength(1);
    fireEvent.click(qrButtons[0]);
    const qrVal = screen.getByTestId('qr-code').getAttribute('data-value') || '';
    const parsed = JSON.parse(qrVal);
    expect(parsed.type).toBe('GYMVERSE_ENTRY_PASS');
    expect(parsed.bookingId).toBe(602);
    expect(parsed.qrToken).toBe('GYMVERSE-BK-FUTURE');
  });

  it('U04, U05, U06, U07, U08, U09, F10 & F18 on SlotBookingPage', async () => {
    useAuthStore.setState({
      token: 'live-tok',
      user: { id: 1, email: 'u04@test.com', role: 'MEMBER' },
      member: { id: 1, firstName: 'Test', lastName: 'User', phone: '9999999999' },
      // U09: stale stored BASIC plan in Zustand even though server now returns []
      activeMembership: { id: 1, tier: 'BASIC', status: 'ACTIVE', endDate: '2026-12-31T00:00:00.000Z' },
      isAuthenticated: true,
    });

    vi.spyOn(gymApi, 'getSections').mockResolvedValue({
      data: {
        data: [
          { id: 1, name: 'Cardio Zone', type: 'CARDIO', capacity: 30, currentOccupancy: 2 },
          { id: 3, name: 'Yoga Studio', type: 'YOGA', capacity: 20, currentOccupancy: 1 },
        ],
      },
    } as any);
    // F18: empty real trainers -> 0 trainer options (no DEFAULT_TRAINERS fallback)
    vi.spyOn(bookingApi, 'getTrainers').mockResolvedValue({ data: { data: [] } } as any);
    // U09: server returns empty memberships & no plan
    vi.spyOn(membershipApi, 'getMemberships').mockResolvedValue({ data: { data: [] } } as any);
    vi.spyOn(bookingApi, 'getBenefitsStatus').mockResolvedValue({
      data: {
        data: {
          tier: null,
          hasActiveMembership: false,
          isExpired: false,
          effectiveAdvanceDays: 7,
          weeklyBookingsUsed: 0,
          weeklyBookingsLimit: 0,
          weeklyBookingsRemaining: 0,
          freeTrainerUsedThisMonth: 0,
          freeTrainerLimitPerMonth: 0,
          freeTrainerRemainingThisMonth: 0,
        },
      },
    } as any);

    const slotsSpy = vi.spyOn(slotApi, 'getSlotsByDate').mockResolvedValue({
      data: {
        data: [
          { id: 11, sectionId: 3, startTime: '06:00', endTime: '07:00', capacity: 8, bookedCount: 2, section: { id: 3, name: 'Yoga Studio', type: 'YOGA' } },
          { id: 12, sectionId: 3, startTime: '18:00', endTime: '19:00', capacity: 8, bookedCount: 8, section: { id: 3, name: 'Yoga Studio', type: 'YOGA' } },
          { id: 13, sectionId: 3, startTime: '19:00', endTime: '20:00', capacity: 8, bookedCount: 1, section: { id: 3, name: 'Yoga Studio', type: 'YOGA' } },
          { id: 14, sectionId: 3, startTime: '20:00', endTime: '21:00', capacity: 8, bookedCount: 1, section: { id: 3, name: 'Yoga Studio', type: 'YOGA' } },
        ],
      },
    } as any);

    // U08: slot 13 resolves slower (eligible) than slot 14 (denied)
    let resolveSlowA!: (val: any) => void;
    let resolveFastB!: (val: any) => void;
    vi.spyOn(bookingApi, 'checkEligibility').mockImplementation((slotId: number) => {
      if (slotId === 13) {
        return new Promise((r) => { resolveSlowA = r; });
      }
      return new Promise((r) => { resolveFastB = r; });
    });

    render(
      <MemoryRouter initialEntries={['/book?section=yoga']}>
        <Routes>
          <Route path="/book" element={<SlotBookingPage />} />
        </Routes>
      </MemoryRouter>
    );

    // U04: Yoga Studio resolved to sectionId 3 before fetching slots
    await waitFor(() => {
      expect(slotsSpy).toHaveBeenCalledWith('2026-12-13', 3);
    });

    // U09: stale stored BASIC plan cleared to null
    await waitFor(() => {
      expect(useAuthStore.getState().activeMembership).toBeNull();
    });

    // U05: 7-day advance window shows 8 date buttons (days 0..7)
    const dateButtons = screen.getAllByRole('button').filter((b) => /^[SMTWTF](1[3-9]|20)$/.test((b.textContent || '').trim()));
    expect(dateButtons).toHaveLength(8);

    // U06: 06:00-07:00 at 15:00 IST is disabled
    expect(screen.getByRole('button', { name: /06:00 – 07:00/i })).toBeDisabled();

    // U07: 8/8 full slot is disabled
    expect(screen.getByRole('button', { name: /18:00 – 19:00/i })).toBeDisabled();

    // U08: Select slot 13 (A), quickly switch to slot 14 (B); B denies first, A returns eligible last -> B remains denied!
    fireEvent.click(screen.getByRole('button', { name: /19:00 – 20:00/i }));
    fireEvent.click(screen.getByRole('button', { name: /20:00 – 21:00/i }));
    resolveFastB({ data: { data: { eligible: false, failedRule: 'WeeklyBookingLimitRule', reason: 'Denied B' } } });
    await waitFor(() => {
      expect(screen.getByText(/Denied B/i)).toBeInTheDocument();
    });
    resolveSlowA({ data: { data: { eligible: true } } });
    await waitFor(() => {
      expect(screen.getByText(/Denied B/i)).toBeInTheDocument();
      expect(screen.queryByText(/Eligible to Book/i)).not.toBeInTheDocument();
    });
  });

  it('U10 & U11: Welcome gift rules & per-user storage isolation', () => {
    expect(isEligibleForWelcomeGift('PREMIUM', 12)).toBe(true);
    expect(isEligibleForWelcomeGift('PREMIUM', 6)).toBe(false);
    expect(isEligibleForWelcomeGift('VIP', 12)).toBe(false);

    markPaymentCelebrated('TXN-SHARED', 'a@test.com');
    expect(hasCelebratedPayment('TXN-SHARED', 'a@test.com')).toBe(true);
    expect(hasCelebratedPayment('TXN-SHARED', 'b@test.com')).toBe(false);
  });

  it('U12: Register synthetic member while API returns 503 shows outage and saves no password', async () => {
    vi.spyOn(authApi, 'register').mockRejectedValueOnce({
      response: { status: 503, data: { success: false, error: 'Database unavailable', code: 'DB_UNAVAILABLE' } },
    });

    render(
      <MemoryRouter initialEntries={['/auth?tab=register']}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/membership" element={<div>Membership</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText('John'), { target: { value: 'Synth' } });
    fireEvent.change(screen.getByPlaceholderText('Doe'), { target: { value: 'Member' } });
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'synth@test.com' } });
    fireEvent.change(screen.getByPlaceholderText('Create a strong password'), { target: { value: 'SecretPass123!' } });
    fireEvent.change(screen.getByPlaceholderText('+91-9876543210'), { target: { value: '9999999999' } });
    const dob = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dob, { target: { value: '2000-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Service unavailable/i);
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(JSON.stringify(localStorage)).not.toContain('SecretPass123');
  });

  it('F14: AdminDashboard shows Unavailable when paymentSummary is null instead of fake fallback numbers', async () => {
    vi.spyOn(adminApi, 'getDashboard').mockResolvedValue({
      data: { data: { totalMembers: 0, activeMembers: 0, todayBookingsCreated: 0, todaySessionsScheduled: 0, currentOccupancy: 0, completedVisitsToday: 0, totalRevenue: 0, refunds: 0, sections: [] } },
    } as any);
    vi.spyOn(adminApi, 'getRules').mockResolvedValue({ data: { data: [] } } as any);
    vi.spyOn(adminApi, 'getMembers').mockResolvedValue({ data: { data: [] } } as any);
    vi.spyOn(bookingApi, 'getBookings').mockResolvedValue({ data: { data: [] } } as any);
    vi.spyOn(adminApi, 'getPayments').mockResolvedValue({ data: { data: [] } } as any);
    vi.spyOn(adminApi, 'getPaymentSummary').mockResolvedValue({ data: { data: null } } as any);
    vi.spyOn(adminApi, 'getCoupons').mockResolvedValue({ data: { data: [] } } as any);
    vi.spyOn(adminApi, 'getTrainers').mockResolvedValue({ data: { data: [] } } as any);

    render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Admin Dashboard/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Payments \(0\)/i }));
    await waitFor(() => {
      expect(screen.getAllByText('Unavailable').length).toBe(4);
    });
    expect(screen.queryByText(/114,000|3,358/)).not.toBeInTheDocument();
  });

  it('Section 1 Ticket Dates: displays Session, Booked on, Checked in (Yesterday / 2 days ago), read-only Used/Expired/Cancelled (no QR) & 00:05 IST midnight check', async () => {
    vi.spyOn(bookingApi, 'getBookings').mockResolvedValue({
      data: {
        data: [
          {
            id: 701,
            status: 'COMPLETED',
            qrToken: 'GYMVERSE-USED',
            bookedAt: '2026-12-11T14:45:00.000Z', // 11 Dec 2026 20:15 IST -> 2 days ago
            checkedInAt: '2026-12-12T12:25:00.000Z', // 12 Dec 2026 17:55 IST -> Yesterday
            slot: { date: '2026-12-12T00:00:00.000Z', startTime: '18:00', endTime: '19:00', section: { name: 'Yoga Studio' } },
          },
          {
            id: 702,
            status: 'CONFIRMED',
            qrToken: 'GYMVERSE-EXPIRED',
            bookedAt: '2026-12-10T06:00:00.000Z',
            checkedInAt: null,
            slot: { date: '2026-12-13T00:00:00.000Z', startTime: '06:00', endTime: '07:00', section: { name: 'Cardio Zone' } },
          },
          {
            id: 703,
            status: 'CANCELLED',
            cancelReason: 'Illness',
            bookedAt: null, // missing required date -> Date unavailable
            checkedInAt: null,
            slot: { date: '2026-12-14T00:00:00.000Z', startTime: '18:00', endTime: '19:00', section: { name: 'Weight Training' } },
          },
        ],
      },
    } as any);

    render(
      <MemoryRouter>
        <BookingHistoryPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Yoga Studio')).toBeInTheDocument();
    });

    // Click View ticket on Used Yoga booking
    const viewButtons = screen.getAllByRole('button', { name: /View ticket/i });
    expect(viewButtons).toHaveLength(3);
    fireEvent.click(viewButtons[0]);

    const dialog = screen.getByRole('dialog', { name: /Booking Ticket/i });
    expect(dialog).toHaveTextContent(/Yoga Studio/i);
    expect(dialog).toHaveTextContent(/Used/i);
    expect(dialog).toHaveTextContent(/Yesterday, 12 Dec 2026/i);
    expect(dialog).toHaveTextContent(/6:00–7:00 PM IST/i);
    expect(dialog).toHaveTextContent(/2 days ago, 11 Dec 2026 · 8:15 PM IST/i);
    expect(dialog).toHaveTextContent(/5:55 PM IST/i);
    expect(dialog).toHaveTextContent(/This used ticket is read-only/i);
    // No active QR code rendered for Used ticket
    expect(screen.queryByTestId('qr-code')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));

    // Open Cancelled Weight Training ticket -> Date unavailable & read-only & no QR
    fireEvent.click(screen.getAllByRole('button', { name: /View ticket/i })[2]);
    expect(screen.getByRole('dialog')).toHaveTextContent(/Tomorrow, 14 Dec 2026/i);
    expect(screen.getByRole('dialog')).toHaveTextContent(/Date unavailable/i);
    expect(screen.getByRole('dialog')).toHaveTextContent(/This cancelled ticket is read-only/i);
    expect(screen.queryByTestId('qr-code')).not.toBeInTheDocument();
  });

  it('Section 1 Midnight: at 00:05 IST on 13 Dec, a booking at 23:55 IST on 12 Dec displays Yesterday', async () => {
    vi.setSystemTime(new Date('2026-12-13T00:05:00+05:30'));
    vi.spyOn(bookingApi, 'getBookings').mockResolvedValue({
      data: {
        data: [
          {
            id: 801,
            status: 'CONFIRMED',
            qrToken: 'GYMVERSE-MIDNIGHT',
            bookedAt: '2026-12-12T18:25:00.000Z', // 23:55 IST on 12 Dec 2026
            checkedInAt: null,
            slot: { date: '2026-12-13T00:00:00.000Z', startTime: '18:00', endTime: '19:00', section: { name: 'Cardio Zone' } },
          },
        ],
      },
    } as any);

    render(
      <MemoryRouter>
        <BookingHistoryPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Yesterday, 12 Dec 2026 · 11:55 PM IST/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Today, 13 Dec 2026 · 6:00–7:00 PM IST/i)).toBeInTheDocument();
  });

  it('Sections 3, 4 & 5 UI: AdminAccessSection locked vs approved, Forgot->CheckEmail->Reset strips URL token, SecuritySettings global logout', async () => {
    // 1. Locked for ordinary member, Open Admin Dashboard for approved member
    useAuthStore.setState({ user: { id: 1, email: 'm@test.com', role: 'MEMBER', canAccessAdmin: false }, isAuthenticated: true, authChecked: true });
    const { rerender } = render(
      <MemoryRouter>
        <AdminAccessSection />
      </MemoryRouter>
    );
    expect(screen.getByText('Restricted to authorized administrators.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open Admin Dashboard/i })).not.toBeInTheDocument();

    act(() => {
      useAuthStore.setState({ user: { id: 1, email: 'm@test.com', role: 'MEMBER', canAccessAdmin: true }, isAuthenticated: true, authChecked: true });
    });
    rerender(
      <MemoryRouter>
        <AdminAccessSection />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: /Open Admin Dashboard/i })).toHaveAttribute('href', '/admin');

    // 2. ForgotPassword -> CheckEmail flow
    vi.spyOn(authApi, 'forgotPassword').mockResolvedValue({ data: { success: true } } as any);
    render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/check-email" element={<CheckEmailPage />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.change(screen.getByPlaceholderText('you@example.com'), { target: { value: 'm@test.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Send reset link/i }));
    await waitFor(() => {
      expect(screen.getByText(/Check your email/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Resend email/i })).toBeDisabled();
    });

    // 3. ResetPasswordPage verifies without consuming and submits reset -> navigates to /auth
    vi.spyOn(authApi, 'validateResetToken').mockResolvedValue({ data: { valid: true, expiresInMinutes: 15 } } as any);
    const resetSpy = vi.spyOn(authApi, 'resetPassword').mockResolvedValue({ data: { success: true } } as any);
    render(
      <MemoryRouter initialEntries={['/reset-password?token=abcdef1234567890abcdef']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/auth" element={<div>Back On Auth</div>} />
        </Routes>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Enter new password')).toBeInTheDocument();
    });
    expect(document.querySelector('meta[name="referrer"]')?.getAttribute('content')).toBe('no-referrer');
    fireEvent.change(screen.getByPlaceholderText('Enter new password'), { target: { value: 'NewStrongPass99!' } });
    fireEvent.change(screen.getByPlaceholderText('Confirm new password'), { target: { value: 'NewStrongPass99!' } });
    fireEvent.click(screen.getByRole('button', { name: /Reset password/i }));
    await waitFor(() => {
      expect(screen.getByText('Back On Auth')).toBeInTheDocument();
    });
    expect(resetSpy).toHaveBeenCalledWith({
      token: 'abcdef1234567890abcdef',
      newPassword: 'NewStrongPass99!',
      confirmPassword: 'NewStrongPass99!',
    });

    // 4. SecuritySettings global logout confirmation calls logoutAll
    const logoutAllSpy = vi.spyOn(authApi, 'logoutAll').mockResolvedValue({ data: { success: true } } as any);
    render(
      <MemoryRouter initialEntries={['/settings/security']}>
        <Routes>
          <Route path="/settings/security" element={<SecuritySettingsPage />} />
          <Route path="/auth" element={<div>Signed Out Screen</div>} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Log out of all devices/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Log Out All/i }));
    await waitFor(() => {
      expect(logoutAllSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Signed Out Screen')).toBeInTheDocument();
    });
  });
});
