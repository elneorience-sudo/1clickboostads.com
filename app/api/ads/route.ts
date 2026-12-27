import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp, sanitizeDatePreset, sanitizeFbId } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { getServerFbTokenForUser } from '@/lib/fb-server';

// 🌟 Helper function សម្រាប់ទាញយក Token ពី Server DB តែប៉ុណ្ណោះ
async function getAccessToken(user: any) {
  return getServerFbTokenForUser(user);
}

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`ads:${user.email}:${ip}`, 45, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const accessToken = await getAccessToken(user);
    
    // 🌟 គាំទ្រទាំង campaignIds (หลาย ID) និង campaignId ធម្មតា ឬ adAccountId
    const campaignIdsParam = searchParams.get('campaignIds') || searchParams.get('campaignId');
    const adAccountId = searchParams.get('adAccountId');
    const datePreset = sanitizeDatePreset(searchParams.get('datePreset'));

    if (!accessToken) throw new Error("Missing Facebook Access Token");

    let allAds: any[] = [];
    const creativeFields = 'id,name,body,image_url,thumbnail_url,object_story_spec,asset_feed_spec,effective_object_story_id,object_story_id';
    
    // 🌟 បន្ថែម campaign_id, adset_id, issues_info, និង adset{daily_budget,lifetime_budget} ចូលទីនេះ ដើម្បីផ្ទៀងផ្ទាត់ស្ថានភាព Delivery ពិតប្រាកដ
    const adFields = `id,name,campaign_id,adset_id,status,effective_status,issues_info,daily_budget,lifetime_budget,adset{daily_budget,lifetime_budget},creative{${creativeFields}},insights.date_preset(${datePreset}).level(ad){spend,impressions,reach,frequency,clicks,ctr,inline_link_clicks,inline_link_click_ctr,cpc,cpm,actions}`;

    const fbHeaders = { Authorization: `Bearer ${accessToken}` };

    // 🌟 ប្រមូលយក Ads គ្រប់ Campaign ទាំងអស់មកដាក់ក្នុង allAds យ៉ាងត្រឹមត្រូវ
    if (campaignIdsParam) {
      const campaignIds = campaignIdsParam.split(',').map((id) => sanitizeFbId(id)).filter((id): id is string => Boolean(id));
      allAds = []; // សម្អាតចោលជាមុនសិន

      for (let i = 0; i < campaignIds.length; i++) {
        const campId = campaignIds[i];
        const url = `https://graph.facebook.com/v24.0/${campId}/ads?fields=${adFields}&limit=100`;

        const response = await fetch(url, { headers: fbHeaders, cache: 'no-store' });
        const data = await response.json();

        if (data.data && Array.isArray(data.data)) {
          for (const ad of data.data) {
            // បញ្ចូលទាំងអស់ដោយមិនឱ្យជាន់គ្នាធានាថាមិនបាត់ Ads
            if (!allAds.some(existing => existing.id === ad.id)) {
              allAds.push(ad);
            }
          }
        }
        if (i < campaignIds.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 120));
        }
      }
    } else if (adAccountId) {
      const targetAccount = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;
      const url = `https://graph.facebook.com/v24.0/${targetAccount}/ads?fields=${adFields}&limit=100`;
      const response = await fetch(url, { headers: fbHeaders, cache: 'no-store' });
      const data = await response.json();
      allAds = data.data || [];
    } else {
      throw new Error("Missing Campaign ID(s) or Ad Account ID");
    }

    // 🌟 ជំហានពិសេស៖ បង្ខំឱ្យ API រត់ទៅទាញយក "រូបភាពច្រើនសន្លឹក" ចេញពី Post ផ្ទាល់ សម្រាប់គ្រប់ Ads ទាំងអស់!
    const storyIds = [...new Set(allAds.map(ad => ad.creative?.effective_object_story_id || ad.creative?.object_story_id).filter(Boolean))];
    
    if (storyIds.length > 0) {
      const chunkedIds = [];
      for (let i = 0; i < storyIds.length; i += 50) {
        chunkedIds.push(storyIds.slice(i, i + 50));
      }

      let enrichedPosts: any = {};

      for (const chunk of chunkedIds) {
        const idsParam = chunk.join(',');
        const postUrl = `https://graph.facebook.com/v24.0/?ids=${idsParam}&fields=id,message,full_picture,attachments{media,subattachments{media}}`;
        const postRes = await fetch(postUrl, { headers: fbHeaders, cache: 'no-store' });
        const postData = await postRes.json();
        if (!postData.error) {
          enrichedPosts = { ...enrichedPosts, ...postData };
        } else {
          // If batch fails (e.g. one post inaccessible), fetch in small batches of 4 to avoid Meta rate limits
          const CONCURRENCY = 4;
          for (let j = 0; j < chunk.length; j += CONCURRENCY) {
            const batch = chunk.slice(j, j + CONCURRENCY);
            await Promise.all(
              batch.map(async (id: string) => {
                try {
                  const singleUrl = `https://graph.facebook.com/v24.0/${id}?fields=id,message,full_picture,attachments{media,subattachments{media}}`;
                  const singleRes = await fetch(singleUrl, { headers: fbHeaders, cache: 'no-store' });
                  const singleData = await singleRes.json();
                  if (!singleData.error && singleData.id) {
                    enrichedPosts[id] = singleData;
                  }
                } catch {
                  // Ignore individual post fetch errors
                }
              })
            );
            if (j + CONCURRENCY < chunk.length) {
              await new Promise((resolve) => setTimeout(resolve, 150));
            }
          }
        }
      }

      // បញ្ចូលទិន្នន័យរូបភាពពិតប្រាកដទៅក្នុង Ad វិញ
      allAds = allAds.map(ad => {
        const sId = ad.creative?.effective_object_story_id || ad.creative?.object_story_id;
        if (sId && enrichedPosts[sId]) {
          ad.enriched_post = enrichedPosts[sId]; 
        }
        return ad;
      });
    }

    return NextResponse.json({ success: true, ads: allAds });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

// 🌟 មុខងារ PUT សម្រាប់ Ad៖ ដោះស្រាយការកែប្រែទាំងឈ្មោះ (name) និងស្ថានភាព (status) យ៉ាងរលូន
export async function PUT(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await request.json();
    const { id, name, status } = body;
    const accessToken = await getAccessToken(user);

    if (!accessToken) {
      throw new Error("Missing Facebook Access Token");
    }

    if (!sanitizeFbId(id)) {
      throw new Error("Missing or invalid Ad ID");
    }

    // រៀបចំ Payload សម្រាប់ផ្ញើទៅ Facebook Graph API
    const adPayload: any = { access_token: accessToken };
    let updateNeeded = false;

    if (name !== undefined && name.trim() !== "") {
      adPayload.name = name;
      updateNeeded = true;
    }

    if (status !== undefined && status !== "") {
      adPayload.status = status;
      updateNeeded = true;
    }

    if (!updateNeeded) {
      throw new Error("No fields provided to update");
    }

    const res = await fetch(`https://graph.facebook.com/v24.0/${id}`, {
      method: 'POST', // Facebook Graph API ប្រើប្រាស់ POST សម្រាប់ការ Update តាម ID
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(adPayload)
    });

    const data = await res.json();

    if (data.error) {
      throw new Error(data.error.message);
    }

    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    console.error("Ad Update API Error:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}