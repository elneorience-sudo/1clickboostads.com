// app/api/middleware/rateLimit.ts
const rateLimitMap = new Map<string, { count: number; lastReset: number }>();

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
