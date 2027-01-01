import { NextResponse } from 'next/server';
import { requireActiveSubscription, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { enforceAiBudgetGuard } from '@/lib/ai-budget-guard';

const AUDIT_MODELS = ['gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-2.5-flash'];
export const maxDuration = 60;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function toFiniteNumber(val: unknown): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
}

const DATE_PRESET_LABELS: Record<string, string> = {
  today: 'ថ្ងៃនេះ (Today)',
  yesterday: 'ម្សិលមិញ (Yesterday)',
  last_3d: '3 ថ្ងៃចុងក្រោយ',
  last_7d: '7 ថ្ងៃចុងក្រោយ',
  last_14d: '14 ថ្ងៃចុងក្រោយ',
  last_28d: '28 ថ្ងៃចុងក្រោយ',
  last_30d: '30 ថ្ងៃចុងក្រោយ',
  this_month: 'ខែនេះ',
  last_month: 'ខែមុន',
  maximum: 'រហូតមក (Lifetime)',
};

export async function POST(request: Request) {
  const { user, errorResponse } = await requireActiveSubscription(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`ai-audit:${user.email}:${ip}`, 15, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  const budgetErr = await enforceAiBudgetGuard({ feature: 'audit', userEmail: user.email });
  if (budgetErr) return budgetErr;

  try {
    const body = await request.json();

    // 🔑 ប្រមូលបញ្ជី API Keys ទាំងអស់
    const apiKeys = [
      process.env.GEMINI_API_KEY,
      process.env.GEMINI_API_KEY_1,
      process.env.GEMINI_API_KEY_2,
      process.env.GEMINI_API_KEY_3,
      process.env.GEMINI_API_KEY_4,
      process.env.GEMINI_API_KEY_5,
      process.env.GEMINI_API_KEY_6,
    ].filter((key): key is string => typeof key === 'string' && key.length > 20);

    if (apiKeys.length === 0) {
      return NextResponse.json({ success: false, error: 'រកមិនឃើញ API Keys ក្នុង .env.local ទេ' }, { status: 500 });
    }

    // 🧮 គណនា និងផ្ទៀងផ្ទាត់តួលេខពិតប្រាកដឡើងវិញលើ Server (កែបញ្ហា $0.87 / 2 = $0.43 -> $0.44)
    const adName = typeof body?.adName === 'string' ? body.adName : 'N/A';
    const campaignName = typeof body?.campaignName === 'string' ? body.campaignName : '';
    const objective = typeof body?.objective === 'string' ? body.objective : 'OUTCOME_ENGAGEMENT';
    const isMessageObjective = objective === 'OUTCOME_ENGAGEMENT' || objective === 'MESSAGES';
    const resultLabel = typeof body?.resultLabel === 'string' && body.resultLabel.trim()
      ? body.resultLabel.trim()
      : isMessageObjective ? 'ឆាត (Messages)' : 'ចុចតំណ (Link Clicks)';
    const datePreset = typeof body?.datePreset === 'string' ? body.datePreset.toLowerCase() : 'last_30d';
    const dateLabel = DATE_PRESET_LABELS[datePreset] || datePreset;
    const effectiveStatus = typeof body?.effectiveStatus === 'string' ? body.effectiveStatus : '';
    const dailyBudget = toFiniteNumber(body?.dailyBudget);

    const spendNum = toFiniteNumber(body?.spend);
    const resultsNum = Math.max(0, Math.round(toFiniteNumber(body?.results)));
    const impressionsNum = Math.max(0, Math.round(toFiniteNumber(body?.impressions)));
    const reachNum = Math.max(0, Math.round(toFiniteNumber(body?.reach)));
    const clicksNum = Math.max(0, Math.round(toFiniteNumber(body?.clicks)));
    const linkClicksNum = Math.max(0, Math.round(toFiniteNumber(body?.linkClicks)));

    const computedCpa = resultsNum > 0 ? round2(spendNum / resultsNum) : 0;
    const computedCtr = toFiniteNumber(body?.ctr) > 0
      ? round2(toFiniteNumber(body?.ctr))
      : impressionsNum > 0 && clicksNum > 0
        ? round2((clicksNum / impressionsNum) * 100)
        : 0;
    const computedLinkCtr = toFiniteNumber(body?.linkCtr) > 0
      ? round2(toFiniteNumber(body?.linkCtr))
      : impressionsNum > 0 && linkClicksNum > 0
        ? round2((linkClicksNum / impressionsNum) * 100)
        : 0;
    const computedFrequency = toFiniteNumber(body?.frequency) > 0
      ? round2(toFiniteNumber(body?.frequency))
      : reachNum > 0 && impressionsNum > 0
        ? round2(impressionsNum / reachNum)
        : 0;
    const computedCpm = toFiniteNumber(body?.cpm) > 0
      ? round2(toFiniteNumber(body?.cpm))
      : impressionsNum > 0
        ? round2((spendNum / impressionsNum) * 1000)
        : 0;
    const computedCpc = toFiniteNumber(body?.cpc) > 0
      ? round2(toFiniteNumber(body?.cpc))
      : clicksNum > 0
        ? round2(spendNum / clicksNum)
        : 0;

    const spendStr = spendNum.toFixed(2);
    const cpaStr = resultsNum > 0 ? computedCpa.toFixed(2) : '0.00';
    const isSmallSample = spendNum < 2 || reachNum < 1000 || (resultsNum > 0 && resultsNum < 5);

    // 🧭 ស្ថានភាពស្តង់ដារជាមគ្គុទ្ទេសក៍ (គិតទាំង CPA និងទំហំទិន្នន័យ Sample Size)
    let fallbackColor: 'green' | 'yellow' | 'red' = 'yellow';
    let fallbackTitle = '';
    let sampleNote = '';

    if (spendNum === 0 && resultsNum === 0) {
      fallbackColor = 'yellow';
      fallbackTitle = 'មិនទាន់មានទិន្នន័យចំណាយ និងលទ្ធផលនៅឡើយ';
      sampleNote = 'Ad នេះមិនទាន់ចាប់ផ្ដើមចំណាយប្រាក់ ឬមិនទាន់មានលទ្ធផលក្នុងរយៈពេលនេះទេ។';
    } else if (resultsNum === 0 && spendNum > 0) {
      if (spendNum < 1.5 && reachNum < 1000) {
        fallbackColor = 'yellow';
        fallbackTitle = `កំពុងរៀនទិន្នន័យដំបូង (ចំណាយ $${spendStr}, មិនទាន់មាន ${resultLabel})`;
        sampleNote = 'ទិន្នន័យនៅតិចពេក (Learning Phase) កុំទាន់ប្រញាប់បិទ ឬវិនិច្ឆ័យថាបរាជ័យភ្លាមៗ។';
      } else {
        fallbackColor = 'red';
        fallbackTitle = `ចំណាយអស់ $${spendStr} តែមិនទាន់មាន ${resultLabel} (Critical)`;
        sampleNote = 'ចំណាយប្រាក់ច្រើនល្មមហើយតែគ្មានលទ្ធផល គួរពិនិត្យមើល Content/Targeting ឬផ្អាកសិន។';
      }
    } else if (isSmallSample) {
      fallbackColor = 'yellow';
      fallbackTitle = isMessageObjective
        ? `សញ្ញាដំបូង CPA $${cpaStr} — ទិន្នន័យនៅតិច (កុំទាន់ Scale)`
        : `សញ្ញាដំបូង Cost/Result $${cpaStr} — ទិន្នន័យនៅតិច`;
      sampleNote = `⚠️ ទិន្នន័យនៅតិចខ្លាំង (ចំណាយ $${spendStr}, លទ្ធផល ${resultsNum}, Reach ${reachNum})។ ហាមវាយតម្លៃថា "ល្អខ្លាំង (Excellent)" ឬណែនាំឱ្យ "បង្កើនថវិកា (Scale Up) 20%-30%" ភ្លាមៗ! ត្រូវពន្យល់ថាជាសញ្ញាដំបូង និងណែនាំឱ្យរង់ចាំទិន្នន័យបន្ថែម (ឧ. ចំណាយ $5–$10 ឬបាន 5–10 លទ្ធផល+) មុនសម្រេចចិត្ត Scale។`;
    } else if (isMessageObjective) {
      if (computedCpa <= 0.5) {
        fallbackColor = 'green';
        fallbackTitle = `ថ្លៃដើមក្នុងមួយឆាត ($${cpaStr}) ល្អខ្លាំង (Excellent)`;
      } else if (computedCpa <= 1.0) {
        fallbackColor = 'green';
        fallbackTitle = `ថ្លៃដើមក្នុងមួយឆាត ($${cpaStr}) ស្ថិតក្នុងកម្រិតល្អ (Good)`;
      } else if (computedCpa <= 2.0) {
        fallbackColor = 'yellow';
        fallbackTitle = `ថ្លៃដើមក្នុងមួយឆាត ($${cpaStr}) ស្ថិតក្នុងកម្រិតមធ្យម (Average)`;
      } else {
        fallbackColor = 'red';
        fallbackTitle = `ថ្លៃដើមក្នុងមួយឆាត ($${cpaStr}) ខ្ពស់ពេក គួរកែសម្រួល ឬផ្អាក`;
      }
    } else {
      fallbackColor = computedCtr >= 1.5 ? 'green' : computedCtr >= 0.8 ? 'yellow' : 'red';
      fallbackTitle = `Cost per ${resultLabel} $${cpaStr} | CTR ${computedCtr.toFixed(2)}%`;
    }

    const prompt = `
អ្នកគឺជាអ្នកជំនាញ Meta Ads Marketing អាជីពប្រចាំប្រទេសកម្ពុជា។ សូមវិភាគទិន្នន័យ Facebook Ad ខាងក្រោមជាភាសាខ្មែរឱ្យបានត្រឹមត្រូវ ស្មោះត្រង់ តាមតួលេខពិត និងងាយយល់សម្រាប់អានជាសំឡេង៖

- ឈ្មោះ Ad: ${adName}
${campaignName ? `- ឈ្មោះ Campaign: ${campaignName}\n` : ''}- គោលដៅ Campaign (Objective): ${objective} (${resultLabel})
- រយៈពេលទិន្នន័យ: ${dateLabel}
${effectiveStatus ? `- ស្ថានភាព (Status): ${effectiveStatus}\n` : ''}${dailyBudget > 0 ? `- ថវិកាប្រចាំថ្ងៃ (Budget): $${dailyBudget.toFixed(2)}/ថ្ងៃ\n` : ''}- ប្រាក់ចំណាយ (Spend): $${spendStr}
- លទ្ធផល (${resultLabel}): ${resultsNum}
- ថ្លៃដើមក្នុងមួយលទ្ធផល (CPA): ${resultsNum > 0 ? `$${cpaStr}` : 'មិនទាន់មាន'}
- ការមើល (Impressions): ${impressionsNum}
- ការទៅដល់ (Reach): ${reachNum}
- Frequency: ${computedFrequency > 0 ? computedFrequency.toFixed(2) : 'N/A'}
- Clicks (All): ${clicksNum} | Link Clicks: ${linkClicksNum}
- CTR (All): ${computedCtr.toFixed(2)}%${computedLinkCtr > 0 ? ` | Link CTR: ${computedLinkCtr.toFixed(2)}%` : ''}
- CPC: ${computedCpc > 0 ? `$${computedCpc.toFixed(2)}` : 'N/A'} | CPM: ${computedCpm > 0 ? `$${computedCpm.toFixed(2)}` : 'N/A'}

កំណត់សម្គាល់សំខាន់បំផុតពីប្រព័ន្ធ៖
${sampleNote || `ទិន្នន័យមានទំហំគ្រប់គ្រាន់សម្រាប់វាយតម្លៃតាមបទដ្ឋាន ${isMessageObjective ? 'Messages (ល្អខ្លាំង ≤ $0.50, ល្អ $0.51-$1.00, មធ្យម $1.01-$2.00, ថ្លៃ > $2.00)' : 'Objective ជាក់ស្តែង (CTR, CPC, CPM, Cost/Result)'}។`}

ច្បាប់សំខាន់ៗ៖
1. ហាមកាឡៃ ឬគណនាតួលេខខុសពីខាងលើ។ ប្រើ CPA $${cpaStr}, Spend $${spendStr}, Results ${resultsNum}, Reach ${reachNum}, CTR ${computedCtr.toFixed(2)}%។
2. ប្រសិនបើទិន្នន័យនៅតិច (Spend < $2, Reach < 1000, ឬ Results < 5) ត្រូវប្រើ "statusColor": "yellow" និងហាមណែនាំឱ្យ Scale Up ភ្លាមៗ! ត្រូវណែនាំឱ្យបន្តរត់សិន ដើម្បីប្រមូលទិន្នន័យឱ្យគ្រប់គ្រាន់។
3. កុំនិយាយថាជា "ឆាត" បើ Objective មិនមែន Messages/Engagement — ប្រើពាក្យ "${resultLabel}" ឱ្យត្រូវតាម Objective។
4. សរសេរឱ្យខ្លី ខ្លឹម ច្បាស់លាស់ និងពិរោះសម្រាប់អានជាសំឡេង (analysis 2-3 ប្រយោគ, recommendation 1-2 ប្រយោគ)។
5. ប្រើតែអក្សរខ្មែរសុទ្ធ (និងពាក្យបច្ចេកទេសអង់គ្លេសដូច CPA, CTR, Reach, Scale Up) — ហាមលាយអក្សរថៃ ឬវៀតណាមដាច់ខាត។

ឆ្លើយតបជាទម្រង់ JSON សុទ្ធសាធតែប៉ុណ្ណោះ៖
{
  "statusColor": "green ឬ yellow ឬ red",
  "title": "ចំណងជើងសង្ខេបខ្លី ច្បាស់ និងត្រឹមត្រូវតាមស្ថានភាពពិត",
  "analysis": "ការវិភាគច្បាស់លាស់ 2-3 ប្រយោគ យោងតាមតួលេខពិត",
  "recommendation": "យោបល់ណែនាំជាក់ស្តែង 1-2 ប្រយោគ"
}
    `.trim();

    let jsonResult: Record<string, unknown> | null = null;
    let usedSource = '';
    let lastError = '';

    for (const model of AUDIT_MODELS) {
      for (let i = 0; i < apiKeys.length; i++) {
        try {
          const apiKey = apiKeys[i];
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.3,
              },
            }),
          });

          if (!res.ok) {
            lastError = `${model} Key #${i + 1}: HTTP ${res.status}`;
            console.warn(`⚠️ [ai-audit] ${lastError}`);
            continue;
          }

          const data = await res.json();
          let textResponse: string = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

          textResponse = textResponse.replace(/```json/gi, '').replace(/```/g, '').trim();
          const firstBrace = textResponse.indexOf('{');
          const lastBrace = textResponse.lastIndexOf('}');
          if (firstBrace !== -1 && lastBrace !== -1) {
            textResponse = textResponse.substring(firstBrace, lastBrace + 1);
          }

          const parsed = JSON.parse(textResponse);
          if (!parsed || typeof parsed !== 'object') {
            throw new Error('Invalid JSON structure');
          }

          jsonResult = parsed;
          usedSource = `✨ ដំណើរការដោយ Key ទី ${i + 1} (${model})`;
          break;
        } catch (err) {
          lastError = err instanceof Error ? err.message : 'Parse error';
          continue;
        }
      }
      if (jsonResult) break;
    }

    if (!jsonResult) {
      return NextResponse.json(
        { success: false, error: `API Keys ទាំងអស់កំពុងមានបញ្ហា ឬជាប់ Limit! (${lastError})` },
        { status: 500 }
      );
    }

    // ✅ ការពារកុំឱ្យ AI ប្រាប់បញ្ច្រាសការពិតពេលទិន្នន័យនៅតិចពេក
    const rawColor = String(jsonResult.statusColor || '').toLowerCase();
    let finalColor: 'green' | 'yellow' | 'red' =
      rawColor === 'green' || rawColor === 'yellow' || rawColor === 'red' ? rawColor : fallbackColor;
    if (isSmallSample && resultsNum > 0 && finalColor === 'green') {
      finalColor = 'yellow';
    }
    if (spendNum === 0 && resultsNum === 0) {
      finalColor = 'yellow';
    }

    const finalTitle =
      typeof jsonResult.title === 'string' && jsonResult.title.trim()
        ? jsonResult.title.trim()
        : fallbackTitle;

    return NextResponse.json({
      success: true,
      audit: {
        statusColor: finalColor,
        title: finalTitle,
        analysis: String(jsonResult.analysis || ''),
        recommendation: String(jsonResult.recommendation || ''),
        source: usedSource,
        metrics: {
          spend: spendStr,
          results: resultsNum,
          resultLabel,
          cpa: resultsNum > 0 ? cpaStr : null,
          reach: reachNum,
          impressions: impressionsNum,
          ctr: computedCtr.toFixed(2),
          clicks: clicksNum,
          frequency: computedFrequency > 0 ? computedFrequency.toFixed(2) : null,
          cpm: computedCpm > 0 ? computedCpm.toFixed(2) : null,
          cpc: computedCpc > 0 ? computedCpc.toFixed(2) : null,
          dateLabel,
          isSmallSample,
        },
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
