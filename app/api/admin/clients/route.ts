import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAdminUser, isAdminEmail } from '@/lib/auth-guard';
import { signClientSlipUrls, normalizePaymentHistorySlipRefs } from '@/lib/storage-security';
import { markDeviceSlotsResetPending } from '@/lib/device-lock';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ktffbvofphhstlnjgjjo.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_cWumcarcxCV4weKVJdHQ3w_0WwLj6sd';

const SAFE_CLIENT_COLUMNS =
  'id, client_name, email, phone, package_name, start_date, expiry_date, amount, status, created_at, linked_fb_page, user_id, facebook_user_id, access_token, page_id, page_name, ad_account_id, billing_cycle, slip_status, slip_url, payment_history';

export async function GET(request: Request) {
  const { errorResponse } = await requireAdminUser(request);
  if (errorResponse) return errorResponse;

  try {
    const { data, error } = await supabaseAdmin
      .from('customer_subscriptions')
      .select(SAFE_CLIENT_COLUMNS)
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Fetch active locked device slots per email (gracefully ignored if migration not yet run)
    const deviceSummaryByEmail = new Map<string, string[]>();
    try {
      const { data: devRows } = await supabaseAdmin
        .from('user_devices')
        .select('email, device_type');
      for (const row of devRows || []) {
        const em = String(row.email || '').trim().toLowerCase();
        if (!em) continue;
        const list = deviceSummaryByEmail.get(em) || [];
        if (!list.includes(row.device_type)) list.push(row.device_type);
        deviceSummaryByEmail.set(em, list);
      }
    } catch {}

    const sanitizedClients = await Promise.all(
      (data || []).map(async ({ access_token, ...rest }) => {
        const signed = await signClientSlipUrls(rest, 3600);
        const em = String(rest.email || '').trim().toLowerCase();
        return {
          ...signed,
          has_fb_connected: Boolean(access_token),
          active_devices: deviceSummaryByEmail.get(em) || [],
        };
      })
    );
    return NextResponse.json({ success: true, clients: sanitizedClients });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const { user, errorResponse } = await requireAdminUser(request);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { id, action } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing client ID' }, { status: 400 });
    }

    if (action === 'extend_client') {
      const adminPassword = typeof body.adminPassword === 'string' ? body.adminPassword : '';
      if (!adminPassword.trim()) {
        return NextResponse.json(
          { success: false, error: 'សូមបញ្ចូលលេខសម្ងាត់ Admin ដើម្បីបញ្ជាក់ការបន្តសុពលភាព' },
          { status: 400 }
        );
      }

      if (!user?.email) {
        return NextResponse.json(
          { success: false, error: 'រកមិនឃើញអ៊ីមែលគណនី Admin ទេ' },
          { status: 401 }
        );
      }

      // ផ្ទៀងផ្ទាត់លេខសម្ងាត់ Admin លើ Ephemeral Client ដាច់ដោយឡែក
      const verifyClient = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });

      const { data: verifyData, error: verifyError } = await verifyClient.auth.signInWithPassword({
        email: user.email.trim().toLowerCase(),
        password: adminPassword,
      });

      if (verifyData?.session?.access_token) {
        await supabaseAdmin.auth.admin
          .signOut(verifyData.session.access_token, 'local')
          .catch(() => {});
      }

      if (verifyError || !verifyData?.user) {
        return NextResponse.json(
          { success: false, error: 'លេខសម្ងាត់ Admin មិនត្រឹមត្រូវទេ!' },
          { status: 401 }
        );
      }

      const days = Math.max(1, Math.min(3650, Number(body.additionalDays) || 30));
      const { data: current, error: fetchErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .select('expiry_date')
        .eq('id', id)
        .single();
      if (fetchErr) throw fetchErr;

      const currentExpiry = current?.expiry_date ? new Date(current.expiry_date) : new Date();
      const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
      baseDate.setDate(baseDate.getDate() + days);

      const { error } = await supabaseAdmin
        .from('customer_subscriptions')
        .update({
          expiry_date: baseDate.toISOString(),
          status: 'active',
          slip_status: 'approved',
        })
        .eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true, expiry_date: baseDate.toISOString() });
    }

    if (action === 'renew_30d') {
      const { data: current, error: fetchErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .select('expiry_date')
        .eq('id', id)
        .single();
      if (fetchErr) throw fetchErr;

      const currentExpiry = current?.expiry_date ? new Date(current.expiry_date) : new Date();
      const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
      baseDate.setDate(baseDate.getDate() + 30);

      const { error } = await supabaseAdmin
        .from('customer_subscriptions')
        .update({
          expiry_date: baseDate.toISOString(),
          status: 'active',
        })
        .eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true, expiry_date: baseDate.toISOString() });
    }

    if (action === 'approve_slip') {
      const { data: current, error: fetchErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .select('expiry_date, amount, payment_history')
        .eq('id', id)
        .single();
      if (fetchErr) throw fetchErr;

      const updateData: any = {
        slip_status: 'approved',
        status: 'active',
      };

      if (body.withExtension) {
        const finalAmount = body.amount !== undefined ? Number(body.amount) || 0 : Number(current?.amount || 0);
        const currentExpiry = current?.expiry_date ? new Date(current.expiry_date) : new Date();
        const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
        baseDate.setDate(baseDate.getDate() + 30);

        updateData.amount = finalAmount;
        updateData.expiry_date = baseDate.toISOString();
        if (Array.isArray(body.payment_history)) {
          updateData.payment_history = normalizePaymentHistorySlipRefs(body.payment_history);
        }
      }

      const { error } = await supabaseAdmin
        .from('customer_subscriptions')
        .update(updateData)
        .eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (action === 'reset_devices') {
      const { data: targetClient, error: fetchErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .select('id, email, user_id')
        .eq('id', id)
        .single();
      if (fetchErr || !targetClient) {
        return NextResponse.json({ success: false, error: 'រកមិនឃើញគណនីអតិថិជននេះទេ!' }, { status: 404 });
      }

      const targetEmail = String(targetClient.email || '').trim().toLowerCase();
      const adminEmail = String(user?.email || '').trim().toLowerCase();

      // If resetting Admin's own devices, require Admin password confirmation too
      if (targetEmail === adminEmail) {
        const adminPassword = typeof body.adminPassword === 'string' ? body.adminPassword : '';
        if (!adminPassword.trim()) {
          return NextResponse.json(
            { success: false, error: 'សូមបញ្ចូលលេខសម្ងាត់ Admin ដើម្បី Reset ឧបករណ៍គណនី Admin!' },
            { status: 400 }
          );
        }
        const verifyClient = createClient(supabaseUrl, supabaseAnonKey, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
        const { data: verifyData, error: verifyError } = await verifyClient.auth.signInWithPassword({
          email: adminEmail,
          password: adminPassword,
        });
        if (verifyData?.session?.access_token) {
          await supabaseAdmin.auth.admin.signOut(verifyData.session.access_token, 'local').catch(() => {});
        }
        if (verifyError || !verifyData?.user) {
          return NextResponse.json({ success: false, error: 'លេខសម្ងាត់ Admin មិនត្រឹមត្រូវទេ!' }, { status: 401 });
        }
      }

      const matchQuery = targetClient.user_id
        ? supabaseAdmin.from('user_devices').delete().or(`user_id.eq.${targetClient.user_id},email.eq.${targetEmail}`)
        : supabaseAdmin.from('user_devices').delete().eq('email', targetEmail);

      const { error: delErr } = await matchQuery;
      if (delErr) {
        const msg = String(delErr.message || '').toLowerCase();
        if (delErr.code === '42P01' || delErr.code === 'PGRST205' || msg.includes('does not exist')) {
          return NextResponse.json(
            { success: false, error: 'តារាង user_devices មិនទាន់ត្រូវបានបង្កើត! សូម Run supabase_device_lock.sql ក្នុង Supabase SQL Editor ជាមុនសិន។' },
            { status: 400 }
          );
        }
        throw delErr;
      }

      await supabaseAdmin
        .from('device_transfer_requests')
        .update({ status: 'expired' })
        .eq('email', targetEmail)
        .eq('status', 'pending');

      // 🔒 Force-kick BOTH old PC & old Phone sessions on their next API call / heartbeat
      // (prevents old cookies from silently re-registering into the cleared user_devices slots!)
      let targetUserId = targetClient.user_id ? String(targetClient.user_id) : '';
      if (!targetUserId) {
        const { data: listed } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const matched = (listed?.users || []).find(
          (u) => String(u.email || '').trim().toLowerCase() === targetEmail
        );
        if (matched?.id) targetUserId = matched.id;
      }
      if (targetUserId) {
        await markDeviceSlotsResetPending(targetUserId, ['pc', 'phone']);
      }

      return NextResponse.json({
        success: true,
        message: `បាន Reset ឧបករណ៍ (PC & Phone) របស់ ${targetEmail} រួចរាល់! គណនីចាស់នឹងត្រូវ Logout ភ្លាមៗ (ការភ្ជាប់ Facebook មិនប៉ះពាល់ទេ)។`,
      });
    }

    if (action === 'reject_slip') {
      const updateData: any = { slip_status: 'rejected' };
      if (Array.isArray(body.payment_history)) {
        updateData.payment_history = normalizePaymentHistorySlipRefs(body.payment_history);
      }
      const { error } = await supabaseAdmin
        .from('customer_subscriptions')
        .update(updateData)
        .eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    // Default: Full edit client fields (strictly whitelisted columns, never plaintext password)
    const updatePayload: any = {};
    if (body.client_name !== undefined) updatePayload.client_name = String(body.client_name);
    if (body.email !== undefined) updatePayload.email = String(body.email).trim().toLowerCase();
    if (body.phone !== undefined) updatePayload.phone = String(body.phone);
    if (body.linked_fb_page !== undefined) updatePayload.linked_fb_page = body.linked_fb_page;
    if (body.package_name !== undefined) updatePayload.package_name = String(body.package_name);
    if (body.amount !== undefined) updatePayload.amount = Number(body.amount) || 0;
    if (body.start_date) updatePayload.start_date = new Date(body.start_date).toISOString();
    if (body.expiry_date) updatePayload.expiry_date = new Date(body.expiry_date).toISOString();
    if (body.slip_status !== undefined) updatePayload.slip_status = body.slip_status;
    if (body.status !== undefined) updatePayload.status = body.status;

    const { error } = await supabaseAdmin
      .from('customer_subscriptions')
      .update(updatePayload)
      .eq('id', id);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const { user: adminUser, errorResponse } = await requireAdminUser(request);
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing client ID' }, { status: 400 });
    }

    const { data: targetClient, error: fetchErr } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('id, email, user_id')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!targetClient) {
      return NextResponse.json({ success: false, error: 'រកមិនឃើញគណនីអតិថិជននេះទេ!' }, { status: 404 });
    }

    const targetEmail = String(targetClient.email || '').trim().toLowerCase();
    if (isAdminEmail(targetEmail)) {
      return NextResponse.json(
        { success: false, error: 'មិនអាចលុបគណនី Admin បានទេ!' },
        { status: 400 }
      );
    }

    // Resolve Supabase Auth user ID (handles legacy rows where customer_subscriptions.user_id is null)
    let targetUserId = targetClient.user_id ? String(targetClient.user_id).trim() : '';
    if (!targetUserId && targetEmail) {
      const perPage = 1000;
      for (let page = 1; page <= 10; page++) {
        const { data: listed, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
          page,
          perPage,
        });
        if (listErr) break;
        const users = listed?.users || [];
        const matched = users.find(
          (u) => String(u.email || '').trim().toLowerCase() === targetEmail
        );
        if (matched?.id) {
          targetUserId = matched.id;
          break;
        }
        if (users.length < perPage) break;
      }
    }

    if (targetUserId && adminUser?.id && targetUserId === adminUser.id) {
      return NextResponse.json(
        { success: false, error: 'មិនអាចលុបគណនី Admin ដែលកំពុងប្រើប្រាស់បានទេ!' },
        { status: 400 }
      );
    }

    const isMissingTable = (err: any) => {
      const code = String(err?.code || '');
      const msg = String(err?.message || '').toLowerCase();
      return (
        code === '42P01' ||
        code === 'PGRST205' ||
        msg.includes('does not exist') ||
        msg.includes('could not find the table')
      );
    };

    // 1. Delete trusted devices (PC & Phone)
    if (targetUserId) {
      const { error: devByIdErr } = await supabaseAdmin
        .from('user_devices')
        .delete()
        .eq('user_id', targetUserId);
      if (devByIdErr && !isMissingTable(devByIdErr)) throw devByIdErr;
    }
    if (targetEmail) {
      const { error: devByEmailErr } = await supabaseAdmin
        .from('user_devices')
        .delete()
        .eq('email', targetEmail);
      if (devByEmailErr && !isMissingTable(devByEmailErr)) throw devByEmailErr;
    }

    // 2. Delete device transfer requests
    if (targetUserId) {
      const { error: reqByIdErr } = await supabaseAdmin
        .from('device_transfer_requests')
        .delete()
        .eq('user_id', targetUserId);
      if (reqByIdErr && !isMissingTable(reqByIdErr)) throw reqByIdErr;
    }
    if (targetEmail) {
      const { error: reqByEmailErr } = await supabaseAdmin
        .from('device_transfer_requests')
        .delete()
        .eq('email', targetEmail);
      if (reqByEmailErr && !isMissingTable(reqByEmailErr)) throw reqByEmailErr;
    }

    // 3. Delete Supabase Auth user (revokes login & sessions permanently)
    let deletedAuthUser = false;
    if (targetUserId) {
      const { error: authDelErr } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);
      if (authDelErr) {
        const msg = String(authDelErr.message || '').toLowerCase();
        const isNotFound =
          (authDelErr as any)?.status === 404 ||
          (authDelErr as any)?.code === 'user_not_found' ||
          msg.includes('not found');
        if (!isNotFound) throw authDelErr;
      } else {
        deletedAuthUser = true;
      }
    }

    // 4. Delete customer_subscriptions row
    const { error } = await supabaseAdmin
      .from('customer_subscriptions')
      .delete()
      .eq('id', id);

    if (error) throw error;

    return NextResponse.json({
      success: true,
      deletedAuthUser,
      email: targetEmail,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
