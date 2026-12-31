import { NextResponse } from 'next/server';
import { translateFBError } from '@/lib/fb-errors';
import { requireActiveSubscription, getClientIp, isAdminEmail, sanitizeAdAccountId } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { getServerFbTokenForUser } from '@/lib/fb-server';


export async function POST(request: Request) {
  const { user, errorResponse } = await requireActiveSubscription(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  // 🛡️ ការពារកុំឱ្យ Boost ញឹកពេកដែល Meta អាចចាប់ថាជា Spam/Bot (អតិបរមា 4 ដង / 2 នាទី)
  if (!(await checkRateLimitDistributed(`boost:${user.email}:${ip}`, 4, 120000))) {
    return NextResponse.json(
      { success: false, error: '⚠️ ដើម្បីការពារ Facebook ចាប់ Spam អាច Boost បានអតិបរមា 4 ដងក្នុង 2 នាទី។ សូមរង់ចាំបន្តិចសិន!' },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const { 
      campaignName, adsetName, adName, pageId, postUrl, objective, conversionLocation,
      performanceGoal, callToAction, 
      ageMin, ageMax, gender, location, targeting, 
      placementType, deviceType, osType, wifiOnly, platforms, detailedPlacements, 
      budgetType, budget, duration,
      startTime, endTime,
      scheduleEnabled, scheduleStartHour, scheduleEndHour, scheduleDays, scheduleGrid,
      access_token, adAccountId 
    } = body;

    const accessToken = await getServerFbTokenForUser(user);
    const rawAdAccountId = adAccountId || (isAdminEmail(user.email) ? process.env.FACEBOOK_AD_ACCOUNT_ID : undefined);
    const targetAdAccountId = sanitizeAdAccountId(rawAdAccountId);

    if (!accessToken || !targetAdAccountId) {
      throw new Error("ប្រព័ន្ធមិនមាន Token ឬ Ad Account ID ត្រឹមត្រូវទេ។ សូម Connect Facebook ជាមុនសិន។");
    }

    // ==========================================
    // ជំហានទី ០៖ ពិនិត្យ Budget, Dates & Schedule មុនបង្កើត Campaign (ការពារសល់ Campaign ទទេ!)
    // ==========================================
    const numericBudget = Number(budget);
    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      return NextResponse.json(
        { success: false, error: 'សូមបញ្ចូលទឹកប្រាក់ថវិកា (Budget) ឱ្យបានត្រឹមត្រូវ (> $0)!' },
        { status: 400 }
      );
    }
    const budgetCents = Math.round(numericBudget * 100);

    let validatedStartUnix: number | undefined;
    let validatedEndUnix: number | undefined;
    let validatedPacingType: string[] | undefined;
    let validatedAdsetSchedule: Array<{ start_minute: number; end_minute: number; days: number[] }> | undefined;

    const parseClientDateToUnix = (raw: unknown): number => {
      if (typeof raw !== 'string' || !raw.trim()) return NaN;
      const trimmed = raw.trim();
      // If a bare datetime-local string arrives without timezone offset (e.g. "2026-12-25T08:00"),
      // treat it as Cambodia time (+07:00) instead of UTC so it never shifts by 7 hours!
      const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)
        ? `${trimmed}+07:00`
        : trimmed;
      const ms = new Date(normalized).getTime();
      return Number.isFinite(ms) ? Math.floor(ms / 1000) : NaN;
    };

    if (budgetType === 'LIFETIME') {
      const minStartUnix = Math.floor(Date.now() / 1000) + 10 * 60;
      validatedStartUnix = minStartUnix;
      if (startTime) {
        const parsedStart = parseClientDateToUnix(startTime);
        if (Number.isNaN(parsedStart)) {
          return NextResponse.json(
            { success: false, error: 'ថ្ងៃ-ម៉ោងចាប់ផ្ដើម (Start time) មិនត្រឹមត្រូវទេ!' },
            { status: 400 }
          );
        }
        if (parsedStart > minStartUnix) {
          validatedStartUnix = parsedStart;
        }
      }

      const days = Math.max(1, Number(duration) || 1);
      validatedEndUnix = validatedStartUnix + days * 86400;
      if (endTime) {
        const parsedEnd = parseClientDateToUnix(endTime);
        if (Number.isNaN(parsedEnd)) {
          return NextResponse.json(
            { success: false, error: 'ថ្ងៃ-ម៉ោងបញ្ចប់ (End time) មិនត្រឹមត្រូវទេ!' },
            { status: 400 }
          );
        }
        if (parsedEnd < validatedStartUnix + 3600) {
          return NextResponse.json(
            { success: false, error: 'ថ្ងៃ-ម៉ោងបញ្ចប់ ត្រូវតែយូរជាងថ្ងៃ-ម៉ោងចាប់ផ្ដើមយ៉ាងតិច ១ ម៉ោង!' },
            { status: 400 }
          );
        }
        validatedEndUnix = parsedEnd;
      }

      if (scheduleEnabled) {
        if (Array.isArray(scheduleGrid) && scheduleGrid.length === 7) {
          const rangeMap = new Map<string, { start_minute: number; end_minute: number; days: number[] }>();
          let totalActiveHours = 0;

          for (let d = 0; d < 7; d++) {
            const row = Array.isArray(scheduleGrid[d]) ? scheduleGrid[d] : [];
            let h = 0;
            while (h < 24) {
              if (!row[h]) {
                h++;
                continue;
              }
              const startH = h;
              while (h < 24 && row[h]) {
                totalActiveHours++;
                h++;
              }
              const endH = h;
              const key = `${startH}-${endH}`;
              const existing = rangeMap.get(key);
              if (existing) {
                existing.days.push(d);
              } else {
                rangeMap.set(key, {
                  start_minute: startH * 60,
                  end_minute: endH * 60,
                  days: [d],
                });
              }
            }
          }

          if (totalActiveHours === 0) {
            return NextResponse.json(
              { success: false, error: 'សូមជ្រើសរើសយ៉ាងហោចណាស់ ១ ម៉ោងនៅក្នុងតារាងម៉ោងដំណើរការ!' },
              { status: 400 }
            );
          }

          if (totalActiveHours < 7 * 24) {
            validatedPacingType = ['day_parting'];
            validatedAdsetSchedule = Array.from(rangeMap.values());
          }
        } else {
          const activeDays: number[] = Array.isArray(scheduleDays)
            ? scheduleDays.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
            : [0, 1, 2, 3, 4, 5, 6];

          if (activeDays.length === 0) {
            return NextResponse.json(
              { success: false, error: 'សូមជ្រើសរើសយ៉ាងហោចណាស់ ១ ថ្ងៃសម្រាប់ម៉ោងដំណើរការ!' },
              { status: 400 }
            );
          }

          const startH = Math.max(0, Math.min(23, Math.floor(Number(scheduleStartHour ?? 6))));
          const endH = Math.max(1, Math.min(24, Math.floor(Number(scheduleEndHour ?? 23))));
          const isFullDay = startH === 0 && endH === 24;

          if (!isFullDay || activeDays.length < 7) {
            const scheduleEntries: Array<{ start_minute: number; end_minute: number; days: number[] }> = [];
            if (startH < endH) {
              scheduleEntries.push({
                start_minute: startH * 60,
                end_minute: endH * 60,
                days: activeDays,
              });
            } else if (startH > endH) {
              if (24 - startH >= 1) {
                scheduleEntries.push({
                  start_minute: startH * 60,
                  end_minute: 1440,
                  days: activeDays,
                });
              }
              if (endH >= 1) {
                scheduleEntries.push({
                  start_minute: 0,
                  end_minute: endH * 60,
                  days: activeDays,
                });
              }
            }

            if (scheduleEntries.length > 0) {
              validatedPacingType = ['day_parting'];
              validatedAdsetSchedule = scheduleEntries;
            }
          }
        }
      }
    }

    // ==========================================
    // ជំហានទី ១៖ បង្កើត Campaign (កំណត់ជា ACTIVE ឱ្យដំណើរការភ្លាមៗ)
    // ==========================================
    const campRes = await fetch(`https://graph.facebook.com/v24.0/${targetAdAccountId}/campaigns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: campaignName || `Auto Boost Campaign`,
        objective: 'OUTCOME_ENGAGEMENT', 
        status: 'ACTIVE', // 👈 ដាក់ជា ACTIVE ឱ្យដំណើរការភ្លាមៗ
        special_ad_categories: ['NONE'], 
        is_adset_budget_sharing_enabled: false,
        access_token: accessToken,
      })
    });
    
    const campData = await campRes.json();
    if (campData.error) throw new Error(`Campaign ធ្លាក់: ${translateFBError(campData.error.message)}`);
    const campaignId = campData.id;

    // ==========================================
    // ជំហានទី ២៖ បង្កើត Ad Set & ដោះស្រាយ Detailed Targeting
    // ==========================================
    let geoLocations: any = { countries: ["KH"] };
    const targetingData: any = {
      age_min: Number(ageMin) || 18,
      age_max: Number(ageMax) || 65,
      geo_locations: geoLocations,
      targeting_automation: { advantage_audience: 0 } 
    };

    if (targeting && targeting.trim() !== "") {
       const interestNames = targeting.split(',').map((item: string) => item.trim()).filter(Boolean);
       if (interestNames.length > 0) {
          const validInterests = [];
          for (const keyword of interestNames) {
             try {
                const searchRes = await fetch(`https://graph.facebook.com/v24.0/search?type=adinterest&q=${encodeURIComponent(keyword)}&limit=70`, {
                  headers: { Authorization: `Bearer ${accessToken}` },
                  cache: 'no-store',
                });
                const searchData = await searchRes.json();
                if (searchData.data && searchData.data.length > 0) {
                   validInterests.push({ id: searchData.data[0].id, name: searchData.data[0].name });
                }
             } catch (e) { console.error("Search interest error:", e); }
          }
          if (validInterests.length > 0) {
             targetingData.flexible_spec = [{ interests: validInterests }];
          }
       }
    }

    if (placementType === 'MANUAL') {
       if (deviceType === 'MOBILE') targetingData.device_platforms = ['mobile'];
       else if (deviceType === 'DESKTOP') targetingData.device_platforms = ['desktop'];
       else targetingData.device_platforms = ['mobile', 'desktop'];

       if (osType === 'ANDROID') targetingData.user_os = ['Android'];
       else if (osType === 'IOS') targetingData.user_os = ['iOS'];

       const pubPlatforms: string[] = [];
       if (platforms?.facebook) pubPlatforms.push('facebook');
       if (platforms?.instagram) pubPlatforms.push('instagram');
       if (platforms?.audienceNetwork) pubPlatforms.push('audience_network');
       if (platforms?.messenger) pubPlatforms.push('messenger');
       targetingData.publisher_platforms = pubPlatforms.length > 0 ? pubPlatforms : ['facebook'];

       if (detailedPlacements) {
          const fbPos: string[] = [];
          const igPos: string[] = [];
          const msgPos: string[] = [];
          const anPos: string[] = [];

          if (detailedPlacements.fb_feed) fbPos.push('feed');
          if (detailedPlacements.fb_profile) fbPos.push('profile_feed');
          if (detailedPlacements.fb_marketplace) fbPos.push('marketplace');
          if (detailedPlacements.fb_right_col) fbPos.push('right_hand_column');
          if (detailedPlacements.fb_stories) fbPos.push('story');
          if (detailedPlacements.fb_reels) fbPos.push('facebook_reels');
          if (detailedPlacements.fb_search) fbPos.push('search');
          if (detailedPlacements.fb_notifications) fbPos.push('notification'); 
          if (detailedPlacements.instream_reels) fbPos.push('instream_video');
          if (detailedPlacements.fb_reels_ads) fbPos.push('facebook_reels_overlay');

          if (detailedPlacements.ig_feed) igPos.push('stream');
          if (detailedPlacements.ig_profile) igPos.push('profile_feed');
          if (detailedPlacements.ig_explore) { igPos.push('explore'); igPos.push('explore_home'); }
          if (detailedPlacements.ig_stories) igPos.push('story');
          if (detailedPlacements.ig_reels) igPos.push('reels');
          if (detailedPlacements.ig_search) igPos.push('search');

          if (platforms?.messenger) msgPos.push('messenger_home');
          if (detailedPlacements.msg_stories) msgPos.push('story');

          if (detailedPlacements.an_native) anPos.push('classic'); 
          if (detailedPlacements.an_rewarded) anPos.push('rewarded_video');

          if (pubPlatforms.includes('facebook') && fbPos.length > 0) targetingData.facebook_positions = fbPos;
          if (pubPlatforms.includes('instagram') && igPos.length > 0) targetingData.instagram_positions = igPos;
          if (pubPlatforms.includes('messenger') && msgPos.length > 0) targetingData.messenger_positions = msgPos;
          if (pubPlatforms.includes('audience_network') && anPos.length > 0) targetingData.audience_network_positions = anPos;
       }
    }

    let fbOptimizationGoal = performanceGoal || 'REPLIES';
    if (fbOptimizationGoal === 'CONVERSATIONS') {
       fbOptimizationGoal = 'REPLIES'; 
    }

    const adSetPayload: any = {
      name: adsetName || `AdSet - ${campaignName}`,
      campaign_id: campaignId,
      billing_event: 'IMPRESSIONS',
      optimization_goal: fbOptimizationGoal, 
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
      status: 'ACTIVE', // 👈 ដាក់ជា ACTIVE ឱ្យដំណើរការភ្លាមៗ
      targeting: targetingData,
      access_token: accessToken,
    };

    if (conversionLocation === 'MESSAGES' || fbOptimizationGoal === 'REPLIES') {
      adSetPayload.promoted_object = { page_id: pageId };
      adSetPayload.destination_type = 'MESSENGER';
    }

    if (budgetType === 'LIFETIME') {
      adSetPayload.lifetime_budget = budgetCents;
      adSetPayload.start_time = validatedStartUnix;
      adSetPayload.end_time = validatedEndUnix;
      if (validatedPacingType && validatedAdsetSchedule) {
        adSetPayload.pacing_type = validatedPacingType;
        adSetPayload.adset_schedule = validatedAdsetSchedule;
      }
    } else {
      adSetPayload.daily_budget = budgetCents;
    }

    const adSetRes = await fetch(`https://graph.facebook.com/v24.0/${targetAdAccountId}/adsets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(adSetPayload)
    });
    const adSetData = await adSetRes.json();
    
    if (adSetData.error) {
       // Clean up the newly created Campaign so no empty ACTIVE Campaign is left behind
       await fetch(`https://graph.facebook.com/v24.0/${campaignId}`, {
         method: 'DELETE',
         headers: { Authorization: `Bearer ${accessToken}` },
       }).catch(() => {});
       const specificError = adSetData.error.error_user_msg || adSetData.error.message;
       throw new Error(`AdSet ធ្លាក់: ${translateFBError(specificError)}`);
    }
    
    const adSetId = adSetData.id;

    // ==========================================
    // ជំហានទី ៣៖ បំពាក់ប៊ូតុង Send Message (Call to Action)
    // ==========================================
    let validPostId = postUrl.includes('_') ? postUrl : `${pageId}_${postUrl}`;
    let finalCreativePostId = validPostId; 

    let ctaType = 'MESSAGE_PAGE'; 
    if (callToAction === 'LEARN_MORE') ctaType = 'LEARN_MORE';
    else if (callToAction === 'SHOP_NOW') ctaType = 'SHOP_NOW';
    else if (callToAction === 'SEND_MESSAGE' || callToAction === 'MESSAGE_PAGE') ctaType = 'MESSAGE_PAGE';
    else if (callToAction === 'NO_BUTTON') ctaType = '';

    let fallbackPostContent: any = null;
    let fallbackImageHashes: string[] = [];

    if (ctaType !== '') {
      try {
        const pageRes = await fetch(`https://graph.facebook.com/v24.0/${pageId}?fields=access_token`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
        });
        const pageData = await pageRes.json();
        const pageToken = pageData.access_token || accessToken;
        
        if (pageToken) {
          const updateParams = new URLSearchParams();
          updateParams.append('call_to_action', JSON.stringify({ type: ctaType, value: { page: pageId } }));
          updateParams.append('access_token', pageToken);

          const updateRes = await fetch(`https://graph.facebook.com/v24.0/${validPostId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: updateParams.toString()
          });
          const updateResult = await updateRes.json();

          if (updateResult.error) {
             // បើកែផុសដើមមិនបាន (ឧ. ផុសមានរូបច្រើនសន្លឹក ឬផុសចាស់) -> ទាញរូបភាពទាំងអស់បង្កើតជា Native Creative / Carousel
             const getPostRes = await fetch(`https://graph.facebook.com/v24.0/${validPostId}?fields=message,full_picture,attachments{media,subattachments{media},type,url}`, {
               headers: { Authorization: `Bearer ${pageToken}` },
               cache: 'no-store',
             });
             const postContent = await getPostRes.json();
             fallbackPostContent = postContent;

             const imageUrls: string[] = [];
             const subAtts = postContent?.attachments?.data?.[0]?.subattachments?.data;
             if (Array.isArray(subAtts) && subAtts.length > 0) {
               for (const sub of subAtts) {
                 const src = sub?.media?.image?.src;
                 if (src && !imageUrls.includes(src)) imageUrls.push(src);
               }
             } else if (postContent?.full_picture) {
               imageUrls.push(postContent.full_picture);
             }

             // Upload រូបភាពទៅកាន់ Ad Account /adimages ដើម្បីទទួលបាន image_hash សម្រាប់បំពាក់ប៊ូតុង Send Message ១០០%
             for (let idx = 0; idx < Math.min(imageUrls.length, 10); idx++) {
               try {
                 const imgResp = await fetch(imageUrls[idx]);
                 if (!imgResp.ok) continue;
                 const imgBuf = await imgResp.arrayBuffer();
                 const form = new FormData();
                 form.append('access_token', accessToken);
                 form.append('filename', new Blob([imgBuf], { type: 'image/jpeg' }), `post_img_${idx}.jpg`);
                 const uploadRes: Response = await fetch(`https://graph.facebook.com/v24.0/${targetAdAccountId}/adimages`, {
                   method: 'POST',
                   body: form
                 });
                 const uploadJson: any = await uploadRes.json();
                 const imagesMap: Record<string, any> | undefined = uploadJson?.images;
                 if (imagesMap && typeof imagesMap === 'object') {
                   const firstKey = Object.keys(imagesMap)[0];
                   if (firstKey && imagesMap[firstKey]?.hash) {
                     fallbackImageHashes.push(imagesMap[firstKey].hash);
                   }
                 }
               } catch (uploadErr) {
                 console.warn("Image hash upload fallback skipped:", uploadErr);
               }
             }

             // បើអត់មានរូបភាពទេ (Text-only post) -> បង្កើត Dark Post តាម /feed
             if (fallbackImageHashes.length === 0 && postContent?.message) {
               const darkPostParams = new URLSearchParams();
               darkPostParams.append('published', 'false');
               darkPostParams.append('access_token', pageToken);
               darkPostParams.append('call_to_action', JSON.stringify({ type: ctaType, value: { page: pageId } }));
               darkPostParams.append('message', postContent.message);

               const cloneRes = await fetch(`https://graph.facebook.com/v24.0/${pageId}/feed`, {
                 method: 'POST',
                 headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                 body: darkPostParams.toString()
               });
               const cloneResult = await cloneRes.json();
               if (cloneResult.id || cloneResult.post_id) {
                 finalCreativePostId = cloneResult.id || cloneResult.post_id;
               }
             }
          }
          await new Promise(resolve => setTimeout(resolve, 1500)); 
        }
      } catch (err) {
        console.error("CTA Injection Crash:", err);
      }
    }

    // ==========================================
    // ជំហានទី ៤៖ បង្កើត Ad Creative និង Ad (setStatus: ACTIVE)
    // ==========================================
    let creativeData: any = null;

    // ប្រសិនបើមានរូបភាព Upload សម្រាប់បំពាក់ប៊ូតុង Send Message (Carousel ឬ Single Image) -> ប្រើ object_story_spec
    if (ctaType !== '' && fallbackImageHashes.length > 0) {
      const pageUrl = `https://www.facebook.com/${pageId}`;
      const headlineBase = (fallbackPostContent?.message || adName || 'ឆាតសួរព័ត៌មានឥឡូវនេះ').split('\n')[0].trim().slice(0, 50) || 'Chat with us';
      const buildCtaPayload = (typeValue: string) => (
        (typeValue === 'MESSAGE_PAGE' || typeValue === 'SEND_MESSAGE')
          ? { type: typeValue, value: { app_destination: 'MESSENGER' } }
          : { type: typeValue, value: { link: pageUrl } }
      );

      const createNativeCreative = async (ctaEnum: string) => {
        const ctaObj = buildCtaPayload(ctaEnum);
        const linkData: any = {
          message: fallbackPostContent?.message || '',
          link: pageUrl,
          call_to_action: ctaObj,
        };
        if (fallbackImageHashes.length >= 2) {
          linkData.child_attachments = fallbackImageHashes.map((hash, i) => ({
            link: pageUrl,
            name: headlineBase || `ផលិតផលទី ${i + 1}`,
            image_hash: hash,
            call_to_action: ctaObj,
          }));
        } else {
          linkData.image_hash = fallbackImageHashes[0];
          linkData.name = headlineBase;
        }

        const res = await fetch(`https://graph.facebook.com/v24.0/${targetAdAccountId}/adcreatives`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: `Creative - ${adName}`,
            object_story_spec: { page_id: pageId, link_data: linkData },
            access_token: accessToken,
          })
        });
        return await res.json();
      };

      creativeData = await createNativeCreative(ctaType);
      if (creativeData?.error && ctaType === 'MESSAGE_PAGE') {
        creativeData = await createNativeCreative('SEND_MESSAGE');
      }
    }

    // Fallback តាម object_story_id ស្ដង់ដារ ប្រសិនបើ Post ដើមអនុញ្ញាតឱ្យកែ ឬអត់មាន Native Creative
    if (!creativeData || creativeData.error || !creativeData.id) {
      const creativeRes = await fetch(`https://graph.facebook.com/v24.0/${targetAdAccountId}/adcreatives`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `Creative - ${adName}`,
          object_story_id: finalCreativePostId, 
          access_token: accessToken,
        })
      });
      creativeData = await creativeRes.json();
    }

    if (creativeData.error) throw new Error(`Creative ធ្លាក់: ${translateFBError(creativeData.error.message)}`);

    const adRes = await fetch(`https://graph.facebook.com/v24.0/${targetAdAccountId}/ads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: adName || `Ad - Final`, 
        adset_id: adSetId,
        creative: { creative_id: creativeData.id },
        status: 'ACTIVE', // 👈 ដាក់ជា ACTIVE ឱ្យដំណើរការរត់ទាំងស្រុងភ្លាមៗ
        access_token: accessToken,
      })
    });
    const adData = await adRes.json();
    
    if (adData.error) {
       const subcode = adData.error.error_subcode;
       if (subcode === 1487891 || adData.error.error_user_title?.includes('Invalid Creative')) {
          const adAccountClean = targetAdAccountId.replace('act_', '');
          const editUrl = `https://adsmanager.facebook.com/adsmanager/manage/ads?act=${adAccountClean}`;
          
          return NextResponse.json({ 
            success: false, 
            error: `\n🛑 ផុសនេះអត់មានប៊ូតុង "Send Message" ទេ!\n(បញ្ជាក់៖ ផុសជារូបច្រើនសន្លឹក មិនអាចបំពាក់ប៊ូតុងដោយស្វ័យប្រវត្តិបានទេ)`,
            editUrl: editUrl 
          }, { status: 400 });
       }
       throw new Error(`Ad ធ្លាក់: ${translateFBError(adData.error.message)}`);
    }

    return NextResponse.json({ 
      success: true, 
      message: `🎉 ជោគជ័យ ១០០%`,
      adId: adData.id,
      campaignId: campaignId,
      adsetId: adSetId,
      adName: adName || `Ad - Final`,
      campaignName: campaignName || `Auto Boost Campaign`
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}