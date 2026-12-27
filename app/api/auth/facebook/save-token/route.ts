import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAuthUser } from '@/lib/auth-guard';
import { encryptToken } from '@/lib/crypto';

// 🌟 ត្រូវដាក់ (request: Request) ដើម្បីកុំឲ្យ Error TS7006
export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await request.json();
    const { facebookUserId, accessToken, pageId, pageName, adAccountId } = body;

    if (!accessToken || !facebookUserId) {
      return NextResponse.json({ success: false, error: 'ទិន្នន័យមិនគ្រប់គ្រាន់ (Missing required fields)' }, { status: 400 });
    }

    const cleanToken = String(accessToken).trim();
    const claimedFbUserId = String(facebookUserId).trim();

    // 🔒 ផ្ទៀងផ្ទាត់ម្ចាស់ Access Token ផ្ទាល់ជាមួយ Facebook Graph API (ការពារការលួច/សរសេរជាន់ facebook_user_id អ្នកដទៃ)
    const verifyRes = await fetch(
      `https://graph.facebook.com/v24.0/me?fields=id`,
      { headers: { Authorization: `Bearer ${cleanToken}` }, cache: 'no-store' }
    );
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok || verifyData?.error || !verifyData?.id || String(verifyData.id) !== claimedFbUserId) {
      return NextResponse.json(
        { success: false, error: 'Facebook Access Token មិនត្រឹមត្រូវ ឬមិនត្រូវគ្នានឹងគណនី Facebook នេះទេ!' },
        { status: 403 }
      );
    }

    // ការពារកុំឱ្យ Override record របស់ User ផ្សេងដែលបានភ្ជាប់ facebook_user_id ដូចគ្នា
    const { data: existingRow } = await supabaseAdmin
      .from('facebook_accounts')
      .select('user_id')
      .eq('facebook_user_id', claimedFbUserId)
      .maybeSingle();

    if (existingRow?.user_id && existingRow.user_id !== user.id) {
      return NextResponse.json(
        { success: false, error: 'គណនី Facebook នេះត្រូវបានភ្ជាប់ជាមួយអ្នកប្រើប្រាស់ផ្សេងរួចហើយ!' },
        { status: 409 }
      );
    }

    // រក្សាទុក ឬ Update (Upsert) ចូលទៅក្នុង Supabase Database ដោយប្រើ user.id ពិតប្រាកដពី Session
    const { error } = await supabaseAdmin
      .from('facebook_accounts')
      .upsert([
        {
          user_id: user.id,
          facebook_user_id: claimedFbUserId,
          access_token: encryptToken(cleanToken),
          page_id: pageId ? String(pageId).trim() : null,
          page_name: pageName ? String(pageName).trim() : null,
          ad_account_id: adAccountId ? String(adAccountId).trim() : null,
          updated_at: new Date().toISOString(),
        }
      ], { onConflict: 'facebook_user_id' });

    if (error) {
      throw error;
    }

    return NextResponse.json({ success: true, message: 'Token saved to Supabase successfully!' });
    
  // 🌟 ត្រូវដាក់ (error: any) ដើម្បីកុំឲ្យ Error TS18046
  } catch (error: any) {
    console.error('Supabase Save Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}