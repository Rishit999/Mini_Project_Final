import crypto from 'crypto';

export type PaymentMode = 'sandbox' | 'disabled';

export interface GatewayChargeRequest {
  amount: number;
  method: string;
  memberId: number;
  reference: string;
  simulateOutcome?: 'success' | 'failure' | 'timeout';
}

export interface GatewayChargeResult {
  ok: boolean;
  transactionId: string;
  statusCode?: number;
  error?: string;
}

export interface GatewayRefundResult {
  ok: boolean;
  status: 'REFUNDED' | 'REFUND_FAILED';
  error?: string;
}

export function getPaymentMode(): PaymentMode {
  const configured = String(process.env.PAYMENT_MODE || '').trim().toLowerCase();
  if (configured === 'disabled') return 'disabled';
  if (configured === 'sandbox') return 'sandbox';
  if (process.env.NODE_ENV === 'production' && !process.env.PAYMENT_PROVIDER_SECRET) {
    return 'disabled';
  }
  return 'sandbox';
}

export async function authorizeAndCapturePayment(
  req: GatewayChargeRequest
): Promise<GatewayChargeResult> {
  if (req.amount <= 0) {
    return {
      ok: true,
      transactionId: `TXN-FREE-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    };
  }

  const mode = getPaymentMode();
  if (mode === 'disabled') {
    return {
      ok: false,
      transactionId: '',
      statusCode: 503,
      error: 'Live paid completion is disabled until a payment provider is configured.',
    };
  }

  if (req.simulateOutcome === 'failure') {
    return {
      ok: false,
      transactionId: '',
      statusCode: 402,
      error: 'Sandbox payment declined by issuer.',
    };
  }

  if (req.simulateOutcome === 'timeout') {
    return {
      ok: false,
      transactionId: '',
      statusCode: 504,
      error: 'Payment gateway timed out before confirmation.',
    };
  }

  return {
    ok: true,
    transactionId: `${req.reference}-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
  };
}

export async function processSandboxRefund(params: {
  transactionId?: string | null;
  amount: number;
  simulateOutcome?: 'success' | 'failure';
}): Promise<GatewayRefundResult> {
  if (params.amount <= 0) {
    return { ok: true, status: 'REFUNDED' };
  }

  if (getPaymentMode() === 'disabled') {
    return {
      ok: false,
      status: 'REFUND_FAILED',
      error: 'Live refund provider is not configured.',
    };
  }

  if (params.simulateOutcome === 'failure') {
    return {
      ok: false,
      status: 'REFUND_FAILED',
      error: 'Sandbox refund failed at payment gateway.',
    };
  }

  return { ok: true, status: 'REFUNDED' };
}
