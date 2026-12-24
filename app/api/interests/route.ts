import { NextResponse } from 'next/server';
import { requireAuthUser } from '@/lib/auth-guard';
import { getServerFbTokenForUser } from '@/lib/fb-server';

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") || "";
    const token = await getServerFbTokenForUser(user);

    if (!query) {
      return NextResponse.json({ success: false, error: "Missing query" }, { status: 400 });
    }

    if (!token) {
      return NextResponse.json({ success: false, error: "Missing Facebook connection. Please connect Facebook." }, { status: 401 });
    }

    // 🌟 ប្រើប្រាស់ Token ពី DB លើ Server មកទាញយក Interest
    const graphUrl = `https://graph.facebook.com/search?type=adinterest&q=[${encodeURIComponent(query)}]&limit=10000&locale=en_KH&access_token=${encodeURIComponent(token)}`;

    const res = await fetch(graphUrl);
    const data = await res.json();

    if (data.error) {
      return NextResponse.json({ success: false, error: data.error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, data: data.data || [] });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || "Server Error" }, { status: 500 });
  }
}