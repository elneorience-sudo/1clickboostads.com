import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAuthUser } from '@/lib/auth-guard';
import { signClientSlipUrls } from '@/lib/storage-security';
import { clearServerPageTokenCache } from '@/lib/fb-server';

const SAFE_SELF_COLUMNS =
  'id, client_name, email, phone, package_name, start_date, expiry_date, amount, status, slip_status, slip_url, payment_history, linked_fb_page, facebook_user_id, page_id, page_name, ad_account_id, access_token';

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const email = String(user.email || '').trim().toLowerCase();
    const { data, error } = await supabaseAdmin
      .from('customer_subscriptions')
      .select(SAFE_SELF_COLUMNS)
      .eq('email', email)
      .maybeSingle();

    if (error) throw error;
    let subscription: any = null;
    if (data) {
      const { access_token, ...safeFields } = data;
      // 🔒 មិនបញ្ជូន Facebook access_token មក Browser ឡើយ (ទុក Decrypt លើ Server តែប៉ុណ្ណោះ)
      subscription = await signClientSlipUrls(
        {
          ...safeFields,
          has_fb_connected: Boolean(access_token),
        },
        3600
      );
    }
    return NextResponse.json({ success: true, subscription });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

/**
 * Allows the logged-in user to sync ONLY their own non-secret Facebook display fields
 * (never allows self-modifying billing status, expiry_date, amount, slip_status, or injecting raw access_token).
 */
export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await request.json();
    const email = String(user.email || '').trim().toLowerCase();

    const updatePayload: Record<string, any> = {};
    if (body.disconnect === true) {
      updatePayload.access_token = null;
      updatePayload.page_id = null;
      updatePayload.page_name = null;
      updatePayload.ad_account_id = null;
      clearServerPageTokenCache(user.id);
    } else {
      if (body.page_id !== undefined) updatePayload.page_id = body.page_id || null;
      if (body.page_name !== undefined) updatePayload.page_name = body.page_name || null;
      if (body.linked_fb_page !== undefined) updatePayload.linked_fb_page = body.linked_fb_page || null;
      if (body.ad_account_id !== undefined) updatePayload.ad_account_id = body.ad_account_id || null;
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({ success: true });
    }

    const { error } = await supabaseAdmin
      .from('customer_subscriptions')
      .update(updatePayload)
      .eq('email', email);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
