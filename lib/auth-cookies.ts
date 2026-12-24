import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { Session } from '@supabase/supabase-js';

export const ACCESS_TOKEN_COOKIE = 'sb_at';
export const REFRESH_TOKEN_COOKIE = 'sb_rt';

const ACCESS_COOKIE_MAX_AGE = 60 * 60; // 1 hour (rotated automatically by refresh token)
const REFRESH_COOKIE_MAX_AGE = 30 * 24 * 60 * 60; // 30 days

function isSecureRequest(request?: Request): boolean {
  if (process.env.NODE_ENV === 'production') {
    if (request) {
      const proto = request.headers.get('x-forwarded-proto') || new URL(request.url).protocol.replace(':', '');
      const host = request.headers.get('host') || '';
      if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) return false;
      return proto === 'https';
    }
    return true;
  }
  return false;
}

/**
 * Sets HttpOnly, SameSite=Lax (and Secure on HTTPS) auth cookies for Supabase session.
 * Browser JavaScript can NEVER read the JWT Access Token or Refresh Token.
 */
export function setAuthCookies(response: NextResponse, session: Session, request?: Request): NextResponse {
  const secure = isSecureRequest(request);
  // Drop access cookie 60s before JWT expiry so proxy.ts proactively refreshes it via HttpOnly sb_rt
  const accessMaxAge = session.expires_in
    ? Math.max(60, Math.min(session.expires_in - 60, ACCESS_COOKIE_MAX_AGE * 24))
    : ACCESS_COOKIE_MAX_AGE - 60;
  response.cookies.set(ACCESS_TOKEN_COOKIE, session.access_token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: accessMaxAge,
  });
  if (session.refresh_token) {
    response.cookies.set(REFRESH_TOKEN_COOKIE, session.refresh_token, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: REFRESH_COOKIE_MAX_AGE,
    });
  }
  return response;
}

export function clearAuthCookies(response: NextResponse, request?: Request): NextResponse {
  const secure = isSecureRequest(request);
  response.cookies.set(ACCESS_TOKEN_COOKIE, '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  response.cookies.set(REFRESH_TOKEN_COOKIE, '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}

export function createEphemeralSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ktffbvofphhstlnjgjjo.supabase.co';
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_cWumcarcxCV4weKVJdHQ3w_0WwLj6sd';
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
