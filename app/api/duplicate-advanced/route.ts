import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp, isAdminEmail, sanitizeAdAccountId } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { translateFBError } from '@/lib/fb-errors';
import { getServerFbTokenForUser } from '@/lib/fb-server';

export async function POST(req: Request) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(req);
  if (!(await checkRateLimitDistributed(`dup-adv:${user.email}:${ip}`, 5, 120000))) {
    return NextResponse.json(
      { success: false, error: '⚠️ ដើម្បីការពារ Facebook ចាប់ Spam អាច Duplicate បានអតិបរមា 5 ដងក្នុង 2 នាទី។ សូមរង់ចាំបន្តិចសិន!' },
      { status: 429 }
    );
  }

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
      postSnapshot,
      pageId,
      statusOption,
      access_token,
      adAccountId,
      adsetName,
    } = body;

    const accessToken = (await getServerFbTokenForUser(user)) || '';
    const rawActId = String(
      adAccountId || (isAdminEmail(user.email) ? process.env.FACEBOOK_AD_ACCOUNT_ID : '') || ''
    ).trim();

    const targetAdAccountId = sanitizeAdAccountId(rawActId);
    if (!accessToken || !targetAdAccountId) {
      return NextResponse.json(
        { success: false, error: 'ខ្វះ Token ឬ Ad Account ID សូម Connect Facebook ម្ដងទៀត!' },
        { status: 400 }
      );
    }

    const cleanActId = targetAdAccountId.replace(/^act_/, '');
    const desiredAdStatus = statusOption === 'PAUSED' ? 'PAUSED' : 'ACTIVE';

    if (type === 'AD' || type === 'ADSET' || (originalAdId && !campaignId && !adsetName)) {
      let targetAdSetId = String(adsetId || '').trim();
      let origStoryId = '';
      let originalCreativeId = '';
      let originalCreativeSpec: any = null;
      let originalCtaType = '';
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
          `https://graph.facebook.com/v24.0/${sourceAdSetId}?fields=name,campaign_id,daily_budget,lifetime_budget,billing_event,optimization_goal,bid_strategy,targeting,destination_type,promoted_object`,
          { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
        );
        const adsetData = await adsetRes.json();
        if (adsetData.error) {
          throw new Error(adsetData.error.error_user_msg || adsetData.error.message);
        }

        const cleanPostInput = String(newPostId || '').trim();
        const postPagePrefix = cleanPostInput.includes('_') ? cleanPostInput.split('_')[0] : '';
        origPageId =
          adsetData?.promoted_object?.page_id ||
          postPagePrefix ||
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
          `https://graph.facebook.com/v24.0/${targetAdAccountId}/adsets`,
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
          `https://graph.facebook.com/v24.0/${originalAdId}?fields=name,adset_id,creative{id,object_story_id,effective_object_story_id,call_to_action_type,object_story_spec}`,
          { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
        );
        const adInfoData = await adInfoRes.json();
        if (adInfoData.error) {
          throw new Error(adInfoData.error.error_user_msg || adInfoData.error.message);
        }

        targetAdSetId = targetAdSetId || String(adInfoData.adset_id || '').trim();
        originalCreativeId = String(adInfoData.creative?.id || '').trim();
        originalCreativeSpec = adInfoData.creative?.object_story_spec || null;
        originalCtaType = String(adInfoData.creative?.call_to_action_type || '').trim();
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
        `https://graph.facebook.com/v24.0/${targetAdSetId}?fields=optimization_goal,destination_type,promoted_object,campaign{objective}`,
        { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
      );
      const adsetMeta = await adsetMetaRes.json();

      const cleanPost = String(newPostId || '').trim();
      const postPageFromId = cleanPost.includes('_') ? cleanPost.split('_')[0] : '';
      const rawPostNumber = cleanPost.includes('_') ? cleanPost.split('_')[1] : cleanPost;

      // Page ID របស់ Ad Set (សម្រាប់ចងជាមួយ Ad Creative ឱ្យត្រូវ Promoted Object)
      const adSetPageId =
        String(adsetMeta?.promoted_object?.page_id || '').trim() ||
        String(originalCreativeSpec?.page_id || '').trim() ||
        (origStoryId.includes('_') ? origStoryId.split('_')[0] : '') ||
        postPageFromId ||
        origPageId;

      // Page ID ពិតប្រាកដដែលជាម្ចាស់ផុសដែល User បានជ្រើសរើស (សម្រាប់ទាញមាតិកាផុសកុំឱ្យ 404 បើខុស Page)
      const postOwnerPageId = postPageFromId || adSetPageId || origPageId;

      // Story ID ពិតសម្រាប់អានផុស និង Story ID សម្រាប់ដាក់ក្នុង Ad Set
      const readablePostId =
        rawPostNumber && postOwnerPageId
          ? `${postOwnerPageId}_${rawPostNumber}`
          : cleanPost || origStoryId;
      const samePageAsAdSet = !postOwnerPageId || !adSetPageId || postOwnerPageId === adSetPageId;
      const fullStoryId =
        rawPostNumber && adSetPageId ? `${adSetPageId}_${rawPostNumber}` : readablePostId;

      const optGoal = String(adsetMeta?.optimization_goal || '').toUpperCase();
      const destType = String(adsetMeta?.destination_type || '').toUpperCase();
      const campObjective = String(adsetMeta?.campaign?.objective || '').toUpperCase();

      const origSpecCta =
        originalCreativeSpec?.link_data?.call_to_action ||
        originalCreativeSpec?.video_data?.call_to_action ||
        null;

      const requiresMessagingCta =
        destType.includes('MESSENGER') ||
        destType.includes('WHATSAPP') ||
        destType.includes('INSTAGRAM_DIRECT') ||
        destType.includes('MESSAGING') ||
        optGoal === 'REPLIES' ||
        optGoal === 'CONVERSATIONS' ||
        campObjective === 'MESSAGES' ||
        originalCtaType === 'MESSAGE_PAGE' ||
        originalCtaType === 'SEND_MESSAGE';

      const tryCreateAdFromCreativeId = async (creativeId: string) => {
        const res = await fetch(`https://graph.facebook.com/v24.0/${targetAdAccountId}/ads`, {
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

      const tryCreateCreativeAndAd = async (creativePayload: Record<string, any>) => {
        const cRes = await fetch(
          `https://graph.facebook.com/v24.0/${targetAdAccountId}/adcreatives`,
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

      // ២. ករណីមិនបានប្ដូរ Post (ប្រើ Post ដដែលរបស់ Ad ដើម) -> ប្រើ Creative ID ដើមផ្ទាល់មុនគេ
      if (originalCreativeId && (!cleanPost || readablePostId === origStoryId || fullStoryId === origStoryId)) {
        const directClone = await tryCreateAdFromCreativeId(originalCreativeId);
        if (directClone?.id) {
          return NextResponse.json({
            success: true,
            adId: directClone.id,
            message: 'Ad duplicated successfully!',
          });
        }
      }

      if (!readablePostId || !adSetPageId) {
        return NextResponse.json(
          { success: false, error: 'សូមជ្រើសរើស Post និង Facebook Page ឱ្យបានត្រឹមត្រូវ!' },
          { status: 400 }
        );
      }

      // ៣. ទាញយក Page Access Token (ទាំងសម្រាប់ Page ម្ចាស់ផុស និង Page របស់ Ad Set)
      const fetchPageToken = async (pid: string): Promise<string> => {
        if (!pid) return accessToken;
        try {
          const pRes = await fetch(
            `https://graph.facebook.com/v24.0/${pid}?fields=access_token`,
            { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
          );
          const pData = await pRes.json();
          if (pData?.access_token) return String(pData.access_token);
        } catch {}
        return accessToken;
      };

      const adSetPageToken = await fetchPageToken(adSetPageId);
      const postOwnerPageToken =
        postOwnerPageId === adSetPageId ? adSetPageToken : await fetchPageToken(postOwnerPageId);

      let lastError: any = null;

      // ៤. បើ Campaign/AdSet មិនមែនជាប្រភេទ Messaging ទេ និងផុសនៅលើ Page ដដែល -> សាកប្រើ object_story_id ផ្ទាល់សិន
      if (!requiresMessagingCta && samePageAsAdSet) {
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

      // ៥.១ សាកបំពាក់ប៊ូតុង MESSAGE_PAGE លើផុសដើមផ្ទាល់ (តែករណីផុសស្ថិតលើ Page ដូចគ្នានឹង Ad Set)
      if (samePageAsAdSet) {
        try {
          const ctaToInject =
            originalCtaType === 'LEARN_MORE' || originalCtaType === 'SHOP_NOW'
              ? originalCtaType
              : 'MESSAGE_PAGE';
          const updateParams = new URLSearchParams();
          updateParams.append(
            'call_to_action',
            JSON.stringify({ type: ctaToInject, value: { page: adSetPageId } })
          );
          updateParams.append('access_token', adSetPageToken);

          const updateRes = await fetch(`https://graph.facebook.com/v24.0/${fullStoryId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: updateParams.toString(),
          });
          const updateJson = await updateRes.json();

          if (!updateJson?.error) {
            // រង់ចាំ 1.2 វិនាទីឱ្យ Facebook Graph sync ប៊ូតុងថ្មីមុននឹងយកទៅបង្កើត Ad (ដូចក្នុង /api/boost)
            await new Promise((r) => setTimeout(r, 1200));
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
      }

      // ៥.២ ទាញមាតិកាផុសដោយប្រើតែ Fields ស្តង់ដារ v26.0+ (ហាមប្រើ object_id ដែល deprecated ដាច់ខាត!)
      let postContent: any = null;
      const safeFieldsPrimary =
        'message,story,full_picture,status_type,attachments{media,subattachments{media},type,url,target}';
      const safeFieldsFallback = 'message,story,full_picture,status_type';

      for (const tok of [postOwnerPageToken, accessToken]) {
        try {
          const r1 = await fetch(
            `https://graph.facebook.com/v24.0/${readablePostId}?fields=${safeFieldsPrimary}`,
            { headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store' }
          );
          const j1 = await r1.json();
          if (!j1?.error) {
            postContent = j1;
            break;
          }
          const r2 = await fetch(
            `https://graph.facebook.com/v24.0/${readablePostId}?fields=${safeFieldsFallback}`,
            { headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store' }
          );
          const j2 = await r2.json();
          if (!j2?.error) {
            postContent = j2;
            break;
          }
        } catch {}
      }

      // បញ្ចូលទិន្នន័យ Backup ពី Frontend postSnapshot (ធានាថាមានរូបភាព និង Caption ជានិច្ច ១០០%)
      const mergedPost = {
        message: postContent?.message || postSnapshot?.message || '',
        story: postContent?.story || postSnapshot?.story || '',
        full_picture: postContent?.full_picture || postSnapshot?.full_picture || '',
        status_type: postContent?.status_type || postSnapshot?.status_type || '',
        attachments: postContent?.attachments || postSnapshot?.attachments || null,
      };

      const postMessage = String(mergedPost.message || mergedPost.story || '').trim();
      const headlineBase =
        (postMessage || adBaseName || 'ឆាតសួរព័ត៌មានឥឡូវនេះ')
          .split('\n')[0]
          .trim()
          .slice(0, 50) || 'Chat with us';
      const origLink =
        originalCreativeSpec?.link_data?.link || `https://www.facebook.com/${adSetPageId}`;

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
            `https://graph.facebook.com/v24.0/${targetAdAccountId}/adimages`,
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

      // រៀបចំបញ្ជីទម្រង់ CTA ដែលស៊ីគ្នាជាមួយ Campaign Objective (សាក CTA ដើមរបស់ Ad មុនគេបង្អស់!)
      const ctaCandidates: Array<Record<string, any>> = [];
      if (origSpecCta && origSpecCta.type) {
        ctaCandidates.push(origSpecCta);
      }
      if (destType.includes('WHATSAPP')) {
        ctaCandidates.push({ type: 'WHATSAPP_MESSAGE', value: { app_destination: 'WHATSAPP' } });
      } else if (destType.includes('INSTAGRAM')) {
        ctaCandidates.push({
          type: 'INSTAGRAM_MESSAGE',
          value: { app_destination: 'INSTAGRAM_DIRECT' },
        });
      }
      ctaCandidates.push(
        { type: 'MESSAGE_PAGE', value: { app_destination: 'MESSENGER' } },
        { type: 'SEND_MESSAGE', value: { app_destination: 'MESSENGER' } },
        { type: 'SEND_MESSAGE' }
      );
      if (!requiresMessagingCta && originalCtaType) {
        ctaCandidates.push({ type: originalCtaType, value: { link: origLink } });
      }

      const igActorFields: Record<string, any> = {};
      if (originalCreativeSpec?.instagram_user_id) {
        igActorFields.instagram_user_id = originalCreativeSpec.instagram_user_id;
      } else if (originalCreativeSpec?.instagram_actor_id) {
        igActorFields.instagram_actor_id = originalCreativeSpec.instagram_actor_id;
      }

      const mainAtt = mergedPost.attachments?.data?.[0];
      const attType = String(mainAtt?.type || '').toLowerCase();
      const isVideoPost =
        attType.includes('video') ||
        String(mergedPost.status_type || '').toLowerCase().includes('video');
      const detectedVideoId = String(mainAtt?.target?.id || '').trim();
      const videoThumbUrl = String(
        mainAtt?.media?.image?.src || mergedPost.full_picture || ''
      ).trim();

      // ក) បើជាផុស Video (និងស្ថិតលើ Page ដូចគ្នា) -> សាកបង្កើតតាម video_data
      if (isVideoPost && detectedVideoId && samePageAsAdSet) {
        const thumbHash = videoThumbUrl ? await uploadImageToHash(videoThumbUrl, 0) : null;
        for (const ctaObj of ctaCandidates) {
          const videoData: Record<string, any> = {
            video_id: detectedVideoId,
            message: postMessage,
            title: headlineBase,
            call_to_action: ctaObj,
          };
          if (thumbHash) {
            videoData.image_hash = thumbHash;
          } else if (videoThumbUrl) {
            videoData.image_url = videoThumbUrl;
          }

          const vidAttempt = await tryCreateCreativeAndAd({
            name: `Video Creative - ${adBaseName} ${Date.now()}`,
            object_story_spec: {
              page_id: adSetPageId,
              ...igActorFields,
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

      // ខ) បើជាផុសរូបភាព ១ សន្លឹក, Album ច្រើនសន្លឹក, ឬ Video/Live ដែលប្រើ Thumbnail -> Upload រូបភាពទៅ link_data / Carousel
      const imageUrls: string[] = [];
      const subAtts = mainAtt?.subattachments?.data;
      if (Array.isArray(subAtts) && subAtts.length > 0) {
        for (const sub of subAtts) {
          const src = sub?.media?.image?.src;
          if (src && !imageUrls.includes(src)) imageUrls.push(src);
        }
      }
      if (imageUrls.length === 0) {
        const singleSrc = mainAtt?.media?.image?.src || mergedPost.full_picture;
        if (singleSrc) imageUrls.push(singleSrc);
      }

      const imageHashes: string[] = [];
      for (let i = 0; i < Math.min(imageUrls.length, 10); i++) {
        const h = await uploadImageToHash(imageUrls[i], i);
        if (h) imageHashes.push(h);
      }

      if (imageHashes.length > 0) {
        for (const ctaObj of ctaCandidates) {
          const linkData: Record<string, any> = {
            message: postMessage,
            link: origLink,
            call_to_action: ctaObj,
          };

          if (imageHashes.length >= 2) {
            linkData.child_attachments = imageHashes.map((hash, idx) => ({
              link: origLink,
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
              page_id: adSetPageId,
              ...igActorFields,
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
          darkParams.append('access_token', adSetPageToken);
          darkParams.append(
            'call_to_action',
            JSON.stringify({ type: 'MESSAGE_PAGE', value: { page: adSetPageId } })
          );
          darkParams.append('message', postMessage);

          const darkRes = await fetch(`https://graph.facebook.com/v24.0/${adSetPageId}/feed`, {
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

      // ឃ) Fallback ចុងក្រោយតាម object_story_id ធម្មតា (ដោយមិនជាន់ពីលើ lastError ពិតរបស់ Native Creative ទេ)
      if (samePageAsAdSet) {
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
        if (!lastError) {
          lastError = finalPlain.error;
        }
      }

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
