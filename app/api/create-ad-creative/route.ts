import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAuthUser } from '@/lib/auth-guard';

export async function POST(req: Request) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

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

    const cleanAdAccountNum = String(adAccountId || "").replace(/^act_/, "").trim();
    const cleanPageId = String(pageId || "").trim();

    if (!cleanAdAccountNum || !cleanPageId) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing real Ad Account ID or Page ID. Please select both before saving.",
        },
        { status: 400 }
      );
    }

    // 1. ទាញយក Page Token ពី Database តាម pageId (ឬ fallback ពី request/env)
    const { data: accountData } = await supabaseAdmin
      .from('facebook_accounts')
      .select('access_token')
      .eq('page_id', cleanPageId)
      .maybeSingle();

    const ACCESS_TOKEN =
      accountData?.access_token ||
      (typeof pageAccessToken === "string" && pageAccessToken.trim() ? pageAccessToken.trim() : "") ||
      process.env.FACEBOOK_ACCESS_TOKEN;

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
    const fbResponse = await fetch(`https://graph.facebook.com/v19.0/${cleanAdAccountId}/adcreatives`, {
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