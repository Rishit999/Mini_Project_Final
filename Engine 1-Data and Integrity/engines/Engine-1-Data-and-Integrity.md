# GymVerse 3D | Engine 1 Data and Integrity

This archive is one part of a single pnpm workspace. Extract all four ZIPs into the same empty parent directory, merging the GYMVERSE-3D folders. Keep the original relative paths so imports and tests resolve. Work on this engine's files in the merged project.

## Local setup

1. From GYMVERSE-3D run pnpm install.
2. Create server/.env from server/.env.example and supply your private settings, including DATABASE_URL for your MySQL database. Keep credentials local. The archives include the schema and migrations, without a live database export.
3. Run pnpm --filter server exec prisma generate. Follow the original README for database setup. Use a development database for testing.
4. Run pnpm test to check both suites and pnpm dev to launch the application.

## Files assigned to this engine

- server/prisma/migrations/20261128000000_add_payment_checkout/migration.sql
- server/prisma/migrations/20261203000000_add_membership_benefits_tracking/migration.sql
- server/prisma/migrations/20261211000000_add_membership_payment_method/migration.sql
- server/prisma/schema.prisma
- server/prisma/seed.d.ts
- server/prisma/seed.d.ts.map
- server/prisma/seed.js
- server/prisma/seed.js.map
- server/prisma/seed.ts
- server/src/config/database.ts