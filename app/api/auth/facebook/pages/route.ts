import { NextResponse } from 'next/server';
import { requireAuthUser } from '@/lib/auth-guard';
import { getServerFbTokenForUser, stripTokensDeep } from '@/lib/fb-server';

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const accessToken = await getServerFbTokenForUser(user);

    if (!accessToken) {
      return NextResponse.json({ success: false, error: "Missing access token" }, { status: 401 });
    }

    // ទាញយកបញ្ជី Pages ពី Facebook Graph API (លុប page access_token ចេញមុនបញ្ជូនទៅ Browser)
    const res = await fetch(`https://graph.facebook.com/v24.0/me/accounts?fields=id,name,picture{url}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    const data = await res.json();

    if (data.error) {
      throw new Error(data.error.message);
    }

    return NextResponse.json({ success: true, pages: stripTokensDeep(data.data || []) });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}