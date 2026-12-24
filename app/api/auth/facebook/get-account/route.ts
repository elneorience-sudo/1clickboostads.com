import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAdminUser } from '@/lib/auth-guard';

// 🌟 បន្ទាត់នេះសំខាន់បំផុត៖ បិទការចងចាំ (Cache) របស់ Vercel ដាច់ខាត!
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { errorResponse } = await requireAdminUser(request);
  if (errorResponse) return errorResponse;

  try {
    // 🌟 ទាញយកទិន្នន័យថ្មីៗបំផុតពី Table facebook_accounts (មិនបញ្ជូន access_token មក Browser ទេ)
    const { data, error } = await supabaseAdmin
      .from('facebook_accounts')
      .select('page_id, page_name, ad_account_id, access_token')
      .order('updated_at', { ascending: false })
      .limit(1);

    if (error || !data || data.length === 0) {
      return NextResponse.json({ connected: false });
    }

    const account = data[0];

    return NextResponse.json({
      connected: Boolean(account.access_token),
      pageId: account.page_id,
      pageName: account.page_name,
      adAccountId: account.ad_account_id
    });

  } catch (error: any) {
    return NextResponse.json({ connected: false, error: error.message }, { status: 500 });
  }
}