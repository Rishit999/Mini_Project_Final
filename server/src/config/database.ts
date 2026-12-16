import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  sqliteConfigured?: boolean;
};

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Configure SQLite durability and concurrency pragmas once per process.
 * Ignored silently if database is not SQLite or mocked in unit tests.
 */
export async function ensureSqliteConfigured(client: PrismaClient = prisma): Promise<void> {
  if (globalForPrisma.sqliteConfigured) return;
  const url = String(process.env.DATABASE_URL || 'file:./gymverse.db');
  if (!url.startsWith('file:')) return;
  if (typeof (client as any).$queryRawUnsafe !== 'function') return;

  try {
    await client.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await client.$queryRawUnsafe('PRAGMA busy_timeout = 10000;');
    await client.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
    await client.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
    globalForPrisma.sqliteConfigured = true;
  } catch {
    // Allow unit test mocks without raw query implementation
  }
}

export function resetSqliteConfiguredFlag(): void {
  globalForPrisma.sqliteConfigured = false;
}

export default prisma;
