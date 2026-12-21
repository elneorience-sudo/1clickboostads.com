import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp } from '@/lib/auth-guard';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { validateNewPasswordPolicy } from '@/lib/password-policy';
import { notifyPasswordChanged } from '@/lib/telegram';

export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user || !user.email) {
    return (
      errorResponse ||
      NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    );
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`complete-recovery:${user.id}:${ip}`, 8, 60 * 1000))) {
    return NextResponse.json(
      { success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំ ១ នាទីសិន!' },
      { status: 429 }
    );
  }

  try {
    const appMeta = (user.app_metadata || {}) as Record<string, any>;
    const resetExpiresAt = Number(appMeta.pw_reset_expires_at || 0);

    // ពិនិត្យសុពលភាពលិង្ក ១៥ នាទី (បើមានកត់ត្រាពេលស្នើសុំតាម Forgot Password)
    if (resetExpiresAt > 0 && Date.now() > resetExpiresAt) {
      return NextResponse.json(
        {
          success: false,
          expired: true,
          error:
            'លិង្កប្ដូរលេខសម្ងាត់នេះបានផុតកំណត់សុពលភាពហើយ (សុពលភាព ១៥ នាទី)! សូមត្រឡប់ទៅទំព័រ Login រួចចុច "ភ្លេចលេខសម្ងាត់?" ដើម្បីស្នើសុំលិង្កថ្មី។',
        },
        { status: 410 }
      );
    }

    const body = await request.json();
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    const policyError = validateNewPasswordPolicy(newPassword);
    if (policyError) {
      return NextResponse.json(
        { success: false, error: policyError },
        { status: 400 }
      );
    }

    const userMeta = (user.user_metadata || {}) as Record<string, any>;
    const bodyChatId = typeof body.telegramChatId === 'string' ? body.telegramChatId.trim() : '';
    const targetChatId = String(userMeta.telegram_chat_id || bodyChatId || '').trim();

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      password: newPassword,
      ...(targetChatId && !userMeta.telegram_chat_id
        ? { user_metadata: { ...userMeta, telegram_chat_id: targetChatId } }
        : {}),
      app_metadata: {
        ...appMeta,
        pw_reset_expires_at: 0,
        pw_fail_count: 0,
        pw_fail_window_start: 0,
        pw_locked_until: 0,
      },
    });

    if (updateError) {
      throw updateError;
    }

    // ផ្ញើសារ Alert តាម Telegram ភ្លាមៗប្រសិនបើអតិថិជនមានភ្ជាប់ Telegram
    if (targetChatId) {
      await notifyPasswordChanged({
        email: user.email,
        chatId: targetChatId,
        source: 'លិង្កភ្លេចលេខសម្ងាត់តាមអ៊ីមែល (Forgot Password Email)',
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      message: 'បានកំណត់លេខសម្ងាត់ថ្មីដោយជោគជ័យ!',
    });
  } catch (err: any) {
    console.error('Complete recovery error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'មានបញ្ហាក្នុងការកំណត់លេខសម្ងាត់ថ្មី សូមព្យាយាមម្ដងទៀត!',
      },
      { status: 500 }
    );
  }
}
