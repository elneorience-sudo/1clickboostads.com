import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { requireAuthUser, resolveSafeOrigin, signOAuthState } from '@/lib/auth-guard';

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;
  const userEmail = user.email!;

  const origin = resolveSafeOrigin(request);
  const isHttps = origin.startsWith('https://');

  const appId = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || '3463496460525295';
  const redirectUri = encodeURIComponent(`${origin}/api/auth/facebook/callback`);
  // ដក business_management ចេញបណ្ដោះអាសន្ន ដើម្បីកាត់បន្ថយ permission ខ្ពស់ (អាចដាក់វិញបានគ្រប់ពេល)
  const scope = 'public_profile,ads_management,ads_read,pages_read_engagement,pages_show_list';

  // 🔒 បង្កើត Single-Use CSRF Nonce ភ្ជាប់ជាមួយ HttpOnly Cookie ការពារ OAuth Account-Linking CSRF & Replay
  const nonce = crypto.randomBytes(16).toString('hex');
  const signedState = encodeURIComponent(signOAuthState(userEmail, nonce));

  const fbOAuthUrl = `https://www.facebook.com/v24.0/dialog/oauth?client_id=${encodeURIComponent(appId)}&redirect_uri=${redirectUri}&scope=${scope}&state=${signedState}&response_type=code`;

  const response = NextResponse.json({ success: true, url: fbOAuthUrl });
  response.cookies.set('fb_oauth_nonce', nonce, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/api/auth/facebook/callback',
    maxAge: 15 * 60,
  });
  return response;
}
