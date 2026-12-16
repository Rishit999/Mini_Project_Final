export interface EntryPassQrPayload {
  type: 'GYMVERSE_ENTRY_PASS';
  version: 1;
  bookingId: number;
  qrToken: string;
  sectionName?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
}

export interface MembershipReceiptQrPayload {
  type: 'GYMVERSE_MEMBERSHIP_RECEIPT';
  version: 1;
  memberId: number;
  tier: string;
  validTill?: string;
  transactionId?: string;
  qrToken: string;
}

export function buildEntryPassQrPayload(input: {
  bookingId: number;
  qrToken: string;
  sectionName?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
}): EntryPassQrPayload {
  return {
    type: 'GYMVERSE_ENTRY_PASS',
    version: 1,
    bookingId: input.bookingId,
    qrToken: input.qrToken,
    sectionName: input.sectionName,
    date: input.date,
    startTime: input.startTime,
    endTime: input.endTime,
  };
}

export function buildEntryPassQrValue(input: {
  bookingId: number;
  qrToken: string;
  sectionName?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
}): string {
  return JSON.stringify(buildEntryPassQrPayload(input));
}

export function buildMembershipReceiptQrPayload(input: {
  memberId: number;
  tier: string;
  validTill?: string;
  transactionId?: string;
  qrToken: string;
}): MembershipReceiptQrPayload {
  return {
    type: 'GYMVERSE_MEMBERSHIP_RECEIPT',
    version: 1,
    memberId: input.memberId,
    tier: input.tier,
    validTill: input.validTill,
    transactionId: input.transactionId,
    qrToken: input.qrToken,
  };
}

export type ParsedAttendanceQr =
  | { kind: 'ENTRY_PASS'; qrToken: string; bookingId?: number }
  | { kind: 'MEMBERSHIP_RECEIPT'; reason: string }
  | { kind: 'INVALID'; reason: string };

/**
 * Parse a scanned QR payload or raw token submitted to /api/bookings/checkin.
 * Accepts both the canonical JSON entry pass and raw booking QR tokens (for scanner compatibility),
 * while rejecting membership receipt QR codes so receipts are never confused with entry passes.
 */
export function parseAttendanceQrInput(rawInput: unknown): ParsedAttendanceQr {
  if (!rawInput) {
    return { kind: 'INVALID', reason: 'QR token is required' };
  }

  if (typeof rawInput === 'object') {
    const obj = rawInput as Record<string, unknown>;
    if (obj.type === 'GYMVERSE_MEMBERSHIP_RECEIPT' || (obj.tier && !obj.bookingId && !String(obj.qrToken || '').startsWith('GYMVERSE-BK-'))) {
      return { kind: 'MEMBERSHIP_RECEIPT', reason: 'Membership receipts cannot be used as a slot entry pass.' };
    }
    const qrToken = typeof obj.qrToken === 'string' ? obj.qrToken.trim() : '';
    if (!qrToken) {
      return { kind: 'INVALID', reason: 'Entry pass is missing qrToken' };
    }
    const bookingId = obj.bookingId !== undefined && obj.bookingId !== null ? Number(obj.bookingId) : undefined;
    if (bookingId !== undefined && (!Number.isInteger(bookingId) || bookingId <= 0)) {
      return { kind: 'INVALID', reason: 'Entry pass has invalid bookingId' };
    }
    return { kind: 'ENTRY_PASS', qrToken, bookingId };
  }

  const trimmed = String(rawInput).trim();
  if (!trimmed) {
    return { kind: 'INVALID', reason: 'QR token is required' };
  }

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      return parseAttendanceQrInput(parsed);
    } catch {
      return { kind: 'INVALID', reason: 'Malformed QR JSON payload' };
    }
  }

  if (trimmed.startsWith('GYMVERSE-MEM-')) {
    return { kind: 'MEMBERSHIP_RECEIPT', reason: 'Membership receipts cannot be used as a slot entry pass.' };
  }

  return { kind: 'ENTRY_PASS', qrToken: trimmed };
}
