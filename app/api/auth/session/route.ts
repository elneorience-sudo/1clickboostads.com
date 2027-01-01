import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';
import {
  ADMIN_EMAIL,
  checkCustomerSubscriptionExists,
  getClientIp,
  getCookieValue,
  requireAuthUser,
  resolveSafeOrigin,
} from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { verifyTurnstileToken } from '@/lib/turnstile';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  setAuthCookies,
  clearAuthCookies,
  createEphemeralSupabaseClient,
} from '@/lib/auth-cookies';
import {
  DEVICE_COOKIE_NAME,
  TRANSFER_TTL_MS,
  checkOrRegisterTrustedDevice,
  clearDeviceSlotResetPending,
  detectDeviceType,
  deviceTypeLabelKh,
  generateDeviceToken,
  getAdminTelegramIdsSet,
  getTelegramBotNumericId,
  hashDeviceToken,
  isDeviceSlotResetPending,
  isValidPrivateTelegramUserId,
  parseDeviceLabel,
  resolveOwnerTelegramChatId,
  sanitizeClientDeviceLabel,
  sendDeviceTransferTelegramAlert,
  setDeviceCookie,
} from '@/lib/device-lock';

function isAllowedSameOrigin(request: Request): boolean {
  const originHeader = request.headers.get('origin');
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
 * Helper: enforces Zero-Trust Device Lock (1 PC + 1 Phone) on authenticated GET session check.
 */
async function enforceDeviceOnGet(request: Request, user: any, sessionToRefresh?: any) {
  // Block deleted accounts (missing customer_subscriptions row, except Admin)
  const subCheck = await checkCustomerSubscriptionExists(user.email);
  if (!subCheck.exists) {
    const res = NextResponse.json(
      {
        authenticated: false,
        user: null,
        accountDeleted: true,
        error: 'គណនីនេះត្រូវបានលុបចេញពីប្រព័ន្ធរួចហើយ! សូមទាក់ទង Admin។',
      },
      { status: 401 }
    );
    return clearAuthCookies(res, request);
  }

  const existingDid = getCookieValue(request, DEVICE_COOKIE_NAME);
  const deviceToken = existingDid || generateDeviceToken();
  const deviceType = detectDeviceType(request.headers.get('user-agent'));
  const deviceLabel = parseDeviceLabel(request.headers.get('user-agent'));
  const ip = getClientIp(request);

  const resetPending = isDeviceSlotResetPending(user, deviceType);
  const check = await checkOrRegisterTrustedDevice({
    userId: user.id,
    email: String(user.email || ''),
    deviceToken,
    deviceType,
    deviceLabel,
    ip,
    autoRegisterIfEmpty: !resetPending,
  });

  if (!check.allowed) {
    const res = NextResponse.json(
      {
        authenticated: false,
        user: null,
        deviceRevoked: true,
        error: 'ឧបករណ៍នេះត្រូវបានដកសិទ្ធិ ឬផ្ទេរទៅឧបករណ៍ថ្មីរួចហើយ!',
      },
      { status: 401 }
    );
    return clearAuthCookies(res, request);
  }

  const res = NextResponse.json({ authenticated: true, user: sanitizeUser(user) });
  if (sessionToRefresh) {
    setAuthCookies(res, sessionToRefresh, request);
  }
  if (!existingDid && !check.tableMissing) {
    setDeviceCookie(res, deviceToken, request);
  }
  return res;
}

/**
 * GET /api/auth/session
 * Verifies HttpOnly `sb_at` cookie (auto-refreshing via `sb_rt`) AND enforces Device Lock (1 PC + 1 Phone).
 */
export async function GET(request: Request) {
  const accessToken = getCookieValue(request, ACCESS_TOKEN_COOKIE);
  const refreshToken = getCookieValue(request, REFRESH_TOKEN_COOKIE);

  if (accessToken) {
    const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
    if (!error && data?.user) {
      return enforceDeviceOnGet(request, data.user);
    }
  }

  if (refreshToken) {
    try {
      const client = createEphemeralSupabaseClient();
      const { data, error } = await client.auth.refreshSession({ refresh_token: refreshToken });
      if (!error && data?.session && data?.user) {
        return enforceDeviceOnGet(request, data.user, data.session);
      }
    } catch {}
  }

  const res = NextResponse.json({ authenticated: false, user: null }, { status: 401 });
  return clearAuthCookies(res, request);
}

/**
 * POST /api/auth/session
 * Mode 1: { email, password } -> Login via server, enforce Device Lock (1 PC + 1 Phone, including Admin!).
 *   If another device already holds that slot, DO NOT kick the old device — send Telegram Approve/Reject alert!
 * Mode 2: { access_token, refresh_token } -> Exchange recovery URL tokens into HttpOnly cookies.
 * Mode 3: { code } / { token_hash, type: 'recovery' } -> Recovery flow into HttpOnly cookies.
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

      // Skip second Turnstile check ONLY for auto-login retry right after Telegram Device Transfer approval
      let skipCaptchaForApprovedTransfer = false;
      const transferRequestId = typeof body?.transferRequestId === 'string' ? body.transferRequestId.trim() : '';
      const transferPollSecret = typeof body?.transferPollSecret === 'string' ? body.transferPollSecret.trim() : '';
      if (transferRequestId && transferPollSecret) {
        const pollHash = hashDeviceToken(transferPollSecret);
        const { data: approvedReq } = await supabaseAdmin
          .from('device_transfer_requests')
          .select('id, email, status, expires_at')
          .eq('id', transferRequestId)
          .eq('poll_secret_hash', pollHash)
          .maybeSingle();
        if (
          approvedReq &&
          approvedReq.status === 'approved' &&
          String(approvedReq.email || '').trim().toLowerCase() === email &&
          new Date(approvedReq.expires_at).getTime() > Date.now()
        ) {
          skipCaptchaForApprovedTransfer = true;
        }
      }

      if (!skipCaptchaForApprovedTransfer) {
        const captcha = await verifyTurnstileToken(body?.turnstileToken, ip);
        if (!captcha.ok) {
          return NextResponse.json(
            { success: false, error: captcha.error || 'សូមបញ្ជាក់ CAPTCHA ជាមុនសិន!' },
            { status: 400 }
          );
        }
      }

      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error || !data?.session || !data?.user) {
        return NextResponse.json(
          { success: false, error: error?.message || 'Email ឬ Password មិនត្រឹមត្រូវទេ!' },
          { status: 401 }
        );
      }

      // Block deleted accounts (missing customer_subscriptions row, except Admin)
      const subCheck = await checkCustomerSubscriptionExists(data.user.email || email);
      if (!subCheck.exists) {
        await supabaseAdmin.auth.admin
          .signOut(data.session.access_token, 'local')
          .catch(() => {});
        const deletedRes = NextResponse.json(
          {
            success: false,
            accountDeleted: true,
            error: 'គណនីនេះត្រូវបានលុបចេញពីប្រព័ន្ធរួចហើយ! មិនអាចចូលប្រើប្រាស់បានទេ។',
          },
          { status: 403 }
        );
        return clearAuthCookies(deletedRes, request);
      }

      // 🔐 Enforce Zero-Trust Device Lock (1 PC + 1 Phone) for ALL users — including Admin!
      const existingDid = getCookieValue(request, DEVICE_COOKIE_NAME);
      const deviceToken = existingDid || generateDeviceToken();
      const deviceType = detectDeviceType(request.headers.get('user-agent'));
      const hasClientLabel = typeof body?.deviceLabel === 'string' && body.deviceLabel.trim().length >= 3;
      const deviceLabel = sanitizeClientDeviceLabel(body?.deviceLabel, request.headers.get('user-agent'));

      const check = await checkOrRegisterTrustedDevice({
        userId: data.user.id,
        email,
        deviceToken,
        deviceType,
        deviceLabel,
        ip,
        autoRegisterIfEmpty: true,
        preferIncomingLabel: hasClientLabel,
      });

      if (!check.allowed) {
        // Immediately revoke the unapproved login session — NEVER kick the existing trusted device!
        await supabaseAdmin.auth.admin
          .signOut(data.session.access_token, 'local')
          .catch(() => {});

        const ownerChatId = resolveOwnerTelegramChatId(data.user, ADMIN_EMAIL);
        const pollSecret = crypto.randomBytes(24).toString('hex');
        const pollSecretHash = hashDeviceToken(pollSecret);
        const newDeviceHash = hashDeviceToken(deviceToken);
        const expiresAt = new Date(Date.now() + TRANSFER_TTL_MS).toISOString();
        const oldDeviceLabel = check.existing?.device_label || deviceTypeLabelKh(deviceType);

        // Expire older pending requests for the same (user, slot)
        await supabaseAdmin
          .from('device_transfer_requests')
          .update({ status: 'expired' })
          .eq('user_id', data.user.id)
          .eq('device_type', deviceType)
          .eq('status', 'pending');

        const { data: transferRow, error: transferErr } = await supabaseAdmin
          .from('device_transfer_requests')
          .insert([
            {
              user_id: data.user.id,
              email,
              device_type: deviceType,
              new_device_token_hash: newDeviceHash,
              new_device_label: deviceLabel,
              old_device_label: oldDeviceLabel,
              request_ip: ip,
              owner_telegram_chat_id: ownerChatId,
              poll_secret_hash: pollSecretHash,
              status: 'pending',
              expires_at: expiresAt,
            },
          ])
          .select('id')
          .single();

        let telegramSent = false;
        if (!transferErr && transferRow?.id && ownerChatId) {
          const tgRes = await sendDeviceTransferTelegramAlert({
            chatId: ownerChatId,
            requestId: transferRow.id,
            email,
            deviceType,
            oldDeviceLabel,
            newDeviceLabel: deviceLabel,
            ip,
          });
          telegramSent = tgRes.success;
        }

        const typeKh = deviceTypeLabelKh(deviceType);
        const message = ownerChatId && telegramSent
          ? `🔒 គណនីនេះត្រូវបានចាក់សោជាមួយ ${typeKh} ចាស់ (${oldDeviceLabel}) រួចហើយ! យើងបានផ្ញើប៊ូតុង «✅ អនុញ្ញាតផ្ទេរ / 🚫 បដិសេធ» ទៅកាន់ Telegram របស់ម្ចាស់គណនីរួចហើយ — សូមចុចអនុញ្ញាតដើម្បីចូល!`
          : `🔒 គណនីនេះត្រូវបានចាក់សោជាមួយ ${typeKh} ចាស់ (${oldDeviceLabel}) រួចហើយ! សូមដកឧបករណ៍ចាស់ចេញពី Settings លើឧបករណ៍ចាស់ ឬទាក់ទង Admin ដើម្បី Reset ឧបករណ៍។`;

        const lockedRes = NextResponse.json(
          {
            success: false,
            deviceLocked: true,
            requestId: transferRow?.id || null,
            pollSecret: transferRow?.id ? pollSecret : null,
            deviceType,
            oldDeviceLabel,
            newDeviceLabel: deviceLabel,
            hasTelegram: Boolean(ownerChatId),
            telegramSent,
            error: message,
          },
          { status: 423 }
        );
        return setDeviceCookie(lockedRes, deviceToken, request);
      }

      // Clear any Admin Reset pending flag for this slot now that the user re-authenticated with password!
      await clearDeviceSlotResetPending(data.user, deviceType);

      const res = NextResponse.json({ success: true, user: sanitizeUser(data.user) });
      setAuthCookies(res, data.session, request);
      if (!check.tableMissing) {
        setDeviceCookie(res, deviceToken, request);
      }
      return res;
    }

    if (typeof body?.access_token === 'string' && body.access_token.trim()) {
      const accessToken = body.access_token.trim();
      const refreshToken = typeof body?.refresh_token === 'string' ? body.refresh_token.trim() : '';

      const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(accessToken);
      if (userErr || !userData?.user) {
        return NextResponse.json({ success: false, error: 'Invalid session token' }, { status: 401 });
      }

      const subCheck = await checkCustomerSubscriptionExists(userData.user.email);
      if (!subCheck.exists) {
        await supabaseAdmin.auth.admin.signOut(accessToken, 'local').catch(() => {});
        const deletedRes = NextResponse.json(
          {
            success: false,
            accountDeleted: true,
            error: 'គណនីនេះត្រូវបានលុបចេញពីប្រព័ន្ធរួចហើយ! មិនអាចចូលប្រើប្រាស់បានទេ។',
          },
          { status: 403 }
        );
        return clearAuthCookies(deletedRes, request);
      }

      // 🔐 Enforce Device Lock on token exchange too (prevents bypassing Device Lock with leaked tokens)
      const existingDid = getCookieValue(request, DEVICE_COOKIE_NAME);
      const deviceToken = existingDid || generateDeviceToken();
      const deviceType = detectDeviceType(request.headers.get('user-agent'));
      const deviceLabel = parseDeviceLabel(request.headers.get('user-agent'));
      const resetPending = isDeviceSlotResetPending(userData.user, deviceType);
      const devCheck = await checkOrRegisterTrustedDevice({
        userId: userData.user.id,
        email: String(userData.user.email || ''),
        deviceToken,
        deviceType,
        deviceLabel,
        ip,
        autoRegisterIfEmpty: !resetPending,
      });
      if (!devCheck.allowed) {
        await supabaseAdmin.auth.admin.signOut(accessToken, 'local').catch(() => {});
        return NextResponse.json(
          {
            success: false,
            deviceLocked: true,
            error: '🔒 គណនីនេះត្រូវបានចាក់សោជាមួយឧបករណ៍ផ្សេងរួចហើយ! មិនអាចចូលតាម Token Exchange បានទេ។',
          },
          { status: 423 }
        );
      }

      const res = NextResponse.json({ success: true, user: sanitizeUser(userData.user) });
      setAuthCookies(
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
      if (!existingDid && !devCheck.tableMissing) {
        setDeviceCookie(res, deviceToken, request);
      }
      return res;
    }

    if (typeof body?.code === 'string' && body.code.trim()) {
      const { data, error } = await client.auth.exchangeCodeForSession(body.code.trim());
      if (error || !data?.session || !data?.user) {
        return NextResponse.json({ success: false, error: 'Invalid or expired code' }, { status: 401 });
      }
      const subCheck = await checkCustomerSubscriptionExists(data.user.email);
      if (!subCheck.exists) {
        await supabaseAdmin.auth.admin.signOut(data.session.access_token, 'local').catch(() => {});
        const deletedRes = NextResponse.json(
          {
            success: false,
            accountDeleted: true,
            error: 'គណនីនេះត្រូវបានលុបចេញពីប្រព័ន្ធរួចហើយ! មិនអាចចូលប្រើប្រាស់បានទេ។',
          },
          { status: 403 }
        );
        return clearAuthCookies(deletedRes, request);
      }
      const existingDid = getCookieValue(request, DEVICE_COOKIE_NAME);
      const deviceToken = existingDid || generateDeviceToken();
      const deviceType = detectDeviceType(request.headers.get('user-agent'));
      const deviceLabel = parseDeviceLabel(request.headers.get('user-agent'));
      const resetPending = isDeviceSlotResetPending(data.user, deviceType);
      const devCheck = await checkOrRegisterTrustedDevice({
        userId: data.user.id,
        email: String(data.user.email || ''),
        deviceToken,
        deviceType,
        deviceLabel,
        ip,
        autoRegisterIfEmpty: !resetPending,
      });
      if (!devCheck.allowed) {
        await supabaseAdmin.auth.admin.signOut(data.session.access_token, 'local').catch(() => {});
        return NextResponse.json(
          {
            success: false,
            deviceLocked: true,
            error: '🔒 គណនីនេះត្រូវបានចាក់សោជាមួយឧបករណ៍ផ្សេងរួចហើយ! មិនអាចចូលតាម Code Exchange បានទេ។',
          },
          { status: 423 }
        );
      }
      const res = NextResponse.json({ success: true, user: sanitizeUser(data.user) });
      setAuthCookies(res, data.session, request);
      if (!existingDid && !devCheck.tableMissing) {
        setDeviceCookie(res, deviceToken, request);
      }
      return res;
    }

    if (typeof body?.token_hash === 'string' && body.token_hash.trim() && body?.type === 'recovery') {
      const { data, error } = await client.auth.verifyOtp({
        token_hash: body.token_hash.trim(),
        type: 'recovery',
      });
      if (error || !data?.session || !data?.user) {
        return NextResponse.json({ success: false, error: 'Invalid or expired recovery link' }, { status: 401 });
      }
      const subCheck = await checkCustomerSubscriptionExists(data.user.email);
      if (!subCheck.exists) {
        await supabaseAdmin.auth.admin.signOut(data.session.access_token, 'local').catch(() => {});
        const deletedRes = NextResponse.json(
          {
            success: false,
            accountDeleted: true,
            error: 'គណនីនេះត្រូវបានលុបចេញពីប្រព័ន្ធរួចហើយ! មិនអាចចូលប្រើប្រាស់បានទេ។',
          },
          { status: 403 }
        );
        return clearAuthCookies(deletedRes, request);
      }
      const existingDid = getCookieValue(request, DEVICE_COOKIE_NAME);
      const deviceToken = existingDid || generateDeviceToken();
      const deviceType = detectDeviceType(request.headers.get('user-agent'));
      const deviceLabel = parseDeviceLabel(request.headers.get('user-agent'));
      const resetPending = isDeviceSlotResetPending(data.user, deviceType);
      const devCheck = await checkOrRegisterTrustedDevice({
        userId: data.user.id,
        email: String(data.user.email || ''),
        deviceToken,
        deviceType,
        deviceLabel,
        ip,
        autoRegisterIfEmpty: !resetPending,
      });
      if (!devCheck.allowed) {
        await supabaseAdmin.auth.admin.signOut(data.session.access_token, 'local').catch(() => {});
        return NextResponse.json(
          {
            success: false,
            deviceLocked: true,
            error: '🔒 គណនីនេះត្រូវបានចាក់សោជាមួយឧបករណ៍ផ្សេងរួចហើយ! សូមប្រើឧបករណ៍ដែលបានចាក់សោ ឬទាក់ទង Admin។',
          },
          { status: 423 }
        );
      }
      const res = NextResponse.json({ success: true, user: sanitizeUser(data.user) });
      setAuthCookies(res, data.session, request);
      if (!existingDid && !devCheck.tableMissing) {
        setDeviceCookie(res, deviceToken, request);
      }
      return res;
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
 * Updates safe user_metadata fields (`telegram_chat_id` and `telegram_alert_prefs`).
 * Strictly enforces:
 * - Authenticated & trusted device (`requireAuthUser` — revoked devices CANNOT hijack Telegram ID!)
 * - Private personal numeric Telegram User ID only (NO negative group/channel IDs, NO Bot ID)
 * - Non-admin accounts CANNOT bind Admin Telegram IDs
 * - No two accounts can bind the same Telegram User ID (prevents cross-account alert misrouting)
 */
export async function PATCH(request: Request) {
  if (!isAllowedSameOrigin(request)) {
    return NextResponse.json({ success: false, error: 'Forbidden: Cross-origin request denied' }, { status: 403 });
  }

  const { user: authedUser, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !authedUser) {
    return errorResponse || NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const hasChatIdField = body && typeof body === 'object' && 'telegram_chat_id' in body;
    const hasPrefsField = body && typeof body === 'object' && 'telegram_alert_prefs' in body;
    const nextMeta = { ...(authedUser.user_metadata || {}) };

    if (!hasChatIdField && !hasPrefsField) {
      return NextResponse.json({ success: false, error: 'No updatable fields provided' }, { status: 400 });
    }

    if (hasChatIdField) {
      const rawChatId = body.telegram_chat_id;
      if (rawChatId === null || rawChatId === '') {
        delete nextMeta.telegram_chat_id;
      } else {
        const clean = String(rawChatId).trim();
        if (clean.startsWith('-')) {
          return NextResponse.json(
            {
              success: false,
              error: 'សូមដាក់ Telegram User ID ផ្ទាល់ខ្លួន (លេខវិជ្ជមានពី @userinfobot) — មិនអនុញ្ញាតឱ្យប្រើ Group/Channel ID ទេ ដើម្បីការពារសុវត្ថិភាព Device Lock!',
            },
            { status: 400 }
          );
        }
        const botId = getTelegramBotNumericId();
        if (botId && clean === botId) {
          return NextResponse.json(
            {
              success: false,
              error: 'នេះជា ID របស់ Bot មិនមែនជា Telegram User ID ផ្ទាល់ខ្លួនរបស់អ្នកទេ! សូមយក ID ពី @userinfobot។',
            },
            { status: 400 }
          );
        }
        if (!isValidPrivateTelegramUserId(clean)) {
          return NextResponse.json(
            { success: false, error: 'Invalid Telegram User ID (ត្រូវជាលេខសុទ្ធ 5–20 ខ្ទង់ពី @userinfobot)' },
            { status: 400 }
          );
        }

        const userEmail = String(authedUser.email || '').trim().toLowerCase();
        const isAdmin = userEmail === ADMIN_EMAIL;
        const adminIds = getAdminTelegramIdsSet();
        if (!isAdmin && adminIds.has(clean)) {
          return NextResponse.json(
            {
              success: false,
              error: 'Telegram ID នេះត្រូវបានប្រើដោយគណនីផ្សេងរួចហើយ! សូមប្រើ Telegram ID ផ្ទាល់ខ្លួនរបស់អ្នកពី @userinfobot។',
            },
            { status: 409 }
          );
        }

        // Prevent two different accounts from binding the exact same Telegram User ID
        const { data: listed } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const duplicateOwner = (listed?.users || []).find(
          (u) => u.id !== authedUser.id && String(u.user_metadata?.telegram_chat_id || '').trim() === clean
        );
        if (duplicateOwner) {
          return NextResponse.json(
            {
              success: false,
              error: 'Telegram ID នេះត្រូវបានភ្ជាប់ជាមួយគណនីផ្សេងរួចហើយ! សូមប្រើ Telegram ផ្ទាល់ខ្លួនរបស់អ្នកដើម្បីកុំឱ្យផ្ញើសារច្រឡំ។',
            },
            { status: 409 }
          );
        }

        nextMeta.telegram_chat_id = clean;
      }
    }

    if (hasPrefsField) {
      const rawPrefs = body.telegram_alert_prefs;
      if (!rawPrefs || typeof rawPrefs !== 'object' || Array.isArray(rawPrefs)) {
        return NextResponse.json({ success: false, error: 'Invalid telegram_alert_prefs' }, { status: 400 });
      }
      const existing = (nextMeta.telegram_alert_prefs && typeof nextMeta.telegram_alert_prefs === 'object' && !Array.isArray(nextMeta.telegram_alert_prefs))
        ? nextMeta.telegram_alert_prefs
        : {};
      const allowedKeys = ['boost', 'approved', 'disapproved', 'billing', 'expiry'] as const;
      const mergedPrefs: Record<string, boolean> = {
        boost: existing.boost !== false,
        approved: existing.approved !== false,
        disapproved: existing.disapproved !== false,
        billing: existing.billing !== false,
        expiry: existing.expiry !== false,
      };
      for (const key of allowedKeys) {
        if (key in rawPrefs) {
          mergedPrefs[key] = Boolean(rawPrefs[key]);
        }
      }
      nextMeta.telegram_alert_prefs = mergedPrefs;
    }

    const { data: updated, error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(
      authedUser.id,
      { user_metadata: nextMeta }
    );
    if (updateErr) throw updateErr;

    return NextResponse.json({ success: true, user: sanitizeUser(updated?.user || authedUser) });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Update failed' }, { status: 500 });
  }
}

/**
 * DELETE /api/auth/session
 * Logs out the current session on Supabase and clears HttpOnly auth cookies.
 * NOTE: Intentionally keeps `sb_did` cookie so the SAME trusted device can log back in smoothly.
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
