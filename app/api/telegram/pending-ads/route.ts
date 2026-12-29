import { NextResponse } from 'next/server';
import { requireAuthUser, sanitizeFbId } from '@/lib/auth-guard';
import { supabaseAdmin } from '@/lib/supabase-admin';

const MAX_PENDING_ADS = 30;
const MAX_PENDING_AGE_MS = 48 * 60 * 60 * 1000;

export interface PendingReviewAdItem {
  id: string;
  campaignId?: string;
  campaignName?: string;
  adName?: string;
  pageName?: string;
  budget?: string | number;
  createdAt: string;
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await req.json();
    const safeAdId = sanitizeFbId(body?.id || body?.adId);
    if (!safeAdId) {
      return NextResponse.json({ success: false, error: 'Invalid Ad ID' }, { status: 400 });
    }

    const now = Date.now();
    const meta = { ...(user.user_metadata || {}) };
    const existingRaw: any[] = Array.isArray(meta.pending_review_ads) ? meta.pending_review_ads : [];

    // Keep fresh items and drop duplicate of this adId
    const fresh: PendingReviewAdItem[] = existingRaw.filter((item) => {
      if (!item?.id || String(item.id) === safeAdId) return false;
      if (!item.createdAt) return true;
      const ms = Date.parse(String(item.createdAt));
      return Number.isNaN(ms) || now - ms < MAX_PENDING_AGE_MS;
    });

    const newItem: PendingReviewAdItem = {
      id: safeAdId,
      campaignId: body?.campaignId ? String(body.campaignId).slice(0, 64) : undefined,
      campaignName: body?.campaignName ? String(body.campaignName).slice(0, 200) : undefined,
      adName: body?.adName ? String(body.adName).slice(0, 200) : undefined,
      pageName: body?.pageName ? String(body.pageName).slice(0, 150) : undefined,
      budget: body?.budget !== undefined ? String(body.budget).slice(0, 40) : undefined,
      createdAt: new Date(now).toISOString(),
    };

    fresh.push(newItem);
    meta.pending_review_ads = fresh.slice(-MAX_PENDING_ADS);

    const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      user_metadata: meta,
    });
    if (updateErr) throw updateErr;

    return NextResponse.json({ success: true, count: meta.pending_review_ads.length });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to save pending ad' }, { status: 500 });
  }
}
