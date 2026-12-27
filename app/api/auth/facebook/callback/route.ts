import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import {
  verifyOAuthState,
  resolveSafeOrigin,
  getCookieValue,
  safeTimingEqual,
} from '@/lib/auth-guard';
import { encryptToken } from '@/lib/crypto';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  // 🔒 ប្រើ Origin Allowlist ជំនួស raw Host header ការពារ Redirect URI / Open Redirect Injection
  const origin = resolveSafeOrigin(request);
  const isHttps = origin.startsWith('https://');

  const clearNonceCookie = (res: NextResponse) => {
    res.cookies.set('fb_oauth_nonce', '', {
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/api/auth/facebook/callback',
      maxAge: 0,
    });
    return res;
  };

  try {
    const fbError = requestUrl.searchParams.get('error');
    const fbErrorDesc = requestUrl.searchParams.get('error_description');
    if (fbError) {
      const friendlyMsg =
        fbError === 'access_denied'
          ? 'អ្នកបានបោះបង់ការភ្ជាប់ Facebook (Canceled).'
          : fbErrorDesc || `Facebook OAuth Error: ${fbError}`;
      return clearNonceCookie(
        NextResponse.redirect(
          new URL(`/?error=facebook_failed&reason=${encodeURIComponent(friendlyMsg)}`, origin)
        )
      );
    }

    const code = requestUrl.searchParams.get('code');
    const stateStr = requestUrl.searchParams.get('state');

    if (!code) {
      throw new Error("Missing authorization code from Facebook");
    }

    if (!stateStr) {
      throw new Error("Missing OAuth state token. Please reconnect Facebook from Dashboard.");
    }

    // 🔒 ផ្ទៀងផ្ទាត់ហត្ថលេខា HMAC របស់ state + Single-Use CSRF Nonce Cookie
    const decodedState = decodeURIComponent(stateStr);
    const verified = verifyOAuthState(decodedState);
    if (!verified.valid || !verified.email) {
      throw new Error("Invalid or expired OAuth state signature. Please try Connect Facebook again.");
    }
    const cookieNonce = getCookieValue(request, 'fb_oauth_nonce');
    if (!verified.nonce || !cookieNonce || !safeTimingEqual(verified.nonce, cookieNonce)) {
      throw new Error("OAuth CSRF verification failed. Please reconnect Facebook from your Dashboard.");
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
      `https://graph.facebook.com/v24.0/oauth/access_token?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&client_secret=${encodeURIComponent(clientSecret)}&code=${encodeURIComponent(code)}`
    );
    const tokenData = await tokenRes.json();

    if (tokenData.error) {
      throw new Error(`Facebook Token Error: ${tokenData.error.message}`);
    }

    let fbAccessToken = tokenData.access_token;

    // 1b. 🔄 បំប្លែង Short-Lived Token (1-2 ម៉ោង) ទៅជា Long-Lived Token (~60 ថ្ងៃ)
    try {
      const longLivedRes = await fetch(
        `https://graph.facebook.com/v24.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(clientId)}&client_secret=${encodeURIComponent(clientSecret)}&fb_exchange_token=${encodeURIComponent(fbAccessToken)}`,
        { cache: 'no-store' }
      );
      const longLivedData = await longLivedRes.json();
      if (longLivedRes.ok && longLivedData?.access_token && typeof longLivedData.access_token === 'string') {
        fbAccessToken = longLivedData.access_token;
      } else {
        console.warn('Long-lived token exchange skipped:', longLivedData?.error?.message || longLivedRes.status);
      }
    } catch (llErr) {
      console.warn('Long-lived token exchange exception:', llErr);
    }

    // 2. ទាញយក Facebook User Profile (fields តិចបំផុត)
    const meRes = await fetch(`https://graph.facebook.com/v24.0/me?fields=id,name&access_token=${encodeURIComponent(fbAccessToken)}`, { cache: 'no-store' });
    const meData = await meRes.json();
    const facebookUserId = meData.id;

    // 3. ទាញយក Facebook Page ដំបូង (limit=1 កាត់បន្ថយបន្ទុក API)
    const pagesRes = await fetch(`https://graph.facebook.com/v24.0/me/accounts?fields=id,name&limit=1&access_token=${encodeURIComponent(fbAccessToken)}`, { cache: 'no-store' });
    const pagesData = await pagesRes.json();
    const firstPage = pagesData.data && pagesData.data.length > 0 ? pagesData.data[0] : null;

    // 4. ទាញយក Ad Account ដំបូង (limit=1 កាត់បន្ថយបន្ទុក API)
    const adAccountsRes = await fetch(`https://graph.facebook.com/v24.0/me/adaccounts?fields=id,name&limit=1&access_token=${encodeURIComponent(fbAccessToken)}`, { cache: 'no-store' });
    const adAccountsData = await adAccountsRes.json();
    const firstAdAccount = adAccountsData.data && adAccountsData.data.length > 0 ? adAccountsData.data[0] : null;

    // 5. ប្រើប្រាស់ Supabase Admin Client ដែលមានសុវត្ថិភាព

    // 6. Update Token ចូល database (Encrypt ជាមួយ AES-256-GCM) និងផ្ទៀងផ្ទាត់ថាបាន Save ពិតប្រាកដ
    const normalizedEmail = userEmail.trim().toLowerCase();
    const { data: updatedRows, error: dbError } = await supabaseAdmin
      .from('customer_subscriptions')
      .update({
        facebook_user_id: String(facebookUserId),
        access_token: encryptToken(fbAccessToken), 
        page_id: firstPage ? String(firstPage.id) : null,
        page_name: firstPage ? firstPage.name : null,
        ad_account_id: firstAdAccount ? String(firstAdAccount.id) : null
      })
      .ilike('email', normalizedEmail)
      .select('email');

    if (dbError) {
      console.error("DB Update error saving FB token:", dbError.message);
      throw new Error("Could not save Facebook connection securely. Please try again.");
    }

    if (!updatedRows || updatedRows.length === 0) {
      console.error("No customer_subscriptions row matched email during FB OAuth callback");
      throw new Error("រកមិនឃើញគណនីអតិថិជនក្នុងប្រព័ន្ធសម្រាប់រក្សាទុក Facebook Token ទេ! សូមទាក់ទង Admin។");
    }

    // 7. Redirect ត្រឡប់ទៅ Website វិញដោយមិនបញ្ជូន Facebook Access Token ទៅ Browser / URL ឡើយ!
    return clearNonceCookie(
      NextResponse.redirect(
        new URL(`/?connected=true`, origin)
      )
    );

  } catch (error: any) {
    console.error("Facebook Callback Error:", error);
    return clearNonceCookie(
      NextResponse.redirect(new URL(`/?error=facebook_failed&reason=${encodeURIComponent(error.message)}`, origin))
    );
  }
}