import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';

function parseSignedRequest(signedRequest: string, appSecret: string): { user_id?: string } | null {
  try {
    const parts = signedRequest.split('.');
    if (parts.length !== 2) return null;
    const [encodedSig, payload] = parts;
    if (!encodedSig || !payload) return null;

    const sig = Buffer.from(encodedSig.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    const expectedSig = crypto
      .createHmac('sha256', appSecret)
      .update(payload)
      .digest();

    if (sig.length !== expectedSig.length || !crypto.timingSafeEqual(sig, expectedSig)) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    );
    if (decoded?.algorithm && String(decoded.algorithm).toUpperCase() !== 'HMAC-SHA256') {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Meta (Facebook) Data Deletion Callback URL
 * Verifies Meta's HMAC-SHA256 `signed_request`, wipes stored Facebook tokens & connection metadata,
 * and returns a confirmation code + status URL.
 */
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData().catch(() => null);
    const rawSignedRequest = formData ? formData.get('signed_request') : null;
    const signedRequest = typeof rawSignedRequest === 'string' ? rawSignedRequest.trim() : '';

    const appSecret = process.env.FACEBOOK_APP_SECRET;
    if (!signedRequest || !appSecret) {
      return NextResponse.json({ error: 'Invalid data deletion request' }, { status: 400 });
    }

    const data = parseSignedRequest(signedRequest, appSecret);
    if (!data?.user_id) {
      return NextResponse.json({ error: 'Invalid signed_request signature' }, { status: 403 });
    }

    const fbUserId = String(data.user_id).trim();
    const confirmationCode =
      'DEL-' + crypto.createHash('sha256').update(`${fbUserId}:${Date.now()}`).digest('hex').slice(0, 10).toUpperCase();

    // 🔒 លុប Facebook Token និងទិន្នន័យតភ្ជាប់ពិតប្រាកដចេញពី Database ទាំងអស់
    await Promise.allSettled([
      supabaseAdmin
        .from('customer_subscriptions')
        .update({
          access_token: null,
          facebook_user_id: null,
          page_id: null,
          page_name: null,
          ad_account_id: null,
        })
        .eq('facebook_user_id', fbUserId),
      supabaseAdmin
        .from('facebook_accounts')
        .delete()
        .eq('facebook_user_id', fbUserId),
    ]);

    const statusUrl = `https://www.1clickboostads.com/privacy-policy#data-deletion?code=${confirmationCode}`;
    return NextResponse.json({
      url: statusUrl,
      confirmation_code: confirmationCode,
    });
  } catch (error: any) {
    console.error('Meta data deletion callback error:', error?.message);
    return NextResponse.json({ error: 'Data deletion failed' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'active',
    instructions: 'https://www.1clickboostads.com/privacy-policy#data-deletion',
    contact: 'sengsoveasnapro@gmail.com',
  });
}
