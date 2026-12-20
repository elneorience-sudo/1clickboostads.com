import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAdminUser } from '@/lib/auth-guard';

export async function GET(request: Request) {
  const { errorResponse } = await requireAdminUser(request);
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get('status');

    let query = supabaseAdmin
      .from('bank_transactions')
      .select('id, trx_id, amount, currency, sender_name, raw_message, telegram_msg_id, received_at, status, matched_email, matched_at')
      .order('received_at', { ascending: false })
      .limit(200);

    if (statusFilter === 'unmatched' || statusFilter === 'matched') {
      query = query.eq('status', statusFilter);
    }

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ success: true, transactions: data || [] });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
