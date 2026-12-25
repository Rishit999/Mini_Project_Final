import { Response } from 'express';
import prisma from '../../config/database';
import { AuthRequest } from '../../middleware/auth.middleware';
import { computeServerOccupancy } from '../../utils/occupancy.service';

export async function getSections(_req: AuthRequest, res: Response) {
  try {
    const [sections, liveOccupancy] = await Promise.all([
      prisma.gymSection.findMany({
        where: { isActive: true },
        include: { equipment: true, _count: { select: { slots: true } } },
      }),
      computeServerOccupancy(),
    ]);
    const occupancyById = new Map(liveOccupancy.sections.map((s) => [s.id, s]));
    const data = sections.map((section) => {
      const live = occupancyById.get(section.id);
      return {
        ...section,
        currentOccupancy: live?.currentOccupancy ?? 0,
        upcomingBooked: live?.upcomingBooked ?? 0,
      };
    });
    res.json({ success: true, data });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch sections' });
  }
}

export async function getSectionById(req: AuthRequest, res: Response) {
  try {
    const section = await prisma.gymSection.findUnique({
      where: { id: parseInt(String(req.params.id)) },
      include: { equipment: true },
    });
    if (!section) { res.status(404).json({ success: false, error: 'Section not found' }); return; }
    res.json({ success: true, data: section });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch section' });
  }
}

export async function getOccupancy(_req: AuthRequest, res: Response) {
  try {
    const occupancy = await computeServerOccupancy();
    res.json({ success: true, data: occupancy });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch occupancy' });
  }
}

export async function getEquipment(req: AuthRequest, res: Response) {
  try {
    const { sectionId } = req.query;
    const equipment = await prisma.gymEquipment.findMany({
      where: sectionId ? { sectionId: parseInt(sectionId as string) } : undefined,
      include: { section: { select: { name: true } } },
    });
    res.json({ success: true, data: equipment });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch equipment' });
  }
}
