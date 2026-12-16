import dotenv from 'dotenv';
import prisma, { ensureSqliteConfigured } from '../config/database';
import { isEffectiveAdmin } from '../utils/session.service';

dotenv.config();

const DEMO_PLACEHOLDER_EMAILS = new Set(['demo@gymverse.com']);

interface ParsedArgs {
  action: 'grant' | 'revoke';
  userId?: number;
  email?: string;
  force: boolean;
  actor: string;
}

export function parseAdminCliArgs(argv: string[]): ParsedArgs {
  const args = argv.filter((a) => a !== '--');
  const action = args[0] === 'grant' || args[0] === 'revoke' ? args[0] : null;
  if (!action) {
    throw new Error('Usage: adminAccess <grant|revoke> (--user-id <ID> | --email <EMAIL>) [--force]');
  }

  let userId: number | undefined;
  let email: string | undefined;
  let force = false;
  let actor = process.env.USERNAME || process.env.USER || 'operator-cli';

  for (let i = 1; i < args.length; i++) {
    const token = args[i];
    if (token === '--user-id' || token.startsWith('--user-id=')) {
      const val = token.includes('=') ? token.split('=')[1] : args[++i];
      const parsed = Number(val);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid --user-id "${val}". Expected a positive integer.`);
      }
      userId = parsed;
    } else if (token === '--email' || token.startsWith('--email=')) {
      const val = token.includes('=') ? token.split('=')[1] : args[++i];
      const clean = String(val || '').trim().toLowerCase();
      if (!clean || !clean.includes('@')) {
        throw new Error(`Invalid --email "${val}".`);
      }
      email = clean;
    } else if (token === '--force') {
      force = true;
    } else if (token === '--actor' || token.startsWith('--actor=')) {
      actor = (token.includes('=') ? token.split('=')[1] : args[++i]) || actor;
    } else {
      throw new Error(`Unknown option "${token}".`);
    }
  }

  if (userId === undefined && email === undefined) {
    throw new Error('Specify a single target with --user-id <ID> or --email <EMAIL>.');
  }
  if (userId !== undefined && email !== undefined) {
    throw new Error('Ambiguous target: provide either --user-id or --email, not both.');
  }

  return { action, userId, email, force, actor };
}

export async function runAdminAccessCommand(
  parsed: ParsedArgs,
  client = prisma
): Promise<{
  ok: true;
  userId: number;
  email: string;
  role: string;
  canAccessAdmin: boolean;
  changed: boolean;
}> {
  await ensureSqliteConfigured(client);

  const user = parsed.userId
    ? await client.user.findUnique({ where: { id: parsed.userId } })
    : await client.user.findUnique({ where: { email: parsed.email! } });

  if (!user) {
    throw new Error('Target user account not found.');
  }

  if (DEMO_PLACEHOLDER_EMAILS.has(user.email.toLowerCase())) {
    throw new Error('Demo placeholder accounts cannot be modified.');
  }

  if (parsed.action === 'grant') {
    if (!user.isActive) {
      throw new Error(`Cannot grant admin access to inactive/suspended account #${user.id} (${user.email}).`);
    }

    const alreadyEffective = isEffectiveAdmin(user);
    if (alreadyEffective && user.adminGranted && !user.adminRevoked) {
      return {
        ok: true,
        userId: user.id,
        email: user.email,
        role: user.role,
        canAccessAdmin: true,
        changed: false,
      };
    }

    const updated = await client.$transaction(async (tx) => {
      const nextUser = await tx.user.update({
        where: { id: user.id },
        data: {
          adminGranted: true,
          adminRevoked: false,
        },
      });
      await tx.adminAuditLog.create({
        data: {
          targetUserId: user.id,
          action: 'GRANT_ADMIN',
          actor: parsed.actor,
          note: `Granted explicit admin access while preserving base role ${user.role}`,
        },
      });
      return nextUser;
    });

    return {
      ok: true,
      userId: updated.id,
      email: updated.email,
      role: updated.role,
      canAccessAdmin: isEffectiveAdmin(updated),
      changed: true,
    };
  }

  // Revoke action
  const currentlyEffective = isEffectiveAdmin(user);
  if (!currentlyEffective && user.adminRevoked && !user.adminGranted) {
    return {
      ok: true,
      userId: user.id,
      email: user.email,
      role: user.role,
      canAccessAdmin: false,
      changed: false,
    };
  }

  // Protect the last active effective administrator (keep recovery path)
  const otherAdmins = await client.user.findMany({
    where: {
      id: { not: user.id },
      isActive: true,
      adminRevoked: false,
      OR: [{ adminGranted: true }, { role: 'ADMIN' }],
    },
    select: { id: true },
  });

  if (currentlyEffective && otherAdmins.length === 0 && !parsed.force) {
    throw new Error(
      'Cannot revoke the last remaining active administrator. Grant another active administrator first (or pass --force only in recovery).'
    );
  }

  const updated = await client.$transaction(async (tx) => {
    // Remove every source of admin access without accidentally assigning a new role
    const nextUser = await tx.user.update({
      where: { id: user.id },
      data: {
        adminGranted: false,
        adminRevoked: true,
      },
    });
    await tx.adminAuditLog.create({
      data: {
        targetUserId: user.id,
        action: 'REVOKE_ADMIN',
        actor: parsed.actor,
        note: `Revoked all admin access (role preserved: ${user.role})`,
      },
    });
    return nextUser;
  });

  return {
    ok: true,
    userId: updated.id,
    email: updated.email,
    role: updated.role,
    canAccessAdmin: isEffectiveAdmin(updated),
    changed: true,
  };
}

if (require.main === module) {
  let parsed: ParsedArgs;
  try {
    parsed = parseAdminCliArgs(process.argv.slice(2));
  } catch (err: any) {
    console.error(`❌ ${err?.message || err}`);
    process.exit(1);
  }

  runAdminAccessCommand(parsed)
    .then((res) => {
      console.log(
        `✅ Admin ${parsed.action}: user #${res.userId} (${res.email}, role=${res.role}) -> canAccessAdmin=${res.canAccessAdmin} (${res.changed ? 'updated' : 'unchanged'})`
      );
    })
    .catch((err: any) => {
      console.error(`❌ ${err?.message || err}`);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
