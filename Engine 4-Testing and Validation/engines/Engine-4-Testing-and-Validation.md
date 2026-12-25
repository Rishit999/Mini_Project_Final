# GymVerse 3D | Engine 4 Testing and Validation

This archive is one part of a single pnpm workspace. Extract all four ZIPs into the same empty parent directory, merging the GYMVERSE-3D folders. Keep the original relative paths so imports and tests resolve. Work on this engine's files in the merged project.

## Local setup

1. From GYMVERSE-3D run pnpm install.
2. Create server/.env from server/.env.example and supply your private settings, including DATABASE_URL for your MySQL database. Keep credentials local. The archives include the schema and migrations, without a live database export.
3. Run pnpm --filter server exec prisma generate. Follow the original README for database setup. Use a development database for testing.
4. Run pnpm test to check both suites and pnpm dev to launch the application.

## Files assigned to this engine

- client/src/api/client.test.ts
- client/src/api/mockData.test.ts
- client/src/pages/AuthPage.test.tsx
- client/src/pages/OccupancyPage.test.tsx
- client/src/pages/SlotBookingPage.test.tsx
- client/src/test/setup.ts
- client/vitest.config.ts
- server/src/modules/auth/auth.controller.test.ts
- server/src/modules/bookings/booking.controller.test.ts
- server/src/modules/slots/slotGenerator.test.ts
- server/src/rules/BookingRuleEngine.test.ts
- server/src/utils/occupancy.service.test.ts
- server/vitest.config.ts