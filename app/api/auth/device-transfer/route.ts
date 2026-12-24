import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getClientIp, getCookieValue, safeTimingEqual } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { DEVICE_COOKIE_NAME, hashDeviceToken } from '@/lib/device-lock';

/**
 * POST /api/auth/device-transfer
 * Lets ONLY the exact requesting browser (verified by both `pollSecret` and `sb_did` HttpOnly cookie)
 * check whether the account owner tapped Allow / Block on Telegram.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`dev-transfer-poll:${ip}`, 60, 60 * 1000))) {
    return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 });
  }

  try {
    const body = await request.json();
    const requestId = typeof body?.requestId === 'string' ? body.requestId.trim() : '';
    const pollSecret = typeof body?.pollSecret === 'string' ? body.pollSecret.trim() : '';
    const deviceToken = getCookieValue(request, DEVICE_COOKIE_NAME);

    if (!requestId || !pollSecret || !deviceToken) {
      return NextResponse.json({ success: false, status: 'invalid' }, { status: 400 });
    }

    const { data: row, error } = await supabaseAdmin
      .from('device_transfer_requests')
      .select('id, status, expires_at, poll_secret_hash, new_device_token_hash')
      .eq('id', requestId)
      .maybeSingle();

    if (error || !row) {
      return NextResponse.json({ success: false, status: 'not_found' }, { status: 404 });
    }

    const presentedPollHash = hashDeviceToken(pollSecret);
    const presentedDidHash = hashDeviceToken(deviceToken);
    if (
      !safeTimingEqual(presentedPollHash, String(row.poll_secret_hash)) ||
      !safeTimingEqual(presentedDidHash, String(row.new_device_token_hash))
    ) {
      return NextResponse.json({ success: false, status: 'forbidden' }, { status: 403 });
    }

    if (row.status === 'pending' && new Date(row.expires_at).getTime() < Date.now()) {
      await supabaseAdmin
        .from('device_transfer_requests')
        .update({ status: 'expired' })
        .eq('id', row.id);
      return NextResponse.json({ success: true, status: 'expired' });
    }

    return NextResponse.json({ success: true, status: row.status });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Error' }, { status: 500 });
  }
}
