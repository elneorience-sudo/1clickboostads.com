import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAuthUser, getCookieValue, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { clearAuthCookies, createEphemeralSupabaseClient } from '@/lib/auth-cookies';
import {
  DEVICE_COOKIE_NAME,
  clearDeviceCookie,
  hashDeviceToken,
  markDeviceSlotsResetPending,
  sanitizeClientDeviceLabel,
} from '@/lib/device-lock';

/**
 * GET /api/devices
 * Returns the authenticated user's locked devices (1 PC + 1 Phone) without leaking any token hashes.
 */
export async function GET(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  try {
    const currentToken = getCookieValue(request, DEVICE_COOKIE_NAME);
    const currentHash = currentToken ? hashDeviceToken(currentToken) : null;

    const { data, error } = await supabaseAdmin
      .from('user_devices')
      .select('id, device_type, device_label, last_ip, first_seen_at, last_seen_at, device_token_hash')
      .eq('user_id', user.id)
      .order('device_type', { ascending: true });

    if (error) {
      const msg = String(error.message || '').toLowerCase();
      if (error.code === '42P01' || error.code === 'PGRST205' || msg.includes('does not exist')) {
        return NextResponse.json({ success: true, devices: [], migrationPending: true });
      }
      throw error;
    }

    const devices = (data || []).map(({ device_token_hash, ...rest }) => ({
      ...rest,
      isCurrent: Boolean(currentHash && device_token_hash === currentHash),
    }));

    return NextResponse.json({ success: true, devices });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Error loading devices' }, { status: 500 });
  }
}

/**
 * PATCH /api/devices
 * Refreshes the detailed hardware/model label for the CALLER's currently trusted device only.
 */
export async function PATCH(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) {
    return errorResponse || NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`devices-label:${user.id}:${ip}`, 20, 60 * 1000))) {
    return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 });
  }

  try {
    const currentToken = getCookieValue(request, DEVICE_COOKIE_NAME);
    if (!currentToken) {
      return NextResponse.json({ success: false, error: 'Missing device token' }, { status: 400 });
    }
    const currentHash = hashDeviceToken(currentToken);

    const body = await request.json();
    const deviceLabel = sanitizeClientDeviceLabel(body?.deviceLabel, request.headers.get('user-agent'));

    const { data, error } = await supabaseAdmin
      .from('user_devices')
      .update({
        device_label: deviceLabel,
        last_ip: ip,
        last_seen_at: new Date().toISOString(),
      })
      .eq('user_id', user.id)
      .eq('device_token_hash', currentHash)
      .select('id, device_type, device_label')
      .maybeSingle();

    if (error) {
      const msg = String(error.message || '').toLowerCase();
      if (error.code === '42P01' || error.code === 'PGRST205' || msg.includes('does not exist')) {
        return NextResponse.json({ success: false, migrationPending: true }, { status: 200 });
      }
      throw error;
    }

    if (!data) {
      return NextResponse.json({ success: false, error: 'Current device not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, device: data });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Error updating device label' }, { status: 500 });
  }
}

/**
 * DELETE /api/devices
 * Allows the account owner to remove a locked device slot (`pc` or `phone`) after re-verifying their password.
 */
export async function DELETE(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user || !user.email) {
    return errorResponse || NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`devices-remove:${user.id}:${ip}`, 10, 60 * 1000))) {
    return NextResponse.json(
      { success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំ ១ នាទីសិន!' },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const deviceType = body?.deviceType === 'pc' || body?.deviceType === 'phone' ? body.deviceType : null;
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';

    if (!deviceType) {
      return NextResponse.json({ success: false, error: 'Invalid device type' }, { status: 400 });
    }
    if (!currentPassword) {
      return NextResponse.json(
        { success: false, error: 'សូមបញ្ចូលលេខសម្ងាត់បច្ចុប្បន្នដើម្បីបញ្ជាក់!' },
        { status: 400 }
      );
    }

    // Re-authenticate password via ephemeral client
    const verifyClient = createEphemeralSupabaseClient();
    const { data: verifyData, error: verifyErr } = await verifyClient.auth.signInWithPassword({
      email: user.email.trim().toLowerCase(),
      password: currentPassword,
    });
    if (verifyData?.session?.access_token) {
      await supabaseAdmin.auth.admin.signOut(verifyData.session.access_token, 'local').catch(() => {});
    }
    if (verifyErr || !verifyData?.user) {
      return NextResponse.json(
        { success: false, error: 'លេខសម្ងាត់មិនត្រឹមត្រូវទេ!' },
        { status: 403 }
      );
    }

    const currentToken = getCookieValue(request, DEVICE_COOKIE_NAME);
    const currentHash = currentToken ? hashDeviceToken(currentToken) : null;

    const { data: targetRow } = await supabaseAdmin
      .from('user_devices')
      .select('id, device_token_hash')
      .eq('user_id', user.id)
      .eq('device_type', deviceType)
      .maybeSingle();

    const removingSelf = Boolean(targetRow && currentHash && targetRow.device_token_hash === currentHash);

    await supabaseAdmin
      .from('user_devices')
      .delete()
      .eq('user_id', user.id)
      .eq('device_type', deviceType);

    await supabaseAdmin
      .from('device_transfer_requests')
      .update({ status: 'expired' })
      .eq('user_id', user.id)
      .eq('device_type', deviceType)
      .eq('status', 'pending');

    // Prevent the removed old device from silently re-registering via old cookies
    await markDeviceSlotsResetPending(user.id, [deviceType]);

    const res = NextResponse.json({
      success: true,
      removedSelf: removingSelf,
      message: removingSelf
        ? 'បានដកឧបករណ៍នេះចេញហើយ — កំពុង Logout!'
        : `បានដក ${deviceType === 'phone' ? 'ទូរស័ព្ទ (Phone)' : 'កុំព្យូទ័រ (PC)'} ចាស់ចេញរួចរាល់! ឥឡូវឧបករណ៍ថ្មីអាច Login បានហើយ។`,
    });

    if (removingSelf) {
      clearAuthCookies(res, request);
      clearDeviceCookie(res, request);
    }
    return res;
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Error removing device' }, { status: 500 });
  }
}
