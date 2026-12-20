import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';

const DEFAULT_BOT_TOKEN = '9236028615:AAFdHtVck66228YhbaCHtFVR7ZAqh2wG4Ts';
const ADMIN_USERNAMES = new Set(['sengsoveasna']);

function verifySecretToken(provided: string | null, expected: string | undefined): boolean {
  if (!expected) return true;
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function tgCall(method: string, payload: Record<string, unknown>) {
  const token = process.env.TELEGRAM_BOT_TOKEN || DEFAULT_BOT_TOKEN;
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json().catch(() => ({}));
}

export async function POST(req: Request) {
  const secret = req.headers.get('x-telegram-bot-api-secret-token');
  if (!verifySecretToken(secret, process.env.BANK_WEBHOOK_SECRET)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const update = await req.json();
    const cb = update?.callback_query;
    if (!cb) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const data = String(cb.data || '');
    const fromUser = cb.from || {};
    const fromUsername = String(fromUser.username || '').toLowerCase();
    const message = cb.message;
    const chatId = message?.chat?.id ? String(message.chat.id) : '';
    const messageId = message?.message_id;
    const originalText = String(message?.text || '');

    // អនុញ្ញាតតែ Admin (@sengsoveasna) ប៉ុណ្ណោះ
    const adminChatId = process.env.TELEGRAM_CHAT_ID ? String(process.env.TELEGRAM_CHAT_ID) : '';
    if (!ADMIN_USERNAMES.has(fromUsername) && (!adminChatId || chatId !== adminChatId)) {
      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: '⛔ មានតែ Admin @sengsoveasna ប៉ុណ្ណោះដែលអាចចុច Approve / Reject បាន!',
        show_alert: true,
      });
      return NextResponse.json({ ok: true, denied: true });
    }

    const parts = data.split(':');
    const action = parts[0];
    const subId = parts[1];
    const daysRaw = Number(parts[2]);
    const days = Number.isFinite(daysRaw) && daysRaw > 0 && daysRaw <= 3650 ? daysRaw : 30;

    if (!subId || (action !== 'approve' && action !== 'reject')) {
      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: 'Invalid action',
      });
      return NextResponse.json({ ok: true });
    }

    const { data: current, error: fetchErr } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('id, email, client_name, expiry_date, payment_history, slip_status')
      .eq('id', subId)
      .maybeSingle();

    if (fetchErr || !current) {
      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: '❌ រកមិនឃើញគណនីអតិថិជននេះទេ!',
        show_alert: true,
      });
      return NextResponse.json({ ok: true });
    }

    const history = Array.isArray(current.payment_history) ? [...current.payment_history] : [];
    const pendingIdx = history.findIndex((item: any) => item?.status === 'pending');
    const actor = fromUsername ? `@${fromUsername}` : 'Admin';
    const nowIso = new Date().toISOString();

    if (action === 'approve') {
      const currentExpiry = current.expiry_date ? new Date(current.expiry_date) : new Date();
      const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
      baseDate.setDate(baseDate.getDate() + days);

      if (pendingIdx !== -1) {
        history[pendingIdx] = {
          ...history[pendingIdx],
          status: 'approved',
          approved_by: actor,
          verified_at: nowIso,
        };
      }

      const { error: updateErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .update({
          status: 'active',
          slip_status: 'approved',
          expiry_date: baseDate.toISOString(),
          payment_history: history,
        })
        .eq('id', subId);

      if (updateErr) throw updateErr;

      const expiryLabel = baseDate.toLocaleDateString('km-KH');
      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: `✅ Approved +${days} ថ្ងៃ រួចរាល់!`,
      });

      if (chatId && messageId) {
        await tgCall('editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          text: `${originalText}\n\n✅ APPROVED ដោយ ${actor} (+${days} ថ្ងៃ • ផុតកំណត់: ${expiryLabel})`,
          reply_markup: { inline_keyboard: [] },
        });
      }
    } else {
      if (pendingIdx !== -1) {
        history[pendingIdx] = {
          ...history[pendingIdx],
          status: 'rejected',
          rejected_by: actor,
          rejected_at: nowIso,
        };
      }

      const { error: updateErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .update({
          slip_status: 'rejected',
          payment_history: history,
        })
        .eq('id', subId);

      if (updateErr) throw updateErr;

      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: '❌ Rejected រួចរាល់!',
      });

      if (chatId && messageId) {
        await tgCall('editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          text: `${originalText}\n\n❌ REJECTED ដោយ ${actor}`,
          reply_markup: { inline_keyboard: [] },
        });
      }
    }

    return NextResponse.json({ ok: true, action, subId });
  } catch (err: any) {
    console.error('Telegram Webhook Error:', err);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
