# GymVerse 3D | Engine 2 Logic and Rule

This archive is one part of a single pnpm workspace. Extract all four ZIPs into the same empty parent directory, merging the GYMVERSE-3D folders. Keep the original relative paths so imports and tests resolve. Work on this engine's files in the merged project.

## Local setup

1. From GYMVERSE-3D run pnpm install.
2. Create server/.env from server/.env.example and supply your private settings, including DATABASE_URL for your MySQL database. Keep credentials local. The archives include the schema and migrations, without a live database export.
3. Run pnpm --filter server exec prisma generate. Follow the original README for database setup. Use a development database for testing.
4. Run pnpm test to check both suites and pnpm dev to launch the application.

## Files assigned to this engine

- server/src/rules/BookingRuleEngine.ts
- server/src/scripts/generateSlots.ts
- server/src/utils/membershipBenefits.service.ts
- server/src/utils/occupancy.service.ts
- server/src/utils/slotDate.ts
- server/src/utils/slotGenerator.service.ts
- shared/package.json
- shared/src/index.ts
- shared/src/membershipBenefits.ts
- shared/src/occupancy.ts
- shared/src/slotSchedule.ts
- shared/tsconfig.json