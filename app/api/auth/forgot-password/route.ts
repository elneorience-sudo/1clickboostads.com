import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getClientIp, resolveSafeOrigin } from '@/lib/auth-guard';
import { supabaseAdmin, supabaseUrl } from '@/lib/supabase-admin';
import { supabaseKey } from '@/lib/supabase';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { verifyTurnstileToken } from '@/lib/turnstile';

// លិង្កប្ដូរលេខសម្ងាត់មានសុពលភាពខ្លីត្រឹម ១៥ នាទី ដើម្បីសុវត្ថិភាពខ្ពស់
const RESET_LINK_TTL_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const cleanEmail = String(body?.email || '').trim().toLowerCase();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json(
        { success: false, error: 'សូមបញ្ចូលអ៊ីមែល (Email) ឱ្យបានត្រឹមត្រូវ!' },
        { status: 400 }
      );
    }

    const ip = getClientIp(request);
    if (
      !(await checkRateLimitDistributed(`forgot-pw-ip:${ip}`, 5, 15 * 60 * 1000)) ||
      !(await checkRateLimitDistributed(`forgot-pw-email:${cleanEmail}`, 3, 15 * 60 * 1000))
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'អ្នកបានស្នើសុំលិង្កច្រើនដងពេកហើយ! សូមរង់ចាំ ១៥ នាទីសិន មុននឹងស្នើសុំម្ដងទៀត។',
        },
        { status: 429 }
      );
    }

    const captcha = await verifyTurnstileToken(body?.turnstileToken, ip);
    if (!captcha.ok) {
      return NextResponse.json(
        { success: false, error: captcha.error || 'សូមបញ្ជាក់ CAPTCHA ជាមុនសិន!' },
        { status: 400 }
      );
    }

    // 🔒 ប្រើ Origin Allowlist ការពារ Host Header Injection លើ Password Reset Email Link
    const detectedOrigin = resolveSafeOrigin(request);
    const origin =
      detectedOrigin.includes('localhost') || detectedOrigin.includes('127.0.0.1')
        ? process.env.NEXT_PUBLIC_SITE_URL || 'https://www.1clickboostads.com'
        : detectedOrigin;

    // កំណត់សុពលភាពខ្លី ១៥ នាទីក្នុង app_metadata (ប្រសិនបើរកឃើញ User ក្នុងប្រព័ន្ធ)
    try {
      let targetUserId: string | null = null;
      const { data: subRow } = await supabaseAdmin
        .from('customer_subscriptions')
        .select('user_id')
        .eq('email', cleanEmail)
        .maybeSingle();

      if (subRow?.user_id) {
        targetUserId = String(subRow.user_id);
      } else {
        const { data: listData } = await supabaseAdmin.auth.admin.listUsers({
          page: 1,
          perPage: 1000,
        });
        const matched = listData?.users?.find(
          (u) => String(u.email || '').trim().toLowerCase() === cleanEmail
        );
        if (matched?.id) targetUserId = matched.id;
      }

      if (targetUserId) {
        const { data: uData } = await supabaseAdmin.auth.admin.getUserById(targetUserId);
        const existingAppMeta = (uData?.user?.app_metadata || {}) as Record<string, any>;
        await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
          app_metadata: {
            ...existingAppMeta,
            pw_reset_expires_at: Date.now() + RESET_LINK_TTL_MS,
          },
        });
      }
    } catch {
      // Do not leak user existence or block email dispatch if lookup fails
    }

    // ប្រើ implicit flow ដើម្បីឱ្យលិង្កក្នុង Email អាចបើកបានគ្រប់ឧបករណ៍ (ទាំងទូរស័ព្ទ និងកុំព្យូទ័រ)
    const implicitClient = createClient(supabaseUrl, supabaseKey, {
      auth: {
        flowType: 'implicit',
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { error } = await implicitClient.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${origin}/`,
    });

    if (error && error.status === 429) {
      return NextResponse.json(
        {
          success: false,
          error: 'សូមរង់ចាំបន្តិចសិនមុននឹងស្នើសុំផ្ញើអ៊ីមែលម្ដងទៀត!',
        },
        { status: 429 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        'ប្រសិនបើអ៊ីមែលនេះមានក្នុងប្រព័ន្ធ យើងបានផ្ញើលិង្កប្ដូរលេខសម្ងាត់ (សុពលភាព ១៥ នាទី) ទៅកាន់ Inbox របស់អ្នករួចរាល់ហើយ!',
    });
  } catch (err: any) {
    console.error('Forgot password error:', err);
    return NextResponse.json(
      { success: false, error: 'មានបញ្ហាក្នុងការផ្ញើលិង្ក សូមព្យាយាមម្ដងទៀត!' },
      { status: 500 }
    );
  }
}
