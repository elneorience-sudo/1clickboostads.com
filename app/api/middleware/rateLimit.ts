// app/api/middleware/rateLimit.ts
const rateLimitMap = new Map<string, { count: number; lastReset: number }>();
const MAX_RATE_LIMIT_ENTRIES = 1000;
const MAX_KEY_LENGTH = 256;
const RPC_MISSING_RETRY_MS = 60_000;

let supabaseRpcUnavailableUntil = 0;
let warnedInMemoryFallback = false;

function sanitizeKey(key: string): string {
  const cleaned = String(key || 'unknown').trim();
  return (cleaned || 'unknown').slice(0, MAX_KEY_LENGTH);
}

function warnInMemoryOnce(reason: string) {
  if (warnedInMemoryFallback || process.env.NODE_ENV !== 'production') return;
  warnedInMemoryFallback = true;
  console.warn(
    `[RateLimit] Falling back to in-memory limiter (${reason}). Configure Upstash Redis or run supabase_rate_limit.sql for shared serverless rate limiting.`
  );
}

/**
 * Synchronous in-memory rate limiter (single-instance / dev / last-resort fallback).
 */
export function checkRateLimit(ip: string, limit = 30, windowMs = 60000): boolean {
  const now = Date.now();
  const key = sanitizeKey(ip);
  const windowData = rateLimitMap.get(key);

  if (!windowData || now - windowData.lastReset > windowMs) {
    // Prevent unbounded memory growth (prune expired first, then evict oldest)
    if (rateLimitMap.size >= MAX_RATE_LIMIT_ENTRIES) {
      const cutoff = now - windowMs;
      for (const [k, v] of rateLimitMap.entries()) {
        if (v.lastReset < cutoff) rateLimitMap.delete(k);
      }
      while (rateLimitMap.size >= MAX_RATE_LIMIT_ENTRIES) {
        const oldestKey = rateLimitMap.keys().next().value;
        if (!oldestKey) break;
        rateLimitMap.delete(oldestKey);
      }
    }
    rateLimitMap.set(key, { count: 1, lastReset: now });
    return true;
  }

  if (windowData.count >= limit) {
    return false;
  }

  windowData.count++;
  return true;
}

/**
 * Tier 1: Upstash Redis REST API (fastest distributed limiter for Vercel production).
 */
async function checkUpstashRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean | null> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!redisUrl || !redisToken) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  try {
    const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
    const bucketKey = `rl:${key}:${Math.floor(Date.now() / windowMs)}`;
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
    });

    if (!res.ok) return null;

    const result = (await res.json()) as Array<{ result?: number }>;
    const count = Number(result?.[0]?.result ?? 0);
    return count <= limit;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Tier 2: Supabase Postgres atomic RPC fallback (shared across all Vercel serverless instances).
 * Requires running `supabase_rate_limit.sql` once in Supabase SQL Editor.
 */
async function checkSupabaseRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean | null> {
  if (Date.now() < supabaseRpcUnavailableUntil) return null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(
      `${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/check_api_rate_limit`,
      {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_key: key,
          p_limit: limit,
          p_window_ms: windowMs,
        }),
        cache: 'no-store',
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      // If the RPC function hasn't been created yet (404 / PGRST202), pause briefly before retrying
      if (res.status === 404) {
        supabaseRpcUnavailableUntil = Date.now() + RPC_MISSING_RETRY_MS;
        warnInMemoryOnce('Supabase RPC check_api_rate_limit not found');
      }
      return null;
    }

    const allowed = await res.json();
    return typeof allowed === 'boolean' ? allowed : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Serverless-safe distributed rate limiter for Vercel production.
 * Priority:
 *   1. Upstash Redis (when UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN are set)
 *   2. Supabase Postgres atomic RPC (`check_api_rate_limit` from supabase_rate_limit.sql)
 *   3. In-memory fallback (with one-time production warning)
 */
export async function checkRateLimitDistributed(
  key: string,
  limit = 30,
  windowMs = 60000
): Promise<boolean> {
  const safeKey = sanitizeKey(key);
  const safeLimit = Math.max(1, Math.floor(limit));
  const safeWindowMs = Math.max(1000, Math.floor(windowMs));

  const upstashResult = await checkUpstashRateLimit(safeKey, safeLimit, safeWindowMs);
  if (upstashResult !== null) return upstashResult;

  const supabaseResult = await checkSupabaseRateLimit(safeKey, safeLimit, safeWindowMs);
  if (supabaseResult !== null) return supabaseResult;

  warnInMemoryOnce('no distributed backend available');
  return checkRateLimit(safeKey, safeLimit, safeWindowMs);
}
