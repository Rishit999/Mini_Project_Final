import { Response } from 'express';
import prisma from '../../config/database';
import { AuthRequest } from '../../middleware/auth.middleware';

export async function getSlots(req: AuthRequest, res: Response) {
  try {
    const { sectionId, date } = req.query;
    const slots = await prisma.gymSlot.findMany({
      where: {
        ...(sectionId ? { sectionId: parseInt(sectionId as string) } : {}),
        ...(date ? { date: new Date(date as string) } : {}),
        status: { not: 'CANCELLED' },
        date: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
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
    if (!date) { res.status(400).json({ success: false, error: 'Date is required' }); return; }

    const dateStr = String(date);
    const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    const targetDate = ymdMatch
      ? new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]), 0, 0, 0, 0)
      : new Date(dateStr);
    targetDate.setHours(0, 0, 0, 0);
    const nextDay = new Date(targetDate);
    nextDay.setDate(nextDay.getDate() + 1);

    const slots = await prisma.gymSlot.findMany({
      where: {
        date: { gte: targetDate, lt: nextDay },
        ...(sectionId ? { sectionId: parseInt(sectionId as string) } : {}),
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
      where: { id: parseInt(String(req.params.id)) },
      include: { section: true, trainer: true },
    });
    if (!slot) { res.status(404).json({ success: false, error: 'Slot not found' }); return; }
    res.json({ success: true, data: slot });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch slot' });
  }
}

export async function createSlot(req: AuthRequest, res: Response) {
  try {
    const { sectionId, trainerId, date, startTime, endTime, capacity } = req.body;
    const slot = await prisma.gymSlot.create({
      data: { sectionId, trainerId, date: new Date(date), startTime, endTime, capacity },
    });
    res.status(201).json({ success: true, data: slot });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to create slot' });
  }
}
