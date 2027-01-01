import { NextResponse } from 'next/server';
import crypto from 'crypto';
import type { User } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabase-admin';
import {
  DEVICE_COOKIE_NAME,
  detectDeviceType,
  isDeviceSlotResetPending,
  verifyTrustedDeviceForApi,
} from '@/lib/device-lock';

export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'sengsoveasna93@gmail.com').trim().toLowerCase();

export function isAdminEmail(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

const VALID_FB_DATE_PRESETS = new Set([
  'today',
  'yesterday',
  'this_month',
  'last_month',
  'this_quarter',
  'maximum',
  'data_maximum',
  'last_3d',
  'last_7d',
  'last_14d',
  'last_28d',
  'last_30d',
  'last_90d',
  'last_week_mon_sun',
  'last_week_sun_sat',
  'last_quarter',
  'last_year',
  'this_week_mon_today',
  'this_week_sun_today',
  'this_year',
]);

/** Validates numeric Facebook IDs (including composite pageId_postId) to prevent Graph API path/query injection. */
export function sanitizeFbId(raw: unknown): string | null {
  const s = String(raw || '').trim();
  return /^[0-9_]+$/.test(s) ? s : null;
}

/** Validates Facebook Ad Account ID and returns normalized `act_<digits>`. */
export function sanitizeAdAccountId(raw: unknown): string | null {
  const s = String(raw || '').trim().replace(/^act_/, '');
  return /^[0-9]+$/.test(s) ? `act_${s}` : null;
}

/** Whitelists Facebook Insights date_preset values to prevent Graph API query injection. */
export function sanitizeDatePreset(raw: unknown, fallback = 'maximum'): string {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'lifetime') return 'maximum';
  return VALID_FB_DATE_PRESETS.has(s) ? s : fallback;
}

export function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isValidIpFormat(value: string): boolean {
  if (!value || value.length > 45) return false;
  // Basic IPv4 / IPv6 character check to prevent header injection into rate-limit keys or logs
  return /^[0-9a-fA-F:.]+$/.test(value);
}

export function getClientIp(request: Request): string {
  // Trust Cloudflare's CF-Connecting-IP ONLY when explicitly enabled after putting
  // Cloudflare (Orange Cloud proxy) in front of the domain, preventing spoofing via direct *.vercel.app hits.
  if (String(process.env.TRUST_CLOUDFLARE_PROXY || '').trim().toLowerCase() === 'true') {
    const cfIp = request.headers.get('cf-connecting-ip')?.trim();
    if (cfIp && isValidIpFormat(cfIp)) {
      return cfIp;
    }
  }

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (isValidIpFormat(first)) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp && isValidIpFormat(realIp)) return realIp;
  return 'unknown';
}

function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  // 🔒 Support HttpOnly `sb_at` cookie so browser JS never needs to read or store the JWT
  const cookieToken = getCookieValue(request, 'sb_at');
  if (cookieToken) return cookieToken;
  return null;
}

export type AuthResult =
  | { user: User; errorResponse: null }
  | { user: null; errorResponse: NextResponse };

/**
 * Ensures a non-admin authenticated user still has a record in `customer_subscriptions`.
 * Fails closed (`exists: false`) when deleted; fails open only on transient DB errors.
 */
export async function checkCustomerSubscriptionExists(
  email?: string | null
): Promise<{ exists: boolean; transientError?: boolean }> {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return { exists: false };
  if (isAdminEmail(cleanEmail)) return { exists: true };

  try {
    const { data, error } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (error) {
      console.warn('checkCustomerSubscriptionExists warning:', error.message);
      return { exists: true, transientError: true };
    }

    return { exists: Boolean(data?.id) };
  } catch (err: any) {
    console.warn('checkCustomerSubscriptionExists error:', err?.message || err);
    return { exists: true, transientError: true };
  }
}

/**
 * Strictly requires an authenticated user with an ACTIVE, non-expired subscription (Admin always allowed).
 * Use on paid/AI/Facebook-action API routes to enforce a server-side paywall.
 */
export async function requireActiveSubscription(request: Request): Promise<AuthResult> {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) {
    return {
      user: null,
      errorResponse:
        errorResponse ||
        NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }

  const email = String(user.email || '').trim().toLowerCase();
  if (isAdminEmail(email)) {
    return { user, errorResponse: null };
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('status, expiry_date')
      .eq('email', email)
      .maybeSingle();

    if (error) {
      return {
        user: null,
        errorResponse: NextResponse.json(
          { success: false, error: 'មិនអាចផ្ទៀងផ្ទាត់សុពលភាពគណនីបានទេ សូមព្យាយាមម្ដងទៀត!' },
          { status: 500 }
        ),
      };
    }

    if (!data) {
      return {
        user: null,
        errorResponse: NextResponse.json(
          {
            success: false,
            accountDeleted: true,
            error: 'គណនីនេះត្រូវបានលុបចេញពីប្រព័ន្ធរួចហើយ! សូមទាក់ទង Admin។',
          },
          { status: 401 }
        ),
      };
    }

    const status = String(data.status || '').trim().toLowerCase();
    const expiryMs = data.expiry_date ? new Date(data.expiry_date).getTime() : 0;
    const isExpired = !Number.isFinite(expiryMs) || expiryMs <= Date.now();

    if (status !== 'active' || isExpired) {
      return {
        user: null,
        errorResponse: NextResponse.json(
          {
            success: false,
            subscriptionRequired: true,
            error:
              status !== 'active'
                ? 'គណនីរបស់អ្នកមិនទាន់ត្រូវបានបើកសិទ្ធិ (Pending/Inactive) ទេ! សូមទូទាត់ប្រាក់ និងរង់ចាំ Admin អនុម័ត។'
                : 'សុពលភាពគណនីរបស់អ្នកបានផុតកំណត់ហើយ! សូមបន្តគម្រោងដើម្បីបន្តប្រើប្រាស់។',
          },
          { status: 403 }
        ),
      };
    }

    return { user, errorResponse: null };
  } catch {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { success: false, error: 'Subscription check failed' },
        { status: 500 }
      ),
    };
  }
}

/**
 * Verifies the caller's Supabase JWT Access Token cryptographically via Supabase Auth.
 */
export async function requireAuthUser(request: Request): Promise<AuthResult> {
  try {
    const token = extractBearerToken(request);
    if (!token) {
      return {
        user: null,
        errorResponse: NextResponse.json(
          { success: false, error: 'Unauthorized: សូម Login ចូលគណនីជាមុនសិន!' },
          { status: 401 }
        ),
      };
    }

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user?.email) {
      return {
        user: null,
        errorResponse: NextResponse.json(
          { success: false, error: 'Unauthorized: Session មិនត្រឹមត្រូវ ឬផុតកំណត់ សូម Login ម្ដងទៀត!' },
          { status: 401 }
        ),
      };
    }

    // 🔐 Enforce both active customer_subscriptions record (except Admin) and Device Lock in parallel
    const deviceType = detectDeviceType(request.headers.get('user-agent'));
    const [subCheck, deviceCheck] = await Promise.all([
      checkCustomerSubscriptionExists(data.user.email),
      verifyTrustedDeviceForApi({
        userId: data.user.id,
        deviceToken: getCookieValue(request, DEVICE_COOKIE_NAME),
        deviceType,
      }),
    ]);

    if (!subCheck.exists) {
      return {
        user: null,
        errorResponse: NextResponse.json(
          {
            success: false,
            accountDeleted: true,
            error: 'គណនីនេះត្រូវបានលុបចេញពីប្រព័ន្ធរួចហើយ! សូមទាក់ទង Admin។',
          },
          { status: 401 }
        ),
      };
    }

    const resetRevoked =
      deviceCheck.allowed &&
      !deviceCheck.hasRow &&
      !deviceCheck.tableMissing &&
      isDeviceSlotResetPending(data.user, deviceType);
    if (!deviceCheck.allowed || resetRevoked) {
      return {
        user: null,
        errorResponse: NextResponse.json(
          {
            success: false,
            deviceRevoked: true,
            error: 'ឧបករណ៍នេះត្រូវបានដកសិទ្ធិ ឬ Reset ដោយ Admin រួចហើយ! សូម Login ម្ដងទៀត។',
          },
          { status: 401 }
        ),
      };
    }

    return { user: data.user, errorResponse: null };
  } catch {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { success: false, error: 'Unauthorized: Authentication check failed' },
        { status: 401 }
      ),
    };
  }
}

/**
 * Strictly requires an authenticated user whose verified email matches ADMIN_EMAIL.
 */
export async function requireAdminUser(request: Request): Promise<AuthResult> {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) {
    return {
      user: null,
      errorResponse:
        errorResponse ||
        NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }),
    };
  }

  const email = String(user.email || '').trim().toLowerCase();
  if (email !== ADMIN_EMAIL) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { success: false, error: 'Forbidden: មុខងារនេះសម្រាប់តែ Admin ប៉ុណ្ណោះ!' },
        { status: 403 }
      ),
    };
  }

  return { user, errorResponse: null };
}

function getOAuthStateSecret(): string {
  const secret = process.env.FACEBOOK_APP_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    throw new Error('Missing OAuth state secret: set FACEBOOK_APP_SECRET or SUPABASE_SERVICE_ROLE_KEY');
  }
  return secret;
}

const DEFAULT_PROD_ORIGIN = 'https://www.1clickboostads.com';
const BUILTIN_ALLOWED_HOSTS = new Set([
  'www.1clickboostads.com',
  '1clickboostads.com',
  'localhost',
  '127.0.0.1',
]);

function isAllowedHost(rawHost: string): boolean {
  const hostOnly = rawHost.trim().toLowerCase().split(':')[0];
  if (!hostOnly) return false;
  if (BUILTIN_ALLOWED_HOSTS.has(hostOnly)) return true;
  if (hostOnly.endsWith('.vercel.app')) return true;

  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((item) => item.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split(':')[0])
    .filter(Boolean);
  if (extra.includes(hostOnly)) return true;

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().toLowerCase();
  if (siteUrl) {
    try {
      if (new URL(siteUrl).hostname.toLowerCase() === hostOnly) return true;
    } catch {}
  }

  return false;
}

/**
 * Resolves a trusted origin from request headers using a strict host allowlist
 * to prevent Host Header Injection on OAuth redirect_uri and password reset links.
 */
export function resolveSafeOrigin(request: Request): string {
  const requestUrl = new URL(request.url);
  const rawHost = (
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    requestUrl.host
  )
    .split(',')[0]
    .trim();

  if (rawHost && isAllowedHost(rawHost)) {
    const hostname = rawHost.split(':')[0].toLowerCase();
    const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
    const proto = isLocal
      ? request.headers.get('x-forwarded-proto')?.split(',')[0].trim() || requestUrl.protocol.replace(':', '') || 'http'
      : 'https';
    return `${proto}://${rawHost}`;
  }

  if (process.env.NEXT_PUBLIC_SITE_URL) {
    try {
      return new URL(process.env.NEXT_PUBLIC_SITE_URL).origin;
    } catch {}
  }
  return DEFAULT_PROD_ORIGIN;
}

export function getCookieValue(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get('cookie') || '';
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function safeTimingEqual(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, 'utf8');
  const b = Buffer.from(bStr, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Signs Facebook OAuth state with HMAC-SHA256 + 15-minute expiry + optional single-use CSRF nonce.
 */
export function signOAuthState(email: string, nonce?: string): string {
  const cleanEmail = email.trim().toLowerCase();
  const ts = Date.now().toString();
  const payload = nonce ? `${cleanEmail}|${ts}|${nonce}` : `${cleanEmail}|${ts}`;
  const sig = crypto
    .createHmac('sha256', getOAuthStateSecret())
    .update(payload)
    .digest('hex');
  return Buffer.from(`${payload}|${sig}`, 'utf8').toString('base64url');
}

export function verifyOAuthState(stateToken: string): { valid: boolean; email?: string; nonce?: string } {
  try {
    const decoded = Buffer.from(stateToken, 'base64url').toString('utf8');
    const parts = decoded.split('|');
    if (parts.length !== 3 && parts.length !== 4) return { valid: false };

    const email = parts[0];
    const tsStr = parts[1];
    const nonce = parts.length === 4 ? parts[2] : undefined;
    const providedSig = parts.length === 4 ? parts[3] : parts[2];

    const ts = parseInt(tsStr, 10);
    if (!email || isNaN(ts) || Date.now() - ts > 15 * 60 * 1000) {
      return { valid: false };
    }

    const payload = nonce ? `${email}|${tsStr}|${nonce}` : `${email}|${tsStr}`;
    const expectedSig = crypto
      .createHmac('sha256', getOAuthStateSecret())
      .update(payload)
      .digest('hex');

    const a = Buffer.from(providedSig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }

    return { valid: true, email, nonce };
  } catch {
    return { valid: false };
  }
}
