import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import prisma from '../config/database';

export interface ConfiguredAdminAccount {
  email: string;
  password: string;
}

const ENV_ASSIGNMENT_RE = /^\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*\s*=/;
const ADMIN_ACCOUNTS_LINE_RE = /^\s*(?:export\s+)?ADMIN_ACCOUNTS\s*=(.*)$/;

/**
 * Extract an unquoted multiline `ADMIN_ACCOUNTS=...` value from raw `.env` file content.
 * Returns `undefined` when `ADMIN_ACCOUNTS` is absent or quoted (already handled by dotenv).
 */
export function extractUnquotedMultilineAdminAccounts(envContent: string): string | undefined {
  const lines = envContent.split(/\r?\n/);
  let extracted: string | undefined;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trimStart().startsWith('#')) continue;

    const match = line.match(ADMIN_ACCOUNTS_LINE_RE);
    if (!match) continue;

    const firstVal = match[1];
    const firstTrimmed = firstVal.trimStart();
    if (firstTrimmed.startsWith('"') || firstTrimmed.startsWith("'") || firstTrimmed.startsWith('`')) {
      extracted = undefined;
      continue;
    }

    const collected = [firstVal];
    for (let j = i + 1; j < lines.length; j++) {
      const nextLine = lines[j];
      const nextTrimmed = nextLine.trim();
      if (!nextTrimmed || nextTrimmed.startsWith('#') || ENV_ASSIGNMENT_RE.test(nextLine)) {
        break;
      }
      collected.push(nextLine);
      i = j;
    }

    extracted = collected.join('\n');
  }

  return extracted;
}

/**
 * Supplement `dotenv/config` so unquoted multiline `ADMIN_ACCOUNTS` entries in `.env`
 * are preserved in `process.env.ADMIN_ACCOUNTS` without overriding shell/test values.
 */
export function loadAdminAccountsFromDotenv(envFilePath?: string): void {
  const candidates = envFilePath
    ? [envFilePath]
    : [path.resolve(process.cwd(), '.env'), path.resolve(__dirname, '../../.env')];

  const resolvedPath = candidates.find((p) => fs.existsSync(p));
  if (!resolvedPath) return;

  try {
    const content = fs.readFileSync(resolvedPath, 'utf8');
    const parsedByDotenv = dotenv.parse(content);
    if (parsedByDotenv.ADMIN_ACCOUNTS === undefined) return;
    if (process.env.ADMIN_ACCOUNTS !== parsedByDotenv.ADMIN_ACCOUNTS) return;

    const multilineValue = extractUnquotedMultilineAdminAccounts(content);
    if (multilineValue !== undefined && multilineValue !== parsedByDotenv.ADMIN_ACCOUNTS) {
      process.env.ADMIN_ACCOUNTS = multilineValue;
    }
  } catch {
    // Ignore unreadable .env files so startup never crashes
  }
}

/**
 * Parse `ADMIN_ACCOUNTS` (`email:password,email2:password2`).
 * Supports single-line or multi-line comma-separated values, trims whitespace and trailing commas,
 * normalizes emails to lowercase, and splits on the FIRST colon only so passwords may contain colons.
 */
export function parseAdminAccountsEnv(raw = process.env.ADMIN_ACCOUNTS): ConfiguredAdminAccount[] {
  if (!raw || !raw.trim()) return [];

  const entries = raw.split(/[,\r\n]+/);
  const parsed: ConfiguredAdminAccount[] = [];
  const seen = new Set<string>();

  for (const rawEntry of entries) {
    const entry = rawEntry.trim();
    if (!entry) continue;
    const colonIdx = entry.indexOf(':');
    if (colonIdx <= 0) continue;

    const email = entry.slice(0, colonIdx).trim().toLowerCase();
    const password = entry.slice(colonIdx + 1);
    if (!email || !password) continue;

    if (!seen.has(email)) {
      seen.add(email);
      parsed.push({ email, password });
    }
  }

  return parsed;
}

/**
 * Return all admin accounts to seed (default local dev admin + ADMIN_ACCOUNTS).
 * If an email appears in both, ADMIN_ACCOUNTS takes precedence.
 */
export function getSeedAdminAccounts(): ConfiguredAdminAccount[] {
  const byEmail = new Map<string, ConfiguredAdminAccount>();

  const defaultEmail = (process.env.ADMIN_EMAIL || 'admin@gymverse.com').trim().toLowerCase();
  const defaultPassword = process.env.ADMIN_PASSWORD || 'admin123';
  if (defaultEmail && defaultPassword) {
    byEmail.set(defaultEmail, { email: defaultEmail, password: defaultPassword });
  }

  for (const acc of parseAdminAccountsEnv()) {
    byEmail.set(acc.email, acc);
  }

  return Array.from(byEmail.values());
}

/**
 * Create or update every account listed in `ADMIN_ACCOUNTS` with `role: 'ADMIN'`,
 * `isActive: true`, and a 12-round bcrypt hash. Does nothing if `ADMIN_ACCOUNTS` is missing or empty.
 * Never logs or stores plain-text passwords.
 */
export async function syncAdminAccountsFromEnv(
  prismaClient: Pick<typeof prisma, 'user'> = prisma,
  raw = process.env.ADMIN_ACCOUNTS
): Promise<number> {
  const accounts = parseAdminAccountsEnv(raw);
  if (accounts.length === 0) {
    return 0;
  }

  for (const acc of accounts) {
    const passwordHash = await bcrypt.hash(acc.password, 12);
    await prismaClient.user.upsert({
      where: { email: acc.email },
      update: { passwordHash, role: 'ADMIN', isActive: true },
      create: { email: acc.email, passwordHash, role: 'ADMIN', isActive: true },
    });
    console.log(`👤 Synced admin account: ${acc.email}`);
  }

  return accounts.length;
}

/**
 * Return the set of emails permitted to sign in on the admin portal.
 */
export function getAllowedAdminEmails(): Set<string> {
  const allowed = new Set<string>();

  for (const acc of parseAdminAccountsEnv()) {
    allowed.add(acc.email);
  }

  if (process.env.ADMIN_EMAIL?.trim()) {
    allowed.add(process.env.ADMIN_EMAIL.trim().toLowerCase());
  }

  if (process.env.NODE_ENV !== 'production') {
    allowed.add('admin@gymverse.com');
  }

  return allowed;
}

export function isAllowedAdminEmail(email: string): boolean {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return false;
  return getAllowedAdminEmails().has(cleanEmail);
}
