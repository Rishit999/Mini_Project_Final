import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SlotBookingPage from './SlotBookingPage';
import { useAuthStore } from '../stores/authStore';
import { saveStoredBookings, saveStoredMembership } from '../api/mockData';
import { addDays } from 'date-fns';

vi.mock('../components/layout/Navbar', () => ({
  default: () => <nav data-testid="navbar" />,
}));

vi.mock('qrcode.react', () => ({
  QRCodeSVG: ({ value }: { value: string }) => <div data-testid="qr-code" data-value={value} />,
}));

vi.mock('../api/booking.api', async () => {
  const { getMockResponse } = await import('../api/mockData');
  const wrap = (method: string, url: string, data?: any) => {
    const res = getMockResponse(method, url, data);
    if (res.status >= 400) {
      return Promise.reject({ response: res });
    }
    return Promise.resolve(res);
  };
  return {
    bookingApi: {
      getTrainers: () => wrap('GET', '/api/bookings/trainers'),
      getBenefitsStatus: () => wrap('GET', '/api/bookings/benefits-status'),
      getBookings: () => wrap('GET', '/api/bookings'),
      checkEligibility: (slotId: number) => wrap('POST', '/api/bookings/check-eligibility', { slotId }),
      validateCoupon: (payload: any) => wrap('POST', '/api/bookings/validate-coupon', payload),
      checkout: (payload: any) => wrap('POST', '/api/bookings/checkout', payload),
    },
    slotApi: {
      getSlotsByDate: (date: string, sectionId?: number) =>
        wrap('GET', '/api/slots/by-date', { date, sectionId }),
    },
  };
});

vi.mock('../api/gym.api', async () => {
  const { getMockResponse } = await import('../api/mockData');
  return {
    gymApi: {
      getSections: () => Promise.resolve(getMockResponse('GET', '/api/gym/sections')),
    },
    membershipApi: {
      getMemberships: () => Promise.resolve(getMockResponse('GET', '/api/memberships')),
    },
  };
});

function setupUser(email: string, tier: string | null) {
  useAuthStore.setState({
    token: `tok-${email}`,
    user: { id: 1, email, role: 'MEMBER' },
    member: { id: 1, firstName: 'Test', lastName: 'Member', phone: '9999999999' },
    activeMembership: tier
      ? {
          id: 1,
          tier,
          status: 'ACTIVE',
          startDate: new Date().toISOString(),
          endDate: addDays(new Date(), 30).toISOString(),
        }
      : null,
    isAuthenticated: true,
  });

  localStorage.setItem(
    'gymverse-auth',
    JSON.stringify({
      state: {
        token: `tok-${email}`,
        user: { id: 1, email, role: 'MEMBER' },
        member: { id: 1, firstName: 'Test', lastName: 'Member', phone: '9999999999' },
        isAuthenticated: true,
      },
      version: 0,
    })
  );

  if (tier) {
    saveStoredMembership(
      {
        id: 1,
        tier,
        status: 'ACTIVE',
        startDate: new Date().toISOString(),
        endDate: addDays(new Date(), 30).toISOString(),
        monthlyFee: 2999,
        outstandingDues: 0,
      },
      email
    );
  } else {
    saveStoredMembership(null, email);
  }
  saveStoredBookings([], email);
}

describe('SlotBookingPage — Membership Benefits & Free Trainer UI', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('BASIC user: disables non-Cardio zones, shows free weekly allowance & Confirm Free Booking with QR, and trainer fee only checkout when coach selected', async () => {
    setupUser('basic-ui@test.com', 'BASIC');
    render(
      <MemoryRouter>
        <SlotBookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/BASIC benefit: 5 free bookings\/week, 7 days advance booking, Cardio Zone only/i)).toBeInTheDocument();
    });

    // Weight Training section button and slot buttons should be disabled with explanation
    const weightBtns = screen.getAllByRole('button', { name: /Weight Training/i });
    expect(weightBtns.length).toBeGreaterThan(0);
    for (const btn of weightBtns) {
      expect(btn).toBeDisabled();
    }
    expect(screen.getAllByText(/Your BASIC plan includes Cardio Zone only/i).length).toBeGreaterThan(0);

    // Select an available Cardio Zone slot (07:30 – 08:30)
    const cardioSlotBtn = screen.getByRole('button', { name: /07:30 – 08:30/i });
    fireEvent.click(cardioSlotBtn);

    await waitFor(() => {
      expect(screen.getByText(/Included in your BASIC plan: 5 of 5 bookings left this week\. Free of charge\./i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Confirm Free Booking/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Proceed to Payment/i })).not.toBeInTheDocument();

    // Selecting a trainer shows No and offers trainer-fee-only checkout
    const trainerSelect = screen.getByRole('combobox');
    expect(screen.getByRole('option', { name: /Arjun Sharma — Strength & Conditioning \(\+₹299\)/i })).toBeInTheDocument();
    fireEvent.change(trainerSelect, { target: { value: '1' } });
    expect(screen.getByText(/Free trainer with your membership: No/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Proceed to Trainer Payment \(₹299\)/i })).toBeInTheDocument();

    // Deselect trainer -> goes straight to Confirm Free Booking with no payment form
    fireEvent.change(trainerSelect, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Free Booking/i }));

    await waitFor(() => {
      expect(screen.getByTestId('qr-code')).toBeInTheDocument();
      expect(screen.getByText(/Rs\. 0 — Covered by membership/i)).toBeInTheDocument();
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  }, 10000);

  it('VIP user: shows Yes (unlimited), hides trainer prices, confirms free booking directly with QR and Rs. 0', async () => {
    setupUser('vip-ui@test.com', 'VIP');
    render(
      <MemoryRouter>
        <SlotBookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/VIP benefit: Unlimited free bookings\/week, 30 days advance booking, unlimited free trainer sessions/i)).toBeInTheDocument();
    });

    const slotBtn = screen.getByRole('button', { name: /06:00 – 07:00/i });
    fireEvent.click(slotBtn);

    await waitFor(() => {
      expect(screen.getByText(/Included in your VIP plan: Unlimited bookings this week\. Free of charge\./i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Confirm Free Booking/i })).toBeInTheDocument();
    });

    // Trainer dropdown options MUST NOT show price per slot when YES, and show "(Free with your membership)"
    const trainerSelect = screen.getByRole('combobox');
    expect(screen.getByRole('option', { name: 'Arjun Sharma — Strength & Conditioning (Free with your membership)' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /\+₹299/ })).not.toBeInTheDocument();

    fireEvent.change(trainerSelect, { target: { value: '1' } });
    expect(screen.getByText(/Free trainer with your membership: Yes \(unlimited\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Payment Method/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Free Booking/i }));

    await waitFor(
      () => {
        expect(screen.getByTestId('qr-code')).toBeInTheDocument();
        expect(screen.getByText(/Rs\. 0 — Covered by membership/i)).toBeInTheDocument();
      },
      { timeout: 3000 }
    );
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  }, 10000);

  it('PREMIUM user: shows Yes (2 of 2 left this month), hides trainer price, and confirms free booking directly', async () => {
    setupUser('prem-ui@test.com', 'PREMIUM');
    render(
      <MemoryRouter>
        <SlotBookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/PREMIUM benefit: 20 free bookings\/week, 14 days advance booking, 2 free trainer sessions per month/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /06:00 – 07:00/i }));
    await waitFor(() => {
      expect(screen.getByText(/Included in your PREMIUM plan: 20 of 20 bookings left this week\. Free of charge\./i)).toBeInTheDocument();
    });

    const trainerSelect = screen.getByRole('combobox');
    expect(screen.queryByRole('option', { name: /\+₹299/ })).not.toBeInTheDocument();
    fireEvent.change(trainerSelect, { target: { value: '1' } });

    expect(screen.getByText(/Free trainer with your membership: Yes \(2 of 2 left this month\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm Free Booking/i })).toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('PREMIUM user with benefits-status failing still keeps valid activeMembership (free booking + free trainer)', async () => {
    const { bookingApi } = await import('../api/booking.api');
    setupUser('prem-fallback@test.com', 'PREMIUM');

    // Simulate benefits-status failing while authStore/membershipApi has active PREMIUM
    vi.spyOn(bookingApi, 'getBenefitsStatus').mockRejectedValueOnce(new Error('500'));

    render(
      <MemoryRouter>
        <SlotBookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/PREMIUM benefit: 20 free bookings\/week/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /06:00 – 07:00/i }));
    await waitFor(() => {
      expect(screen.getByText(/Included in your PREMIUM plan: 20 of 20 bookings left this week\. Free of charge\./i)).toBeInTheDocument();
    });

    const trainerSelect = screen.getByRole('combobox');
    expect(screen.getByRole('option', { name: 'Arjun Sharma — Strength & Conditioning (Free with your membership)' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /\+₹299/ })).not.toBeInTheDocument();

    fireEvent.change(trainerSelect, { target: { value: '1' } });
    expect(screen.getByText(/Free trainer with your membership: Yes \(2 of 2 left this month\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm Free Booking/i })).toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('Expired PREMIUM membership computes isMembershipExpired from endDate and charges trainer fee', async () => {
    setupUser('expired-prem@test.com', 'PREMIUM');
    const pastDate = addDays(new Date(), -2).toISOString();
    useAuthStore.setState({
      activeMembership: {
        id: 1,
        tier: 'PREMIUM',
        status: 'ACTIVE',
        startDate: addDays(new Date(), -32).toISOString(),
        endDate: pastDate,
      },
    });
    saveStoredMembership(
      {
        id: 1,
        tier: 'PREMIUM',
        status: 'ACTIVE',
        startDate: addDays(new Date(), -32).toISOString(),
        endDate: pastDate,
        monthlyFee: 2999,
        outstandingDues: 0,
      },
      'expired-prem@test.com'
    );

    render(
      <MemoryRouter>
        <SlotBookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No active membership/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /06:00 – 07:00/i }));
    await waitFor(() => {
      expect(screen.getByText(/Membership Expiry Rule/i)).toBeInTheDocument();
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
