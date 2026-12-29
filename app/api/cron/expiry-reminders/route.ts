import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { notifyExpiryWarning } from '@/lib/telegram';

export const maxDuration = 60;

function verifyBearerSecret(authHeader: string, secret: string): boolean {
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getPhnomPenhDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization') || '';
  const explicitCronSecret = process.env.CRON_SECRET;
  const fallbackSecret = process.env.BANK_WEBHOOK_SECRET;
  const isVercelCron = req.headers.get('x-vercel-cron') === '1';

  // 🔒 បើកំណត់ CRON_SECRET រួចហើយ ត្រូវបង្ខំឱ្យផ្ទៀងផ្ទាត់ Bearer Token ជានិច្ច (ការពារ Spoof Header x-vercel-cron)
  if (explicitCronSecret) {
    if (!verifyBearerSecret(authHeader, explicitCronSecret)) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
  } else if (!isVercelCron && fallbackSecret && !verifyBearerSecret(authHeader, fallbackSecret)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const now = new Date();
    const todayKey = getPhnomPenhDateKey(now);
    const windowEnd = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    const { data: subs, error: subErr } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('id, client_name, email, user_id, expiry_date, status')
      .not('expiry_date', 'is', null)
      .gt('expiry_date', now.toISOString())
      .lte('expiry_date', windowEnd.toISOString());

    if (subErr) throw subErr;

    if (!subs || subs.length === 0) {
      return NextResponse.json({ ok: true, date: todayKey, checked: 0, sent: 0, skipped: 0, failed: 0 });
    }

    const { data: listed, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listErr) throw listErr;

    const users = listed?.users || [];
    const byId = new Map<string, (typeof users)[number]>();
    const byEmail = new Map<string, (typeof users)[number]>();
    for (const u of users) {
      if (u.id) byId.set(u.id, u);
      if (u.email) byEmail.set(u.email.trim().toLowerCase(), u);
    }

    let sent = 0;
    let skipped = 0;
    let failed = 0;
    const processedUserIds = new Set<string>();

    for (const sub of subs) {
      const status = String(sub.status || '').trim().toLowerCase();
      if (status === 'rejected' || status === 'cancelled' || status === 'inactive') {
        skipped++;
        continue;
      }

      const emailKey = String(sub.email || '').trim().toLowerCase();
      const user = (sub.user_id && byId.get(String(sub.user_id))) || (emailKey ? byEmail.get(emailKey) : undefined);
      if (!user || processedUserIds.has(user.id)) {
        skipped++;
        continue;
      }

      const meta = user.user_metadata || {};
      const chatId = String(meta.telegram_chat_id || '').trim();
      const prefs = meta.telegram_alert_prefs;
      const allowExpiry = !(prefs && typeof prefs === 'object' && 'expiry' in prefs && prefs.expiry === false);

      if (!chatId || !allowExpiry) {
        skipped++;
        continue;
      }

      if (meta.last_expiry_telegram_alert === todayKey) {
        skipped++;
        continue;
      }

      const expiry = new Date(sub.expiry_date);
      const diffMs = expiry.getTime() - now.getTime();
      const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      if (daysLeft <= 0 || daysLeft > 3) {
        skipped++;
        continue;
      }

      processedUserIds.add(user.id);

      const clientName =
        String(sub.client_name || '').trim() ||
        String(user.email || '').split('@')[0] ||
        'អតិថិជន';

      const res = await notifyExpiryWarning({
        clientName,
        daysLeft,
        expiryDate: expiry.toLocaleDateString('km-KH', { timeZone: 'Asia/Phnom_Penh' }),
        chatId,
      });

      if (res.success) {
        sent++;
        await supabaseAdmin.auth.admin
          .updateUserById(user.id, {
            user_metadata: {
              ...meta,
              last_expiry_telegram_alert: todayKey,
            },
          })
          .catch(() => {});
      } else {
        failed++;
      }
    }

    return NextResponse.json({
      ok: true,
      date: todayKey,
      checked: subs.length,
      sent,
      skipped,
      failed,
    });
  } catch (err: any) {
    console.error('Expiry reminder cron error:', err);
    return NextResponse.json({ ok: false, error: err?.message || 'Cron error' }, { status: 500 });
  }
}
