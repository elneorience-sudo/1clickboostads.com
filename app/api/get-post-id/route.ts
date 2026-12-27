import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { getServerFbTokenForUser } from '@/lib/fb-server';

export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`get-post-id:${user.email}:${ip}`, 45, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  try {
    const { postUrl } = await request.json();
    const access_token = await getServerFbTokenForUser(user);

    if (!postUrl) {
      return NextResponse.json({ success: false, error: "Missing postUrl" }, { status: 400 });
    }

    // 1. បើជា Link ពេញពីកុំព្យូទ័រដែលមានស្រាប់លេខ ID ឬ posts/ គឺស្រង់យកភ្លាមៗ
    const longNumMatch = postUrl.match(/([0-9]{13,})/g);
    if (longNumMatch && longNumMatch.length > 0) {
      const pureId = longNumMatch[longNumMatch.length - 1];
      return NextResponse.json({ success: true, postId: pureId });
    }

    // 2. បើជា Link កាត់ខ្លី (share/p/...) គឺត្រូវដោះស្រាយតាមរយៈ Facebook Graph API ជាមួយ Token
    // (ចំណាំ៖ Facebook API តម្រូវឱ្យមានការ convert URL ទៅជា oEmbed ឬ OGP ដើម្បីទាញយក Object ID)
    if (access_token && (postUrl.includes('/share/p/') || postUrl.includes('share/v/'))) {
      try {
        // ប្រើប្រាស់ Facebook oEmbed API ដើម្បីបំប្លែង Short Link ទៅជា ID
        const oembedUrl = `https://graph.facebook.com/v24.0/oembed_page?url=${encodeURIComponent(postUrl)}`;
        const response = await fetch(oembedUrl, {
          headers: { Authorization: `Bearer ${access_token}` },
          cache: 'no-store',
        });
        const data = await response.json();

        if (data && data.post_id) {
          return NextResponse.json({ success: true, postId: data.post_id });
        }
      } catch (err) {
        console.error("Graph API Error:", err);
      }
    }

    // 3. ករណីទាញមិនចេញ ព្យាយាមแกะ Segment ចុងក្រោយ
    const segments = postUrl.split('/');
    const fallbackId = segments.filter(Boolean).pop()?.split('?')[0];

    if (fallbackId) {
      return NextResponse.json({ success: true, postId: fallbackId });
    }

    return NextResponse.json({ success: false, error: "Could not extract post ID" }, { status: 400 });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || "Server Error" }, { status: 500 });
  }
}