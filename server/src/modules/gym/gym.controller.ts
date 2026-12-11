import { Response } from 'express';
import prisma from '../../config/database';
import { AuthRequest } from '../../middleware/auth.middleware';

export async function getSections(_req: AuthRequest, res: Response) {
  try {
    const sections = await prisma.gymSection.findMany({
      where: { isActive: true },
      include: { equipment: true, _count: { select: { slots: true } } },
    });
    res.json({ success: true, data: sections });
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
    const sections = await prisma.gymSection.findMany({
      where: { isActive: true },
      select: { id: true, name: true, type: true, capacity: true, currentOccupancy: true, color: true },
    });
    const totalOccupancy = sections.reduce((sum, s) => sum + s.currentOccupancy, 0);
    const totalCapacity = sections.reduce((sum, s) => sum + s.capacity, 0);
    res.json({ success: true, data: { sections, totalOccupancy, totalCapacity, occupancyRate: Math.round((totalOccupancy / totalCapacity) * 100) } });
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
