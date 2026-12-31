import { NextResponse } from 'next/server';
import { requireActiveSubscription, getClientIp, isAdminEmail, sanitizeAdAccountId, sanitizeDatePreset, sanitizeFbId } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { getServerFbTokenForUser } from '@/lib/fb-server';

// 🌟 Helper function សម្រាប់ទាញយក Token ពី Server DB តែប៉ុណ្ណោះ
async function getAccessToken(user: any) {
  return getServerFbTokenForUser(user);
}

export async function GET(request: Request) {
  const { user, errorResponse } = await requireActiveSubscription(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`campaigns:${user.email}:${ip}`, 45, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  try {
    const accessToken = await getAccessToken(user);
    const defaultAdAccountId = isAdminEmail(user.email) ? process.env.FACEBOOK_AD_ACCOUNT_ID : undefined;

    const { searchParams } = new URL(request.url);
    const queryAdAccountId = searchParams.get('adAccountId');
    const datePreset = sanitizeDatePreset(searchParams.get('datePreset'));

    const targetAdAccountId = sanitizeAdAccountId(queryAdAccountId || defaultAdAccountId);

    if (!accessToken || !targetAdAccountId) {
      throw new Error("Missing or invalid Token or Ad Account ID");
    }

    // 🌟 ទាញយក Campaigns ព្រមទាំង Ads និង Ad Sets ខាងក្នុង មកជាមួយ (ដើម្បីគណនា Total Daily Budget សម្រាប់ Active Campaigns/AdSets)
    const endpoint = `https://graph.facebook.com/v24.0/${targetAdAccountId}/campaigns?fields=id,name,status,effective_status,daily_budget,lifetime_budget,objective,start_time,stop_time,ads{id,name,status,effective_status,issues_info},adsets{id,status,effective_status,daily_budget,lifetime_budget},insights.date_preset(${datePreset}){spend,impressions,reach,actions}&limit=100`;

    const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' });
    const data = await response.json();

    if (data.error) {
      throw new Error(data.error.message);
    }

    // 🌟 ពិនិត្យផ្ទៀងផ្ទាត់៖ បើ Campaign កំពុងបើក ប៉ុន្តែ Ads ខាងក្នុងមានស្ថានភាព In Review / Processing / Disapproved / Issues
    // ត្រូវកំណត់ effective_status របស់ Campaign ឱ្យបង្ហាញតាមស្ថានភាពពិតរបស់ Ad នោះ (មិនឱ្យលោត ACTIVE មុនពេល Approve ទេ)
    const processedCampaigns = (data.data || []).map((camp: any) => {
      const campEffective = (camp.effective_status || camp.status || "").toUpperCase();
      if (campEffective === 'PAUSED' || campEffective === 'CAMPAIGN_PAUSED' || campEffective === 'ARCHIVED') {
        return camp;
      }

      const adsList = camp.ads?.data || [];
      const reviewingAd = adsList.find((ad: any) => {
        const adStatus = (ad.effective_status || ad.status || "").toUpperCase();
        return (
          adStatus.includes('REVIEW') ||
          adStatus.includes('PENDING') ||
          adStatus === 'IN_PROCESS' ||
          adStatus === 'PREAPPROVED'
        );
      });

      if (reviewingAd) {
        camp.effective_status = reviewingAd.effective_status || reviewingAd.status;
        return camp;
      }

      const issueAd = adsList.find((ad: any) => {
        const adStatus = (ad.effective_status || ad.status || "").toUpperCase();
        return adStatus === 'DISAPPROVED' || adStatus === 'WITH_ISSUES';
      });
      if (issueAd && !adsList.some((ad: any) => (ad.effective_status || "").toUpperCase() === 'ACTIVE')) {
        camp.effective_status = issueAd.effective_status;
      }

      return camp;
    });

    return NextResponse.json({ success: true, campaigns: processedCampaigns });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

// 🌟 មុខងារ POST វៃឆ្លាត៖ គាំទ្រទាំង CBO និង ABO
export async function POST(request: Request) {
  const { user, errorResponse } = await requireActiveSubscription(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await request.json();
    const { campaignId, adsetId, budget, stopTime, name, campaignOnly } = body;
    const accessToken = await getAccessToken(user);
    const safeCampaignId = sanitizeFbId(campaignId);

    if (!safeCampaignId || !accessToken) {
      throw new Error("Missing or invalid Campaign ID or Token");
    }

    const fbAuthHeaders = { Authorization: `Bearer ${accessToken}` };
    const wantsBudgetUpdate = budget !== undefined && budget !== "";
    let campInfo: any = {};
    let isCBO = false;

    // ទាញយកព័ត៌មាន Campaign តែពេលត្រូវកែ Budget ប៉ុណ្ណោះ ដើម្បីកុំឱ្យប៉ះ Meta rate limit (#613: 1 call/30s)
    if (wantsBudgetUpdate) {
      const campInfoRes = await fetch(`https://graph.facebook.com/v24.0/${safeCampaignId}?fields=daily_budget,lifetime_budget`, { headers: fbAuthHeaders, cache: 'no-store' });
      campInfo = await campInfoRes.json();
      if (campInfo.error) {
        const errMsg = campInfo.error.error_user_msg || campInfo.error.message;
        throw new Error(`[Campaign Error]: ${errMsg}`);
      }
      if (campInfo.daily_budget || campInfo.lifetime_budget) {
        isCBO = true;
      }
    }

    const campPayload: any = {};
    let updateCamp = false;

    if (name) {
      campPayload.name = name;
      updateCamp = true;
    }

    if (wantsBudgetUpdate && isCBO) {
      const budgetInCents = Math.round(Number(budget) * 100);
      if (campInfo.lifetime_budget) {
        campPayload.lifetime_budget = budgetInCents;
      } else {
        campPayload.daily_budget = budgetInCents;
      }
      updateCamp = true;
    }

    if (updateCamp) {
      const campRes = await fetch(`https://graph.facebook.com/v24.0/${safeCampaignId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(campPayload),
      });
      const campData = await campRes.json();
      if (campData.error) {
        const errMsg = campData.error.error_user_msg || campData.error.message;
        throw new Error(`[Campaign Error]: ${errMsg}`);
      }
    }

    if (!campaignOnly && ((wantsBudgetUpdate && !isCBO) || stopTime)) {
      const adsetRes = await fetch(`https://graph.facebook.com/v24.0/${campaignId}/adsets?fields=id,daily_budget,lifetime_budget`, { headers: fbAuthHeaders, cache: 'no-store' });
      const adsetData = await adsetRes.json();

      if (adsetData.error) {
        throw new Error(`[AdSet Fetch Error]: ${adsetData.error.message}`);
      }

      if (adsetData.data && adsetData.data.length > 0) {
        for (const targetAdSet of adsetData.data) {
          const adsetPayload: any = { access_token: accessToken };
          let updateAdset = false;

          if (budget !== undefined && budget !== "" && !isCBO) {
            const budgetInCents = Math.round(Number(budget) * 100);
            if (targetAdSet.lifetime_budget) {
              adsetPayload.lifetime_budget = budgetInCents;
            } else {
              adsetPayload.daily_budget = budgetInCents;
            }
            updateAdset = true;
          }

          if (stopTime && targetAdSet.lifetime_budget) {
            const dateObj = new Date(stopTime);
            if (!isNaN(dateObj.getTime())) {
              adsetPayload.end_time = dateObj.toISOString();
              updateAdset = true;
            }
          }

          if (updateAdset) {
            const adsetUpdateRes = await fetch(`https://graph.facebook.com/v24.0/${targetAdSet.id}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(adsetPayload),
            });

            const adsetUpdateData = await adsetUpdateRes.json();
            if (adsetUpdateData.error) {
              const errMsg = adsetUpdateData.error.error_user_msg || adsetUpdateData.error.message;
              throw new Error(`[AdSet Update Failed]: ${errMsg}`);
            }
          }
        }
      }
    }

    return NextResponse.json({ success: true, message: "Updated successfully" });
  } catch (error: any) {
    let errorMessage = error.message;

    if (errorMessage.includes("too far in the future") || errorMessage.includes("one year")) {
      errorMessage = "⚠️ កាលបរិច្ឆេទបញ្ចប់ (End Date) មិនអាចកំណត់លើសពី ១ ឆ្នាំ ចាប់ពីថ្ងៃនេះបានទេ។ សូមជ្រើសរើសថ្ងៃខែឆ្នាំក្រោម ១ ឆ្នាំ។";
    }

    console.error("Update API Error:", errorMessage);
    return NextResponse.json({ success: false, error: errorMessage }, { status: 400 });
  }
}

// មុខងារសម្រាប់ Update Status (On/Off) Campaign
export async function PUT(request: Request) {
  const { user, errorResponse } = await requireActiveSubscription(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await request.json();
    const { id, status } = body;
    const accessToken = await getAccessToken(user);
    const safeId = sanitizeFbId(id);

    if (!safeId || !status || !accessToken) throw new Error("Missing or invalid Campaign ID, Status, or Token");

    const response = await fetch(`https://graph.facebook.com/v24.0/${safeId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: status, access_token: accessToken }),
    });

    const data = await response.json();
    if (data.error) throw new Error(data.error.message);

    return NextResponse.json({ success: true, message: "Status updated successfully" });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

// មុខងារសម្រាប់លុប Campaign
export async function DELETE(request: Request) {
  const { user, errorResponse } = await requireActiveSubscription(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const accessToken = await getAccessToken(user);
    const { searchParams } = new URL(request.url);
    const safeId = sanitizeFbId(searchParams.get('id'));

    if (!safeId || !accessToken) throw new Error("Missing or invalid Campaign ID or Token");

    const response = await fetch(`https://graph.facebook.com/v24.0/${safeId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_token: accessToken }),
    });

    const data = await response.json();
    if (data.error) throw new Error(data.error.message);

    return NextResponse.json({ success: true, message: "Campaign deleted successfully" });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}