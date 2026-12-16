import { Response } from 'express';
import prisma from '../../config/database';
import { AuthRequest } from '../../middleware/auth.middleware';
import {
  diffCalendarDaysYmd,
  getLocalCalendarYmd,
  getUtcCalendarYmd,
  isValidTimeHm,
  isValidYmd,
  parseTimeHmToMinutes,
  parseToUtcMidnight,
} from '../../utils/slotDate';
import {
  DEFAULT_ROLLING_WINDOW_DAYS,
  ensureSlotsForRequestedDate,
  getConfiguredGymHours,
} from '../../utils/slotGenerator.service';

export async function getSlots(req: AuthRequest, res: Response) {
  try {
    const { sectionId, date } = req.query;
    const todayUtc = parseToUtcMidnight(getLocalCalendarYmd());

    let dateFilter: Date | { gte: Date } = { gte: todayUtc };
    if (date) {
      const dateStr = String(date).trim();
      if (!isValidYmd(dateStr)) {
        res.status(400).json({ success: false, error: 'Invalid date parameter. Expected YYYY-MM-DD.' });
        return;
      }
      dateFilter = parseToUtcMidnight(dateStr);
    }

    const parsedSectionId = sectionId !== undefined ? Number(sectionId) : undefined;
    if (parsedSectionId !== undefined && (!Number.isInteger(parsedSectionId) || parsedSectionId <= 0)) {
      res.status(400).json({ success: false, error: 'Invalid sectionId' });
      return;
    }

    const slots = await prisma.gymSlot.findMany({
      where: {
        ...(parsedSectionId ? { sectionId: parsedSectionId } : {}),
        date: dateFilter,
        status: { not: 'CANCELLED' },
        section: { isActive: true },
      },
      include: {
        section: { select: { id: true, name: true, type: true, color: true, isActive: true } },
        trainer: { select: { id: true, name: true, specialty: true, photo: true, isActive: true } },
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
    let requestedYmd: string;
    if (ymdMatch) {
      if (!isValidYmd(dateStr)) {
        res.status(400).json({ success: false, error: 'Invalid calendar date.' });
        return;
      }
      requestedYmd = dateStr;
    } else {
      const parsed = new Date(dateStr);
      if (Number.isNaN(parsed.getTime())) {
        res.status(400).json({ success: false, error: 'Invalid date parameter.' });
        return;
      }
      requestedYmd = getUtcCalendarYmd(parsed);
    }

    const parsedSectionId = sectionId !== undefined && sectionId !== '' ? Number(sectionId) : undefined;
    if (parsedSectionId !== undefined && (!Number.isInteger(parsedSectionId) || parsedSectionId <= 0)) {
      res.status(400).json({ success: false, error: 'Invalid sectionId' });
      return;
    }

    const todayYmd = getLocalCalendarYmd();
    const diffDays = diffCalendarDaysYmd(requestedYmd, todayYmd);

    // Past dates are never available
    if (diffDays < 0) {
      res.json({ success: true, data: [] });
      return;
    }

    const advanceRule = await prisma.gymRule.findFirst({
      where: { ruleKey: 'BOOKING_ADVANCE_DAYS', isActive: true },
    });
    const parsedGlobal = advanceRule ? parseInt(advanceRule.ruleValue, 10) : 7;
    const maxWindowDays = Math.max(
      DEFAULT_ROLLING_WINDOW_DAYS,
      Number.isFinite(parsedGlobal) && parsedGlobal > 0 ? parsedGlobal : 7
    );

    if (diffDays <= maxWindowDays) {
      await ensureSlotsForRequestedDate(requestedYmd, maxWindowDays);
    }

    const targetDate = parseToUtcMidnight(requestedYmd);

    const slots = await prisma.gymSlot.findMany({
      where: {
        date: targetDate,
        ...(parsedSectionId ? { sectionId: parsedSectionId } : {}),
        status: { not: 'CANCELLED' },
        section: { isActive: true },
      },
      include: {
        section: { select: { id: true, name: true, type: true, color: true, isActive: true } },
        trainer: { select: { id: true, name: true, specialty: true, isActive: true } },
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
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ success: false, error: 'Invalid slot ID' });
      return;
    }
    const slot = await prisma.gymSlot.findUnique({
      where: { id },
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

    const parsedSectionId = Number(sectionId);
    if (!Number.isInteger(parsedSectionId) || parsedSectionId <= 0) {
      res.status(400).json({ success: false, error: 'Valid sectionId is required' });
      return;
    }

    const parsedCapacity = Number(capacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity <= 0) {
      res.status(400).json({ success: false, error: 'Capacity must be a positive integer greater than 0' });
      return;
    }

    const dateStr = String(date ?? '').trim();
    if (!isValidYmd(dateStr)) {
      res.status(400).json({ success: false, error: 'Invalid date. Expected valid YYYY-MM-DD calendar date.' });
      return;
    }

    if (diffCalendarDaysYmd(dateStr, getLocalCalendarYmd()) < 0) {
      res.status(400).json({ success: false, error: 'Cannot create a slot in the past' });
      return;
    }

    const startStr = String(startTime ?? '').trim();
    const endStr = String(endTime ?? '').trim();
    if (!isValidTimeHm(startStr) || !isValidTimeHm(endStr)) {
      res.status(400).json({ success: false, error: 'Invalid startTime or endTime. Expected 24h HH:MM.' });
      return;
    }

    const startMin = parseTimeHmToMinutes(startStr);
    const endMin = parseTimeHmToMinutes(endStr);
    if (startMin >= endMin) {
      res.status(400).json({ success: false, error: 'endTime must be strictly after startTime' });
      return;
    }

    const hours = await getConfiguredGymHours();
    if (startMin < hours.openMin || endMin > hours.closeMin) {
      res.status(400).json({
        success: false,
        error: `Slot time must be within gym hours (${hours.openTime}–${hours.closeTime})`,
      });
      return;
    }

    const section = await prisma.gymSection.findUnique({ where: { id: parsedSectionId } });
    if (!section || !section.isActive) {
      res.status(400).json({ success: false, error: 'Section does not exist or is inactive' });
      return;
    }

    let resolvedTrainerId: number | null = null;
    if (trainerId !== undefined && trainerId !== null && trainerId !== '') {
      const parsedTrainerId = Number(trainerId);
      if (!Number.isInteger(parsedTrainerId) || parsedTrainerId <= 0) {
        res.status(400).json({ success: false, error: 'Invalid trainerId' });
        return;
      }
      const trainer = await prisma.trainer.findUnique({ where: { id: parsedTrainerId } });
      if (!trainer || !trainer.isActive) {
        res.status(400).json({ success: false, error: 'Trainer does not exist or is inactive' });
        return;
      }
      resolvedTrainerId = trainer.id;
    }

    const slot = await prisma.gymSlot.create({
      data: {
        sectionId: parsedSectionId,
        trainerId: resolvedTrainerId,
        date: parseToUtcMidnight(dateStr),
        startTime: startStr,
        endTime: endStr,
        capacity: parsedCapacity,
      },
    });
    res.status(201).json({ success: true, data: slot });
  } catch (err: any) {
    if (err?.code === 'P2002') {
      res.status(409).json({ success: false, error: 'A slot already exists for this section, date, and start time' });
      return;
    }
    res.status(500).json({ success: false, error: 'Failed to create slot' });
  }
}
