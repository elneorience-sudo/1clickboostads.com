import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAdminUser } from '@/lib/auth-guard';

const SAFE_CLIENT_COLUMNS =
  'id, client_name, email, phone, package_name, start_date, expiry_date, amount, status, created_at, linked_fb_page, user_id, facebook_user_id, access_token, page_id, page_name, ad_account_id, billing_cycle, slip_status, slip_url, payment_history';

export async function GET(request: Request) {
  const { errorResponse } = await requireAdminUser(request);
  if (errorResponse) return errorResponse;

  try {
    const { data, error } = await supabaseAdmin
      .from('customer_subscriptions')
      .select(SAFE_CLIENT_COLUMNS)
      .order('created_at', { ascending: false });

    if (error) throw error;
    const sanitizedClients = (data || []).map(({ access_token, ...rest }) => ({
      ...rest,
      has_fb_connected: Boolean(access_token),
    }));
    return NextResponse.json({ success: true, clients: sanitizedClients });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const { errorResponse } = await requireAdminUser(request);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { id, action } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing client ID' }, { status: 400 });
    }

    if (action === 'extend_client') {
      const days = Math.max(1, Math.min(3650, Number(body.additionalDays) || 30));
      const { data: current, error: fetchErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .select('expiry_date')
        .eq('id', id)
        .single();
      if (fetchErr) throw fetchErr;

      const currentExpiry = current?.expiry_date ? new Date(current.expiry_date) : new Date();
      const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
      baseDate.setDate(baseDate.getDate() + days);

      const { error } = await supabaseAdmin
        .from('customer_subscriptions')
        .update({
          expiry_date: baseDate.toISOString(),
          status: 'active',
          slip_status: 'approved',
        })
        .eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true, expiry_date: baseDate.toISOString() });
    }

    if (action === 'renew_30d') {
      const { data: current, error: fetchErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .select('expiry_date')
        .eq('id', id)
        .single();
      if (fetchErr) throw fetchErr;

      const currentExpiry = current?.expiry_date ? new Date(current.expiry_date) : new Date();
      const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
      baseDate.setDate(baseDate.getDate() + 30);

      const { error } = await supabaseAdmin
        .from('customer_subscriptions')
        .update({
          expiry_date: baseDate.toISOString(),
          status: 'active',
        })
        .eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true, expiry_date: baseDate.toISOString() });
    }

    if (action === 'approve_slip') {
      const { data: current, error: fetchErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .select('expiry_date, amount, payment_history')
        .eq('id', id)
        .single();
      if (fetchErr) throw fetchErr;

      const updateData: any = {
        slip_status: 'approved',
        status: 'active',
      };

      if (body.withExtension) {
        const finalAmount = body.amount !== undefined ? Number(body.amount) || 0 : Number(current?.amount || 0);
        const currentExpiry = current?.expiry_date ? new Date(current.expiry_date) : new Date();
        const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
        baseDate.setDate(baseDate.getDate() + 30);

        updateData.amount = finalAmount;
        updateData.expiry_date = baseDate.toISOString();
        if (Array.isArray(body.payment_history)) {
          updateData.payment_history = body.payment_history;
        }
      }

      const { error } = await supabaseAdmin
        .from('customer_subscriptions')
        .update(updateData)
        .eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (action === 'reject_slip') {
      const updateData: any = { slip_status: 'rejected' };
      if (Array.isArray(body.payment_history)) {
        updateData.payment_history = body.payment_history;
      }
      const { error } = await supabaseAdmin
        .from('customer_subscriptions')
        .update(updateData)
        .eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    // Default: Full edit client fields (strictly whitelisted columns, never plaintext password)
    const updatePayload: any = {};
    if (body.client_name !== undefined) updatePayload.client_name = String(body.client_name);
    if (body.email !== undefined) updatePayload.email = String(body.email).trim().toLowerCase();
    if (body.phone !== undefined) updatePayload.phone = String(body.phone);
    if (body.linked_fb_page !== undefined) updatePayload.linked_fb_page = body.linked_fb_page;
    if (body.package_name !== undefined) updatePayload.package_name = String(body.package_name);
    if (body.amount !== undefined) updatePayload.amount = Number(body.amount) || 0;
    if (body.start_date) updatePayload.start_date = new Date(body.start_date).toISOString();
    if (body.expiry_date) updatePayload.expiry_date = new Date(body.expiry_date).toISOString();
    if (body.slip_status !== undefined) updatePayload.slip_status = body.slip_status;
    if (body.status !== undefined) updatePayload.status = body.status;

    const { error } = await supabaseAdmin
      .from('customer_subscriptions')
      .update(updatePayload)
      .eq('id', id);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const { errorResponse } = await requireAdminUser(request);
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing client ID' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('customer_subscriptions')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
