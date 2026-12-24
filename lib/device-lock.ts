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
  if (/iPhone/i.test(ua)) {
    const iosMatch = ua.match(/OS (\d+)[_.](\d+)/i);
    os = iosMatch ? `iPhone · iOS ${iosMatch[1]}.${iosMatch[2]}` : 'iPhone';
  } else if (/iPad/i.test(ua)) {
    const osMatch = ua.match(/OS (\d+)[_.](\d+)/i);
    os = osMatch ? `iPad · iPadOS ${osMatch[1]}.${osMatch[2]}` : 'iPad';
  } else if (/Android/i.test(ua)) {
    const ver = ua.match(/Android\s+(\d+(?:\.\d+)?)/i)?.[1];
    const model = ua.match(/Android\s+[\d.]+;\s*([^;)]+?)(?:\s+Build\/|\))/i)?.[1]?.trim();
    const cleanModel = model && model.toLowerCase() !== 'k' ? model : 'Android Phone';
    os = ver ? `${cleanModel} · Android ${ver}` : cleanModel;
  } else if (/Windows NT 6\.3/i.test(ua)) {
    os = 'Windows 8.1';
  } else if (/Windows NT 6\.1/i.test(ua)) {
    os = 'Windows 7';
  } else if (/Windows NT/i.test(ua)) {
    os = /Win64|x64|WOW64/i.test(ua) ? 'Windows 10/11 (x64)' : 'Windows PC';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    const macMatch = ua.match(/Mac OS X (\d+)[_.](\d+)/i);
    os = macMatch ? `macOS ${macMatch[1]}.${macMatch[2]}` : 'Mac';
  } else if (/CrOS/i.test(ua)) {
    os = 'Chromebook';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux PC';
  }

  let browser = 'Browser';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) browser = 'Facebook App';
  else if (/Instagram/i.test(ua)) browser = 'Instagram App';
  else if (/Telegram/i.test(ua)) browser = 'Telegram App';
  else if (/EdgA?\/|EdgiOS\//i.test(ua)) {
    const v = ua.match(/(?:EdgA?|EdgiOS)\/(\d+)/i)?.[1];
    browser = v ? `Edge ${v}` : 'Edge';
  } else if (/OPR\/|OPT\/|Opera/i.test(ua)) {
    const v = ua.match(/(?:OPR|OPT)\/(\d+)/i)?.[1];
    browser = v ? `Opera ${v}` : 'Opera';
  } else if (/SamsungBrowser\//i.test(ua)) {
    const v = ua.match(/SamsungBrowser\/(\d+)/i)?.[1];
    browser = v ? `Samsung Browser ${v}` : 'Samsung Browser';
  } else if (/CriOS\//i.test(ua)) {
    const v = ua.match(/CriOS\/(\d+)/i)?.[1];
    browser = v ? `Chrome ${v}` : 'Chrome';
  } else if (/FxiOS\//i.test(ua)) {
    const v = ua.match(/FxiOS\/(\d+)/i)?.[1];
    browser = v ? `Firefox ${v}` : 'Firefox';
  } else if (/Chrome\//i.test(ua) && !/Edg/i.test(ua)) {
    const v = ua.match(/Chrome\/(\d+)/i)?.[1];
    browser = v ? `Chrome ${v}` : 'Chrome';
  } else if (/Firefox\//i.test(ua)) {
    const v = ua.match(/Firefox\/(\d+)/i)?.[1];
    browser = v ? `Firefox ${v}` : 'Firefox';
  } else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) {
    const v = ua.match(/Version\/(\d+)/i)?.[1];
    browser = v ? `Safari ${v}` : 'Safari';
  }

  return `${os} · ${browser}`;
}

export function sanitizeClientDeviceLabel(raw: unknown, fallbackUa?: string | null): string {
  if (typeof raw === 'string') {
    const cleaned = raw
      .replace(/[\u0000-\u001F\u007F<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    if (cleaned.length >= 3) {
      return cleaned;
    }
  }
  return parseDeviceLabel(fallbackUa);
}

/**
 * Avoids letting a generic server-only UA fallback overwrite a richer client-detected label
 * (e.g., "iPhone 16 Pro Max / 17 Pro Max · iOS 26.1 · Safari" or "Windows 11 (x64) · Chrome 131 · RTX 3060").
 */
function shouldUpdateStoredDeviceLabel(existingLabel: string | null | undefined, incomingLabel: string, preferIncoming?: boolean): boolean {
  if (!incomingLabel) return false;
  if (preferIncoming) return existingLabel !== incomingLabel;
  const current = String(existingLabel || '').trim();
  if (!current) return true;
  // Upgrade old 2-part legacy labels (e.g. "Chrome · Windows PC", "Safari · iPhone")
  const currentParts = current.split('·').map((s) => s.trim()).filter(Boolean).length;
  const incomingParts = incomingLabel.split('·').map((s) => s.trim()).filter(Boolean).length;
  if (currentParts < 3 && incomingParts >= 3) return true;
  if (/^(Chrome|Safari|Edge|Firefox|Opera|Browser)\s*·/i.test(current) && !/^(Chrome|Safari|Edge|Firefox|Opera|Browser)\s*·/i.test(incomingLabel)) {
    return true;
  }
  return false;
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

export function getTelegramBotNumericId(): string {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const prefix = token.split(':')[0] || '';
  return /^[0-9]{5,20}$/.test(prefix) ? prefix : '';
}

export function getAdminTelegramIdsSet(): Set<string> {
  const set = new Set<string>();
  const adminUserIds = (process.env.TELEGRAM_ADMIN_USER_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[0-9]{5,20}$/.test(s));
  for (const id of adminUserIds) set.add(id);
  const adminChat = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (/^-?[0-9]{5,20}$/.test(adminChat)) set.add(adminChat);
  return set;
}

/**
 * Strictly validates that a Telegram ID is a positive private personal User ID (never a group/channel or the Bot itself).
 */
export function isValidPrivateTelegramUserId(chatId: string): boolean {
  const clean = String(chatId || '').trim();
  if (!/^[0-9]{5,20}$/.test(clean)) return false;
  const botId = getTelegramBotNumericId();
  if (botId && clean === botId) return false;
  return true;
}

/**
 * Resolves the owner's PRIVATE personal Telegram User ID for Device Transfer approval alerts.
 * - Rejects negative group/channel IDs and the Bot's own ID.
 * - For non-admin accounts, strictly rejects Admin Telegram IDs (prevents misrouting to Admin).
 * - For Admin (`sengsoveasna93@gmail.com`), falls back to TELEGRAM_ADMIN_USER_IDS first entry.
 */
export function resolveOwnerTelegramChatId(user: User, adminEmail: string): string | null {
  const email = String(user.email || '').trim().toLowerCase();
  const isAdmin = email === adminEmail;
  const adminIds = getAdminTelegramIdsSet();
  const metaChatId = String(user.user_metadata?.telegram_chat_id || '').trim();

  if (isValidPrivateTelegramUserId(metaChatId)) {
    if (isAdmin || !adminIds.has(metaChatId)) {
      return metaChatId;
    }
    // Safety net: never send a non-admin client's Device Transfer alert to the Admin's Telegram!
    console.warn(`Blocked misrouted device-transfer Telegram ID matching admin for user ${email}`);
    return null;
  }

  if (isAdmin) {
    const firstAdminId = (process.env.TELEGRAM_ADMIN_USER_IDS || '')
      .split(',')
      .map((s) => s.trim())
      .find((s) => isValidPrivateTelegramUserId(s));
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
  preferIncomingLabel?: boolean;
}): Promise<DeviceCheckResult> {
  const { userId, email, deviceToken, deviceType, deviceLabel, ip, autoRegisterIfEmpty, preferIncomingLabel } = params;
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
    // Update heartbeat asynchronously (throttled: only if > 5 min old, or immediately when client sent a richer label)
    const updateLabel = shouldUpdateStoredDeviceLabel(existing.device_label, deviceLabel, preferIncomingLabel);
    const lastSeenMs = new Date(existing.last_seen_at).getTime();
    if (updateLabel || !Number.isFinite(lastSeenMs) || Date.now() - lastSeenMs > 5 * 60 * 1000) {
      const patch: Record<string, any> = { last_seen_at: new Date().toISOString(), last_ip: ip };
      if (updateLabel) patch.device_label = deviceLabel;
      supabaseAdmin
        .from('user_devices')
        .update(patch)
        .eq('id', existing.id)
        .then(() => undefined, () => undefined);
    }
    return { allowed: true, existing: existing as TrustedDeviceRow };
  }

  return { allowed: false, existing: existing as TrustedDeviceRow };
}

export function isDeviceSlotResetPending(user: any, deviceType: DeviceType): boolean {
  const pending = user?.app_metadata?.device_reset_pending;
  return Boolean(pending && typeof pending === 'object' && pending[deviceType] === true);
}

export async function markDeviceSlotsResetPending(userId: string, slots: DeviceType[]): Promise<void> {
  if (!userId || slots.length === 0) return;
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error || !data?.user) return;
    const appMeta = (data.user.app_metadata || {}) as Record<string, any>;
    const prevPending =
      appMeta.device_reset_pending && typeof appMeta.device_reset_pending === 'object'
        ? { ...appMeta.device_reset_pending }
        : {};
    for (const s of slots) prevPending[s] = true;
    await supabaseAdmin.auth.admin.updateUserById(userId, {
      app_metadata: { ...appMeta, device_reset_pending: prevPending },
    });
  } catch (err) {
    console.warn('markDeviceSlotsResetPending warning:', err);
  }
}

export async function clearDeviceSlotResetPending(user: any, deviceType: DeviceType): Promise<void> {
  if (!user?.id || !isDeviceSlotResetPending(user, deviceType)) return;
  try {
    const appMeta = (user.app_metadata || {}) as Record<string, any>;
    const nextPending =
      appMeta.device_reset_pending && typeof appMeta.device_reset_pending === 'object'
        ? { ...appMeta.device_reset_pending }
        : {};
    delete nextPending[deviceType];
    await supabaseAdmin.auth.admin.updateUserById(user.id, {
      app_metadata: {
        ...appMeta,
        device_reset_pending: Object.keys(nextPending).length > 0 ? nextPending : null,
      },
    });
  } catch (err) {
    console.warn('clearDeviceSlotResetPending warning:', err);
  }
}

/**
 * Lightweight validation used inside `requireAuthUser` on every protected API call.
 * Fails closed (`allowed: false`) if the user has a locked device for this slot and the cookie does not match.
 */
export async function verifyTrustedDeviceForApi(params: {
  userId: string;
  deviceToken: string | null;
  deviceType: DeviceType;
}): Promise<{ allowed: boolean; hasRow?: boolean; tableMissing?: boolean }> {
  const { userId, deviceToken, deviceType } = params;

  const { data: existing, error } = await supabaseAdmin
    .from('user_devices')
    .select('id, device_token_hash')
    .eq('user_id', userId)
    .eq('device_type', deviceType)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return { allowed: true, hasRow: false, tableMissing: true };
    }
    // Transient DB error: do not falsely lock users out on a blip
    console.warn('verifyTrustedDeviceForApi warning:', error.message);
    return { allowed: true, hasRow: false };
  }

  // No trusted device registered for this slot yet
  if (!existing) {
    return { allowed: true, hasRow: false };
  }

  if (!deviceToken) {
    return { allowed: false, hasRow: true };
  }

  const presentedHash = hashDeviceToken(deviceToken);
  const a = Buffer.from(presentedHash, 'hex');
  const b = Buffer.from(String(existing.device_token_hash), 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { allowed: false, hasRow: true };
  }

  return { allowed: true, hasRow: true };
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
