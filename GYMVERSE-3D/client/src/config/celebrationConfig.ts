/**
 * CELEBRATION & WELCOME GIFT CONFIGURATION
 * Rule defining which membership plan purchases unlock the 3D Welcome Gift celebration.
 */

export interface WelcomeGiftPlanRule {
  tier: string;
  durationMonths: number;
}

/**
 * WELCOME_GIFT_PLANS
 * Default rule: show when the purchased plan is PREMIUM with a 12-month duration.
 * To extend to all memberships in the future, simply add them here (e.g. { tier: 'ALL', durationMonths: 0 }).
 */
export const WELCOME_GIFT_PLANS: WelcomeGiftPlanRule[] = [
  { tier: 'PREMIUM', durationMonths: 12 },
];

/**
 * Parses duration into a number of months tolerantly.
 * Accepts: 12, "12", "12 months", "12_MONTHS", "12months", etc.
 */
export function parseDurationMonths(duration: any): number {
  if (typeof duration === 'number') return duration;
  if (!duration) return 0;
  const str = String(duration).trim().toLowerCase();
  const matched = str.match(/\d+/);
  return matched ? parseInt(matched[0], 10) : 0;
}

/**
 * Helper to check whether a plan tier and duration match the WELCOME_GIFT_PLANS rule.
 */
export function isEligibleForWelcomeGift(planTier: string, duration: any): boolean {
  if (!planTier) return false;
  const parsedDuration = parseDurationMonths(duration);
  const normalizedTier = String(planTier).trim().toUpperCase();

  return WELCOME_GIFT_PLANS.some((rule) => {
    const tierMatches =
      rule.tier === 'ALL' || rule.tier.toUpperCase() === normalizedTier;
    const durationMatches =
      rule.durationMonths === 0 || rule.durationMonths === parsedDuration;
    return tierMatches && durationMatches;
  });
}

export function getCelebratedStorageKey(userEmail?: string): string {
  try {
    let email = userEmail?.trim().toLowerCase();
    if (!email) {
      const rawAuth = localStorage.getItem('gymverse-auth');
      if (rawAuth) {
        const parsed = JSON.parse(rawAuth);
        email = parsed?.state?.user?.email?.trim().toLowerCase();
      }
    }
    if (email) {
      return `gymverse_welcome_gift_celebrated_${email}`;
    }
  } catch {}
  return 'gymverse_welcome_gift_celebrated_demo@gymverse.com';
}

/**
 * Checks if a transaction ID has already been celebrated for the user to avoid replaying on refresh.
 */
export function hasCelebratedPayment(transactionId: string, userEmail?: string): boolean {
  if (!transactionId) return false;
  try {
    const key = getCelebratedStorageKey(userEmail);
    const raw = localStorage.getItem(key);
    const celebrated: string[] = raw ? JSON.parse(raw) : [];
    return celebrated.includes(transactionId);
  } catch {
    return false;
  }
}

/**
 * Records a transaction ID as celebrated for the user in localStorage.
 */
export function markPaymentCelebrated(transactionId: string, userEmail?: string): void {
  if (!transactionId) return;
  try {
    const key = getCelebratedStorageKey(userEmail);
    const raw = localStorage.getItem(key);
    const celebrated: string[] = raw ? JSON.parse(raw) : [];
    if (!celebrated.includes(transactionId)) {
      celebrated.push(transactionId);
      localStorage.setItem(key, JSON.stringify(celebrated));
    }
  } catch {}
}
