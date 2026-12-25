import { Response } from 'express';
import prisma from '../../config/database';
import { AuthRequest } from '../../middleware/auth.middleware';
import {
  diffCalendarDaysYmd,
  getLocalCalendarYmd,
  getUtcCalendarYmd,
  parseToUtcMidnight,
} from '../../utils/slotDate';
import {
  DEFAULT_ROLLING_WINDOW_DAYS,
  ensureSlotsForRequestedDate,
} from '../../utils/slotGenerator.service';
import { BOOKING_WINDOW_DAYS } from '../../../../shared/dist/membershipBenefits';

export async function getSlots(req: AuthRequest, res: Response) {
  try {
    const { sectionId, date } = req.query;
    const todayUtc = parseToUtcMidnight(getLocalCalendarYmd());
    const dateFilter = date
      ? { gte: todayUtc, equals: parseToUtcMidnight(String(date)) }
      : { gte: todayUtc };

    const slots = await prisma.gymSlot.findMany({
      where: {
        ...(sectionId ? { sectionId: parseInt(String(sectionId), 10) } : {}),
        date: dateFilter,
        status: { not: 'CANCELLED' },
      },
      include: {
        section: { select: { name: true, type: true, color: true } },
        trainer: { select: { name: true, specialty: true, photo: true } },
        _count: { select: { bookings: { where: { status: { in: ['CONFIRMED', 'PENDING'] } } } } },
      },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });
    res.json({ success: true, data: slots });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch slots' });
  }
}

export async function getSlotsByDate(req: AuthRequest, res: Response) {
  try {
    const { date, sectionId } = req.query;
    if (!date) {
      res.status(400).json({ success: false, error: 'Date is required' });
      return;
    }

    const dateStr = String(date).trim();
    const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    const requestedYmd = ymdMatch ? dateStr : getUtcCalendarYmd(new Date(dateStr));
    const todayYmd = getLocalCalendarYmd();
    const diffDays = diffCalendarDaysYmd(requestedYmd, todayYmd);

    // Past dates and dates beyond the 7-day booking window (today + 6) are never available
    const maxBookingOffset = BOOKING_WINDOW_DAYS - 1;
    if (diffDays < 0 || diffDays > maxBookingOffset) {
      res.json({ success: true, data: [] });
      return;
    }

    const advanceRule = await prisma.gymRule.findFirst({
      where: { ruleKey: 'BOOKING_ADVANCE_DAYS', isActive: true },
    });
    const parsedGlobal = advanceRule ? parseInt(advanceRule.ruleValue, 10) : BOOKING_WINDOW_DAYS;
    const maxWindowDays = Math.min(
      maxBookingOffset,
      Math.max(
        DEFAULT_ROLLING_WINDOW_DAYS,
        Number.isFinite(parsedGlobal) && parsedGlobal > 0 ? parsedGlobal - 1 : maxBookingOffset
      )
    );

    if (diffDays <= maxWindowDays) {
      await ensureSlotsForRequestedDate(requestedYmd, maxWindowDays);
    }

    const targetDate = parseToUtcMidnight(requestedYmd);

    const slots = await prisma.gymSlot.findMany({
      where: {
        date: targetDate,
        ...(sectionId ? { sectionId: parseInt(String(sectionId), 10) } : {}),
        status: { not: 'CANCELLED' },
      },
      include: {
        section: { select: { name: true, type: true, color: true } },
        trainer: { select: { name: true, specialty: true } },
      },
      orderBy: [{ section: { name: 'asc' } }, { startTime: 'asc' }],
    });
    res.json({ success: true, data: slots });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch slots by date' });
  }
}

export async function getSlotById(req: AuthRequest, res: Response) {
  try {
    const slot = await prisma.gymSlot.findUnique({
      where: { id: parseInt(String(req.params.id), 10) },
      include: { section: true, trainer: true },
    });
    if (!slot) {
      res.status(404).json({ success: false, error: 'Slot not found' });
      return;
    }
    res.json({ success: true, data: slot });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch slot' });
  }
}

export async function createSlot(req: AuthRequest, res: Response) {
  try {
    const { sectionId, trainerId, date, startTime, endTime, capacity } = req.body;
    const slot = await prisma.gymSlot.create({
      data: { sectionId, trainerId, date: parseToUtcMidnight(String(date)), startTime, endTime, capacity },
    });
    res.status(201).json({ success: true, data: slot });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to create slot' });
  }
}
