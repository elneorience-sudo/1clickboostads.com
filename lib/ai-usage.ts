import { supabaseAdmin } from '@/lib/supabase-admin';

function getCambodiaDateString(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' }); // YYYY-MM-DD
}

/**
 * Check if the customer can use AI today (limit: 1 time per day) and increment usage.
 * Fails open if the database columns (`ai_usage_count`, `ai_usage_month`, `ai_usage_date`) are not yet added.
 */
export async function checkAndIncrementAiUsage(
  email?: string | null
): Promise<{ allowed: boolean; message?: string }> {
  if (!email) return { allowed: true };

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const todayStr = getCambodiaDateString();
    const currentMonth = todayStr.slice(0, 7); // YYYY-MM

    const { data, error } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('ai_usage_count, ai_usage_month, ai_usage_date')
      .eq('email', normalizedEmail)
      .single();

    if (error || !data) return { allowed: true };

    if (data.ai_usage_date === todayStr) {
      return {
        allowed: false,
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
    return { allowed: true };
  }
}
