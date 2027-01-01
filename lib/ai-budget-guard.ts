import { NextResponse } from 'next/server';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function readPositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Shared server-side AI spending / billing spike guard.
 * Protects all Gemini-backed endpoints with:
 * 1. Emergency kill switch (`AI_KILL_SWITCH=true`)
 * 2. Per-user daily cap (prevents a single compromised account draining quota)
 * 3. Global daily circuit breaker (caps total spend across ALL users per day)
 *
 * Uses `checkRateLimitDistributed` (Upstash Redis -> Supabase Postgres RPC -> in-memory).
 */
export async function enforceAiBudgetGuard(params: {
  feature: 'audit' | 'autofill' | 'copywriter' | 'tts';
  userEmail?: string | null;
}): Promise<NextResponse | null> {
  // 1. Emergency Kill Switch
  if (String(process.env.AI_KILL_SWITCH || '').trim().toLowerCase() === 'true') {
    return NextResponse.json(
      {
        success: false,
        error: 'មុខងារ AI ត្រូវបានផ្អាកបណ្ដោះអាសន្នដើម្បីការពារប្រព័ន្ធ។ សូមសាកល្បងម្ដងទៀតពេលក្រោយ!',
      },
      { status: 503 }
    );
  }

  const userKey = String(params.userEmail || 'unknown').trim().toLowerCase();
  const isTts = params.feature === 'tts';

  const userDailyLimit = isTts
    ? readPositiveIntEnv('AI_TTS_USER_DAILY_LIMIT', 250)
    : readPositiveIntEnv('AI_USER_DAILY_LIMIT', 150);

  const globalDailyLimit = isTts
    ? readPositiveIntEnv('AI_TTS_GLOBAL_DAILY_LIMIT', 5000)
    : readPositiveIntEnv('AI_GLOBAL_DAILY_LIMIT', 3000);

  // 2. Per-user daily cap
  const userAllowed = await checkRateLimitDistributed(
    `ai-budget-user:${params.feature}:${userKey}`,
    userDailyLimit,
    ONE_DAY_MS
  );
  if (!userAllowed) {
    return NextResponse.json(
      {
        success: false,
        error: 'អ្នកបានប្រើប្រាស់មុខងារ AI គ្រប់កម្រិតប្រចាំថ្ងៃហើយ! សូមសាកល្បងម្ដងទៀតនៅថ្ងៃស្អែក។',
      },
      { status: 429 }
    );
  }

  // 3. Global daily circuit breaker
  const globalAllowed = await checkRateLimitDistributed(
    `ai-budget-global:${params.feature}`,
    globalDailyLimit,
    ONE_DAY_MS
  );
  if (!globalAllowed) {
    console.warn(`[AI Budget Guard] Global daily cap reached for feature=${params.feature} (limit=${globalDailyLimit}).`);
    return NextResponse.json(
      {
        success: false,
        error: 'ប្រព័ន្ធ AI បានដល់កម្រិតប្រើប្រាស់សរុបប្រចាំថ្ងៃហើយ! សូមសាកល្បងម្ដងទៀតនៅថ្ងៃស្អែក។',
      },
      { status: 429 }
    );
  }

  return null;
}
