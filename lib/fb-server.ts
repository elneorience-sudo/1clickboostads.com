import type { User } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { decryptToken } from '@/lib/crypto';
import { isAdminEmail, sanitizeFbId } from '@/lib/auth-guard';

// Short-lived in-memory cache for Page Access Tokens (server-side only, never sent to browser)
const pageTokenCache = new Map<string, { token: string; expiresAt: number }>();
const PAGE_TOKEN_TTL_MS = 5 * 60 * 1000;
const MAX_PAGE_TOKEN_CACHE = 500;

/**
 * Fetches and decrypts the authenticated user's Facebook User Access Token from DB.
 * Falls back to env FACEBOOK_ACCESS_TOKEN ONLY for verified Admin email.
 */
export async function getServerFbTokenForUser(user: User): Promise<string | null> {
  const email = String(user.email || '').trim().toLowerCase();

  try {
    if (email) {
      const { data: sub } = await supabaseAdmin
        .from('customer_subscriptions')
        .select('access_token')
        .eq('email', email)
        .maybeSingle();

      if (sub?.access_token) {
        const decrypted = decryptToken(String(sub.access_token)).trim();
        if (decrypted) return decrypted;
      }
    }

    const { data: fbAcc } = await supabaseAdmin
      .from('facebook_accounts')
      .select('access_token')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fbAcc?.access_token) {
      const decrypted = decryptToken(String(fbAcc.access_token)).trim();
      if (decrypted) return decrypted;
    }
  } catch (err: any) {
    console.warn('getServerFbTokenForUser warning:', err?.message);
  }

  if (isAdminEmail(email) && process.env.FACEBOOK_ACCESS_TOKEN) {
    return process.env.FACEBOOK_ACCESS_TOKEN;
  }

  return null;
}

/**
 * Resolves the caller's Facebook User Access Token strictly from server-side DB first.
 * (No longer trusts arbitrary browser tokens over the stored encrypted token.)
 */
export async function resolveFbTokenFromRequest(
  _request: Request,
  user: User,
  _body?: any
): Promise<string | null> {
  return getServerFbTokenForUser(user);
}

/**
 * Resolves a Page Access Token on the server using the user's encrypted FB token.
 * Caches briefly in server memory to avoid repeated Graph API lookups.
 */
export async function getServerPageToken(
  userId: string,
  userToken: string,
  pageId: string
): Promise<string | null> {
  const safePageId = sanitizeFbId(pageId);
  if (!safePageId || !userToken) return null;

  const cacheKey = `${userId}:${safePageId}`;
  const cached = pageTokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.token;
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v24.0/${safePageId}?fields=access_token`,
      { headers: { Authorization: `Bearer ${userToken}` }, cache: 'no-store' }
    );
    const data = await res.json();
    if (data?.access_token && typeof data.access_token === 'string') {
      if (pageTokenCache.size >= MAX_PAGE_TOKEN_CACHE) {
        const now = Date.now();
        for (const [k, v] of pageTokenCache.entries()) {
          if (v.expiresAt < now) pageTokenCache.delete(k);
        }
        while (pageTokenCache.size >= MAX_PAGE_TOKEN_CACHE) {
          const oldestKey = pageTokenCache.keys().next().value;
          if (!oldestKey) break;
          pageTokenCache.delete(oldestKey);
        }
      }
      pageTokenCache.set(cacheKey, {
        token: data.access_token,
        expiresAt: Date.now() + PAGE_TOKEN_TTL_MS,
      });
      return data.access_token;
    }
  } catch {}

  return null;
}

/**
 * Recursively strips any `access_token` keys from Graph API JSON responses
 * so neither user tokens nor page tokens are ever leaked to browser JS.
 */
export function stripTokensDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripTokensDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (k === 'access_token') continue;
      out[k] = stripTokensDeep(v);
    }
    return out as T;
  }
  return value;
}

/**
 * Clears cached Page Access Tokens for a user (call on disconnect / logout).
 */
export function clearServerPageTokenCache(userId: string): void {
  const prefix = `${userId}:`;
  for (const key of pageTokenCache.keys()) {
    if (key.startsWith(prefix)) pageTokenCache.delete(key);
  }
}
