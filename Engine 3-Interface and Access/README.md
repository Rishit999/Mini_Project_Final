# 🏋️ GYMVERSE 3D

> **Immersive Gym Membership and Smart Slot Booking System**  
> A college project featuring an interactive 3D gym environment, rule-based booking, and admin dashboard.

## Tech Stack
- **Frontend**: React · Vite · TypeScript · Tailwind CSS · Three.js · React Three Fiber
- **Backend**: Node.js · Express.js · TypeScript · Prisma ORM
- **Database**: MySQL

## Quick Start

```bash
# Install all dependencies
pnpm install

# Set up environment
cp server/.env.example server/.env

# Run database migrations & seed
pnpm db:migrate
pnpm db:seed

# Start both servers
pnpm dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3000
- Prisma Studio: http://localhost:5555 (run `pnpm db:studio`)
