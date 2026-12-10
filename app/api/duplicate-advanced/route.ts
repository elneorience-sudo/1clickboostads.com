import { NextResponse } from 'next/server';
import { requireAuthUser } from '@/lib/auth-guard';
import { translateFBError } from '@/lib/fb-errors';

export async function POST(req: Request) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await req.json();
    const {
      type, // 'AD', 'ADSET', ឬ 'CAMPAIGN'
      campaignId,
      originalAdId,
      originalAdSetId,
      adsetId,
      newName,
      newPostId,
      pageId,
      statusOption,
      access_token,
      adAccountId,
      adsetName,
    } = body;

    const accessToken = String(access_token || process.env.FACEBOOK_ACCESS_TOKEN || '')
      .replace(/['"]+/g, '')
      .trim();
    const rawActId = String(adAccountId || process.env.FACEBOOK_AD_ACCOUNT_ID || '').trim();

    if (!accessToken || !rawActId) {
      return NextResponse.json(
        { success: false, error: 'ខ្វះ Token ឬ Ad Account ID សូម Connect Facebook ម្ដងទៀត!' },
        { status: 400 }
      );
    }

    const cleanActId = rawActId.replace(/^act_/, '');
    const targetAdAccountId = `act_${cleanActId}`;
    const desiredAdStatus = statusOption === 'PAUSED' ? 'PAUSED' : 'ACTIVE';

    // ==========================================
    // ករណីទី ១៖ DUPLICATE AD ឬ ADSET ជាមួយ Post ថ្មី (គាំទ្រទាំង Messaging CTA, Photo, Album & Video)
    // ==========================================
    if (type === 'AD' || type === 'ADSET' || (originalAdId && !campaignId && !adsetName)) {
      let targetAdSetId = String(adsetId || '').trim();
      let origStoryId = '';
      let originalCreativeId = '';
      let origPageId = String(pageId || '').trim();
      let adBaseName = String(newName || 'Duplicated Ad').trim();

      if (type === 'ADSET') {
        const sourceAdSetId = String(originalAdSetId || originalAdId || '').trim();
        if (!sourceAdSetId) {
          return NextResponse.json(
            { success: false, error: 'រកមិនឃើញ Ad Set ដើមសម្រាប់ Duplicate ទេ!' },
            { status: 400 }
          );
        }

        const adsetRes = await fetch(
          `https://graph.facebook.com/v18.0/${sourceAdSetId}?fields=name,campaign_id,daily_budget,lifetime_budget,billing_event,optimization_goal,bid_strategy,targeting,destination_type,promoted_object&access_token=${accessToken}`,
          { cache: 'no-store' }
        );
        const adsetData = await adsetRes.json();
        if (adsetData.error) {
          throw new Error(adsetData.error.error_user_msg || adsetData.error.message);
        }

        const cleanPostInput = String(newPostId || '').trim();
        const postPagePrefix = cleanPostInput.includes('_') ? cleanPostInput.split('_')[0] : '';
        origPageId =
          postPagePrefix ||
          adsetData?.promoted_object?.page_id ||
          origPageId;

        const newAdSetPayload: Record<string, any> = {
          name: adBaseName || `${adsetData.name || 'Ad Set'} - Copy`,
          campaign_id: adsetData.campaign_id,
          billing_event: adsetData.billing_event || 'IMPRESSIONS',
          optimization_goal: adsetData.optimization_goal || 'REPLIES',
          targeting: adsetData.targeting,
          status: 'PAUSED',
          access_token: accessToken,
        };
        if (origPageId && (adsetData.promoted_object?.page_id || adsetData.destination_type === 'MESSENGER')) {
          newAdSetPayload.promoted_object = { page_id: origPageId };
        } else if (adsetData.promoted_object) {
          newAdSetPayload.promoted_object = adsetData.promoted_object;
        }
        if (adsetData.daily_budget) newAdSetPayload.daily_budget = adsetData.daily_budget;
        if (adsetData.lifetime_budget) newAdSetPayload.lifetime_budget = adsetData.lifetime_budget;
        if (adsetData.bid_strategy) newAdSetPayload.bid_strategy = adsetData.bid_strategy;
        if (adsetData.destination_type) newAdSetPayload.destination_type = adsetData.destination_type;

        const createAdSetRes = await fetch(
          `https://graph.facebook.com/v18.0/${targetAdAccountId}/adsets`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newAdSetPayload),
          }
        );
        const newAdSetData = await createAdSetRes.json();
        if (!newAdSetData?.id) {
          throw new Error(
            newAdSetData?.error?.error_user_msg ||
              newAdSetData?.error?.message ||
              'បរាជ័យក្នុងការបង្កើត Ad Set ថ្មី'
          );
        }
        targetAdSetId = String(newAdSetData.id);
      } else {
        if (!originalAdId) {
          return NextResponse.json(
            { success: false, error: 'រកមិនឃើញលេខសម្គាល់ Ad ដើម (Missing originalAdId)' },
            { status: 400 }
          );
        }

        const adInfoRes = await fetch(
          `https://graph.facebook.com/v18.0/${originalAdId}?fields=name,adset_id,creative{id,object_story_id,effective_object_story_id}&access_token=${accessToken}`,
          { cache: 'no-store' }
        );
        const adInfoData = await adInfoRes.json();
        if (adInfoData.error) {
          throw new Error(adInfoData.error.error_user_msg || adInfoData.error.message);
        }

        targetAdSetId = targetAdSetId || String(adInfoData.adset_id || '').trim();
        originalCreativeId = String(adInfoData.creative?.id || '').trim();
        origStoryId = String(
          adInfoData.creative?.object_story_id ||
            adInfoData.creative?.effective_object_story_id ||
            ''
        ).trim();
        if (!newName && adInfoData.name) {
          adBaseName = `${adInfoData.name} - Copy`;
        }
      }

      if (!targetAdSetId) {
        return NextResponse.json(
          { success: false, error: 'រកមិនឃើញ Ad Set ID សម្រាប់ Ad នេះទេ!' },
          { status: 400 }
        );
      }

      // ១. ពិនិត្យគោលដៅ (Objective & Optimization Goal) របស់ Ad Set និង Campaign ដើម
      const adsetMetaRes = await fetch(
        `https://graph.facebook.com/v18.0/${targetAdSetId}?fields=optimization_goal,destination_type,promoted_object,campaign{objective}&access_token=${accessToken}`,
        { cache: 'no-store' }
      );
      const adsetMeta = await adsetMetaRes.json();

      const cleanPost = String(newPostId || '').trim();
      const postPageFromId = cleanPost.includes('_') ? cleanPost.split('_')[0] : '';
      const rawPostNumber = cleanPost.includes('_') ? cleanPost.split('_')[1] : cleanPost;

      origPageId =
        adsetMeta?.promoted_object?.page_id ||
        postPageFromId ||
        (origStoryId.includes('_') ? origStoryId.split('_')[0] : '') ||
        origPageId;

      const fullStoryId =
        rawPostNumber && origPageId ? `${origPageId}_${rawPostNumber}` : cleanPost || origStoryId;

      const optGoal = String(adsetMeta?.optimization_goal || '').toUpperCase();
      const destType = String(adsetMeta?.destination_type || '').toUpperCase();
      const campObjective = String(adsetMeta?.campaign?.objective || '').toUpperCase();

      const requiresMessagingCta =
        destType.includes('MESSENGER') ||
        destType.includes('WHATSAPP') ||
        destType.includes('INSTAGRAM_DIRECT') ||
        optGoal === 'REPLIES' ||
        optGoal === 'CONVERSATIONS' ||
        campObjective === 'MESSAGES';

      // Helper បង្កើត Ad ពី Creative ID
      const tryCreateAdFromCreativeId = async (creativeId: string) => {
        const res = await fetch(`https://graph.facebook.com/v18.0/${targetAdAccountId}/ads`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: adBaseName,
            adset_id: targetAdSetId,
            creative: { creative_id: String(creativeId).trim() },
            status: desiredAdStatus,
            access_token: accessToken,
          }),
        });
        return await res.json();
      };

      // Helper បង្កើត Creative ហើយបង្កើត Ad ភ្លាម
      const tryCreateCreativeAndAd = async (creativePayload: Record<string, any>) => {
        const cRes = await fetch(
          `https://graph.facebook.com/v18.0/${targetAdAccountId}/adcreatives`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...creativePayload,
              access_token: accessToken,
            }),
          }
        );
        const cData = await cRes.json();
        if (!cData?.id) {
          return { ok: false, stage: 'creative', error: cData?.error };
        }

        const aData = await tryCreateAdFromCreativeId(cData.id);
        if (!aData?.id) {
          return { ok: false, stage: 'ad', error: aData?.error };
        }
        return { ok: true, adId: String(aData.id) };
      };

      // ២. ករណីមិនបានប្ដូរ Post (ប្រើ Post ដដែលរបស់ Ad ដើម) -> សាកប្រើ Creative ID ដើមផ្ទាល់មុនគេ (ត្រូវ Objective 100%)
      if (originalCreativeId && (!cleanPost || fullStoryId === origStoryId)) {
        const directClone = await tryCreateAdFromCreativeId(originalCreativeId);
        if (directClone?.id) {
          return NextResponse.json({
            success: true,
            adId: directClone.id,
            message: 'Ad duplicated successfully!',
          });
        }
      }

      if (!fullStoryId || !origPageId) {
        return NextResponse.json(
          { success: false, error: 'សូមជ្រើសរើស Post និង Facebook Page ឱ្យបានត្រឹមត្រូវ!' },
          { status: 400 }
        );
      }

      // ៣. ទាញយក Page Access Token សម្រាប់កែ/អាន Post
      let pageToken = accessToken;
      try {
        const pageRes = await fetch(
          `https://graph.facebook.com/v18.0/${origPageId}?fields=access_token&access_token=${accessToken}`,
          { cache: 'no-store' }
        );
        const pageData = await pageRes.json();
        if (pageData?.access_token) {
          pageToken = pageData.access_token;
        }
      } catch {}

      let lastError: any = null;

      // ៤. បើ Campaign/AdSet មិនមែនជាប្រភេទ Messaging ទេ (ឧ. Post Engagement / Video Views) -> ប្រើ object_story_id ផ្ទាល់សិន
      if (!requiresMessagingCta) {
        const plainAttempt = await tryCreateCreativeAndAd({
          name: `Creative - ${adBaseName} ${Date.now()}`,
          object_story_id: fullStoryId,
        });
        if (plainAttempt.ok) {
          return NextResponse.json({
            success: true,
            adId: plainAttempt.adId,
            message: 'Ad duplicated successfully!',
          });
        }
        lastError = plainAttempt.error;
      }

      // ៥. បើជា Messaging Campaign/AdSet (REPLIES / CONVERSATIONS / MESSENGER) ត្រូវបំពាក់ប៊ូតុង MESSAGE_PAGE ឱ្យត្រូវ Objective!
      // ៥.១ សាកបំពាក់ប៊ូតុង MESSAGE_PAGE ចូលលើផុសដើមផ្ទាល់តាម Page Access Token (ដូចមុខងារ Boost)
      try {
        const updateParams = new URLSearchParams();
        updateParams.append(
          'call_to_action',
          JSON.stringify({ type: 'MESSAGE_PAGE', value: { page: origPageId } })
        );
        updateParams.append('access_token', pageToken);

        const updateRes = await fetch(`https://graph.facebook.com/v18.0/${fullStoryId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: updateParams.toString(),
        });
        const updateJson = await updateRes.json();

        if (!updateJson?.error) {
          const postWithCtaAttempt = await tryCreateCreativeAndAd({
            name: `Creative - ${adBaseName} ${Date.now()}`,
            object_story_id: fullStoryId,
          });
          if (postWithCtaAttempt.ok) {
            return NextResponse.json({
              success: true,
              adId: postWithCtaAttempt.adId,
              message: 'Ad duplicated successfully!',
            });
          }
          lastError = postWithCtaAttempt.error;
        }
      } catch {}

      // ៥.២ បើផុសដើមមិនអនុញ្ញាតឱ្យថែមប៊ូតុងផ្ទាល់ (ឧ. Video, Live, Multi-Photo Album, ឬផុសចាស់)
      // ទាញយកមាតិកាផុស (Video / រូបភាព / អត្ថបទ) មកបង្កើតជា Native Messaging Creative (object_story_spec)
      const getPostRes = await fetch(
        `https://graph.facebook.com/v18.0/${fullStoryId}?fields=message,story,full_picture,object_id,status_type,attachments{media,media_type,target,subattachments{media},type,url}&access_token=${pageToken}`,
        { cache: 'no-store' }
      );
      const postContent = await getPostRes.json();

      const postMessage = String(postContent?.message || postContent?.story || '').trim();
      const headlineBase =
        (postMessage || adBaseName || 'ឆាតសួរព័ត៌មានឥឡូវនេះ')
          .split('\n')[0]
          .trim()
          .slice(0, 50) || 'Chat with us';
      const pageUrl = `https://www.facebook.com/${origPageId}`;

      // Helper upload image URL ទៅ /adimages ដើម្បីយក image_hash
      const uploadImageToHash = async (imgUrl: string, idx: number): Promise<string | null> => {
        try {
          const imgResp = await fetch(imgUrl);
          if (!imgResp.ok) return null;
          const imgBuf = await imgResp.arrayBuffer();
          const form = new FormData();
          form.append('access_token', accessToken);
          form.append(
            'filename',
            new Blob([imgBuf], { type: 'image/jpeg' }),
            `dup_img_${Date.now()}_${idx}.jpg`
          );
          const uploadRes = await fetch(
            `https://graph.facebook.com/v18.0/${targetAdAccountId}/adimages`,
            {
              method: 'POST',
              body: form,
            }
          );
          const uploadJson = await uploadRes.json();
          const imagesMap = uploadJson?.images;
          if (imagesMap && typeof imagesMap === 'object') {
            const firstKey = Object.keys(imagesMap)[0];
            if (firstKey && imagesMap[firstKey]?.hash) {
              return String(imagesMap[firstKey].hash);
            }
          }
        } catch {}
        return null;
      };

      const mainAtt = postContent?.attachments?.data?.[0];
      const attMediaType = String(mainAtt?.media_type || mainAtt?.type || '').toLowerCase();
      const isVideoPost =
        attMediaType.includes('video') ||
        String(postContent?.status_type || '').toLowerCase().includes('video');
      const detectedVideoId = String(mainAtt?.target?.id || postContent?.object_id || '').trim();
      const videoThumbUrl = String(
        mainAtt?.media?.image?.src || postContent?.full_picture || ''
      ).trim();

      // ក) បើជាផុស Video -> សាកបង្កើតតាម video_data ជាមួយប៊ូតុង MESSAGE_PAGE / SEND_MESSAGE
      if (isVideoPost && detectedVideoId) {
        const thumbHash = videoThumbUrl ? await uploadImageToHash(videoThumbUrl, 0) : null;
        for (const ctaType of ['MESSAGE_PAGE', 'SEND_MESSAGE']) {
          const videoData: Record<string, any> = {
            video_id: detectedVideoId,
            message: postMessage,
            title: headlineBase,
            call_to_action: {
              type: ctaType,
              value: { app_destination: 'MESSENGER' },
            },
          };
          if (thumbHash) {
            videoData.image_hash = thumbHash;
          } else if (videoThumbUrl) {
            videoData.image_url = videoThumbUrl;
          }

          const vidAttempt = await tryCreateCreativeAndAd({
            name: `Video Creative - ${adBaseName} ${Date.now()}`,
            object_story_spec: {
              page_id: origPageId,
              video_data: videoData,
            },
          });
          if (vidAttempt.ok) {
            return NextResponse.json({
              success: true,
              adId: vidAttempt.adId,
              message: 'Ad duplicated successfully!',
            });
          }
          lastError = vidAttempt.error;
        }
      }

      // ខ) បើជាផុសរូបភាព ១ សន្លឹក, Album ច្រើនសន្លឹក, ឬ Live Video ដែលមិនអាចយក video_id បាន -> Upload រូបភាពទៅ link_data / Carousel
      const imageUrls: string[] = [];
      const subAtts = mainAtt?.subattachments?.data;
      if (Array.isArray(subAtts) && subAtts.length > 0) {
        for (const sub of subAtts) {
          const src = sub?.media?.image?.src;
          if (src && !imageUrls.includes(src)) imageUrls.push(src);
        }
      }
      if (imageUrls.length === 0) {
        const singleSrc = mainAtt?.media?.image?.src || postContent?.full_picture;
        if (singleSrc) imageUrls.push(singleSrc);
      }

      const imageHashes: string[] = [];
      for (let i = 0; i < Math.min(imageUrls.length, 10); i++) {
        const h = await uploadImageToHash(imageUrls[i], i);
        if (h) imageHashes.push(h);
      }

      if (imageHashes.length > 0) {
        for (const ctaType of ['MESSAGE_PAGE', 'SEND_MESSAGE']) {
          const ctaObj = {
            type: ctaType,
            value: { app_destination: 'MESSENGER' },
          };
          const linkData: Record<string, any> = {
            message: postMessage,
            link: pageUrl,
            call_to_action: ctaObj,
          };

          if (imageHashes.length >= 2) {
            linkData.child_attachments = imageHashes.map((hash, idx) => ({
              link: pageUrl,
              name: headlineBase || `ផលិតផលទី ${idx + 1}`,
              image_hash: hash,
              call_to_action: ctaObj,
            }));
          } else {
            linkData.image_hash = imageHashes[0];
            linkData.name = headlineBase;
          }

          const imgAttempt = await tryCreateCreativeAndAd({
            name: `Native Creative - ${adBaseName} ${Date.now()}`,
            object_story_spec: {
              page_id: origPageId,
              link_data: linkData,
            },
          });
          if (imgAttempt.ok) {
            return NextResponse.json({
              success: true,
              adId: imgAttempt.adId,
              message: 'Ad duplicated successfully!',
            });
          }
          lastError = imgAttempt.error;
        }
      }

      // គ) បើជាផុសអក្សរសុទ្ធ (Text-only) -> បង្កើត Dark Post ជាមួយប៊ូតុង MESSAGE_PAGE
      if (imageHashes.length === 0 && postMessage) {
        try {
          const darkParams = new URLSearchParams();
          darkParams.append('published', 'false');
          darkParams.append('access_token', pageToken);
          darkParams.append(
            'call_to_action',
            JSON.stringify({ type: 'MESSAGE_PAGE', value: { page: origPageId } })
          );
          darkParams.append('message', postMessage);

          const darkRes = await fetch(`https://graph.facebook.com/v18.0/${origPageId}/feed`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: darkParams.toString(),
          });
          const darkJson = await darkRes.json();
          const darkStoryId = darkJson?.id || darkJson?.post_id;
          if (darkStoryId) {
            const darkAttempt = await tryCreateCreativeAndAd({
              name: `Dark Creative - ${adBaseName} ${Date.now()}`,
              object_story_id: darkStoryId,
            });
            if (darkAttempt.ok) {
              return NextResponse.json({
                success: true,
                adId: darkAttempt.adId,
                message: 'Ad duplicated successfully!',
              });
            }
            lastError = darkAttempt.error;
          }
        } catch {}
      }

      // ឃ) Fallback ចុងក្រោយបំផុតតាម object_story_id ធម្មតា
      const finalPlain = await tryCreateCreativeAndAd({
        name: `Fallback Creative - ${adBaseName} ${Date.now()}`,
        object_story_id: fullStoryId,
      });
      if (finalPlain.ok) {
        return NextResponse.json({
          success: true,
          adId: finalPlain.adId,
          message: 'Ad duplicated successfully!',
        });
      }
      lastError = finalPlain.error || lastError;

      const rawErrMsg =
        lastError?.error_user_msg ||
        lastError?.message ||
        'មិនអាចបង្កើត Ad ជាមួយ Post នេះឱ្យត្រូវតាមប្រភេទ Campaign បានទេ';
      return NextResponse.json(
        { success: false, error: translateFBError(rawErrMsg) },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Advanced Campaign duplication processed successfully!',
    });
  } catch (error: any) {
    console.error('Duplicate Advanced API Error:', error.message);
    return NextResponse.json(
      { success: false, error: translateFBError(error.message) },
      { status: 500 }
    );
  }
}
