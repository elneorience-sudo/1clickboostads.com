import crypto from 'crypto';
import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const DEVICE_COOKIE_NAME = 'sb_did';
export const DEVICE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60; // 1 year
export const TRANSFER_TTL_MS = 10 * 60 * 1000; // 10 minutes

export type DeviceType = 'pc' | 'phone';

export interface TrustedDeviceRow {
  id: string;
  user_id: string;
  email: string;
  device_type: DeviceType;
  device_token_hash: string;
  device_label: string;
  last_ip: string | null;
  first_seen_at: string;
  last_seen_at: string;
}

export function hashDeviceToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateDeviceToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function detectDeviceType(userAgent?: string | null): DeviceType {
  const ua = String(userAgent || '').toLowerCase();
  if (/android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile/.test(ua)) {
    return 'phone';
  }
  return 'pc';
}

export function parseDeviceLabel(userAgent?: string | null): string {
  const ua = String(userAgent || '');
  let os = 'Unknown OS';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows NT/i.test(ua)) os = 'Windows PC';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'Mac';
  else if (/Linux/i.test(ua)) os = 'Linux PC';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';

  return `${browser} · ${os}`;
}

export function deviceTypeLabelKh(type: DeviceType): string {
  return type === 'phone' ? 'ទូរស័ព្ទ (Phone)' : 'កុំព្យូទ័រ (PC)';
}

function isSecureCookie(request?: Request): boolean {
  if (process.env.NODE_ENV === 'production') {
    if (request) {
      const host = request.headers.get('host') || '';
      if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) return false;
      const proto = request.headers.get('x-forwarded-proto') || new URL(request.url).protocol.replace(':', '');
      return proto === 'https';
    }
    return true;
  }
  return false;
}

export function setDeviceCookie(response: NextResponse, deviceToken: string, request?: Request): NextResponse {
  response.cookies.set(DEVICE_COOKIE_NAME, deviceToken, {
    httpOnly: true,
    secure: isSecureCookie(request),
    sameSite: 'lax',
    path: '/',
    maxAge: DEVICE_COOKIE_MAX_AGE,
  });
  return response;
}

export function clearDeviceCookie(response: NextResponse, request?: Request): NextResponse {
  response.cookies.set(DEVICE_COOKIE_NAME, '', {
    httpOnly: true,
    secure: isSecureCookie(request),
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}

function isMissingTableError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return code === '42P01' || code === 'PGRST205' || msg.includes('does not exist') || msg.includes('could not find the table');
}

/**
 * Resolves the owner's private Telegram Chat ID for Device Transfer approval alerts.
 * For Admin (`sengsoveasna93@gmail.com`), also falls back to TELEGRAM_ADMIN_USER_IDS first entry.
 */
export function resolveOwnerTelegramChatId(user: User, adminEmail: string): string | null {
  const metaChatId = String(user.user_metadata?.telegram_chat_id || '').trim();
  if (/^-?[0-9]{5,20}$/.test(metaChatId)) {
    return metaChatId;
  }
  const email = String(user.email || '').trim().toLowerCase();
  if (email === adminEmail) {
    const firstAdminId = (process.env.TELEGRAM_ADMIN_USER_IDS || '')
      .split(',')
      .map((s) => s.trim())
      .find((s) => /^[0-9]{5,20}$/.test(s));
    if (firstAdminId) return firstAdminId;
  }
  return null;
}

export interface DeviceCheckResult {
  allowed: boolean;
  tableMissing?: boolean;
  existing?: TrustedDeviceRow;
}

/**
 * Checks whether the caller's `sb_did` cookie matches the locked device for `(userId, deviceType)`.
 * If no row exists for that slot yet and `autoRegisterIfEmpty` is true, registers it atomically.
 * Strictly enforced for ALL accounts including Admin.
 */
export async function checkOrRegisterTrustedDevice(params: {
  userId: string;
  email: string;
  deviceToken: string;
  deviceType: DeviceType;
  deviceLabel: string;
  ip: string;
  autoRegisterIfEmpty: boolean;
}): Promise<DeviceCheckResult> {
  const { userId, email, deviceToken, deviceType, deviceLabel, ip, autoRegisterIfEmpty } = params;
  const tokenHash = hashDeviceToken(deviceToken);

  const { data: existing, error } = await supabaseAdmin
    .from('user_devices')
    .select('*')
    .eq('user_id', userId)
    .eq('device_type', deviceType)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return { allowed: true, tableMissing: true };
    }
    throw error;
  }

  if (!existing) {
    if (!autoRegisterIfEmpty) {
      return { allowed: false };
    }
    const { error: insertErr } = await supabaseAdmin.from('user_devices').insert([
      {
        user_id: userId,
        email: email.trim().toLowerCase(),
        device_type: deviceType,
        device_token_hash: tokenHash,
        device_label: deviceLabel,
        last_ip: ip,
        first_seen_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
      },
    ]);

    if (insertErr) {
      // Handle concurrent race on UNIQUE(user_id, device_type)
      if (insertErr.code === '23505') {
        const { data: raced } = await supabaseAdmin
          .from('user_devices')
          .select('*')
          .eq('user_id', userId)
          .eq('device_type', deviceType)
          .maybeSingle();
        if (raced) {
          const matched = raced.device_token_hash === tokenHash;
          return { allowed: matched, existing: raced as TrustedDeviceRow };
        }
      }
      if (isMissingTableError(insertErr)) {
        return { allowed: true, tableMissing: true };
      }
      throw insertErr;
    }

    return { allowed: true };
  }

  if (existing.device_token_hash === tokenHash) {
    // Update heartbeat asynchronously (throttled: only if > 5 min old)
    const lastSeenMs = new Date(existing.last_seen_at).getTime();
    if (!Number.isFinite(lastSeenMs) || Date.now() - lastSeenMs > 5 * 60 * 1000) {
      supabaseAdmin
        .from('user_devices')
        .update({ last_seen_at: new Date().toISOString(), last_ip: ip, device_label: deviceLabel })
        .eq('id', existing.id)
        .then(() => undefined, () => undefined);
    }
    return { allowed: true, existing: existing as TrustedDeviceRow };
  }

  return { allowed: false, existing: existing as TrustedDeviceRow };
}

/**
 * Lightweight validation used inside `requireAuthUser` on every protected API call.
 * Fails closed (`allowed: false`) if the user has a locked device for this slot and the cookie does not match.
 */
export async function verifyTrustedDeviceForApi(params: {
  userId: string;
  deviceToken: string | null;
  deviceType: DeviceType;
}): Promise<{ allowed: boolean; tableMissing?: boolean }> {
  const { userId, deviceToken, deviceType } = params;

  const { data: existing, error } = await supabaseAdmin
    .from('user_devices')
    .select('id, device_token_hash')
    .eq('user_id', userId)
    .eq('device_type', deviceType)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return { allowed: true, tableMissing: true };
    }
    // Transient DB error: do not falsely lock users out on a blip
    console.warn('verifyTrustedDeviceForApi warning:', error.message);
    return { allowed: true };
  }

  // No trusted device registered for this slot yet (e.g., first load before /api/auth/session sets sb_did)
  if (!existing) {
    return { allowed: true };
  }

  if (!deviceToken) {
    return { allowed: false };
  }

  const presentedHash = hashDeviceToken(deviceToken);
  const a = Buffer.from(presentedHash, 'hex');
  const b = Buffer.from(String(existing.device_token_hash), 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { allowed: false };
  }

  return { allowed: true };
}

/**
 * Sends a Telegram device transfer approval prompt directly to the account owner's Telegram chat.
 */
export async function sendDeviceTransferTelegramAlert(params: {
  chatId: string;
  requestId: string;
  email: string;
  deviceType: DeviceType;
  oldDeviceLabel: string;
  newDeviceLabel: string;
  ip: string;
}): Promise<{ success: boolean; error?: string }> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    return { success: false, error: 'TELEGRAM_BOT_TOKEN missing' };
  }

  const escape = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const icon = params.deviceType === 'phone' ? '📱' : '💻';
  const typeKh = deviceTypeLabelKh(params.deviceType);

  const text = [
    `🔐 <b>[DEVICE LOCK] មានការព្យាយាម Login ពីឧបករណ៍ថ្មី!</b>`,
    `━━━━━━━━━━━━━━━━━━━━━`,
    `📧 <b>គណនី:</b> <code>${escape(params.email)}</code>`,
    `${icon} <b>ប្រភេទឧបករណ៍:</b> ${escape(typeKh)}`,
    `🆕 <b>ឧបករណ៍ថ្មី:</b> ${escape(params.newDeviceLabel)}`,
    `🔒 <b>ឧបករណ៍កំពុងចាក់សោ:</b> ${escape(params.oldDeviceLabel)}`,
    `🌐 <b>IP Address:</b> <code>${escape(params.ip)}</code>`,
    `⏰ <b>ពេលវេលា:</b> ${time}`,
    `━━━━━━━━━━━━━━━━━━━━━`,
    `⏳ <i>សំណើនេះមានសុពលភាព 10 នាទី។ ឧបករណ៍ថ្មីមិនទាន់អាចចូលបានទេ រហូតដល់អ្នកចុច «អនុញ្ញាតផ្ទេរ»!</i>`,
  ].join('\n');

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: params.chatId,
        text,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '✅ អនុញ្ញាតផ្ទេរ (Allow)', callback_data: `dev_ok:${params.requestId}` },
              { text: '🚫 បដិសេធ (Block)', callback_data: `dev_no:${params.requestId}` },
            ],
          ],
        },
      }),
    });
    const data = await res.json();
    if (!data?.ok) {
      return { success: false, error: data?.description || 'Telegram send failed' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Telegram network error' };
  }
}
