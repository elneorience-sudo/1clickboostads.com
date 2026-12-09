import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";

    // 🌟 ករណីទី១៖ បើ Frontend ផ្ញើមកជា JSON (សម្រាប់ទាញយក Posts មកបង្ហាញក្នុង Table)
    if (contentType.includes("application/json")) {
      const body = await request.json();
      const { pageId, pageToken, access_token } = body;
      
      const cleanPageToken = (pageToken || '').replace(/['"]+/g, '').trim();
      const cleanUserToken = (access_token || process.env.FACEBOOK_ACCESS_TOKEN || '').replace(/['"]+/g, '').trim();
      const token = cleanPageToken || cleanUserToken;

      if (!pageId || !token) {
        return NextResponse.json({ success: false, error: "ខ្វះ Page ID ឬ Token" }, { status: 400 });
      }

      // ១. ទាញយក Page Access Token ផ្ទាល់របស់ Page សិន (សាកល្បងទាំង User Token និង Page Token)
      let validPageToken = token;
      const lookupToken = cleanUserToken || token;
      try {
        const pageRes = await fetch(`https://graph.facebook.com/v18.0/${pageId}?fields=access_token&access_token=${lookupToken}`, { cache: 'no-store' });
        const pageData = await pageRes.json();
        if (pageData.access_token) {
          validPageToken = pageData.access_token;
        }
      } catch (e) {}

      const alternateToken = cleanUserToken && cleanUserToken !== validPageToken ? cleanUserToken : (cleanPageToken && cleanPageToken !== validPageToken ? cleanPageToken : '');

      // ២. ទាញយកបញ្ជី Posts ជាមុន (ដាច់ដោយឡែកពី reactions/comments ដើម្បីកុំឱ្យ Facebook Error "Please reduce the amount of data")
      const fieldsBase = "id,message,story,created_time,full_picture,status_type,attachments,shares";
      const fieldsLight = "id,message,story,created_time,full_picture,status_type,shares";

      let res = await fetch(
        `https://graph.facebook.com/v18.0/${pageId}/posts?fields=${fieldsBase}&limit=50&access_token=${validPageToken}`,
        { cache: 'no-store' }
      );
      let data = await res.json();

      if (data.error) {
        res = await fetch(
          `https://graph.facebook.com/v18.0/${pageId}/posts?fields=${fieldsLight}&limit=25&access_token=${validPageToken}`,
          { cache: 'no-store' }
        );
        data = await res.json();
      }

      if (data.error && alternateToken) {
        res = await fetch(
          `https://graph.facebook.com/v18.0/${pageId}/posts?fields=${fieldsBase}&limit=25&access_token=${alternateToken}`,
          { cache: 'no-store' }
        );
        data = await res.json();
        if (!data.error) {
          validPageToken = alternateToken;
        }
      }

      if (data.error) {
        console.error("Facebook API Error:", data.error);
        return NextResponse.json({ success: false, error: data.error.message }, { status: 400 });
      }

      const rawPosts: any[] = data.data || [];

      // ៣. ទាញយកចំនួន Reactions, Comments, Shares ជាក្រុមតូចៗ (10 Posts/Batch) ដើម្បីធានាថាមិនធ្ងន់ API និងចេញតួលេខពិត 100%
      const engagementMap = new Map<string, { likesCount: number; commentsCount: number; sharesCount: number }>();
      let firstEngagementError: string | null = null;
      let anyEngagementSuccess = false;

      const engagementFieldsPrimary = "reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares";
      const engagementFieldsFallback = "likes.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares";

      const extractCounts = (item: any, fallbackShares = 0) => ({
        likesCount: item?.reactions?.summary?.total_count ?? item?.likes?.summary?.total_count ?? 0,
        commentsCount: item?.comments?.summary?.total_count ?? 0,
        sharesCount: item?.shares?.count ?? fallbackShares ?? 0,
      });

      const fetchSinglePostEngagement = async (post: any) => {
        const tokensToTry = alternateToken ? [validPageToken, alternateToken] : [validPageToken];
        for (const tok of tokensToTry) {
          for (const fields of [engagementFieldsPrimary, engagementFieldsFallback]) {
            try {
              const singleRes = await fetch(
                `https://graph.facebook.com/v18.0/${post.id}?fields=${fields}&access_token=${tok}`,
                { cache: 'no-store' }
              );
              const singleJson = await singleRes.json();
              if (!singleJson.error && (singleJson.reactions || singleJson.likes || singleJson.comments)) {
                anyEngagementSuccess = true;
                engagementMap.set(post.id, extractCounts(singleJson, post.shares?.count || 0));
                return;
              }
              if (singleJson.error && !firstEngagementError) {
                firstEngagementError = singleJson.error.message;
              }
            } catch (e: any) {
              if (!firstEngagementError) firstEngagementError = e?.message || "Engagement fetch failed";
            }
          }
        }
      };

      const chunks: any[][] = [];
      for (let i = 0; i < rawPosts.length; i += 10) {
        chunks.push(rawPosts.slice(i, i + 10));
      }

      await Promise.all(
        chunks.map(async (chunk) => {
          const ids = chunk.map((p) => p.id).filter(Boolean);
          if (ids.length === 0) return;

          const tokensToTry = alternateToken ? [validPageToken, alternateToken] : [validPageToken];
          for (const tok of tokensToTry) {
            try {
              const batchRes = await fetch(
                `https://graph.facebook.com/v18.0/?ids=${encodeURIComponent(ids.join(','))}&fields=${engagementFieldsPrimary}&access_token=${tok}`,
                { cache: 'no-store' }
              );
              const batchJson = await batchRes.json();
              if (!batchJson.error) {
                let batchMatched = false;
                for (const post of chunk) {
                  const item = batchJson[post.id];
                  if (item && !item.error && (item.reactions || item.likes || item.comments)) {
                    anyEngagementSuccess = true;
                    batchMatched = true;
                    engagementMap.set(post.id, extractCounts(item, post.shares?.count || 0));
                  }
                }
                if (batchMatched) return;
              } else if (!firstEngagementError) {
                firstEngagementError = batchJson.error.message;
              }
            } catch (e: any) {
              if (!firstEngagementError) firstEngagementError = e?.message || "Batch engagement fetch failed";
            }
          }

          // បើ Batch មានបញ្ហា សាកទាញម្តង ១ Post ដើម្បីកុំឱ្យ Post ១ ខូចនាំឱ្យបាត់តួលេខ Post ផ្សេងទៀត
          await Promise.all(chunk.map((post) => fetchSinglePostEngagement(post)));
        })
      );

      // ចម្រាញ់ទិន្នន័យឱ្យស្រួលប្រើប្រាស់លើ Frontend
      const formattedPosts = rawPosts.map((p: any) => {
        const eng = engagementMap.get(p.id);
        return {
          ...p,
          likesCount: eng?.likesCount ?? p.reactions?.summary?.total_count ?? p.likes?.summary?.total_count ?? 0,
          commentsCount: eng?.commentsCount ?? p.comments?.summary?.total_count ?? 0,
          sharesCount: eng?.sharesCount ?? p.shares?.count ?? 0
        };
      });

      return NextResponse.json({
        success: true,
        posts: formattedPosts,
        engagementError: !anyEngagementSuccess ? firstEngagementError : null
      });
    }

    // 🌟 ករណីទី២៖ បើ Frontend ផ្ញើមកជា FormData (សម្រាប់បង្កើត Post ថ្មី)
    const formData = await request.formData();
    const pageId = formData.get("pageId") as string;
    const pageToken = formData.get("pageToken") as string;
    const message = formData.get("message") as string || "";
    const file = formData.get("file") as File | null;
    const imageUrl = formData.get("imageUrl") as string | null;

    if (!pageId || !pageToken) {
      return NextResponse.json({ success: false, error: "Missing pageId or pageToken" }, { status: 400 });
    }

    let url = `https://graph.facebook.com/v18.0/${pageId}/feed`;
    let fbFormData = new FormData();
    fbFormData.append("access_token", pageToken);

    if (file) {
      const isVideo = file.type.startsWith("video/");
      url = `https://graph.facebook.com/v18.0/${pageId}/${isVideo ? 'videos' : 'photos'}`;
      fbFormData.append("source", file);
      if (message) fbFormData.append(isVideo ? "description" : "caption", message);
    } else if (imageUrl) {
      url = `https://graph.facebook.com/v18.0/${pageId}/photos`;
      fbFormData.append("url", imageUrl);
      if (message) fbFormData.append("caption", message);
    } else {
      fbFormData.append("message", message);
    }

    fbFormData.append("call_to_action", JSON.stringify({ type: "MESSAGE_PAGE" }));

    const response = await fetch(url, { method: 'POST', body: fbFormData });
    const data = await response.json();

    if (data.error) {
      return NextResponse.json({ success: false, error: data.error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, postId: data.id || data.post_id });

  } catch (error: any) {
    console.error("Server Error:", error);
    return NextResponse.json({ success: false, error: error.message || "Server error" }, { status: 500 });
  }
}