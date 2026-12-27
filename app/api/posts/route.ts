import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp, sanitizeFbId } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { getServerFbTokenForUser, getServerPageToken } from '@/lib/fb-server';

export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`posts:${user.email}:${ip}`, 45, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    const serverUserToken = await getServerFbTokenForUser(user);

    // 🌟 ករណីទី១៖ បើ Frontend ផ្ញើមកជា JSON (សម្រាប់ទាញយក Posts មកបង្ហាញក្នុង Table)
    if (contentType.includes("application/json")) {
      const body = await request.json();
      const { pageId, after } = body;
      const safePageId = sanitizeFbId(pageId);
      const cleanAfter = typeof after === 'string' && after.trim() ? after.trim() : '';
      
      const cleanUserToken = (serverUserToken || '').trim();
      const cleanPageToken = (safePageId && cleanUserToken ? await getServerPageToken(user.id, cleanUserToken, safePageId) : '') || '';
      const token = cleanPageToken || cleanUserToken;

      if (!safePageId || !token) {
        return NextResponse.json({ success: false, error: "ខ្វះ Page ID ឬ Token" }, { status: 400 });
      }

      // ១. ទាញយក Page Access Token ផ្ទាល់របស់ Page សិន (សាកល្បងទាំង User Token និង Page Token)
      let validPageToken = token;
      const lookupToken = cleanUserToken || token;
      try {
        const pageRes = await fetch(`https://graph.facebook.com/v24.0/${safePageId}?fields=access_token`, { headers: { Authorization: `Bearer ${lookupToken}` }, cache: 'no-store' });
        const pageData = await pageRes.json();
        if (pageData.access_token) {
          validPageToken = pageData.access_token;
        }
      } catch (e) {}

      const alternateToken = cleanUserToken && cleanUserToken !== validPageToken ? cleanUserToken : (cleanPageToken && cleanPageToken !== validPageToken ? cleanPageToken : '');

      // ២. ទាញយកបញ្ជី Posts ជាមុន (ដាច់ដោយឡែកពី reactions/comments ដើម្បីកុំឱ្យ Facebook Error "Please reduce the amount of data")
      const fieldsBase = "id,message,story,created_time,full_picture,status_type,attachments,shares";
      const fieldsLight = "id,message,story,created_time,full_picture,status_type,shares";
      const afterParam = cleanAfter ? `&after=${encodeURIComponent(cleanAfter)}` : "";

      let res = await fetch(
        `https://graph.facebook.com/v24.0/${safePageId}/posts?fields=${fieldsBase}&limit=50${afterParam}`,
        { headers: { Authorization: `Bearer ${validPageToken}` }, cache: 'no-store' }
      );
      let data = await res.json();

      if (data.error) {
        res = await fetch(
          `https://graph.facebook.com/v24.0/${safePageId}/posts?fields=${fieldsLight}&limit=25${afterParam}`,
          { headers: { Authorization: `Bearer ${validPageToken}` }, cache: 'no-store' }
        );
        data = await res.json();
      }

      if (data.error && alternateToken) {
        res = await fetch(
          `https://graph.facebook.com/v24.0/${safePageId}/posts?fields=${fieldsBase}&limit=25${afterParam}`,
          { headers: { Authorization: `Bearer ${alternateToken}` }, cache: 'no-store' }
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

      // ៣. ទាញយកចំនួន Reactions, Comments, Shares តាមរយៈ Graph Batch API (មិនប្រើ ?ids= ដែល deprecated ក្នុង v26.0+)
      const engagementMap = new Map<string, { likesCount: number; commentsCount: number; sharesCount: number }>();

      for (const p of rawPosts) {
        if (p?.id) {
          engagementMap.set(p.id, {
            likesCount: p.reactions?.summary?.total_count ?? p.likes?.summary?.total_count ?? 0,
            commentsCount: p.comments?.summary?.total_count ?? 0,
            sharesCount: p.shares?.count ?? 0,
          });
        }
      }

      // បំបែកទាញ Reactions និង Comments ដាច់ពីគ្នា ក្នុង Batch API ដើម្បីបើ Field ណាមួយជាប់ Permission កុំឱ្យខូច Field មួយទៀត
      const postIds = rawPosts.map((p) => p.id).filter(Boolean);
      const idChunks: string[][] = [];
      for (let i = 0; i < postIds.length; i += 25) {
        idChunks.push(postIds.slice(i, i + 25));
      }

      await Promise.all(
        idChunks.map(async (chunk) => {
          const batchOps: { method: string; relative_url: string }[] = [];
          for (const id of chunk) {
            batchOps.push({
              method: "GET",
              relative_url: `${id}?fields=reactions.limit(0).summary(true),shares`,
            });
            batchOps.push({
              method: "GET",
              relative_url: `${id}?fields=comments.limit(0).summary(true)`,
            });
          }

          try {
            const batchForm = new URLSearchParams();
            batchForm.set("access_token", validPageToken);
            batchForm.set("batch", JSON.stringify(batchOps));

            const batchRes = await fetch("https://graph.facebook.com/", {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: batchForm.toString(),
              cache: "no-store",
            });
            const batchJson = await batchRes.json();

            if (Array.isArray(batchJson)) {
              for (let idx = 0; idx < chunk.length; idx++) {
                const postId = chunk[idx];
                const current = engagementMap.get(postId) || { likesCount: 0, commentsCount: 0, sharesCount: 0 };

                const reactEntry = batchJson[idx * 2];
                if (reactEntry && reactEntry.code === 200 && reactEntry.body) {
                  try {
                    const parsed = JSON.parse(reactEntry.body);
                    if (parsed?.reactions?.summary?.total_count !== undefined) {
                      current.likesCount = parsed.reactions.summary.total_count;
                    }
                    if (parsed?.shares?.count !== undefined) {
                      current.sharesCount = parsed.shares.count;
                    }
                  } catch {}
                }

                const commentEntry = batchJson[idx * 2 + 1];
                if (commentEntry && commentEntry.code === 200 && commentEntry.body) {
                  try {
                    const parsed = JSON.parse(commentEntry.body);
                    if (parsed?.comments?.summary?.total_count !== undefined) {
                      current.commentsCount = parsed.comments.summary.total_count;
                    }
                  } catch {}
                }

                engagementMap.set(postId, current);
              }
            }
          } catch {}
        })
      );

      // ចម្រាញ់ទិន្នន័យឱ្យស្រួលប្រើប្រាស់លើ Frontend
      const formattedPosts = rawPosts.map((p: any) => {
        const eng = engagementMap.get(p.id);
        return {
          ...p,
          likesCount: eng?.likesCount ?? 0,
          commentsCount: eng?.commentsCount ?? 0,
          sharesCount: eng?.sharesCount ?? p.shares?.count ?? 0
        };
      });

      const nextCursor = data?.paging?.next ? (data?.paging?.cursors?.after || null) : null;

      return NextResponse.json({
        success: true,
        posts: formattedPosts,
        nextCursor
      });
    }

    // 🌟 ករណីទី២៖ បើ Frontend ផ្ញើមកជា FormData (សម្រាប់បង្កើត Post ថ្មី)
    const formData = await request.formData();
    const rawPageId = formData.get("pageId") as string;
    const safeFormPageId = sanitizeFbId(rawPageId);
    const pageToken = (safeFormPageId && serverUserToken
      ? await getServerPageToken(user.id, serverUserToken, safeFormPageId)
      : null) || serverUserToken || '';
    const message = formData.get("message") as string || "";
    const file = formData.get("file") as File | null;
    const imageUrl = formData.get("imageUrl") as string | null;

    if (!safeFormPageId || !pageToken) {
      return NextResponse.json({ success: false, error: "Missing pageId or Facebook connection" }, { status: 400 });
    }
    const pageId = safeFormPageId;

    let url = `https://graph.facebook.com/v24.0/${pageId}/feed`;
    let fbFormData = new FormData();
    fbFormData.append("access_token", pageToken);

    if (file) {
      const isVideo = file.type.startsWith("video/");
      url = `https://graph.facebook.com/v24.0/${pageId}/${isVideo ? 'videos' : 'photos'}`;
      fbFormData.append("source", file);
      if (message) fbFormData.append(isVideo ? "description" : "caption", message);
    } else if (imageUrl) {
      url = `https://graph.facebook.com/v24.0/${pageId}/photos`;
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