import { RATE_LIMIT_MAX_REQUESTS, RATE_LIMIT_WINDOW_MS } from "./constants";

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitBucket>();

/**
 * Checks and updates the fixed-window per-IP request counter.
 * Returns `true` when the caller has exceeded the allowed rate limit.
 */
export function isRateLimited(
  ip: string,
  now = Date.now(),
  maxRequests = RATE_LIMIT_MAX_REQUESTS,
  windowMs = RATE_LIMIT_WINDOW_MS,
): boolean {
  const existing = rateLimitStore.get(ip);
  if (!existing || now >= existing.resetAt) {
    rateLimitStore.set(ip, {
      count: 1,
      resetAt: now + windowMs,
    });
    return false;
  }

  if (existing.count >= maxRequests) {
    return true;
  }

  existing.count += 1;
  return false;
}

/**
 * Clears all stored rate-limit buckets (for isolated unit tests).
 */
export function resetRateLimiter(): void {
  rateLimitStore.clear();
}
