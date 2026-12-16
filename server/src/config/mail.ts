import nodemailer, { Transporter } from 'nodemailer';

export type MailMode = 'smtp' | 'mailpit' | 'memory' | 'disabled';

export interface CapturedEmail {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  sentAt: string;
}

export interface MailConfig {
  mode: MailMode;
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  user: string;
  pass: string;
  from: string;
  clientUrl: string;
  resetTtlMinutes: number;
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const capturedTestEmails: CapturedEmail[] = [];

let cachedTransporter: Transporter | null = null;
let cachedConfigKey: string | null = null;
let testTransportOverride: ((mail: CapturedEmail) => Promise<void> | void) | null = null;

function parseStrictBoolean(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined || raw === '') return defaultValue;
  const norm = raw.trim().toLowerCase();
  if (norm === 'true' || norm === '1' || norm === 'yes') return true;
  if (norm === 'false' || norm === '0' || norm === 'no') return false;
  return defaultValue;
}

function parseStrictPort(raw: string | undefined, defaultPort: number): number {
  if (!raw) return defaultPort;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid SMTP_PORT "${raw}"`);
  }
  return parsed;
}

export function getPasswordResetTtlMinutes(): number {
  const raw = process.env.PASSWORD_RESET_TTL_MINUTES;
  if (!raw) return 15;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 1440) {
    return 15;
  }
  return parsed;
}

export function getValidatedClientUrl(): string {
  const raw = (process.env.CLIENT_URL || 'http://localhost:5173').trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('Invalid CLIENT_URL configuration.');
  }
  if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
    throw new Error('CLIENT_URL must use https:// in production.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('CLIENT_URL must use http:// or https://.');
  }
  return `${parsed.protocol}//${parsed.host}`;
}

export function loadMailConfig(): MailConfig {
  const envMode = String(
    process.env.MAIL_MODE || (process.env.NODE_ENV === 'test' ? 'memory' : 'disabled')
  )
    .trim()
    .toLowerCase();

  const mode: MailMode =
    envMode === 'smtp' || envMode === 'mailpit' || envMode === 'memory' || envMode === 'disabled'
      ? envMode
      : 'disabled';

  const defaultPort = mode === 'mailpit' ? 1025 : 587;
  const host = (process.env.SMTP_HOST || (mode === 'mailpit' ? '127.0.0.1' : 'smtp.gmail.com')).trim();
  const port = parseStrictPort(process.env.SMTP_PORT, defaultPort);
  const secure = parseStrictBoolean(process.env.SMTP_SECURE, false);
  const requireTLS = parseStrictBoolean(process.env.SMTP_REQUIRE_TLS, mode === 'smtp');
  const user = (process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';
  const from = (process.env.EMAIL_FROM || 'GymVerse 3D <no-reply@gymverse.local>').trim();
  const clientUrl = getValidatedClientUrl();
  const resetTtlMinutes = getPasswordResetTtlMinutes();

  if (mode === 'mailpit') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('MAIL_MODE=mailpit is strictly disallowed in production.');
    }
    if (!LOOPBACK_HOSTS.has(host.toLowerCase())) {
      throw new Error(`MAIL_MODE=mailpit requires a loopback host (127.0.0.1 or localhost), got "${host}".`);
    }
  }

  if (mode === 'smtp') {
    if (!host || !user || !pass) {
      throw new Error('SMTP mail mode requires SMTP_HOST, SMTP_USER, and SMTP_PASS.');
    }
  }

  return {
    mode,
    host,
    port,
    secure,
    requireTLS,
    user,
    pass,
    from,
    clientUrl,
    resetTtlMinutes,
  };
}

export function resetMailTransportCache(): void {
  cachedTransporter = null;
  cachedConfigKey = null;
}

export function getCapturedTestEmails(): readonly CapturedEmail[] {
  return capturedTestEmails;
}

export function clearCapturedTestEmails(): void {
  capturedTestEmails.length = 0;
}

export function setTestMailTransportOverride(
  fn: ((mail: CapturedEmail) => Promise<void> | void) | null
): void {
  testTransportOverride = fn;
}

function getOrCreateTransporter(cfg: MailConfig): Transporter {
  const key = JSON.stringify({
    mode: cfg.mode,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    requireTLS: cfg.requireTLS,
    user: cfg.user,
    from: cfg.from,
  });

  if (cachedTransporter && cachedConfigKey === key) {
    return cachedTransporter;
  }

  if (cfg.mode === 'mailpit') {
    // Mailpit local collector: omit auth object explicitly
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: false,
      requireTLS: false,
      ignoreTLS: true,
    });
  } else if (cfg.mode === 'smtp') {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      requireTLS: cfg.requireTLS,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      tls: {
        rejectUnauthorized: true,
      },
    });
  } else {
    throw new Error(`Mail transport unavailable in mode "${cfg.mode}".`);
  }

  cachedConfigKey = key;
  return cachedTransporter;
}

export async function verifyMailTransport(): Promise<{ ok: boolean; mode: MailMode; message: string }> {
  const cfg = loadMailConfig();
  if (cfg.mode === 'disabled') {
    return {
      ok: false,
      mode: cfg.mode,
      message: 'Mail transport is disabled (MAIL_MODE=disabled). Configure SMTP or Mailpit first.',
    };
  }
  if (cfg.mode === 'memory') {
    return { ok: true, mode: cfg.mode, message: 'In-memory test mail transport is active.' };
  }
  const transporter = getOrCreateTransporter(cfg);
  await transporter.verify();
  return {
    ok: true,
    mode: cfg.mode,
    message: `Mail transport verified (${cfg.mode}: ${cfg.host}:${cfg.port}).`,
  };
}

async function deliverEmail(payload: Omit<CapturedEmail, 'sentAt'>): Promise<void> {
  const cfg = loadMailConfig();

  if (cfg.mode === 'disabled') {
    throw new Error('MAIL_TRANSPORT_UNAVAILABLE');
  }

  const record: CapturedEmail = {
    ...payload,
    from: payload.from || cfg.from,
    sentAt: new Date().toISOString(),
  };

  if (cfg.mode === 'memory') {
    if (testTransportOverride) {
      await testTransportOverride(record);
    }
    capturedTestEmails.push(record);
    return;
  }

  const transporter = getOrCreateTransporter(cfg);
  await transporter.sendMail({
    from: record.from,
    to: record.to,
    subject: record.subject,
    text: record.text,
    html: record.html,
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
  ttlMinutes: number;
}): Promise<void> {
  const cfg = loadMailConfig();
  const subject = 'Reset your GymVerse password';
  const safeUrl = escapeHtml(params.resetUrl);
  const ttlText = `${params.ttlMinutes} minute${params.ttlMinutes === 1 ? '' : 's'}`;

  const text = [
    'Reset your GymVerse password',
    '',
    `Use the link below to reset your password (valid for ${ttlText}):`,
    `Reset my password: ${params.resetUrl}`,
    '',
    'If you did not request a password reset, you can safely ignore this email. Your password and active sessions have not been changed.',
  ].join('\n');

  const html = `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#101113;color:#F5F5F5;border-radius:12px;border:1px solid #2A2C30;">
    <h2 style="margin:0 0 12px;color:#FFFFFF;">Reset your GymVerse password</h2>
    <p style="color:#A3A6AB;line-height:1.6;">
      We received a request to reset the password for your GymVerse 3D account. This single-use link expires in <strong>${ttlText}</strong>.
    </p>
    <p style="margin:24px 0;">
      <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background:#F0323C;color:#FFFFFF;text-decoration:none;font-weight:700;border-radius:8px;">
        Reset my password
      </a>
    </p>
    <p style="color:#A3A6AB;font-size:12px;line-height:1.5;">
      If the button does not work, copy and paste this link into your browser:<br />
      <a href="${safeUrl}" style="color:#F0323C;word-break:break-all;">${safeUrl}</a>
    </p>
    <hr style="border:none;border-top:1px solid #2A2C30;margin:20px 0;" />
    <p style="color:#A3A6AB;font-size:12px;line-height:1.5;">
      If you did not request a password reset, you can ignore this message. Your current password remains unchanged.
    </p>
  </div>`.trim();

  await deliverEmail({
    from: cfg.from,
    to: params.to,
    subject,
    text,
    html,
  });
}

export async function sendPasswordChangedNotification(params: {
  to: string;
  action: 'reset' | 'change';
}): Promise<void> {
  const cfg = loadMailConfig();
  const subject =
    params.action === 'reset'
      ? 'Your GymVerse password was reset'
      : 'Your GymVerse password was changed';

  const detail =
    params.action === 'reset'
      ? 'Your GymVerse 3D password was updated using a recovery link, and all previous sign-in sessions have been signed out.'
      : 'Your GymVerse 3D password was changed from Account Security settings, and all sessions have been signed out.';

  const text = [
    subject,
    '',
    detail,
    '',
    'If you did not perform this action, contact GymVerse administration immediately.',
  ].join('\n');

  const html = `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#101113;color:#F5F5F5;border-radius:12px;border:1px solid #2A2C30;">
    <h2 style="margin:0 0 12px;color:#FFFFFF;">${escapeHtml(subject)}</h2>
    <p style="color:#A3A6AB;line-height:1.6;">${escapeHtml(detail)}</p>
    <p style="color:#A3A6AB;font-size:12px;line-height:1.5;margin-top:16px;">
      If you did not perform this action, contact GymVerse administration immediately.
    </p>
  </div>`.trim();

  await deliverEmail({
    from: cfg.from,
    to: params.to,
    subject,
    text,
    html,
  });
}
