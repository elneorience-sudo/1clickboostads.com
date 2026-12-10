import { supabaseAdmin } from '@/lib/supabase-admin';

/**
 * Record an admin action (e.g. creating/renewing a client subscription) into `admin_logs`.
 * Fails silently if the `admin_logs` table does not exist yet.
 */
export async function logAdminAction(params: {
  action: string;
  targetEmail: string;
  details: string;
}): Promise<void> {
  try {
    await supabaseAdmin.from('admin_logs').insert([
      {
        action: params.action,
        target_email: params.targetEmail.trim().toLowerCase(),
        details: params.details,
        created_at: new Date().toISOString(),
      },
    ]);
  } catch {
    // Non-blocking: never fail admin requests if logging table is not yet created
  }
}
