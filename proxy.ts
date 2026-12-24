import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  setAuthCookies,
  clearAuthCookies,
} from '@/lib/auth-cookies';

/**
 * Next.js 16 Proxy:
 * Automatically refreshes HttpOnly Supabase session cookies (`sb_at` / `sb_rt`) on the server
 * when the short-lived access token expires, so browser JS never stores JWTs or refresh tokens.
 */
export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ktffbvofphhstlnjgjjo.supabase.co';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_cWumcarcxCV4weKVJdHQ3w_0WwLj6sd';

  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

  // Skip refresh calls on auth session endpoint itself to avoid loops
  if (request.nextUrl.pathname.startsWith('/api/auth/session')) {
    return response;
  }

  // Only refresh when we have a refresh token and the access token is missing or near expiry
  if (refreshToken && !accessToken) {
    try {
      const client = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      const { data, error } = await client.auth.refreshSession({ refresh_token: refreshToken });
      if (!error && data?.session) {
        return setAuthCookies(response, data.session, request);
      }
      if (error) {
        return clearAuthCookies(response, request);
      }
    } catch {
      // Leave request to route-level auth guard
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
