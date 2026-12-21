import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { verifyOAuthState } from '@/lib/auth-guard';
import { encryptToken } from '@/lib/crypto';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  
  // 🌟 ចាប់យក Host និង Protocol ឱ្យបានត្រឹមត្រូវ (ការពារបញ្ហា localhost និង ngrok លើទូរសព្ទដៃ)
  const host = request.headers.get('host') || requestUrl.host;
  const proto = request.headers.get('x-forwarded-proto') || 'http';
  const origin = `${proto}://${host}`;

  try {
    const code = requestUrl.searchParams.get('code');
    const stateStr = requestUrl.searchParams.get('state');

    if (!code) {
      throw new Error("Missing authorization code from Facebook");
    }

    if (!stateStr) {
      throw new Error("Missing OAuth state token. Please reconnect Facebook from Dashboard.");
    }

    // 🔒 ផ្ទៀងផ្ទាត់ហត្ថលេខា HMAC របស់ state ដើម្បីការពារការលួចភ្ជាប់ Token ជំនួសអ្នកដទៃ
    const decodedState = decodeURIComponent(stateStr);
    const verified = verifyOAuthState(decodedState);
    if (!verified.valid || !verified.email) {
      throw new Error("Invalid or expired OAuth state signature. Please try Connect Facebook again.");
    }
    const userEmail = verified.email;

    const clientId = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID;
    const clientSecret = process.env.FACEBOOK_APP_SECRET;
    if (!clientId || !clientSecret) {
      throw new Error("Missing Facebook OAuth configuration on server.");
    }
    const redirectUri = `${origin}/api/auth/facebook/callback`;

    // 1. ប្តូរយក Access Token ពី Facebook
    const tokenRes = await fetch(
      `https://graph.facebook.com/v18.0/oauth/access_token?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&client_secret=${clientSecret}&code=${code}`
    );
    const tokenData = await tokenRes.json();

    if (tokenData.error) {
      throw new Error(`Facebook Token Error: ${tokenData.error.message}`);
    }

    const fbAccessToken = tokenData.access_token;

    // 2. ទាញយក Facebook User Profile
    const meRes = await fetch(`https://graph.facebook.com/v18.0/me?access_token=${fbAccessToken}`);
    const meData = await meRes.json();
    const facebookUserId = meData.id;

    // 3. ទាញយក Facebook Pages
    const pagesRes = await fetch(`https://graph.facebook.com/v18.0/me/accounts?access_token=${fbAccessToken}`);
    const pagesData = await pagesRes.json();
    const firstPage = pagesData.data && pagesData.data.length > 0 ? pagesData.data[0] : null;

    // 4. ទាញយក Ad Account ID
    const adAccountsRes = await fetch(`https://graph.facebook.com/v18.0/me/adaccounts?access_token=${fbAccessToken}`);
    const adAccountsData = await adAccountsRes.json();
    const firstAdAccount = adAccountsData.data && adAccountsData.data.length > 0 ? adAccountsData.data[0] : null;

    // 5. ប្រើប្រាស់ Supabase Admin Client ដែលមានសុវត្ថិភាព

    // 6. Update Token ចូល database (Encrypt ជាមួយ AES-256-GCM)
    const { error: dbError } = await supabaseAdmin
      .from('customer_subscriptions')
      .update({
        facebook_user_id: String(facebookUserId),
        access_token: encryptToken(fbAccessToken), 
        page_id: firstPage ? String(firstPage.id) : null,
        page_name: firstPage ? firstPage.name : null,
        ad_account_id: firstAdAccount ? String(firstAdAccount.id) : null
      })
      .eq('email', userEmail);

    if (dbError) {
      console.warn("DB Update warning (Continuing redirect):", dbError.message);
    }

    // 7. Redirect ត្រឡប់ទៅ Website វិញដោយប្រើ URL fragment (#) ដើម្បីកុំឱ្យ Token ជាប់ក្នុង Server Logs ឬ Referer Header
    return NextResponse.redirect(
      new URL(`/?connected=true#fb_token=${encodeURIComponent(fbAccessToken)}`, origin)
    );

  } catch (error: any) {
    console.error("Facebook Callback Error:", error);
    return NextResponse.redirect(new URL(`/?error=facebook_failed&reason=${encodeURIComponent(error.message)}`, origin));
  }
}