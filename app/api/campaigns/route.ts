import { NextResponse } from 'next/server';
import { requireAuthUser } from '@/lib/auth-guard';

// 🌟 Helper function សម្រាប់ទាញយក Token (គាំទ្រទាំង Query Parameters និង Request Body)
function getAccessToken(request: Request, body?: any) {
  const { searchParams } = new URL(request.url);
  const clientToken =
    request.headers.get('x-fb-access-token') ||
    searchParams.get('access_token') ||
    body?.access_token;
  return clientToken || process.env.FACEBOOK_ACCESS_TOKEN;
}

export async function GET(request: Request) {
  const { errorResponse } = await requireAuthUser(request);
  if (errorResponse) return errorResponse;

  try {
    const accessToken = getAccessToken(request);
    const defaultAdAccountId = process.env.FACEBOOK_AD_ACCOUNT_ID;

    const { searchParams } = new URL(request.url);
    const queryAdAccountId = searchParams.get('adAccountId');
    let datePreset = searchParams.get('datePreset') || 'maximum';

    if (datePreset.toLowerCase() === 'lifetime' || datePreset.toLowerCase() === 'maximum') {
      datePreset = 'maximum';
    }

    const targetAdAccountId = queryAdAccountId ? `act_${queryAdAccountId.replace('act_', '')}` : defaultAdAccountId;

    if (!accessToken || !targetAdAccountId) {
      throw new Error("Missing Token or Ad Account ID");
    }

    // 🌟 ទាញយក Campaigns ព្រមទាំង Ads និង Ad Sets ខាងក្នុង មកជាមួយ (ដើម្បីគណនា Total Daily Budget សម្រាប់ Active Campaigns/AdSets)
    const endpoint = `https://graph.facebook.com/v18.0/${targetAdAccountId}/campaigns?fields=id,name,status,effective_status,daily_budget,lifetime_budget,objective,start_time,stop_time,ads{id,name,status,effective_status,issues_info},adsets{id,status,effective_status,daily_budget,lifetime_budget},insights.date_preset(${datePreset}){spend,impressions,reach,actions}&limit=500&access_token=${accessToken}`;

    const response = await fetch(endpoint, { cache: 'no-store' });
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
  const { errorResponse } = await requireAuthUser(request);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { campaignId, adsetId, budget, stopTime, name } = body;
    const accessToken = getAccessToken(request, body);

    if (!campaignId) {
      throw new Error("Missing Campaign ID");
    }

    const campInfoRes = await fetch(`https://graph.facebook.com/v18.0/${campaignId}?fields=daily_budget,lifetime_budget&access_token=${accessToken}`);
    const campInfo = await campInfoRes.json();

    let isCBO = false;
    if (campInfo.daily_budget || campInfo.lifetime_budget) {
      isCBO = true;
    }

    const campPayload: any = { access_token: accessToken };
    let updateCamp = false;

    if (name) {
      campPayload.name = name;
      updateCamp = true;
    }

    if (budget !== undefined && budget !== "" && isCBO) {
      const budgetInCents = Math.round(Number(budget) * 100);
      if (campInfo.lifetime_budget) {
        campPayload.lifetime_budget = budgetInCents;
      } else {
        campPayload.daily_budget = budgetInCents;
      }
      updateCamp = true;
    }

    if (updateCamp) {
      const campRes = await fetch(`https://graph.facebook.com/v18.0/${campaignId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(campPayload),
      });
      const campData = await campRes.json();
      if (campData.error) {
        const errMsg = campData.error.error_user_msg || campData.error.message;
        throw new Error(`[Campaign Error]: ${errMsg}`);
      }
    }

    if ((budget !== undefined && budget !== "" && !isCBO) || stopTime) {
      const adsetRes = await fetch(`https://graph.facebook.com/v18.0/${campaignId}/adsets?fields=id,daily_budget,lifetime_budget&access_token=${accessToken}`);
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
            const adsetUpdateRes = await fetch(`https://graph.facebook.com/v18.0/${targetAdSet.id}`, {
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
  const { errorResponse } = await requireAuthUser(request);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { id, status } = body;
    const accessToken = getAccessToken(request, body);

    if (!id || !status) throw new Error("Missing Campaign ID or Status");

    const response = await fetch(`https://graph.facebook.com/v18.0/${id}`, {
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
  const { errorResponse } = await requireAuthUser(request);
  if (errorResponse) return errorResponse;

  try {
    const accessToken = getAccessToken(request);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) throw new Error("Missing Campaign ID");

    const response = await fetch(`https://graph.facebook.com/v18.0/${id}`, {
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