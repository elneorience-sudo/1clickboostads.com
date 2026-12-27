import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { getServerFbTokenForUser, stripTokensDeep } from '@/lib/fb-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`pages:${user.email}:${ip}`, 45, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  try {
    // 🔒 ទាញ Facebook User Token ពី DB លើ Server តែប៉ុណ្ណោះ
    const accessToken = await getServerFbTokenForUser(user);

    if (!accessToken) {
      return NextResponse.json({ success: false, error: "Missing Facebook Access Token. Please connect Facebook." }, { status: 401 });
    }

    let allPages: any[] = [];
    let url: string | null = `https://graph.facebook.com/v24.0/me/accounts?fields=id,name,picture{url}&limit=100`;

    // ៣. Loop ទាញយក Page (កំណត់ maxPages = 5 ការពារ rate limit លើ Account ធំ)
    const MAX_PAGES = 5;
    let pageCount = 0;
    while (url && pageCount < MAX_PAGES) {
      pageCount++;
      const response: Response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
      const data: any = await response.json();

      if (data.error) {
        return NextResponse.json({ success: false, error: data.error.message }, { status: 400 });
      }

      if (data.data) {
        allPages = [...allPages, ...stripTokensDeep(data.data)];
      }

      url = data.paging && data.paging.next ? data.paging.next : null;
    }

    return NextResponse.json({ success: true, pages: allPages });
  } catch (error: any) {
    console.error("Error fetching pages:", error.message);
    return NextResponse.json({ success: false, error: "មិនអាចទាញយក Page ได้ទេ: " + error.message }, { status: 500 });
  }
}