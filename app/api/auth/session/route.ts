import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getClientIp, getCookieValue, resolveSafeOrigin } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  setAuthCookies,
  clearAuthCookies,
  createEphemeralSupabaseClient,
} from '@/lib/auth-cookies';

function isAllowedSameOrigin(request: Request): boolean {
  const originHeader = request.headers.get('origin');
  // Non-browser / same-origin requests without Origin header are allowed
  if (!originHeader) return true;
  try {
    const reqOrigin = new URL(originHeader).origin.toLowerCase();
    const expectedOrigin = resolveSafeOrigin(request).toLowerCase();
    return reqOrigin === expectedOrigin;
  } catch {
    return false;
  }
}

function sanitizeUser(user: any) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    user_metadata: user.user_metadata || {},
    app_metadata: user.app_metadata || {},
    created_at: user.created_at,
    email_confirmed_at: user.email_confirmed_at,
  };
}

/**
 * GET /api/auth/session
 * Verifies the HttpOnly `sb_at` cookie (auto-refreshing via `sb_rt` if expired).
 * Never returns raw JWT or refresh tokens to browser JavaScript.
 */
export async function GET(request: Request) {
  const accessToken = getCookieValue(request, ACCESS_TOKEN_COOKIE);
  const refreshToken = getCookieValue(request, REFRESH_TOKEN_COOKIE);

  if (accessToken) {
    const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
    if (!error && data?.user) {
      return NextResponse.json({ authenticated: true, user: sanitizeUser(data.user) });
    }
  }

  if (refreshToken) {
    try {
      const client = createEphemeralSupabaseClient();
      const { data, error } = await client.auth.refreshSession({ refresh_token: refreshToken });
      if (!error && data?.session && data?.user) {
        const res = NextResponse.json({ authenticated: true, user: sanitizeUser(data.user) });
        return setAuthCookies(res, data.session, request);
      }
    } catch {}
  }

  const res = NextResponse.json({ authenticated: false, user: null }, { status: 401 });
  return clearAuthCookies(res, request);
}

/**
 * POST /api/auth/session
 * Mode 1: { email, password } -> Login via server & store tokens ONLY in HttpOnly cookies.
 * Mode 2: { access_token, refresh_token } -> Exchange recovery/OAuth URL tokens into HttpOnly cookies.
 */
export async function POST(request: Request) {
  if (!isAllowedSameOrigin(request)) {
    return NextResponse.json({ success: false, error: 'Forbidden: Cross-origin request denied' }, { status: 403 });
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`auth-session:${ip}`, 20, 60 * 1000))) {
    return NextResponse.json(
      { success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំ ១ នាទីសិន!' },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const client = createEphemeralSupabaseClient();

    if (typeof body?.email === 'string' && typeof body?.password === 'string') {
      const email = body.email.trim().toLowerCase();
      const password = body.password;
      if (!email || !password) {
        return NextResponse.json(
          { success: false, error: 'សូមបញ្ចូល Email និង Password ឱ្យបានត្រឹមត្រូវ!' },
          { status: 400 }
        );
      }

      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error || !data?.session || !data?.user) {
        return NextResponse.json(
          { success: false, error: error?.message || 'Email ឬ Password មិនត្រឹមត្រូវទេ!' },
          { status: 401 }
        );
      }

      const res = NextResponse.json({ success: true, user: sanitizeUser(data.user) });
      return setAuthCookies(res, data.session, request);
    }

    if (typeof body?.access_token === 'string' && body.access_token.trim()) {
      const accessToken = body.access_token.trim();
      const refreshToken = typeof body?.refresh_token === 'string' ? body.refresh_token.trim() : '';

      const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(accessToken);
      if (userErr || !userData?.user) {
        return NextResponse.json({ success: false, error: 'Invalid session token' }, { status: 401 });
      }

      const res = NextResponse.json({ success: true, user: sanitizeUser(userData.user) });
      return setAuthCookies(
        res,
        {
          access_token: accessToken,
          refresh_token: refreshToken,
          expires_in: 3600,
          token_type: 'bearer',
          user: userData.user,
        } as any,
        request
      );
    }

    if (typeof body?.code === 'string' && body.code.trim()) {
      const { data, error } = await client.auth.exchangeCodeForSession(body.code.trim());
      if (error || !data?.session || !data?.user) {
        return NextResponse.json({ success: false, error: 'Invalid or expired code' }, { status: 401 });
      }
      const res = NextResponse.json({ success: true, user: sanitizeUser(data.user) });
      return setAuthCookies(res, data.session, request);
    }

    if (typeof body?.token_hash === 'string' && body.token_hash.trim() && body?.type === 'recovery') {
      const { data, error } = await client.auth.verifyOtp({
        token_hash: body.token_hash.trim(),
        type: 'recovery',
      });
      if (error || !data?.session || !data?.user) {
        return NextResponse.json({ success: false, error: 'Invalid or expired recovery link' }, { status: 401 });
      }
      const res = NextResponse.json({ success: true, user: sanitizeUser(data.user) });
      return setAuthCookies(res, data.session, request);
    }

    return NextResponse.json({ success: false, error: 'Invalid request body' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Authentication failed' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/auth/session
 * Updates safe user_metadata fields (currently `telegram_chat_id`).
 */
export async function PATCH(request: Request) {
  if (!isAllowedSameOrigin(request)) {
    return NextResponse.json({ success: false, error: 'Forbidden: Cross-origin request denied' }, { status: 403 });
  }

  const accessToken =
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    getCookieValue(request, ACCESS_TOKEN_COOKIE);

  if (!accessToken) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(accessToken);
  if (userErr || !userData?.user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const rawChatId = body?.telegram_chat_id;
    const nextMeta = { ...(userData.user.user_metadata || {}) };

    if (rawChatId === null || rawChatId === '') {
      delete nextMeta.telegram_chat_id;
    } else {
      const clean = String(rawChatId).trim();
      if (!/^-?[0-9]{5,20}$/.test(clean)) {
        return NextResponse.json({ success: false, error: 'Invalid Telegram Chat ID' }, { status: 400 });
      }
      nextMeta.telegram_chat_id = clean;
    }

    const { data: updated, error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(
      userData.user.id,
      { user_metadata: nextMeta }
    );
    if (updateErr) throw updateErr;

    return NextResponse.json({ success: true, user: sanitizeUser(updated?.user || userData.user) });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Update failed' }, { status: 500 });
  }
}

/**
 * DELETE /api/auth/session
 * Logs out the current session on Supabase and clears HttpOnly auth cookies.
 */
export async function DELETE(request: Request) {
  if (!isAllowedSameOrigin(request)) {
    return NextResponse.json({ success: false, error: 'Forbidden: Cross-origin request denied' }, { status: 403 });
  }

  const accessToken =
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    getCookieValue(request, ACCESS_TOKEN_COOKIE);

  if (accessToken) {
    await supabaseAdmin.auth.admin.signOut(accessToken, 'local').catch(() => {});
  }

  const res = NextResponse.json({ success: true });
  return clearAuthCookies(res, request);
}
