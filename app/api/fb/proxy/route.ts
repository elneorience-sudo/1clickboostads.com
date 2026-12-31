import { NextResponse } from 'next/server';
import { requireActiveSubscription, sanitizeFbId, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import {
  getServerFbTokenForUser,
  getServerPageToken,
  stripTokensDeep,
} from '@/lib/fb-server';

const ALLOWED_METHODS = new Set(['GET', 'POST', 'DELETE']);
const ALLOWED_PATH_RE = /^(?:me|act_[0-9]+|[0-9_]+)(?:\/[a-zA-Z0-9_]+)*$/;
const BLOCKED_PATH_SEGMENTS = new Set(['oauth', 'debug_token', 'permissions', 'app']);
const FB_RATE_LIMIT_CODES = new Set([4, 17, 613, 80004]);
const FB_COOLDOWN_MS = 60 * 1000; // 60s cooldown when Meta triggers rate limit
const userFbCooldownUntil = new Map<string, number>();

function getMaxUsagePct(fbRes: Response): number {
  let maxPct = 0;
  try {
    const appUsage = fbRes.headers.get('x-app-usage');
    if (appUsage) {
      const parsed = JSON.parse(appUsage);
      maxPct = Math.max(
        maxPct,
        Number(parsed.call_count || 0),
        Number(parsed.total_cputime || 0),
        Number(parsed.total_time || 0)
      );
    }
    const accUsage = fbRes.headers.get('x-ad-account-usage');
    if (accUsage) {
      const parsed = JSON.parse(accUsage);
      maxPct = Math.max(maxPct, Number(parsed.acc_id_util_pct || 0));
    }
  } catch {}
  return Number.isFinite(maxPct) ? Math.round(maxPct) : 0;
}

export async function POST(request: Request) {
  const { user, errorResponse } = await requireActiveSubscription(request);
  if (errorResponse || !user) return errorResponse;

  // 🛑 ទប់កុំឱ្យបាញ់ទៅ Meta ពេល user កំពុងជាប់ cooldown ពី rate-limit (code 4/17/613/80004)
  const cooldownEnd = userFbCooldownUntil.get(user.id) || 0;
  if (cooldownEnd > Date.now()) {
    const waitSec = Math.ceil((cooldownEnd - Date.now()) / 1000);
    return NextResponse.json(
      {
        error: {
          message: `Facebook កំពុងជាប់ Rate Limit! សូមរង់ចាំ ${waitSec} វិនាទីសិនដើម្បីការពារ Account។`,
          code: 17,
        },
        fbCooldownSeconds: waitSec,
      },
      { status: 429, headers: { 'X-FB-Rate-Limited': 'true' } }
    );
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`fb-proxy:${user.id}:${ip}`, 120, 60 * 1000))) {
    return NextResponse.json(
      { error: { message: 'Too many Facebook API requests. Please wait a moment.' } },
      { status: 429 }
    );
  }

  try {
    const payload = await request.json();
    const rawPath = String(payload?.path || '').trim().replace(/^\/+/, '');
    const method = String(payload?.method || 'GET').toUpperCase();
    const query = (payload?.query && typeof payload.query === 'object') ? payload.query : {};
    const body = (payload?.body && typeof payload.body === 'object') ? payload.body : undefined;
    const pageTokenFor = payload?.pageTokenFor ? sanitizeFbId(payload.pageTokenFor) : null;

    if (!ALLOWED_METHODS.has(method)) {
      return NextResponse.json({ error: { message: 'Method not allowed' } }, { status: 405 });
    }

    if (
      !rawPath ||
      rawPath.includes('..') ||
      rawPath.includes('?') ||
      rawPath.includes('#') ||
      !ALLOWED_PATH_RE.test(rawPath)
    ) {
      return NextResponse.json({ error: { message: 'Invalid Facebook Graph API path' } }, { status: 400 });
    }

    const firstSegment = rawPath.split('/')[0].toLowerCase();
    const anyBlocked = rawPath
      .split('/')
      .some((seg) => BLOCKED_PATH_SEGMENTS.has(seg.toLowerCase()));
    if (anyBlocked || firstSegment === 'oauth') {
      return NextResponse.json({ error: { message: 'Disallowed Graph API endpoint' } }, { status: 403 });
    }

    const userToken = await getServerFbTokenForUser(user);
    if (!userToken) {
      return NextResponse.json(
        { error: { message: 'Facebook account not connected. Please connect Facebook first.', code: 190 } },
        { status: 401 }
      );
    }

    let effectiveToken = userToken;
    if (pageTokenFor) {
      const pageTok = await getServerPageToken(user.id, userToken, pageTokenFor);
      if (pageTok) {
        effectiveToken = pageTok;
      }
    }

    const url = new URL(`https://graph.facebook.com/v24.0/${rawPath}`);
    for (const [k, v] of Object.entries(query)) {
      if (k === 'access_token' || v === undefined || v === null) continue;
      url.searchParams.set(k, String(v));
    }

    let fbRes: Response;
    if (method === 'GET') {
      url.searchParams.set('access_token', effectiveToken);
      fbRes = await fetch(url.toString(), { method: 'GET', cache: 'no-store' });
    } else {
      const cleanBody: Record<string, any> = { ...(body || {}) };
      delete cleanBody.access_token;
      cleanBody.access_token = effectiveToken;
      fbRes = await fetch(url.toString(), {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanBody),
        cache: 'no-store',
      });
    }

    const data = await fbRes.json().catch(() => ({}));
    const fbErrorCode = Number(data?.error?.code || 0);
    const maxUsagePct = getMaxUsagePct(fbRes);
    const respHeaders: Record<string, string> = {};

    if (maxUsagePct >= 75) {
      console.warn(`[fb-proxy] High Meta API usage for user ${user.id}: ${maxUsagePct}%`);
      respHeaders['X-FB-Usage-Warning'] = 'true';
      respHeaders['X-FB-Usage-Max'] = String(maxUsagePct);
    }

    if (FB_RATE_LIMIT_CODES.has(fbErrorCode)) {
      userFbCooldownUntil.set(user.id, Date.now() + FB_COOLDOWN_MS);
      respHeaders['X-FB-Rate-Limited'] = 'true';
      console.warn(`[fb-proxy] Meta rate limit code ${fbErrorCode} for user ${user.id} -> 60s cooldown`);
    } else if (fbErrorCode === 190) {
      respHeaders['X-FB-Needs-Reconnect'] = 'true';
      console.warn(`[fb-proxy] Meta token invalid/revoked (code 190) for user ${user.id}`);
    }

    // 🔒 លុប access_token ទាំងអស់ចេញពី JSON Response មុននឹងបញ្ជូនទៅ Browser
    const sanitized = stripTokensDeep(data);
    if (fbErrorCode === 190 && sanitized && typeof sanitized === 'object') {
      (sanitized as Record<string, unknown>).needsReconnect = true;
    }
    return NextResponse.json(sanitized, { status: fbRes.status, headers: respHeaders });
  } catch (err: any) {
    console.error('FB Proxy Error:', err?.message);
    return NextResponse.json({ error: { message: err?.message || 'Facebook proxy failed' } }, { status: 500 });
  }
}
