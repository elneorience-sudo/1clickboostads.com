import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp, sanitizeFbId } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { getServerFbTokenForUser, getServerPageToken } from '@/lib/fb-server';

export async function POST(req: Request) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(req);
  if (!(await checkRateLimitDistributed(`get-posts:${user.email}:${ip}`, 45, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  try {
    const { pageId: rawPageId, filterType } = await req.json();
    const pageId = sanitizeFbId(rawPageId);
    const userToken = await getServerFbTokenForUser(user);
    const accessToken =
      pageId && userToken
        ? (await getServerPageToken(user.id, userToken, pageId)) || userToken
        : userToken;

    if (!pageId || !accessToken) {
      return NextResponse.json({ success: false, error: "Missing Page ID or Facebook connection" });
    }

    // កំណត់ Fields ដែលចង់ទាញយក (រួមទាំងលក្ខខណ្ឌដែលអាច Boost បាន)
    const fields = "id,message,created_time,full_picture,permalink_url,is_eligible_for_promotion";
    let endpoint = "";

    // ប្ដូរ Endpoint របស់ Facebook ទៅតាម Filter ដែលបានរើសពី UI
    switch (filterType) {
      case "all":
        endpoint = `https://graph.facebook.com/v24.0/${pageId}/posts?fields=${fields}`;
        break;
      case "published":
        endpoint = `https://graph.facebook.com/v24.0/${pageId}/published_posts?fields=${fields}`;
        break;
      case "ads":
        endpoint = `https://graph.facebook.com/v24.0/${pageId}/ads_posts?fields=${fields}`;
        break;
      case "scheduled":
        endpoint = `https://graph.facebook.com/v24.0/${pageId}/scheduled_posts?fields=${fields}`;
        break;
      case "available": // Available posts only (ទាញយកតែផុសដែល Boost កើត)
        endpoint = `https://graph.facebook.com/v24.0/${pageId}/published_posts?fields=${fields}`;
        break;
      default:
        endpoint = `https://graph.facebook.com/v24.0/${pageId}/published_posts?fields=${fields}`;
    }

    // ទាញយកទិន្នន័យពី Facebook
    const response = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    const data = await response.json();

    if (data.error) {
      return NextResponse.json({ success: false, error: data.error.message });
    }

    let posts = data.data || [];

    // បើជ្រើសរើសយកតែ Available (Boost កើត) ត្រូវ Filter លុបផុសដែលជាប់ពណ៌ប្រផេះ (អត់ឲ្យ Boost) ចេញ
    if (filterType === "available") {
      posts = posts.filter((post: any) => post.is_eligible_for_promotion === true);
    }

    return NextResponse.json({ success: true, data: posts });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message });
  }
}