import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp, sanitizeDatePreset, sanitizeFbId } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { getServerFbTokenForUser } from '@/lib/fb-server';

async function getAccessToken(user: any) {
  return getServerFbTokenForUser(user);
}

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`adsets:${user.email}:${ip}`, 45, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const accessToken = await getAccessToken(user);
    
    const campaignIdsParam = searchParams.get('campaignIds') || searchParams.get('campaignId');
    const adAccountId = searchParams.get('adAccountId');
    const datePreset = sanitizeDatePreset(searchParams.get('datePreset'));

    if (!accessToken) {
      throw new Error("Missing Facebook Access Token");
    }

    const fbHeaders = { Authorization: `Bearer ${accessToken}` };
    let allAdsets: any[] = [];

    if (campaignIdsParam) {
      const campaignIds = campaignIdsParam.split(',').map((id) => sanitizeFbId(id)).filter((id): id is string => Boolean(id));
      
      for (let i = 0; i < campaignIds.length; i++) {
        const campId = campaignIds[i];
        const url = `https://graph.facebook.com/v24.0/${campId}/adsets?fields=id,name,status,effective_status,daily_budget,lifetime_budget,end_time,bid_strategy,updated_time,ads{id,status,effective_status,name},insights.date_preset(${datePreset}){spend,impressions,reach,actions}&limit=100`;
        
        const response = await fetch(url, { headers: fbHeaders, cache: 'no-store' });
        const data = await response.json();

        if (i < campaignIds.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 120));
        }

        if (data.error) continue;

        if (data.data) {
          const processedAdsets = data.data.map((adset: any) => {
            const adsList = adset.ads?.data || [];
            if (adsList.length === 0) adset.hasNoAds = true;

            const adsetEffective = (adset.effective_status || adset.status || "").toUpperCase();
            if (adsetEffective === 'PAUSED' || adsetEffective === 'CAMPAIGN_PAUSED' || adsetEffective === 'ADSET_PAUSED') {
              return adset;
            }

            const reviewAd = adsList.find((ad: any) => {
              const adStatus = (ad.effective_status || ad.status || "").toUpperCase();
              return adStatus.includes('REVIEW') || adStatus.includes('PENDING') || adStatus === 'IN_PROCESS' || adStatus === 'PREAPPROVED';
            });

            if (reviewAd) {
              adset.effective_status = reviewAd.effective_status || 'PENDING_REVIEW';
            } else {
              const issueAd = adsList.find((ad: any) => {
                const adStatus = (ad.effective_status || ad.status || "").toUpperCase();
                return adStatus === 'DISAPPROVED' || adStatus === 'WITH_ISSUES';
              });
              if (issueAd && !adsList.some((ad: any) => (ad.effective_status || "").toUpperCase() === 'ACTIVE')) {
                adset.effective_status = issueAd.effective_status;
              }
            }
            return adset;
          });

          allAdsets = [...allAdsets, ...processedAdsets];
        }
      }
    } 
    else if (adAccountId) {
      const targetAccount = adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`;
      const url = `https://graph.facebook.com/v24.0/${targetAccount}/adsets?fields=id,name,status,effective_status,daily_budget,lifetime_budget,end_time,bid_strategy,updated_time,ads{id,status,effective_status,name},insights.date_preset(${datePreset}){spend,impressions,reach,actions}&limit=100`;
      
      const response = await fetch(url, { headers: fbHeaders, cache: 'no-store' });
      const data = await response.json();

      if (data.error) throw new Error(data.error.message);

      const rawAdsets = data.data || [];
      allAdsets = rawAdsets.map((adset: any) => {
        const adsList = adset.ads?.data || [];
        if (adsList.length === 0) adset.hasNoAds = true;

        const adsetEffective = (adset.effective_status || adset.status || "").toUpperCase();
        if (adsetEffective === 'PAUSED' || adsetEffective === 'CAMPAIGN_PAUSED' || adsetEffective === 'ADSET_PAUSED') {
          return adset;
        }

        const reviewAd = adsList.find((ad: any) => {
          const adStatus = (ad.effective_status || ad.status || "").toUpperCase();
          return adStatus.includes('REVIEW') || adStatus.includes('PENDING') || adStatus === 'IN_PROCESS' || adStatus === 'PREAPPROVED';
        });

        if (reviewAd) {
          adset.effective_status = reviewAd.effective_status || 'PENDING_REVIEW';
        }
        return adset;
      });
    } else {
      throw new Error("Missing Campaign ID(s) or Ad Account ID");
    }

    return NextResponse.json({ success: true, adsets: allAdsets });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

// 🌟 មុខងារ POST ឆ្លាតវៃកម្រិតខ្ពស់ ១០០%៖ Auto-Detect Campaign ID & CBO vs ABO Routing
export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await request.json();
    let { campaignId, adsetId, budget, stopTime, name, targetingConfig } = body;
    const accessToken = await getAccessToken(user);

    if (!accessToken) {
      throw new Error("Missing Facebook Access Token");
    }
    if (!campaignId && !adsetId) {
      throw new Error("Missing Campaign ID or Ad Set ID");
    }

    const fbAuthHeaders = { Authorization: `Bearer ${accessToken}` };
    let targetAdSetIds = adsetId ? [adsetId] : [];
    if (targetAdSetIds.length === 0 && campaignId) {
      const adsetRes = await fetch(`https://graph.facebook.com/v24.0/${campaignId}/adsets?fields=id`, { headers: fbAuthHeaders, cache: 'no-store' });
      const adsetData = await adsetRes.json();
      if (adsetData.data) targetAdSetIds = adsetData.data.map((a: any) => a.id);
    }

    if (targetAdSetIds.length === 0) throw new Error("No Ad Sets found to update");

    for (const tId of targetAdSetIds) {
      // 🌟 ១. ទាញយកព័ត៌មាន Ad Set ព្រមទាំង campaign_id និង targeting ដើមផ្ទាល់ពី Facebook Graph API
      const infoRes = await fetch(`https://graph.facebook.com/v24.0/${tId}?fields=daily_budget,lifetime_budget,campaign_id,targeting`, { headers: fbAuthHeaders, cache: 'no-store' });
      const infoData = await infoRes.json();

      if (infoData.error) {
        throw new Error(infoData.error.message);
      }

      // យក Campaign ID ដែលជាប់ជាមួយ Ad Set នោះមកប្រើប្រាស់ផ្ទាល់
      const resolvedCampId = campaignId || infoData.campaign_id;

      // 🌟 ២. ឆែកមើលថាតើ Campaign មេប្រើប្រាស់ CBO ដែរឬទេ (ឆែកតែពេលត្រូវកែ Budget ប៉ុណ្ណោះ កុំឱ្យប៉ះ #613 rate limit)
      let isUsingCBO = false;
      let campLifetime = 0;
      let campDaily = 0;
      const wantsBudgetUpdate = budget !== undefined && budget !== "";

      if (resolvedCampId && wantsBudgetUpdate) {
        const campRes = await fetch(`https://graph.facebook.com/v24.0/${resolvedCampId}?fields=daily_budget,lifetime_budget`, { headers: fbAuthHeaders, cache: 'no-store' });
        const campData = await campRes.json();
        if (!campData.error) {
          campDaily = Number(campData.daily_budget || 0);
          campLifetime = Number(campData.lifetime_budget || 0);
          if (campDaily > 0 || campLifetime > 0) {
            isUsingCBO = true;
          }
        }
      }

      // 🌟 ៣. Update ឈ្មោះ, ពេលវេលា និង Targeting/Placements (Basic + Targeting Update)
      let hasBasicUpdate = false;
      const basicPayload: any = { access_token: accessToken };

      if (name && name.trim() !== "") {
        basicPayload.name = name;
        hasBasicUpdate = true;
      }
      if (stopTime) {
        const dateObj = new Date(stopTime);
        if (!isNaN(dateObj.getTime())) {
          basicPayload.end_time = dateObj.toISOString();
          hasBasicUpdate = true;
        }
      }

      if (targetingConfig && typeof targetingConfig === 'object') {
        const mergedTargeting: any = { ...(infoData.targeting || {}) };
        // Ensure geo_locations exists so Facebook never rejects partial targeting updates
        if (!mergedTargeting.geo_locations) {
          mergedTargeting.geo_locations = { countries: ['KH'] };
        }

        if (targetingConfig.ageMin) {
          mergedTargeting.age_min = Math.max(13, Math.min(65, Number(targetingConfig.ageMin) || 18));
        }
        if (targetingConfig.ageMax) {
          mergedTargeting.age_max = Math.max(13, Math.min(65, Number(targetingConfig.ageMax) || 65));
        }

        if (targetingConfig.gender === 'MALE') {
          mergedTargeting.genders = [1];
        } else if (targetingConfig.gender === 'FEMALE') {
          mergedTargeting.genders = [2];
        } else if (targetingConfig.gender === 'ALL') {
          delete mergedTargeting.genders;
        }

        // Update Interests (Detailed Targeting)
        if (typeof targetingConfig.targeting === 'string') {
          const interestText = targetingConfig.targeting.trim();
          if (interestText === '') {
            delete mergedTargeting.flexible_spec;
            delete mergedTargeting.interests;
          } else {
            const interestNames = interestText.split(',').map((item: string) => item.trim()).filter(Boolean);
            if (interestNames.length > 0) {
              const existingInterests: any[] = [];
              if (Array.isArray(infoData.targeting?.flexible_spec)) {
                infoData.targeting.flexible_spec.forEach((spec: any) => {
                  if (Array.isArray(spec.interests)) existingInterests.push(...spec.interests);
                });
              }
              if (Array.isArray(infoData.targeting?.interests)) {
                existingInterests.push(...infoData.targeting.interests);
              }

              const validInterests: Array<{ id: string; name: string }> = [];
              for (const keyword of interestNames) {
                const matchedExisting = existingInterests.find(
                  (i: any) => String(i.name || '').toLowerCase() === keyword.toLowerCase() && i.id
                );
                if (matchedExisting) {
                  validInterests.push({ id: String(matchedExisting.id), name: matchedExisting.name });
                  continue;
                }
                try {
                  const searchRes = await fetch(
                    `https://graph.facebook.com/v24.0/search?type=adinterest&q=${encodeURIComponent(keyword)}&limit=5`,
                    { headers: fbAuthHeaders, cache: 'no-store' }
                  );
                  const searchData = await searchRes.json();
                  if (searchData?.data?.[0]?.id) {
                    validInterests.push({ id: String(searchData.data[0].id), name: searchData.data[0].name });
                  }
                } catch {
                  // Ignore lookup failure for individual interest keyword
                }
              }

              if (validInterests.length > 0) {
                mergedTargeting.flexible_spec = [{ interests: validInterests }];
                delete mergedTargeting.interests;
              }
            }
          }
        }

        // Update Placements & Device Platforms
        if (targetingConfig.placementType === 'ADVANTAGE') {
          delete mergedTargeting.publisher_platforms;
          delete mergedTargeting.facebook_positions;
          delete mergedTargeting.instagram_positions;
          delete mergedTargeting.messenger_positions;
          delete mergedTargeting.audience_network_positions;
          delete mergedTargeting.device_platforms;
        } else if (targetingConfig.placementType === 'MANUAL') {
          if (targetingConfig.deviceType === 'MOBILE') mergedTargeting.device_platforms = ['mobile'];
          else if (targetingConfig.deviceType === 'DESKTOP') mergedTargeting.device_platforms = ['desktop'];
          else mergedTargeting.device_platforms = ['mobile', 'desktop'];

          const p = targetingConfig.platforms || {};
          const pubPlatforms: string[] = [];
          if (p.facebook) pubPlatforms.push('facebook');
          if (p.instagram) pubPlatforms.push('instagram');
          if (p.audienceNetwork) pubPlatforms.push('audience_network');
          if (p.messenger) pubPlatforms.push('messenger');
          mergedTargeting.publisher_platforms = pubPlatforms.length > 0 ? pubPlatforms : ['facebook'];

          const dp = targetingConfig.detailedPlacements || {};
          const fbPos: string[] = [];
          const igPos: string[] = [];
          const msgPos: string[] = [];
          const anPos: string[] = [];

          if (dp.fb_feed) fbPos.push('feed');
          if (dp.fb_profile) fbPos.push('profile_feed');
          if (dp.fb_marketplace) fbPos.push('marketplace');
          if (dp.fb_right_col) fbPos.push('right_hand_column');
          if (dp.fb_stories) fbPos.push('story');
          if (dp.fb_reels) fbPos.push('facebook_reels');
          if (dp.fb_search) fbPos.push('search');
          if (dp.fb_notifications) fbPos.push('notification');
          if (dp.instream_reels) fbPos.push('instream_video');
          if (dp.fb_reels_ads) fbPos.push('facebook_reels_overlay');

          if (dp.ig_feed) igPos.push('stream');
          if (dp.ig_profile) igPos.push('profile_feed');
          if (dp.ig_explore) { igPos.push('explore'); igPos.push('explore_home'); }
          if (dp.ig_stories) igPos.push('story');
          if (dp.ig_reels) igPos.push('reels');
          if (dp.ig_search) igPos.push('search');

          if (p.messenger) msgPos.push('messenger_home');
          if (dp.msg_stories) msgPos.push('story');

          if (dp.an_native) anPos.push('classic');
          if (dp.an_rewarded) anPos.push('rewarded_video');

          if (mergedTargeting.publisher_platforms.includes('facebook') && fbPos.length > 0) {
            mergedTargeting.facebook_positions = fbPos;
          } else {
            delete mergedTargeting.facebook_positions;
          }
          if (mergedTargeting.publisher_platforms.includes('instagram') && igPos.length > 0) {
            mergedTargeting.instagram_positions = igPos;
          } else {
            delete mergedTargeting.instagram_positions;
          }
          if (mergedTargeting.publisher_platforms.includes('messenger') && msgPos.length > 0) {
            mergedTargeting.messenger_positions = msgPos;
          } else {
            delete mergedTargeting.messenger_positions;
          }
          if (mergedTargeting.publisher_platforms.includes('audience_network') && anPos.length > 0) {
            mergedTargeting.audience_network_positions = anPos;
          } else {
            delete mergedTargeting.audience_network_positions;
          }
        }

        basicPayload.targeting = mergedTargeting;
        hasBasicUpdate = true;
      }

      if (hasBasicUpdate) {
        const upRes = await fetch(`https://graph.facebook.com/v24.0/${tId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(basicPayload)
        });
        const upData = await upRes.json();
        if (upData.error) {
          const errMsg = upData.error.error_user_msg || upData.error.message;
          throw new Error(`[Update Ad Set Failed]: ${errMsg}`);
        }
      }

      // 🌟 ៤. កែប្រែថវិកា (Smart Routing: CBO vs ABO 100%)
      if (budget !== undefined && budget !== "") {
        const budgetCents = Math.round(Number(budget) * 100);

        if (isUsingCBO && resolvedCampId) {
          // 👉 បើជា CBO គឺបង្វែរថវិកាទៅកែនៅកម្រិត Campaign មេភ្លាម
          const campPayload: any = { access_token: accessToken };
          if (campLifetime > 0) {
            campPayload.lifetime_budget = budgetCents;
          } else {
            campPayload.daily_budget = budgetCents;
          }

          const cboRes = await fetch(`https://graph.facebook.com/v24.0/${resolvedCampId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(campPayload)
          });
          const cboData = await cboRes.json();
          if (cboData.error) throw new Error(`[CBO Budget Failed]: ${cboData.error.message}`);
          
        } else {
          // 👉 បើជា ABO គឺ Update ថវិកាផ្ទាល់លើ Ad Set ហ្នឹង (គាំទ្រទាំង Daily $5)
          const aboPayload: any = { access_token: accessToken };
          const adsetLifetime = Number(infoData.lifetime_budget || 0);

          if (adsetLifetime > 0) {
            aboPayload.lifetime_budget = budgetCents;
          } else {
            aboPayload.daily_budget = budgetCents;
          }

          const aboRes = await fetch(`https://graph.facebook.com/v24.0/${tId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(aboPayload)
          });
          const aboData = await aboRes.json();
          if (aboData.error) throw new Error(`[Ad Set Budget Failed]: ${aboData.error.message}`);
        }
      }
    }
    
    return NextResponse.json({ success: true, message: "Ad Set updated successfully" });
  } catch (error: any) {
    console.error("AdSet Update API Error:", error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function PUT(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await request.json();
    const { id, status } = body;
    const accessToken = await getAccessToken(user);
    const safeId = sanitizeFbId(id);

    if (!accessToken) throw new Error("Missing Facebook Access Token");
    if (!safeId || !status) throw new Error("Missing or invalid Ad Set ID or Status");

    const res = await fetch(`https://graph.facebook.com/v24.0/${safeId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, access_token: accessToken })
    });

    const data = await res.json();
    if (data.error) throw new Error(data.error.message);

    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}