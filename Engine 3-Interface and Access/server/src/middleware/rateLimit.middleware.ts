import { Request, Response, NextFunction } from 'express';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  maxAttempts: number;
  message: string;
  keyGenerator: (req: Request) => string;
  countOnlyFailures?: boolean;
}

const stores = new Set<Map<string, RateLimitEntry>>();

/** Clear all in-memory rate limit buckets (primarily for test isolation). */
export function resetRateLimits() {
  for (const store of stores) {
    store.clear();
  }
}

/** Extract client IP address consistently across proxied and direct requests. */
export function getClientIp(req: Request): string {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

/**
 * Create a lightweight in-memory rate limiter middleware.
 * When `countOnlyFailures` is true, only responses with status >= 400 consume quota
 * and a 2xx response resets the bucket for that key.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const store = new Map<string, RateLimitEntry>();
  stores.add(store);

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = options.keyGenerator(req);
    const existing = store.get(key);

    if (existing && now >= existing.resetAt) {
      store.delete(key);
    }

    const active = store.get(key);
    if (active && active.count >= options.maxAttempts) {
      const retryAfterSeconds = Math.max(1, Math.ceil((active.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        success: false,
        error: options.message,
      });
      return;
    }

    if (!options.countOnlyFailures) {
      const current = store.get(key);
      if (!current || now >= current.resetAt) {
        store.set(key, { count: 1, resetAt: now + options.windowMs });
      } else {
        current.count += 1;
      }
      next();
      return;
    }

    res.on('finish', () => {
      const finishedAt = Date.now();
      if (res.statusCode >= 200 && res.statusCode < 300) {
        store.delete(key);
        return;
      }
      if (res.statusCode >= 400 && res.statusCode !== 429) {
        const current = store.get(key);
        if (!current || finishedAt >= current.resetAt) {
          store.set(key, { count: 1, resetAt: finishedAt + options.windowMs });
        } else {
          current.count += 1;
        }
      }
    });

    next();
  };
}
