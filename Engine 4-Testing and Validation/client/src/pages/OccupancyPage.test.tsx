import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OccupancyPage from './OccupancyPage';
import { useAuthStore } from '../stores/authStore';
import { notifyOccupancyChanged } from '../lib/occupancySync';

const mockGetOccupancy = vi.fn();

vi.mock('../api/gym.api', () => ({
  gymApi: {
    getOccupancy: () => mockGetOccupancy(),
  },
}));

describe('OccupancyPage — Instant event sync, 15s refresh, focus refetch, upcoming line, and Quiet state', () => {
  beforeEach(() => {
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 18, 15, 30));
    useAuthStore.setState({
      token: 'jwt-token-demo@gymverse.com-1',
      user: { id: 2, email: 'demo@gymverse.com', role: 'MEMBER' },
      member: { id: 2, firstName: 'Demo', lastName: 'Member', phone: '+91-9876543210' },
      isAuthenticated: true,
    });
    mockGetOccupancy.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows Updated HH:MM:SS, N upcoming, Quiet badge for 0 people, and refreshes on 15s timer, focus, and occupancy:changed', async () => {
    mockGetOccupancy
      .mockResolvedValueOnce({
        data: {
          data: {
            sections: [
              { id: 1, name: 'Cardio Zone', type: 'CARDIO', capacity: 30, currentOccupancy: 0, color: '#F0323C', upcomingBooked: 3 },
              { id: 2, name: 'Weight Training', type: 'WEIGHTS', capacity: 25, currentOccupancy: 4, color: '#F0323C', upcomingBooked: 1 },
            ],
            totalOccupancy: 4,
            totalCapacity: 55,
            occupancyRate: 7,
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          data: {
            sections: [
              { id: 1, name: 'Cardio Zone', type: 'CARDIO', capacity: 30, currentOccupancy: 1, color: '#F0323C', upcomingBooked: 3 },
              { id: 2, name: 'Weight Training', type: 'WEIGHTS', capacity: 25, currentOccupancy: 4, color: '#F0323C', upcomingBooked: 1 },
            ],
            totalOccupancy: 5,
            totalCapacity: 55,
            occupancyRate: 9,
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          data: {
            sections: [
              { id: 1, name: 'Cardio Zone', type: 'CARDIO', capacity: 30, currentOccupancy: 2, color: '#F0323C', upcomingBooked: 3 },
              { id: 2, name: 'Weight Training', type: 'WEIGHTS', capacity: 25, currentOccupancy: 4, color: '#F0323C', upcomingBooked: 1 },
            ],
            totalOccupancy: 6,
            totalCapacity: 55,
            occupancyRate: 11,
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          data: {
            sections: [
              { id: 1, name: 'Cardio Zone', type: 'CARDIO', capacity: 30, currentOccupancy: 3, color: '#F0323C', upcomingBooked: 3 },
              { id: 2, name: 'Weight Training', type: 'WEIGHTS', capacity: 25, currentOccupancy: 4, color: '#F0323C', upcomingBooked: 1 },
            ],
            totalOccupancy: 7,
            totalCapacity: 55,
            occupancyRate: 13,
          },
        },
      });

    render(
      <MemoryRouter>
        <OccupancyPage />
      </MemoryRouter>
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText(/Updated 18:15:30/i)).toBeInTheDocument();
    expect(screen.getByText('Quiet')).toBeInTheDocument();
    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.getByText('3 upcoming')).toBeInTheDocument();
    expect(screen.getByText('1 upcoming')).toBeInTheDocument();
    expect(screen.getByText('0/30')).toBeInTheDocument();

    // Instant update via occupancy:changed event
    await act(async () => {
      vi.advanceTimersByTime(1000);
      notifyOccupancyChanged();
      await Promise.resolve();
    });

    expect(mockGetOccupancy).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Updated 18:15:31/i)).toBeInTheDocument();
    expect(screen.getByText('1/30')).toBeInTheDocument();

    // Advance 15 seconds -> triggers interval poll
    await act(async () => {
      vi.advanceTimersByTime(15000);
      await Promise.resolve();
    });

    expect(mockGetOccupancy).toHaveBeenCalledTimes(3);
    expect(screen.getByText(/Updated 18:15:46/i)).toBeInTheDocument();
    expect(screen.getByText('2/30')).toBeInTheDocument();

    // Window focus triggers immediate refetch
    await act(async () => {
      vi.advanceTimersByTime(4000);
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });

    expect(mockGetOccupancy).toHaveBeenCalledTimes(4);
    expect(screen.getByText(/Updated 18:15:50/i)).toBeInTheDocument();
    expect(screen.getByText('3/30')).toBeInTheDocument();
  });
});
