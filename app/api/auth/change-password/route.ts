import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAuthUser, getClientIp } from '@/lib/auth-guard';
import { supabaseAdmin, supabaseUrl } from '@/lib/supabase-admin';
import { supabaseKey } from '@/lib/supabase';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { validateNewPasswordPolicy } from '@/lib/password-policy';
import { notifyPasswordChanged } from '@/lib/telegram';

const MAX_ATTEMPTS = 3;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user || !user.email) {
    return (
      errorResponse ||
      NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    );
  }

  const ip = getClientIp(request);
  // Burst protection against parallel race requests
  if (!(await checkRateLimitDistributed(`change-pw-burst:${user.id}:${ip}`, 10, 60 * 1000))) {
    return NextResponse.json(
      {
        success: false,
        error: 'សំណើច្រើនពេកក្នុងពេលតែមួយ! សូមរង់ចាំ ១ នាទីសិន។',
      },
      { status: 429 }
    );
  }

  try {
    const now = Date.now();
    const appMeta = (user.app_metadata || {}) as Record<string, any>;
    const lockedUntil = Number(appMeta.pw_locked_until || 0);

    // ១. ពិនិត្យមើលថាតើជាប់ Lock ដោយសារវាយខុសគ្រប់ 3 ដងឬអត់
    if (lockedUntil > now) {
      const minsLeft = Math.max(1, Math.ceil((lockedUntil - now) / 60000));
      return NextResponse.json(
        {
          success: false,
          locked: true,
          remainingAttempts: 0,
          error: `អ្នកបានវាយលេខសម្ងាត់ចាស់ខុសគ្រប់ ${MAX_ATTEMPTS} ដងហើយ! ការប្ដូរលេខសម្ងាត់ត្រូវបានផ្អាកបណ្ដោះអាសន្ន សូមរង់ចាំ ${minsLeft} នាទីទៀត។`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (!currentPassword) {
      return NextResponse.json(
        { success: false, error: 'សូមបញ្ចូលលេខសម្ងាត់បច្ចុប្បន្នរបស់អ្នកជាមុនសិន!' },
        { status: 400 }
      );
    }

    const policyError = validateNewPasswordPolicy(newPassword, currentPassword);
    if (policyError) {
      return NextResponse.json(
        { success: false, error: policyError },
        { status: 400 }
      );
    }

    // ២. ផ្ទៀងផ្ទាត់លេខសម្ងាត់បច្ចុប្បន្ន (Re-authentication) លើ Ephemeral Client ដាច់ដោយឡែក
    const verifyClient = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data: verifyData, error: verifyError } = await verifyClient.auth.signInWithPassword({
      email: user.email.trim().toLowerCase(),
      password: currentPassword,
    });

    // បិទ Session បណ្ដោះអាសន្នដែលបង្កើតពេលផ្ទៀងផ្ទាត់ភ្លាមៗ
    if (verifyData?.session?.access_token) {
      await supabaseAdmin.auth.admin
        .signOut(verifyData.session.access_token, 'local')
        .catch(() => {});
    }

    // ៣. បើវាយលេខសម្ងាត់ចាស់ខុស -> រាប់ចំនួនដង (Limit 3 ដង)
    if (verifyError || !verifyData?.user) {
      const prevWindow = Number(appMeta.pw_fail_window_start || 0);
      const prevCount =
        prevWindow > 0 && now - prevWindow < LOCKOUT_MS
          ? Number(appMeta.pw_fail_count || 0)
          : 0;
      const nextCount = prevCount + 1;

      if (nextCount >= MAX_ATTEMPTS) {
        await supabaseAdmin.auth.admin.updateUserById(user.id, {
          app_metadata: {
            ...appMeta,
            pw_fail_count: 0,
            pw_fail_window_start: 0,
            pw_locked_until: now + LOCKOUT_MS,
          },
        });

        return NextResponse.json(
          {
            success: false,
            locked: true,
            remainingAttempts: 0,
            error: `លេខសម្ងាត់បច្ចុប្បន្នមិនត្រឹមត្រូវទេ (ខុសគ្រប់ ${MAX_ATTEMPTS} ដង)! ការប្ដូរលេខសម្ងាត់ត្រូវបានផ្អាកបណ្ដោះអាសន្ន 15 នាទី។`,
          },
          { status: 429 }
        );
      }

      const remainingAttempts = MAX_ATTEMPTS - nextCount;
      await supabaseAdmin.auth.admin.updateUserById(user.id, {
        app_metadata: {
          ...appMeta,
          pw_fail_count: nextCount,
          pw_fail_window_start: prevCount === 0 ? now : prevWindow,
          pw_locked_until: 0,
        },
      });

      return NextResponse.json(
        {
          success: false,
          locked: false,
          remainingAttempts,
          error: `លេខសម្ងាត់បច្ចុប្បន្នមិនត្រឹមត្រូវទេ! (នៅសល់ឱកាស ${remainingAttempts} ដងទៀត)`,
        },
        { status: 403 }
      );
    }

    // ៤. បើលេខសម្ងាត់ចាស់ត្រឹមត្រូវ -> ប្ដូរទៅលេខសម្ងាត់ថ្មី និង Reset ចំនួនវាយខុសមក 0 វិញ
    const userMeta = (user.user_metadata || {}) as Record<string, any>;
    const bodyChatId = typeof body.telegramChatId === 'string' ? body.telegramChatId.trim() : '';
    const validBodyChatId = /^-?[0-9]{5,20}$/.test(bodyChatId) ? bodyChatId : '';
    const targetChatId = String(userMeta.telegram_chat_id || validBodyChatId || '').trim();

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      password: newPassword,
      ...(targetChatId && !userMeta.telegram_chat_id
        ? { user_metadata: { ...userMeta, telegram_chat_id: targetChatId } }
        : {}),
      app_metadata: {
        ...appMeta,
        pw_fail_count: 0,
        pw_fail_window_start: 0,
        pw_locked_until: 0,
        pw_reset_expires_at: 0,
      },
    });

    if (updateError) {
      throw updateError;
    }

    // 🔒 បិទ Session ចាស់ៗលើឧបករណ៍ផ្សេងទាំងអស់បន្ទាប់ពីប្ដូរលេខសម្ងាត់
    const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    if (bearer) {
      await supabaseAdmin.auth.admin.signOut(bearer, 'others').catch(() => {});
    }

    // ៥. បើអតិថិជនមានភ្ជាប់ Telegram ផ្ញើសារ Alert ប្រាប់ភ្លាមៗ
    if (targetChatId) {
      await notifyPasswordChanged({
        email: user.email,
        chatId: targetChatId,
        source: 'ការកំណត់គណនី (Settings)',
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: 'បានផ្លាស់ប្ដូរលេខសម្ងាត់ថ្មីដោយជោគជ័យ!',
    });
  } catch (err: any) {
    console.error('Change password error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'មានបញ្ហាក្នុងការផ្លាស់ប្ដូរលេខសម្ងាត់ សូមព្យាយាមម្ដងទៀត!',
      },
      { status: 500 }
    );
  }
}
