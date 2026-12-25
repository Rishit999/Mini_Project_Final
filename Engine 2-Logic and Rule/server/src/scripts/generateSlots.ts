import 'dotenv/config';
import prisma from '../config/database';
import { DEFAULT_ROLLING_WINDOW_DAYS, ensureRollingSlots } from '../utils/slotGenerator.service';

async function main() {
  const created = await ensureRollingSlots(DEFAULT_ROLLING_WINDOW_DAYS);
  console.log(`Rolling slot generation complete. Newly created slots: ${created}`);
}

main()
  .catch((err) => {
    console.error('Failed to generate rolling slots:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
