import { NextResponse } from 'next/server';
import { requireAuthUser, sanitizeFbId } from '@/lib/auth-guard';
import { getServerFbTokenForUser } from '@/lib/fb-server';

export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await request.json();
    const { adsetId } = body;
    const safeAdsetId = sanitizeFbId(adsetId);

    const clientToken = await getServerFbTokenForUser(user);
    if (!clientToken) {
      return NextResponse.json({ success: false, error: "🔒 រកមិនឃើញ Access Token ទេ!" }, { status: 401 });
    }

    if (!safeAdsetId) {
      return NextResponse.json({ success: false, error: "Missing or invalid Ad Set ID" }, { status: 400 });
    }

    // ហៅ Facebook Graph API ដើម្បី Duplicate Ad Set
    const res = await fetch(`https://graph.facebook.com/v18.0/${safeAdsetId}/copies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        access_token: clientToken 
      }),
    });

    const data = await res.json();
    if (data.error) {
      throw new Error(data.error.message);
    }

    return NextResponse.json({
      success: true,
      message: "Duplicate Ad Set បានជោគជ័យ!",
      copiedAdsetId: data.copied_adset_id
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}