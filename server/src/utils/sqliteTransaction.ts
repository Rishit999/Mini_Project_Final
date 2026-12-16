import type { Prisma, PrismaClient } from '@prisma/client';
import * as dbModule from '../config/database';

let writeQueueTail: Promise<void> = Promise.resolve();

function isTransientSqliteLockError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  const msg = String(e.message || '');
  return (
    e.code === 'P2034' ||
    e.code === 'P2028' ||
    e.code === 'SQLITE_BUSY' ||
    msg.includes('SQLITE_BUSY') ||
    msg.includes('database is locked') ||
    msg.includes('database table is locked') ||
    msg.includes('Transaction already closed')
  );
}

/**
 * Execute a Prisma write transaction safely on SQLite:
 * 1) Serializes in-process write transactions cleanly to avoid SHARED->RESERVED upgrade deadlocks.
 * 2) Retries bounded times with jittered backoff if another connection briefly holds SQLite lock.
 */
export async function runWriteTransaction<T>(
  prismaClient: PrismaClient,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options: { maxAttempts?: number; timeoutMs?: number } = {}
): Promise<T> {
  try {
    if (typeof dbModule.ensureSqliteConfigured === 'function') {
      await dbModule.ensureSqliteConfigured(prismaClient);
    }
  } catch {
    // Allow partial Vitest mocks of ../config/database without ensureSqliteConfigured
  }

  const maxAttempts = options.maxAttempts ?? 6;
  const timeoutMs = options.timeoutMs ?? 15000;

  const runSerialized = async (): Promise<T> => {
    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await prismaClient.$transaction(fn, { timeout: timeoutMs });
      } catch (err) {
        lastError = err;
        if (!isTransientSqliteLockError(err) || attempt === maxAttempts) {
          throw err;
        }
        const delayMs = Math.min(250, 15 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 15);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
    throw lastError;
  };

  // Chain onto the in-process FIFO write queue so concurrent HTTP requests execute deterministically
  let releaseNext!: () => void;
  const nextGate = new Promise<void>((resolve) => {
    releaseNext = resolve;
  });
  const previousGate = writeQueueTail;
  writeQueueTail = previousGate.then(() => nextGate, () => nextGate);

  await previousGate;
  try {
    return await runSerialized();
  } finally {
    releaseNext();
  }
}
