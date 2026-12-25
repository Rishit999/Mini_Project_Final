import prisma from '../config/database';
import { getLocalCalendarYmd, parseToUtcMidnight } from './slotDate';
import {
  ComputedGymOccupancy,
  computeOccupancySnapshot,
} from '../../../shared/dist/occupancy';

export async function computeServerOccupancy(now: Date = new Date()): Promise<ComputedGymOccupancy> {
  const todayUtc = parseToUtcMidnight(getLocalCalendarYmd(now));

  const [sections, slotsFromToday] = await Promise.all([
    prisma.gymSection.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
      select: { id: true, name: true, type: true, capacity: true, color: true },
    }),
    prisma.gymSlot.findMany({
      where: {
        date: { gte: todayUtc },
      },
      orderBy: { date: 'asc' },
      select: {
        id: true,
        sectionId: true,
        date: true,
        status: true,
        _count: {
          select: {
            bookings: {
              where: { status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] } },
            },
          },
        },
      },
    }),
  ]);

  return computeOccupancySnapshot({
    sections,
    slots: slotsFromToday.map((slot) => ({
      id: slot.id,
      sectionId: slot.sectionId,
      date: slot.date,
      status: slot.status,
      bookedBookingsCount: slot._count.bookings,
    })),
    now,
  });
}
