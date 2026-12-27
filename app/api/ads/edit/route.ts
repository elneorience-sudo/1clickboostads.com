import { NextResponse } from 'next/server';
import {
  requireAuthUser,
  sanitizeAdAccountId,
  sanitizeFbId,
} from '@/lib/auth-guard';
import { getServerFbTokenForUser } from '@/lib/fb-server';

function extractErrMsg(err: any): string {
  if (!err) return 'Unknown Facebook API error';
  return String(err.error_user_msg || err.message || 'Unknown Facebook API error');
}

export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await request.json();
    const {
      adId,
      adAccountId,
      name,
      postId,
      pageId,
      callToAction,
      postSnapshot,
    } = body;

    const accessToken = await getServerFbTokenForUser(user);
    if (!accessToken) {
      return NextResponse.json(
        { success: false, error: 'Missing Facebook Access Token' },
        { status: 400 }
      );
    }

    const safeAdId = sanitizeFbId(adId);
    const targetAdAccountId = sanitizeAdAccountId(
      adAccountId || process.env.FACEBOOK_AD_ACCOUNT_ID
    );
    if (!safeAdId || !targetAdAccountId) {
      return NextResponse.json(
        { success: false, error: 'Missing or invalid Ad ID or Ad Account ID' },
        { status: 400 }
      );
    }

    const fbAuthHeaders = { Authorization: `Bearer ${accessToken}` };
    const cleanName = typeof name === 'string' ? name.trim() : undefined;
    const cleanPost = typeof postId === 'string' ? postId.trim() : '';

    // 1. បើកែតែឈ្មោះ Ad (មិនកែ Post ឬ CTA) -> Update ផ្ទាល់ 1 Request ប៉ុណ្ណោះ
    if (!cleanPost) {
      if (!cleanName) {
        return NextResponse.json(
          { success: false, error: 'No fields provided to update' },
          { status: 400 }
        );
      }

      const nameRes = await fetch(`https://graph.facebook.com/v24.0/${safeAdId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ name: cleanName }),
      });
      const nameData = await nameRes.json();
      if (nameData?.error) {
        return NextResponse.json(
          { success: false, error: `[Ad Update Error]: ${extractErrMsg(nameData.error)}` },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: true, adId: safeAdId });
    }

    // 2. ទាញយកព័ត៌មាន Ad, Ad Set (destination_type/promoted_object) និង Campaign (objective)
    const adInfoRes = await fetch(
      `https://graph.facebook.com/v24.0/${safeAdId}?fields=id,name,adset_id,campaign_id,creative{id,object_story_spec,effective_object_story_id,object_story_id,call_to_action_type}`,
      { headers: fbAuthHeaders, cache: 'no-store' }
    );
    const adInfo = await adInfoRes.json();
    if (adInfo?.error) {
      return NextResponse.json(
        { success: false, error: `[Ad Fetch Error]: ${extractErrMsg(adInfo.error)}` },
        { status: 400 }
      );
    }

    const originalCreativeSpec = adInfo?.creative?.object_story_spec || null;
    const originalCtaType = String(adInfo?.creative?.call_to_action_type || '').toUpperCase();
    const adBaseName = cleanName || adInfo?.name || 'Ad';

    let destType = '';
    let optGoal = '';
    let adSetPageId = '';
    let campObjective = '';

    if (adInfo?.adset_id) {
      try {
        const asRes = await fetch(
          `https://graph.facebook.com/v24.0/${adInfo.adset_id}?fields=destination_type,optimization_goal,promoted_object`,
          { headers: fbAuthHeaders, cache: 'no-store' }
        );
        const asData = await asRes.json();
        if (!asData?.error) {
          destType = String(asData.destination_type || '').toUpperCase();
          optGoal = String(asData.optimization_goal || '').toUpperCase();
          adSetPageId = String(asData.promoted_object?.page_id || '').trim();
        }
      } catch {}
    }

    if (adInfo?.campaign_id) {
      try {
        const cRes = await fetch(
          `https://graph.facebook.com/v24.0/${adInfo.campaign_id}?fields=objective`,
          { headers: fbAuthHeaders, cache: 'no-store' }
        );
        const cData = await cRes.json();
        if (!cData?.error) {
          campObjective = String(cData.objective || '').toUpperCase();
        }
      } catch {}
    }

    const parts = cleanPost.split('_');
    const postPageId =
      parts.length >= 2 && parts[0]
        ? parts[0].trim()
        : String(pageId || adSetPageId || originalCreativeSpec?.page_id || '').trim();
    const rawPostNumber = parts.length >= 2 && parts[1] ? parts[1].trim() : cleanPost;

    if (!postPageId || !rawPostNumber) {
      return NextResponse.json(
        { success: false, error: 'សូមជ្រើសរើស Facebook Page និង Post ឱ្យបានត្រឹមត្រូវ!' },
        { status: 400 }
      );
    }

    const effectivePageId = adSetPageId || String(originalCreativeSpec?.page_id || '').trim() || postPageId;
    const fullStoryId = `${postPageId}_${rawPostNumber}`;
    const samePageAsAdSet = effectivePageId === postPageId;

    const normalizedRequestedCta = String(callToAction || '').toUpperCase();
    const requiresMessagingCta =
      destType.includes('MESSENGER') ||
      destType.includes('WHATSAPP') ||
      destType.includes('INSTAGRAM') ||
      optGoal === 'CONVERSATIONS' ||
      (campObjective === 'OUTCOME_ENGAGEMENT' &&
        (normalizedRequestedCta === 'SEND_MESSAGE' || normalizedRequestedCta === 'MESSAGE_PAGE'));

    const tryCreateCreativeAndUpdateAd = async (
      creativePayload: Record<string, any>
    ): Promise<{ ok: boolean; creativeId?: string; error?: string }> => {
      try {
        const cRes = await fetch(
          `https://graph.facebook.com/v24.0/${targetAdAccountId}/adcreatives`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify(creativePayload),
          }
        );
        const cData = await cRes.json();
        if (!cData?.id) {
          return { ok: false, error: extractErrMsg(cData?.error) };
        }

        const updatePayload: Record<string, any> = {
          creative: { creative_id: String(cData.id) },
        };
        if (cleanName) updatePayload.name = cleanName;

        const upRes = await fetch(`https://graph.facebook.com/v24.0/${safeAdId}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(updatePayload),
        });
        const upData = await upRes.json();
        if (upData?.error) {
          return { ok: false, error: extractErrMsg(upData.error) };
        }
        return { ok: true, creativeId: String(cData.id) };
      } catch (e: any) {
        return { ok: false, error: e?.message || 'Network error' };
      }
    };

    let lastError = '';

    // 3. បើមិនតម្រូវ Messaging CTA ទេ (ឬ user ជ្រើស No button) -> សាក object_story_id ផ្ទាល់មុនគេ
    if (!requiresMessagingCta && samePageAsAdSet && normalizedRequestedCta === 'NO_BUTTON') {
      const plainAttempt = await tryCreateCreativeAndUpdateAd({
        name: `${adBaseName} - Creative ${Date.now()}`,
        object_story_id: fullStoryId,
      });
      if (plainAttempt.ok) {
        return NextResponse.json({
          success: true,
          adId: safeAdId,
          creativeId: plainAttempt.creativeId,
        });
      }
      lastError = plainAttempt.error || lastError;
    }

    // 4. ទាញយក Page Token (បើមាន) ដើម្បីអានព័ត៌មាន Post (message, image, video, attachments)
    let targetPageToken = accessToken;
    try {
      const accRes = await fetch(
        `https://graph.facebook.com/v24.0/me/accounts?fields=id,access_token&limit=100`,
        { headers: fbAuthHeaders, cache: 'no-store' }
      );
      const accData = await accRes.json();
      const matchedPage = (accData?.data || []).find(
        (p: any) => String(p.id) === String(effectivePageId)
      );
      if (matchedPage?.access_token) {
        targetPageToken = matchedPage.access_token;
      }
    } catch {}

    // អានព័ត៌មាន Post ពេញលេញ
    let postContent: any = null;
    const safeFieldsPrimary =
      'id,message,story,full_picture,status_type,attachments{type,media,target,subattachments{type,media,target}}';
    const safeFieldsFallback = 'id,message,story,full_picture,status_type';

    for (const tok of [targetPageToken, accessToken]) {
      try {
        const r1 = await fetch(
          `https://graph.facebook.com/v24.0/${fullStoryId}?fields=${safeFieldsPrimary}`,
          { headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store' }
        );
        const j1 = await r1.json();
        if (!j1?.error) {
          postContent = j1;
          break;
        }
        const r2 = await fetch(
          `https://graph.facebook.com/v24.0/${fullStoryId}?fields=${safeFieldsFallback}`,
          { headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store' }
        );
        const j2 = await r2.json();
        if (!j2?.error) {
          postContent = j2;
          break;
        }
      } catch {}
    }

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
      originalCreativeSpec?.link_data?.link || `https://www.facebook.com/${effectivePageId}`;

    // 5. រៀបចំ CTA candidates ដែលស៊ីគ្នាជាមួយ Campaign Objective (ដូច duplicate-advanced)
    const origSpecCta =
      originalCreativeSpec?.link_data?.call_to_action ||
      originalCreativeSpec?.video_data?.call_to_action ||
      null;

    const ctaCandidates: Array<Record<string, any>> = [];
    if (requiresMessagingCta) {
      if (destType.includes('WHATSAPP')) {
        ctaCandidates.push({
          type: 'WHATSAPP_MESSAGE',
          value: { app_destination: 'WHATSAPP' },
        });
      } else if (destType.includes('INSTAGRAM')) {
        ctaCandidates.push({
          type: 'INSTAGRAM_MESSAGE',
          value: { app_destination: 'INSTAGRAM_DIRECT' },
        });
      }
      if (origSpecCta?.type && (origSpecCta.type === 'MESSAGE_PAGE' || origSpecCta.type === 'SEND_MESSAGE')) {
        ctaCandidates.push(origSpecCta);
      }
      ctaCandidates.push(
        { type: 'MESSAGE_PAGE', value: { app_destination: 'MESSENGER' } },
        { type: 'SEND_MESSAGE', value: { app_destination: 'MESSENGER' } },
        { type: 'SEND_MESSAGE' }
      );
    } else if (normalizedRequestedCta && normalizedRequestedCta !== 'NO_BUTTON') {
      if (normalizedRequestedCta === 'SEND_MESSAGE' || normalizedRequestedCta === 'MESSAGE_PAGE') {
        ctaCandidates.push(
          { type: 'MESSAGE_PAGE', value: { app_destination: 'MESSENGER' } },
          { type: 'SEND_MESSAGE', value: { app_destination: 'MESSENGER' } },
          { type: 'SEND_MESSAGE' }
        );
      } else {
        ctaCandidates.push({
          type: normalizedRequestedCta,
          value: { link: origLink },
        });
      }
    } else if (originalCtaType && originalCtaType !== 'NO_BUTTON') {
      ctaCandidates.push({ type: originalCtaType, value: { link: origLink } });
    }

    const igActorFields: Record<string, any> = {};
    if (originalCreativeSpec?.instagram_user_id) {
      igActorFields.instagram_user_id = originalCreativeSpec.instagram_user_id;
    } else if (originalCreativeSpec?.instagram_actor_id) {
      igActorFields.instagram_actor_id = originalCreativeSpec.instagram_actor_id;
    }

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
          `edit_img_${Date.now()}_${idx}.jpg`
        );
        const uploadRes = await fetch(
          `https://graph.facebook.com/v24.0/${targetAdAccountId}/adimages`,
          { method: 'POST', body: form }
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

    const mainAtt = mergedPost.attachments?.data?.[0];
    const attType = String(mainAtt?.type || '').toLowerCase();
    const isVideoPost =
      attType.includes('video') ||
      String(mergedPost.status_type || '').toLowerCase().includes('video');
    const detectedVideoId = String(mainAtt?.target?.id || '').trim();
    const videoThumbUrl = String(
      mainAtt?.media?.image?.src || mergedPost.full_picture || ''
    ).trim();

    // ក) បើជាផុស Video (លើ Page ដូចគ្នា) -> សាក object_story_spec.video_data ជាមួយ CTA
    if (isVideoPost && detectedVideoId && samePageAsAdSet && ctaCandidates.length > 0) {
      const thumbHash = videoThumbUrl ? await uploadImageToHash(videoThumbUrl, 0) : null;
      for (const ctaObj of ctaCandidates) {
        const videoData: Record<string, any> = {
          video_id: detectedVideoId,
          message: postMessage,
          title: headlineBase,
          call_to_action: ctaObj,
        };
        if (thumbHash) videoData.image_hash = thumbHash;
        else if (videoThumbUrl) videoData.image_url = videoThumbUrl;

        const vidAttempt = await tryCreateCreativeAndUpdateAd({
          name: `Video Creative - ${adBaseName} ${Date.now()}`,
          object_story_spec: {
            page_id: effectivePageId,
            ...igActorFields,
            video_data: videoData,
          },
        });
        if (vidAttempt.ok) {
          return NextResponse.json({
            success: true,
            adId: safeAdId,
            creativeId: vidAttempt.creativeId,
          });
        }
        lastError = vidAttempt.error || lastError;
      }
    }

    // ខ) រូបភាព ១ សន្លឹក / Album Carousel / Thumbnail ពី Video/Live -> object_story_spec.link_data ជាមួយ CTA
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

    if (imageHashes.length > 0 && ctaCandidates.length > 0) {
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

        const imgAttempt = await tryCreateCreativeAndUpdateAd({
          name: `Native Creative - ${adBaseName} ${Date.now()}`,
          object_story_spec: {
            page_id: effectivePageId,
            ...igActorFields,
            link_data: linkData,
          },
        });
        if (imgAttempt.ok) {
          return NextResponse.json({
            success: true,
            adId: safeAdId,
            creativeId: imgAttempt.creativeId,
          });
        }
        lastError = imgAttempt.error || lastError;
      }
    }

    // គ) បើជាផុសអក្សរសុទ្ធ -> Dark Post ជាមួយប៊ូតុង MESSAGE_PAGE
    if (imageHashes.length === 0 && postMessage && requiresMessagingCta) {
      try {
        const darkParams = new URLSearchParams();
        darkParams.append('published', 'false');
        darkParams.append(
          'call_to_action',
          JSON.stringify({ type: 'MESSAGE_PAGE', value: { page: effectivePageId } })
        );
        darkParams.append('message', postMessage);

        const darkRes = await fetch(`https://graph.facebook.com/v24.0/${effectivePageId}/feed`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: `Bearer ${targetPageToken}`,
          },
          body: darkParams.toString(),
        });
        const darkJson = await darkRes.json();
        const darkStoryId = darkJson?.id || darkJson?.post_id;
        if (darkStoryId) {
          const darkAttempt = await tryCreateCreativeAndUpdateAd({
            name: `Dark Creative - ${adBaseName} ${Date.now()}`,
            object_story_id: darkStoryId,
          });
          if (darkAttempt.ok) {
            return NextResponse.json({
              success: true,
              adId: safeAdId,
              creativeId: darkAttempt.creativeId,
            });
          }
          lastError = darkAttempt.error || lastError;
        }
      } catch {}
    }

    // ឃ) Fallback ចុងក្រោយ៖ សាក object_story_id ផ្ទាល់ (បើ Post ដើមមានប៊ូតុង Message ស្រាប់)
    if (samePageAsAdSet) {
      const finalPlain = await tryCreateCreativeAndUpdateAd({
        name: `Fallback Creative - ${adBaseName} ${Date.now()}`,
        object_story_id: fullStoryId,
      });
      if (finalPlain.ok) {
        return NextResponse.json({
          success: true,
          adId: safeAdId,
          creativeId: finalPlain.creativeId,
        });
      }
      if (!lastError) {
        lastError = finalPlain.error || '';
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: `[Ad Creative Error]: ${
          lastError || 'Post នេះមិនស៊ីគ្នាជាមួយគោលបំណង Campaign (Messages) ទេ។ សូមជ្រើសរើស Post ផ្សេង ឬ Post ដែលមានរូបភាព/វីដេអូច្បាស់!'
        }`,
      },
      { status: 400 }
    );
  } catch (error: any) {
    console.error('Ad Edit API Error:', error?.message);
    return NextResponse.json(
      { success: false, error: error?.message || 'Unexpected error' },
      { status: 400 }
    );
  }
}
