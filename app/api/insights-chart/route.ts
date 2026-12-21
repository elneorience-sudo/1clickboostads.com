import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';

function extractMessages(actions?: any[]): number {
  if (!Array.isArray(actions)) return 0;
  const preferredTypes = [
    'onsite_conversion.messaging_conversation_started_7d',
    'onsite_conversion.total_messaging_connection',
    'messaging_conversation_started_7d',
    'onsite_conversion.messaging_first_reply',
  ];
  for (const t of preferredTypes) {
    const found = actions.find((a: any) => a?.action_type === t);
    if (found && Number(found.value) > 0) return Number(found.value);
  }
  const fallback = actions.find(
    (a: any) => typeof a?.action_type === 'string' && a.action_type.includes('messaging')
  );
  return fallback ? Number(fallback.value || 0) : 0;
}

function formatDateYMD(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`insights-chart:${user.email}:${ip}`, 40, 60000))) {
    return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const rawAdAccountId = searchParams.get('adAccountId');
    const accessToken =
      request.headers.get('x-fb-access-token') ||
      searchParams.get('access_token') ||
      process.env.FACEBOOK_ACCESS_TOKEN;
    const granularity = (searchParams.get('granularity') || 'daily') as 'hourly' | 'daily' | 'monthly' | 'yearly';
    const interval = (searchParams.get('interval') || '1h') as '10m' | '30m' | '1h' | '4h';
    const range = searchParams.get('range') || '30d';
    const customSince = searchParams.get('since');
    const customUntil = searchParams.get('until');

    if (!rawAdAccountId || !accessToken) {
      return NextResponse.json({ success: false, error: 'Missing adAccountId or access_token' }, { status: 400 });
    }

    const targetAdAccountId = rawAdAccountId.startsWith('act_') ? rawAdAccountId : `act_${rawAdAccountId}`;
    const isHourly = granularity === 'hourly';
    const timeIncrement = isHourly || granularity === 'daily' ? '1' : 'monthly';

    const params = new URLSearchParams({
      fields: 'spend,impressions,reach,actions,date_start,date_stop',
      level: 'account',
      time_increment: timeIncrement,
      limit: isHourly ? '2000' : '500',
      access_token: accessToken,
    });

    if (isHourly) {
      params.set('breakdowns', 'hourly_stats_aggregated_by_advertiser_time_zone');
    }

    if (range === 'custom' && customSince && customUntil) {
      params.append('time_range', JSON.stringify({ since: customSince, until: customUntil }));
    } else if (range === 'all') {
      params.append('date_preset', 'maximum');
    } else {
      const now = new Date();
      const sinceDate = new Date(now);
      const daysMap: Record<string, number> = {
        '1d': 0,
        '3d': 2,
        '7d': 6,
        '14d': 13,
        '30d': 29,
        '90d': 89,
        '1y': 364,
      };
      const subtractDays = daysMap[range] ?? 29;
      sinceDate.setDate(now.getDate() - subtractDays);
      params.append('time_range', JSON.stringify({ since: formatDateYMD(sinceDate), until: formatDateYMD(now) }));
    }

    const fbUrl = `https://graph.facebook.com/v18.0/${targetAdAccountId}/insights?${params.toString()}`;

    // ទាញយកទិន្នន័យចំណាយតាម Campaign នីមួយៗ និងស្ថានភាព (Active/Paused) ក្នុងចន្លោះពេលដូចគ្នា
    const campParams = new URLSearchParams(params);
    campParams.set('fields', 'campaign_id,campaign_name,spend,actions');
    campParams.set('level', 'campaign');
    campParams.delete('time_increment');
    campParams.delete('breakdowns');
    const campUrl = `https://graph.facebook.com/v18.0/${targetAdAccountId}/insights?${campParams.toString()}`;
    const campStatusUrl = `https://graph.facebook.com/v18.0/${targetAdAccountId}/campaigns?fields=id,status,effective_status&limit=500&access_token=${accessToken}`;

    const [fbRes, campRes, statusRes] = await Promise.all([
      fetch(fbUrl, { cache: 'no-store' }),
      fetch(campUrl, { cache: 'no-store' }),
      fetch(campStatusUrl, { cache: 'no-store' }),
    ]);
    const [fbData, campData, statusData] = await Promise.all([
      fbRes.json(),
      campRes.json(),
      statusRes.json().catch(() => ({})),
    ]);

    if (fbData.error) {
      return NextResponse.json({ success: false, error: fbData.error.message }, { status: 400 });
    }

    const rawRows: any[] = Array.isArray(fbData.data) ? [...fbData.data] : [];

    // Follow pagination if hourly breakdown spans many days (> 1 page)
    let nextUrl: string | undefined = isHourly ? fbData?.paging?.next : undefined;
    let pageCount = 0;
    while (nextUrl && pageCount < 4) {
      pageCount++;
      try {
        const nextRes = await fetch(nextUrl, { cache: 'no-store' });
        const nextJson = await nextRes.json();
        if (Array.isArray(nextJson?.data)) {
          rawRows.push(...nextJson.data);
        }
        nextUrl = nextJson?.paging?.next;
      } catch {
        break;
      }
    }

    // Aggregate by day+hour (YYYY-MM-DDTHH:00) or year/month/day
    const bucketMap = new Map<
      string,
      { date: string; label: string; messages: number; spend: number; impressions: number; reach: number }
    >();

    if (isHourly) {
      const seedDates = new Set<string>();
      for (const row of rawRows) {
        if (row?.date_start) seedDates.add(String(row.date_start));
      }
      const sortedDates = Array.from(seedDates).sort();
      const stepHours = interval === '4h' ? 4 : 1;
      for (const dateStr of sortedDates) {
        const dt = new Date(dateStr + 'T00:00:00');
        const dayLabel = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        for (let h = 0; h < 24; h += stepHours) {
          const hh = `${String(h).padStart(2, '0')}:00`;
          const key = `${dateStr}T${hh}`;
          const label =
            interval === '4h'
              ? `${dayLabel} ${String(h).padStart(2, '0')}-${String(h + 4).padStart(2, '0')}h`
              : `${dayLabel} ${hh}`;
          bucketMap.set(key, {
            date: key,
            label,
            messages: 0,
            spend: 0,
            impressions: 0,
            reach: 0,
          });
        }
      }
    }

    for (const row of rawRows) {
      let key = '';
      let label = '';

      if (isHourly) {
        const start = String(row.date_start || '');
        const rawHour = String(row.hourly_stats_aggregated_by_advertiser_time_zone || '');
        const hhNum = parseInt(rawHour.slice(0, 2), 10);
        if (!start || Number.isNaN(hhNum) || hhNum < 0 || hhNum > 23) continue;
        const bucketHour = interval === '4h' ? Math.floor(hhNum / 4) * 4 : hhNum;
        const hh = `${String(bucketHour).padStart(2, '0')}:00`;
        const dt = new Date(start + 'T00:00:00');
        const dayLabel = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        key = `${start}T${hh}`;
        label =
          interval === '4h'
            ? `${dayLabel} ${String(bucketHour).padStart(2, '0')}-${String(bucketHour + 4).padStart(2, '0')}h`
            : `${dayLabel} ${hh}`;
      } else {
        const start = String(row.date_start || '');
        if (!start) continue;

        key = start;
        label = start;

        if (granularity === 'yearly') {
          key = start.slice(0, 4);
          label = key;
        } else if (granularity === 'monthly') {
          key = start.slice(0, 7);
          const [yr, mo] = key.split('-');
          const dt = new Date(Number(yr), Number(mo) - 1, 1);
          label = dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
        } else {
          const dt = new Date(start + 'T00:00:00');
          label = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        }
      }

      const prev = bucketMap.get(key) || {
        date: key,
        label,
        messages: 0,
        spend: 0,
        impressions: 0,
        reach: 0,
      };

      prev.messages += extractMessages(row.actions);
      prev.spend += Number(row.spend || 0);
      prev.impressions += Number(row.impressions || 0);
      prev.reach += Number(row.reach || 0);

      bucketMap.set(key, prev);
    }

    const series = Array.from(bucketMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((pt) => ({
        ...pt,
        spend: Number(pt.spend.toFixed(2)),
        cpa: pt.messages > 0 ? Number((pt.spend / pt.messages).toFixed(2)) : 0,
      }));

    const totalMessages = series.reduce((s, p) => s + p.messages, 0);
    const totalSpend = Number(series.reduce((s, p) => s + p.spend, 0).toFixed(2));
    const avgCpa = totalMessages > 0 ? Number((totalSpend / totalMessages).toFixed(2)) : 0;

    // Compare second half vs first half for momentum percentage
    const mid = Math.floor(series.length / 2);
    const firstHalf = series.slice(0, mid);
    const secondHalf = series.slice(mid);
    const sumField = (arr: typeof series, key: 'messages' | 'spend') =>
      arr.reduce((acc, item) => acc + item[key], 0);

    const calcPct = (key: 'messages' | 'spend') => {
      if (firstHalf.length === 0 || secondHalf.length === 0) return 0;
      const a = sumField(firstHalf, key);
      const b = sumField(secondHalf, key);
      if (a === 0) return b > 0 ? 100 : 0;
      return Number((((b - a) / a) * 100).toFixed(1));
    };

    const peakMessages = series.reduce(
      (best, cur) => (cur.messages > best.messages ? cur : best),
      series[0] || { date: '-', label: '-', messages: 0 }
    );
    const peakSpend = series.reduce(
      (best, cur) => (cur.spend > best.spend ? cur : best),
      series[0] || { date: '-', label: '-', spend: 0 }
    );

    // រៀបចំបញ្ជីការចំណាយរបស់ Ads / Campaigns ទាំងអស់សម្រាប់ Donut Chart
    const statusMap = new Map<string, string>();
    if (Array.isArray(statusData?.data)) {
      for (const sc of statusData.data) {
        if (sc?.id) {
          statusMap.set(String(sc.id), String(sc.effective_status || sc.status || '').toUpperCase());
        }
      }
    }

    const rawCampRows: any[] = Array.isArray(campData?.data) ? campData.data : [];
    const parsedCamps = rawCampRows
      .map((r: any) => {
        const id = String(r.campaign_id || r.campaign_name || Math.random());
        const spendVal = Number(r.spend || 0);
        const msgVal = extractMessages(r.actions);
        const effStatus = statusMap.get(id) || '';
        const isInactive =
          effStatus === 'PAUSED' ||
          effStatus === 'CAMPAIGN_PAUSED' ||
          effStatus === 'ADSET_PAUSED' ||
          effStatus === 'ARCHIVED' ||
          effStatus === 'DELETED' ||
          effStatus === 'DISAPPROVED' ||
          effStatus === 'WITH_ISSUES' ||
          effStatus === 'OFF';
        return {
          id,
          name: String(r.campaign_name || 'Campaign'),
          spend: Number(spendVal.toFixed(2)),
          messages: msgVal,
          cpa: msgVal > 0 ? Number((spendVal / msgVal).toFixed(2)) : 0,
          effective_status: effStatus,
          isInactive,
        };
      })
      .filter((c) => c.spend > 0)
      .sort((a, b) => b.spend - a.spend);

    const campTotalSpend = parsedCamps.reduce((s, c) => s + c.spend, 0);
    const spendDistribution = parsedCamps.map((c) => ({
      ...c,
      pct: campTotalSpend > 0 ? Number(((c.spend / campTotalSpend) * 100).toFixed(1)) : 0,
    }));

    return NextResponse.json({
      success: true,
      series,
      spendDistribution,
      summary: {
        totalMessages,
        totalSpend,
        avgCpa,
        avgMessages: series.length > 0 ? Number((totalMessages / series.length).toFixed(1)) : 0,
        avgSpend: series.length > 0 ? Number((totalSpend / series.length).toFixed(2)) : 0,
        messagesChangePct: calcPct('messages'),
        spendChangePct: calcPct('spend'),
        peakMessagesLabel: peakMessages.label,
        peakMessagesValue: peakMessages.messages,
        peakSpendLabel: peakSpend.label,
        peakSpendValue: peakSpend.spend,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
