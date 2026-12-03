import { NextResponse } from 'next/server';
import { requireAuthUser, signOAuthState } from '@/lib/auth-guard';

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;
  const userEmail = user.email!;

  const requestUrl = new URL(request.url);
  const host = request.headers.get('host') || requestUrl.host;
  const proto = request.headers.get('x-forwarded-proto') || requestUrl.protocol.replace(':', '') || 'https';
  const origin = `${proto}://${host}`;

  const appId = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || '3463496460525295';
  const redirectUri = encodeURIComponent(`${origin}/api/auth/facebook/callback`);
  const scope = 'public_profile,ads_management,ads_read,pages_read_engagement,pages_show_list,business_management';
  const signedState = encodeURIComponent(signOAuthState(userEmail));

  const fbOAuthUrl = `https://www.facebook.com/v18.0/dialog/oauth?client_id=${appId}&redirect_uri=${redirectUri}&scope=${scope}&state=${signedState}&response_type=code&auth_type=rerequest`;

  return NextResponse.json({ success: true, url: fbOAuthUrl });
}
