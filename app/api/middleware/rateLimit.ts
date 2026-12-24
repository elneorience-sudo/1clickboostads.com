// app/api/middleware/rateLimit.ts
const rateLimitMap = new Map<string, { count: number; lastReset: number }>();

/**
 * Synchronous in-memory rate limiter (single-instance / dev fallback).
 */
export function checkRateLimit(ip: string, limit = 30, windowMs = 60000): boolean {
  const now = Date.now();
  const key = ip || 'unknown';
  const windowData = rateLimitMap.get(key);

  if (!windowData || now - windowData.lastReset > windowMs) {
    rateLimitMap.set(key, { count: 1, lastReset: now });
    // Prevent unbounded memory growth
    if (rateLimitMap.size > 5000) {
      const cutoff = now - windowMs;
      for (const [k, v] of rateLimitMap.entries()) {
        if (v.lastReset < cutoff) rateLimitMap.delete(k);
      }
    }
    return true;
  }

  if (windowData.count >= limit) {
    return false;
  }

  windowData.count++;
  return true;
}

/**
 * Serverless-safe distributed rate limiter for Vercel production.
 * Uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL and
 * UPSTASH_REDIS_REST_TOKEN are set; otherwise falls back to in-memory checkRateLimit.
 */
export async function checkRateLimitDistributed(
  key: string,
  limit = 30,
  windowMs = 60000
): Promise<boolean> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!redisUrl || !redisToken) {
    return checkRateLimit(key, limit, windowMs);
  }

  try {
    const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
    const bucketKey = `rl:${key}:${Math.floor(Date.now() / windowMs)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`${redisUrl.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redisToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', bucketKey],
        ['EXPIRE', bucketKey, String(windowSec), 'NX'],
      ]),
      cache: 'no-store',
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    if (!res.ok) {
      return checkRateLimit(key, limit, windowMs);
    }

    const result = (await res.json()) as Array<{ result?: number }>;
    const count = Number(result?.[0]?.result ?? 0);
    return count <= limit;
  } catch {
    return checkRateLimit(key, limit, windowMs);
  }
}
