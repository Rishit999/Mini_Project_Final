import { Prisma } from '@prisma/client';
import { getLocalCalendarYmd, normalizeSlotCalendarYmd, parseTimeHmToMinutes } from './slotDate';

/**
 * Award workout XP, streak, and achievement badges once per completed gym visit.
 * Runs inside the check-in transaction so partial reward updates cannot occur.
 */
export async function recordCompletedVisitAndRewards(
  tx: Prisma.TransactionClient,
  params: {
    memberId: number;
    sectionType: string;
    slotDate: Date;
    startTime: string;
    endTime: string;
  }
) {
  const { memberId, sectionType, slotDate, startTime, endTime } = params;
  const durationMinutes = Math.max(
    15,
    parseTimeHmToMinutes(endTime) - parseTimeHmToMinutes(startTime)
  );

  // Record workout history for this check-in
  await tx.workoutHistory.create({
    data: {
      memberId,
      sectionType,
      duration: durationMinutes,
      notes: 'Completed via QR check-in',
    },
  });

  // Compute visit counts for achievement rules
  const [completedBookings, cardioCount, yogaCount, earlyCount, member] = await Promise.all([
    tx.slotBooking.findMany({
      where: { memberId, status: 'COMPLETED' },
      include: { slot: { select: { date: true, startTime: true } } },
    }),
    tx.slotBooking.count({
      where: { memberId, status: 'COMPLETED', slot: { section: { type: 'CARDIO' } } },
    }),
    tx.slotBooking.count({
      where: { memberId, status: 'COMPLETED', slot: { section: { type: 'YOGA' } } },
    }),
    tx.slotBooking.count({
      where: { memberId, status: 'COMPLETED', slot: { startTime: { lt: '07:00' } } },
    }),
    tx.member.findUnique({
      where: { id: memberId },
      select: { workoutStreak: true, totalXp: true },
    }),
  ]);

  const totalWorkouts = completedBookings.length;

  // Distinct consecutive workout days ending on the current visit's gym-local date
  const visitYmds = new Set(
    completedBookings.map((b) => normalizeSlotCalendarYmd(b.slot.date))
  );
  const currentYmd = normalizeSlotCalendarYmd(slotDate) || getLocalCalendarYmd();
  let consecutiveDays = 0;
  let cursor = new Date(`${currentYmd}T00:00:00.000Z`);
  while (true) {
    const ymd = cursor.toISOString().slice(0, 10);
    if (!visitYmds.has(ymd)) break;
    consecutiveDays += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  const activeAchievements = await tx.achievement.findMany({
    where: { isActive: true },
  });

  const existingEarned = await tx.memberAchievement.findMany({
    where: { memberId },
    select: { achievementId: true },
  });
  const alreadyEarnedIds = new Set(existingEarned.map((e) => e.achievementId));

  let bonusXp = 0;
  const newlyEarned: string[] = [];

  for (const ach of activeAchievements) {
    if (alreadyEarnedIds.has(ach.id)) continue;

    let qualifies = false;
    switch (ach.condition) {
      case 'total_bookings >= 1':
        qualifies = totalWorkouts >= 1;
        break;
      case 'streak_days >= 7':
        qualifies = consecutiveDays >= 7;
        break;
      case 'streak_days >= 30':
        qualifies = consecutiveDays >= 30;
        break;
      case 'total_workouts >= 50':
        qualifies = totalWorkouts >= 50;
        break;
      case 'total_workouts >= 100':
        qualifies = totalWorkouts >= 100;
        break;
      case 'early_bookings >= 10':
        qualifies = earlyCount >= 10;
        break;
      case 'cardio_sessions >= 20':
        qualifies = cardioCount >= 20;
        break;
      case 'yoga_sessions >= 15':
        qualifies = yogaCount >= 15;
        break;
      default:
        qualifies = false;
    }

    if (qualifies) {
      const existing = await tx.memberAchievement.findFirst({
        where: { memberId, achievementId: ach.id },
        select: { id: true },
      });
      if (!existing) {
        await tx.memberAchievement.create({
          data: { memberId, achievementId: ach.id },
        });
        bonusXp += ach.xpReward;
        newlyEarned.push(ach.name);
      }
    }
  }

  const visitXp = 25;
  const newStreak = Math.max(member?.workoutStreak ?? 0, consecutiveDays);
  await tx.member.update({
    where: { id: memberId },
    data: {
      totalXp: { increment: visitXp + bonusXp },
      workoutStreak: newStreak,
    },
  });

  return {
    visitXp,
    bonusXp,
    newlyEarned,
    workoutStreak: newStreak,
  };
}
