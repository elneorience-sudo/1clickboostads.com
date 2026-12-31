import { supabaseAdmin } from '@/lib/supabase-admin';
import { isAdminEmail } from '@/lib/auth-guard';

function getCambodiaDateString(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' }); // YYYY-MM-DD
}

/**
 * Check if the customer can use AI today (limit: 1 time per day) and increment usage.
 * Denies access (`allowed: false`) when no `customer_subscriptions` row exists (except Admin).
 * Fails open ONLY when the AI usage columns (`ai_usage_count`, `ai_usage_month`, `ai_usage_date`)
 * have not yet been added AND the customer row itself exists.
 */
export async function checkAndIncrementAiUsage(
  email?: string | null
): Promise<{ allowed: boolean; status?: number; message?: string }> {
  if (!email) {
    return {
      allowed: false,
      status: 401,
      message: 'Unauthorized: រកមិនឃើញអ៊ីមែលគណនីទេ!',
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (isAdminEmail(normalizedEmail)) {
    return { allowed: true };
  }

  try {
    const todayStr = getCambodiaDateString();
    const currentMonth = todayStr.slice(0, 7); // YYYY-MM

    const { data, error } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('ai_usage_count, ai_usage_month, ai_usage_date')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (error) {
      const msg = String(error.message || '').toLowerCase();
      if (error.code === '42703' || msg.includes('column') || msg.includes('does not exist')) {
        // AI usage columns not migrated yet: still ensure the account row actually exists
        const { data: subRow, error: subErr } = await supabaseAdmin
          .from('customer_subscriptions')
          .select('id')
          .eq('email', normalizedEmail)
          .maybeSingle();
        if (subErr) {
          return {
            allowed: false,
            status: 500,
            message: 'មិនអាចផ្ទៀងផ្ទាត់សិទ្ធិប្រើប្រាស់ AI បានទេ សូមព្យាយាមម្តងទៀត!',
          };
        }
        if (!subRow?.id) {
          return {
            allowed: false,
            status: 403,
            message: 'គណនីនេះត្រូវបានលុប ឬមិនមានក្នុងប្រព័ន្ធទៀតទេ! មិនអាចប្រើប្រាស់ AI បានឡើយ។',
          };
        }
        return { allowed: true };
      }

      return {
        allowed: false,
        status: 500,
        message: 'មិនអាចផ្ទៀងផ្ទាត់សិទ្ធិប្រើប្រាស់ AI បានទេ សូមព្យាយាមម្តងទៀត!',
      };
    }

    if (!data) {
      return {
        allowed: false,
        status: 403,
        message: 'គណនីនេះត្រូវបានលុប ឬមិនមានក្នុងប្រព័ន្ធទៀតទេ! មិនអាចប្រើប្រាស់ AI បានឡើយ។',
      };
    }

    if (data.ai_usage_date === todayStr) {
      return {
        allowed: false,
        status: 429,
        message: '⚠️ លោកអ្នកបានប្រើប្រាស់មុខងារ AI គ្រប់កំណត់សម្រាប់ថ្ងៃនេះហើយ (១ ដង/ថ្ងៃ)។ សូមព្យាយាមម្តងទៀតនៅថ្ងៃស្អែក!',
      };
    }

    const prevCount = data.ai_usage_month === currentMonth ? Number(data.ai_usage_count || 0) : 0;

    await supabaseAdmin
      .from('customer_subscriptions')
      .update({
        ai_usage_count: prevCount + 1,
        ai_usage_month: currentMonth,
        ai_usage_date: todayStr,
      })
      .eq('email', normalizedEmail);

    return { allowed: true };
  } catch {
    return {
      allowed: false,
      status: 500,
      message: 'មិនអាចផ្ទៀងផ្ទាត់សិទ្ធិប្រើប្រាស់ AI បានទេ សូមព្យាយាមម្តងទៀត!',
    };
  }
}
