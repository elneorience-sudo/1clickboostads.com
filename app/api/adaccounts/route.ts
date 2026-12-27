import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { getServerFbTokenForUser } from '@/lib/fb-server';

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`adaccounts:${user.email}:${ip}`, 45, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  try {
    // 🔒 ទាញ Facebook Access Token ពី DB លើ Server តែប៉ុណ្ណោះ
    const accessToken = await getServerFbTokenForUser(user);

    if (!accessToken) {
      return NextResponse.json(
        { success: false, error: "Missing Facebook Access Token. Please connect Facebook first." },
        { status: 401 }
      );
    }

    // ទាញយក Ad Accounts ទាំងអស់ដែល User/Token នេះមានសិទ្ធិមើលឃើញ
    const response = await fetch(
      `https://graph.facebook.com/v24.0/me/adaccounts?fields=account_id,name,account_status,currency`,
      { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
    );
    
    const data = await response.json();

    if (data.error) {
      throw new Error(data.error.message);
    }

    return NextResponse.json({ success: true, accounts: data.data });
  } catch (error: any) {
    console.error("Error fetching Ad Accounts:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}