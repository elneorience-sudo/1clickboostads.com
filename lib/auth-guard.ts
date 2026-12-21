import { NextResponse } from 'next/server';
import crypto from 'crypto';
import type { User } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'sengsoveasna93@gmail.com').trim().toLowerCase();

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip') || 'unknown';
}

function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return null;
}

export type AuthResult =
  | { user: User; errorResponse: null }
  | { user: null; errorResponse: NextResponse };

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

/**
 * Signs Facebook OAuth state with HMAC-SHA256 + 15-minute expiry to prevent account-takeover via state spoofing.
 */
export function signOAuthState(email: string): string {
  const cleanEmail = email.trim().toLowerCase();
  const ts = Date.now().toString();
  const payload = `${cleanEmail}|${ts}`;
  const sig = crypto
    .createHmac('sha256', getOAuthStateSecret())
    .update(payload)
    .digest('hex');
  return Buffer.from(`${payload}|${sig}`, 'utf8').toString('base64url');
}

export function verifyOAuthState(stateToken: string): { valid: boolean; email?: string } {
  try {
    const decoded = Buffer.from(stateToken, 'base64url').toString('utf8');
    const parts = decoded.split('|');
    if (parts.length !== 3) return { valid: false };

    const [email, tsStr, providedSig] = parts;
    const ts = parseInt(tsStr, 10);
    if (!email || isNaN(ts) || Date.now() - ts > 15 * 60 * 1000) {
      return { valid: false };
    }

    const expectedSig = crypto
      .createHmac('sha256', getOAuthStateSecret())
      .update(`${email}|${tsStr}`)
      .digest('hex');

    const a = Buffer.from(providedSig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }

    return { valid: true, email };
  } catch {
    return { valid: false };
  }
}
