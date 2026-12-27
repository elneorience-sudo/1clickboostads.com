import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAuthUser, getClientIp, sanitizeAdAccountId, sanitizeFbId } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { decryptToken } from '@/lib/crypto';
import { getServerFbTokenForUser, getServerPageToken } from '@/lib/fb-server';

export async function POST(req: Request) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(req);
  if (!(await checkRateLimitDistributed(`create-creative:${user.email}:${ip}`, 6, 120000))) {
    return NextResponse.json(
      { success: false, error: '⚠️ ដើម្បីការពារ Facebook ចាប់ Spam អាចបង្កើត Ad Creative បានអតិបរមា 6 ដងក្នុង 2 នាទី។ សូមរង់ចាំបន្តិចសិន!' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const {
      adAccountId,
      pageId,
      selectedPostId,
      greeting,
      questions = [],
      pageAccessToken,
      adAutoResponse,
    } = body;

    const safeAdAccountId = sanitizeAdAccountId(adAccountId);
    const cleanPageId = sanitizeFbId(pageId);

    if (!safeAdAccountId || !cleanPageId) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing or invalid Ad Account ID or Page ID. Please select both before saving.",
        },
        { status: 400 }
      );
    }
    const cleanAdAccountNum = safeAdAccountId.replace(/^act_/, "");

    // 1. ទាញយក Page Token ពី Database របស់ម្ចាស់ Session ផ្ទាល់ (ការពារ Cross-Tenant Token Abuse)
    const { data: accountData } = await supabaseAdmin
      .from('facebook_accounts')
      .select('access_token')
      .eq('user_id', user.id)
      .eq('page_id', cleanPageId)
      .maybeSingle();

    const decryptedDbToken = accountData?.access_token ? decryptToken(accountData.access_token) : "";
    const userFbToken = await getServerFbTokenForUser(user);
    const serverPageToken =
      userFbToken && cleanPageId
        ? await getServerPageToken(user.id, userFbToken, cleanPageId)
        : null;
    const ACCESS_TOKEN = decryptedDbToken || serverPageToken || userFbToken || undefined;

    if (!ACCESS_TOKEN) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing Access Token for this Page. Please reconnect Facebook.",
        },
        { status: 400 }
      );
    }

    // 2. រៀបចំ Ice Breakers & page_welcome_message តាមស្តង់ដារ Meta Marketing API
    const validQuestions = Array.isArray(questions)
      ? questions
          .filter((q: any) => q && typeof q.q === "string" && q.q.trim() !== "")
          .slice(0, 4)
      : [];

    const greetingText =
      (typeof greeting === "string" && greeting.trim()) ||
      (typeof adAutoResponse === "string" && adAutoResponse.trim()) ||
      "Hi! Please let us know how we can help you.";

    const welcomePayload: any = {
      type: "VISUAL_EDITOR",
      version: 2,
      landing_screen_type: "welcome_message",
      media_type: "text",
      text_format: {
        customer_action_type: validQuestions.length > 0 ? "ice_breakers" : "autofill_message",
        message: {
          text: greetingText,
          ...(validQuestions.length > 0
            ? {
                ice_breakers: validQuestions.map((q: any) => ({
                  title: q.q.trim().substring(0, 80),
                  payload: (q.a && String(q.a).trim() ? String(q.a).trim() : q.q.trim()).substring(0, 1000),
                })),
              }
            : {}),
        },
      },
    };

    // 3. បង្កើត Ad Creative តាម act_<id>/adcreatives
    const cleanAdAccountId = `act_${cleanAdAccountNum}`;
    const cleanPostId = typeof selectedPostId === "string" ? selectedPostId.trim() : "";

    const creativePayload: any = {
      name: `Conversation Template - ${new Date().toISOString()}`,
      page_welcome_message: JSON.stringify(welcomePayload),
      ...(cleanPostId
        ? {
            object_story_id: cleanPostId.includes("_")
              ? cleanPostId
              : `${cleanPageId}_${cleanPostId}`,
          }
        : {
            object_story_spec: {
              page_id: cleanPageId,
              link_data: {
                link: `https://www.facebook.com/${cleanPageId}`,
                message: greetingText,
                call_to_action: {
                  type: "MESSAGE_PAGE",
                  value: {
                    app_destination: "MESSENGER",
                  },
                },
              },
            },
          }),
      access_token: ACCESS_TOKEN,
    };

    // បាញ់សំណើ POST ទៅកាន់ Facebook Graph API សម្រាប់បង្កើត Ad Creative
    const fbResponse = await fetch(`https://graph.facebook.com/v24.0/${cleanAdAccountId}/adcreatives`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(creativePayload),
    });

    const data = await fbResponse.json();

    if (data.error) {
      console.error("Facebook Ad Creative API Error:", data.error);
      return NextResponse.json(
        {
          success: false,
          error: data.error.error_user_msg || data.error.message || "Facebook API rejected the template.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      creative_id: data.id,
      message: "ជោគជ័យ! Conversation Template ត្រូវបានបង្កើតនៅលើ Facebook Ads Manager រួចរាល់។",
    });

  } catch (error: any) {
    console.error("Server Error in create-ad-creative:", error);
    return NextResponse.json({ success: false, error: error.message || "Internal Server Error" }, { status: 500 });
  }
}