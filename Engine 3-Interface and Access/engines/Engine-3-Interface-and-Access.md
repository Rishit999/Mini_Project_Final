# GymVerse 3D | Engine 3 Interface and Access

This archive is one part of a single pnpm workspace. Extract all four ZIPs into the same empty parent directory, merging the GYMVERSE-3D folders. Keep the original relative paths so imports and tests resolve. Work on this engine's files in the merged project.

## Local setup

1. From GYMVERSE-3D run pnpm install.
2. Create server/.env from server/.env.example and supply your private settings, including DATABASE_URL for your MySQL database. Keep credentials local. The archives include the schema and migrations, without a live database export.
3. Run pnpm --filter server exec prisma generate. Follow the original README for database setup. Use a development database for testing.
4. Run pnpm test to check both suites and pnpm dev to launch the application.

## Files assigned to this engine

- .gitignore
- client/index.html
- client/package.json
- client/postcss.config.js
- client/public/audio/gym-music-1.mp3
- client/public/audio/gym-music-2.mp3
- client/public/audio/gym-music-3.mp3
- client/src/api/auth.api.ts
- client/src/api/booking.api.ts
- client/src/api/client.ts
- client/src/api/gym.api.ts
- client/src/api/mockData.ts
- client/src/App.tsx
- client/src/components/celebration/WelcomeGift.tsx
- client/src/components/checkout/PaymentCheckoutModal.tsx
- client/src/components/layout/Navbar.tsx
- client/src/components/three/celebration/GiftCelebrationCorner.tsx
- client/src/components/three/equipment/CableMachine.tsx
- client/src/components/three/equipment/DumbbellRack.tsx
- client/src/components/three/equipment/ExerciseBike.tsx
- client/src/components/three/equipment/FunctionalTurf.tsx
- client/src/components/three/equipment/ReceptionDesk.tsx
- client/src/components/three/equipment/SquatRack.tsx
- client/src/components/three/equipment/Treadmill.tsx
- client/src/components/three/equipment/WeightBench.tsx
- client/src/components/three/equipment/YogaMats.tsx
- client/src/components/three/GymEnvironment.tsx
- client/src/components/three/GymInterior.tsx
- client/src/components/three/GymScene.tsx
- client/src/components/three/people/GymCharacter.tsx
- client/src/config/celebrationConfig.ts
- client/src/lib/gymMusic.ts
- client/src/lib/occupancySync.ts
- client/src/main.tsx
- client/src/pages/AdminDashboard.tsx
- client/src/pages/AuthPage.tsx
- client/src/pages/BookingHistoryPage.tsx
- client/src/pages/GymExplorerPage.tsx
- client/src/pages/GymRulesPage.tsx
- client/src/pages/LandingPage.tsx
- client/src/pages/MemberDashboard.tsx
- client/src/pages/MembershipPage.tsx
- client/src/pages/OccupancyPage.tsx
- client/src/pages/SlotBookingPage.tsx
- client/src/stores/authStore.ts
- client/src/stores/notificationStore.ts
- client/src/styles/globals.css
- client/src/vite-env.d.ts
- client/tailwind.config.ts
- client/tsconfig.json
- client/tsconfig.node.json
- client/vite.config.ts
- package.json
- pnpm-lock.yaml
- pnpm-workspace.yaml
- README.md
- server/.env.example
- server/nodemon.json
- server/package.json
- server/src/index.ts
- server/src/middleware/auth.middleware.ts
- server/src/middleware/rateLimit.middleware.ts
- server/src/modules/achievements/achievement.controller.ts
- server/src/modules/achievements/achievement.routes.ts
- server/src/modules/admin/admin.controller.ts
- server/src/modules/admin/admin.routes.ts
- server/src/modules/auth/auth.controller.ts
- server/src/modules/auth/auth.routes.ts
- server/src/modules/bookings/booking.controller.ts
- server/src/modules/bookings/booking.routes.ts
- server/src/modules/gym/gym.controller.ts
- server/src/modules/gym/gym.routes.ts
- server/src/modules/members/member.controller.ts
- server/src/modules/members/member.routes.ts
- server/src/modules/memberships/membership.controller.ts
- server/src/modules/memberships/membership.routes.ts
- server/src/modules/slots/slot.controller.ts
- server/src/modules/slots/slot.routes.ts
- server/src/utils/adminAccounts.ts
- server/src/utils/jwt.ts
- server/tsconfig.json
- server/tsconfig.node.json