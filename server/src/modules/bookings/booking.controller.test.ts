import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../config/database', () => ({
  default: {
    membership: { findFirst: vi.fn() },
    slotBooking: { count: vi.fn() },
    gymRule: { findFirst: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
  },
}));

import prisma from '../../config/database';
import { getBenefitsStatus } from './booking.controller';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('booking.controller getBenefitsStatus resilience', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not crash and returns a clear 500 error when free_trainer_session_used column is missing', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue({
      id: 1,
      memberId: 1,
      tier: 'PREMIUM',
      status: 'ACTIVE',
      endDate: new Date('2099-01-01'),
    });
    (prisma.gymRule.findFirst as any).mockResolvedValue({ ruleKey: 'BOOKING_ADVANCE_DAYS', ruleValue: '7' });
    (prisma.slotBooking.count as any)
      .mockResolvedValueOnce(1)
      .mockRejectedValueOnce(Object.assign(new Error('Unknown column slot_bookings.free_trainer_session_used'), { code: 'P2022' }));

    const req: any = { memberId: 1 };
    const res = makeRes();

    await getBenefitsStatus(req, res);

    expect(res.statusCode).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toMatch(/Database migration required/i);
  });
});
