import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { buildPaymentSummaryReport } from '@/lib/payment-report';
import { ADMIN_EMAIL } from '@/lib/auth-guard';
import { resolveOwnerTelegramChatId } from '@/lib/device-lock';

const ADMIN_USERNAMES = new Set(['sengsoveasna']);
const ADMIN_USER_IDS = new Set(
  (process.env.TELEGRAM_ADMIN_USER_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
);

function isTelegramAdmin(fromUser: any): boolean {
  const fromId = fromUser?.id ? String(fromUser.id) : '';
  if (ADMIN_USER_IDS.size > 0) {
    return ADMIN_USER_IDS.has(fromId);
  }
  const fromUsername = String(fromUser?.username || '').toLowerCase();
  return ADMIN_USERNAMES.has(fromUsername);
}

const REJECT_REASONS: Record<string, string> = {
  amount: 'ទឹកប្រាក់ដែលវេរមិនត្រូវគ្នា ឬខ្វះលុយតាមគម្រោង',
  blurry: 'រូបភាព Slip មិនច្បាស់ ឬមិនអាចអានព័ត៌មានបាន',
  duplicate: 'Slip នេះត្រូវបានប្រើប្រាស់រួចហើយ',
  invalid: 'រូបភាពមិនមែនជា Slip ផ្ទេរប្រាក់ធនាគារ ឬលុយមិនទាន់ចូលកុង',
};

function verifySecretToken(provided: string | null, expected: string | undefined): boolean {
  if (!expected) {
    console.error('❌ TELEGRAM_WEBHOOK_SECRET / BANK_WEBHOOK_SECRET is not configured');
    return false;
  }
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function tgCall(method: string, payload: Record<string, unknown>) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error('❌ TELEGRAM_BOT_TOKEN is not configured');
    return { ok: false, description: 'TELEGRAM_BOT_TOKEN missing' };
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json().catch(() => ({}));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function POST(req: Request) {
  const secret = req.headers.get('x-telegram-bot-api-secret-token');
  const dedicatedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const expectedSecret = dedicatedSecret || process.env.BANK_WEBHOOK_SECRET;
  if (!dedicatedSecret && process.env.BANK_WEBHOOK_SECRET) {
    console.warn('⚠️ Set dedicated TELEGRAM_WEBHOOK_SECRET and re-run setWebhook to separate it from BANK_WEBHOOK_SECRET');
  }
  if (!verifySecretToken(secret, expectedSecret)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const update = await req.json();

    // 🛡️ Auto-Leave Group/Channel ចម្លែក + ផ្ញើ Alert ប្រាប់ Admin ភ្លាមៗ
    const myChatMember = update?.my_chat_member;
    if (myChatMember) {
      const chat = myChatMember.chat || {};
      const chatType = String(chat.type || '');
      const chatId = chat.id ? String(chat.id) : '';
      const newStatus = String(myChatMember.new_chat_member?.status || '');
      const fromUser = myChatMember.from || {};
      const fromUsername = String(fromUser.username || '').toLowerCase();
      const adminChatId = process.env.TELEGRAM_CHAT_ID ? String(process.env.TELEGRAM_CHAT_ID).trim() : '';

      const isGroupOrChannel = chatType === 'group' || chatType === 'supergroup' || chatType === 'channel';
      const isAdded = newStatus === 'member' || newStatus === 'administrator';
      const isAllowed = (adminChatId && chatId === adminChatId) || isTelegramAdmin(fromUser);

      if (isGroupOrChannel && isAdded && chatId && !isAllowed) {
        await tgCall('leaveChat', { chat_id: chatId });

        if (adminChatId) {
          const title = escapeHtml(String(chat.title || 'Unknown Group'));
          const adderName = escapeHtml(
            [fromUser.first_name, fromUser.last_name].filter(Boolean).join(' ') || 'Unknown'
          );
          const adderHandle = fromUser.username ? `@${escapeHtml(String(fromUser.username))}` : 'គ្មាន username';
          const adderId = escapeHtml(String(fromUser.id || 'N/A'));
          const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });

          await tgCall('sendMessage', {
            chat_id: adminChatId,
            parse_mode: 'HTML',
            text: [
              `🛡️ <b>[SECURITY ALERT] មានគេ Add Bot ចូល Group ចម្លែក!</b>`,
              `━━━━━━━━━━━━━━━━━━━━━`,
              `👥 <b>Group/Channel:</b> ${title}`,
              `🆔 <b>Chat ID:</b> <code>${escapeHtml(chatId)}</code>`,
              `👤 <b>អ្នក Add:</b> ${adderName} (${adderHandle}, ID: <code>${adderId}</code>)`,
              `⏰ <b>ពេលវេលា:</b> ${time}`,
              `✅ <b>សកម្មភាព:</b> Bot បានចាកចេញដោយស្វ័យប្រវត្តិ (Auto-Leave) រួចរាល់!`,
            ].join('\n'),
          });
        }

        return NextResponse.json({ ok: true, handled: 'auto_leave' });
      }

      return NextResponse.json({ ok: true, handled: 'my_chat_member_allowed' });
    }

    // 📊 គាំទ្រ Command /report នៅក្នុង Group Admin ដើម្បីមើលរបាយការណ៍ចំណូលភ្លាមៗ
    const msg = update?.message;
    if (msg?.text && typeof msg.text === 'string' && msg.text.trim().toLowerCase().startsWith('/report')) {
      const msgChatId = msg.chat?.id ? String(msg.chat.id) : '';
      const msgUsername = String(msg.from?.username || '').toLowerCase();
      const adminChatId = process.env.TELEGRAM_CHAT_ID ? String(process.env.TELEGRAM_CHAT_ID) : '';

      if (isTelegramAdmin(msg.from) || (adminChatId && msgChatId === adminChatId)) {
        const reportText = await buildPaymentSummaryReport();
        await tgCall('sendMessage', {
          chat_id: msgChatId,
          text: reportText,
          parse_mode: 'HTML',
        });
      }
      return NextResponse.json({ ok: true, handled: 'report' });
    }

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

    // 🔐 Device Lock Transfer Approval (`dev_ok:<reqId>` / `dev_no:<reqId>`)
    // អនុញ្ញាតឱ្យម្ចាស់គណនីផ្ទាល់ (ទោះអតិថិជនទូទៅ ឬ Admin) ជាអ្នកចុច Approve / Reject!
    if (data.startsWith('dev_ok:') || data.startsWith('dev_no:')) {
      const isApprove = data.startsWith('dev_ok:');
      const reqId = data.slice(7).trim();
      const fromUserId = fromUser?.id ? String(fromUser.id) : '';

      if (!reqId) {
        await tgCall('answerCallbackQuery', { callback_query_id: cb.id, text: 'Invalid request' });
        return NextResponse.json({ ok: true });
      }

      const { data: reqRow, error: reqErr } = await supabaseAdmin
        .from('device_transfer_requests')
        .select('*')
        .eq('id', reqId)
        .maybeSingle();

      if (reqErr || !reqRow) {
        await tgCall('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: '❌ រកមិនឃើញសំណើផ្ទេរឧបករណ៍នេះទេ!',
          show_alert: true,
        });
        return NextResponse.json({ ok: true });
      }

      // 🔒 Strictly verify ONLY the owner's PRIVATE Telegram DM can approve/reject
      // BOTH `from.id` (person clicking) AND `chat.id` (private DM) MUST exactly match the owner!
      const ownerChat = String(reqRow.owner_telegram_chat_id || '').trim();
      if (!ownerChat || !/^[0-9]{5,20}$/.test(ownerChat) || fromUserId !== ownerChat || chatId !== ownerChat) {
        await tgCall('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: '⛔ មានតែម្ចាស់គណនីផ្ទាល់ (Private Chat) ប៉ុណ្ណោះដែលអាចអនុញ្ញាត ឬបដិសេធបាន!',
          show_alert: true,
        });
        return NextResponse.json({ ok: true, denied: true });
      }

      // 🔒 Re-verify against the LIVE Supabase account owner's current Telegram ID
      // (blocks old Telegram chats if the owner disconnected/changed their Telegram ID during the 10-min window)
      const { data: liveUserData, error: liveUserErr } = await supabaseAdmin.auth.admin.getUserById(reqRow.user_id);
      const currentOwnerChat = liveUserData?.user
        ? resolveOwnerTelegramChatId(liveUserData.user, ADMIN_EMAIL)
        : null;
      if (liveUserErr || !currentOwnerChat || currentOwnerChat !== ownerChat) {
        await supabaseAdmin
          .from('device_transfer_requests')
          .update({ status: 'expired' })
          .eq('id', reqId)
          .eq('status', 'pending');
        await tgCall('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: '⛔ Telegram នេះលែងជាម្ចាស់គណនីបច្ចុប្បន្នទៀតហើយ!',
          show_alert: true,
        });
        return NextResponse.json({ ok: true, denied: true });
      }

      if (reqRow.status !== 'pending') {
        await tgCall('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: `ℹ️ សំណើនេះត្រូវបានដោះស្រាយរួចហើយ (${reqRow.status})`,
          show_alert: true,
        });
        return NextResponse.json({ ok: true, alreadyHandled: true });
      }

      if (new Date(reqRow.expires_at).getTime() < Date.now()) {
        await supabaseAdmin
          .from('device_transfer_requests')
          .update({ status: 'expired' })
          .eq('id', reqId);
        await tgCall('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: '⏳ សំណើនេះផុតកំណត់ហើយ (10 នាទី)!',
          show_alert: true,
        });
        if (chatId && messageId) {
          await tgCall('editMessageText', {
            chat_id: chatId,
            message_id: messageId,
            text: `${originalText}\n\n⏳ <b>ផុតកំណត់ (Expired)</b>`,
            parse_mode: 'HTML',
            reply_markup: { inline_keyboard: [] },
          });
        }
        return NextResponse.json({ ok: true, expired: true });
      }

      const nowIso = new Date().toISOString();
      if (isApprove) {
        // Atomic transition: pending -> approved
        const { data: transitioned, error: updErr } = await supabaseAdmin
          .from('device_transfer_requests')
          .update({ status: 'approved', decided_at: nowIso })
          .eq('id', reqId)
          .eq('status', 'pending')
          .select('id')
          .maybeSingle();

        if (updErr || !transitioned) {
          await tgCall('answerCallbackQuery', { callback_query_id: cb.id, text: 'Already handled' });
          return NextResponse.json({ ok: true });
        }

        // Replace the locked device slot -> old device immediately loses access on next API call!
        const { error: devErr } = await supabaseAdmin
          .from('user_devices')
          .upsert(
            [
              {
                user_id: reqRow.user_id,
                email: reqRow.email,
                device_type: reqRow.device_type,
                device_token_hash: reqRow.new_device_token_hash,
                device_label: reqRow.new_device_label,
                last_ip: reqRow.request_ip,
                first_seen_at: nowIso,
                last_seen_at: nowIso,
              },
            ],
            { onConflict: 'user_id,device_type' }
          );

        if (devErr) throw devErr;

        await tgCall('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: '✅ បានអនុញ្ញាតផ្ទេរ! ឧបករណ៍ថ្មីអាចចូលបានហើយ។',
        });
        if (chatId && messageId) {
          await tgCall('editMessageText', {
            chat_id: chatId,
            message_id: messageId,
            text: `${originalText}\n\n✅ <b>បានអនុញ្ញាតផ្ទេរ (APPROVED)</b>\n🆕 ឧបករណ៍ថ្មី: ${escapeHtml(String(reqRow.new_device_label || ''))}\n🔒 ឧបករណ៍ចាស់ត្រូវបាន Logout ភ្លាមៗ!`,
            parse_mode: 'HTML',
            reply_markup: { inline_keyboard: [] },
          });
        }
        return NextResponse.json({ ok: true, handled: 'device_approved' });
      } else {
        await supabaseAdmin
          .from('device_transfer_requests')
          .update({ status: 'rejected', decided_at: nowIso })
          .eq('id', reqId)
          .eq('status', 'pending');

        await tgCall('answerCallbackQuery', {
          callback_query_id: cb.id,
          text: '🚫 បានបដិសេធ! ឧបករណ៍ចាស់នៅតែមានសុវត្ថិភាព។',
          show_alert: true,
        });
        if (chatId && messageId) {
          await tgCall('editMessageText', {
            chat_id: chatId,
            message_id: messageId,
            text: `${originalText}\n\n🚫 <b>បានបដិសេធ (BLOCKED)</b>\n⚠️ ប្រសិនបើមិនមែនជាអ្នកព្យាយាម Login ទេ សូមប្ដូរលេខសម្ងាត់ភ្លាមៗ!`,
            parse_mode: 'HTML',
            reply_markup: { inline_keyboard: [] },
          });
        }
        return NextResponse.json({ ok: true, handled: 'device_rejected' });
      }
    }

    // អនុញ្ញាតតែ Admin (@sengsoveasna) ប៉ុណ្ណោះ
    const adminChatId = process.env.TELEGRAM_CHAT_ID ? String(process.env.TELEGRAM_CHAT_ID) : '';
    if (!isTelegramAdmin(fromUser) && (!adminChatId || chatId !== adminChatId)) {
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
    const arg3 = parts[2] || '';
    const daysRaw = Number(arg3);
    const days = Number.isFinite(daysRaw) && daysRaw > 0 && daysRaw <= 3650 ? daysRaw : 30;

    if (!subId || !['approve', 'reject', 'rej_r', 'rej_back'].includes(action)) {
      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: 'Invalid action',
      });
      return NextResponse.json({ ok: true });
    }

    // ជំហានទី ១ ពេលចុច Reject: បង្ហាញប៊ូតុងជ្រើសរើសមូលហេតុខ្លីៗ
    if (action === 'reject') {
      await tgCall('answerCallbackQuery', {
        callback_query_id: cb.id,
        text: 'សូមជ្រើសរើសមូលហេតុដែល Reject',
      });
      if (chatId && messageId) {
        await tgCall('editMessageReplyMarkup', {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: {
            inline_keyboard: [
              [
                { text: '💸 វេរខ្វះ/ខុសលុយ', callback_data: `rej_r:${subId}:amount` },
                { text: '🌫️ Slip មិនច្បាស់', callback_data: `rej_r:${subId}:blurry` },
              ],
              [
                { text: '♻️ Slip ប្រើរួចហើយ', callback_data: `rej_r:${subId}:duplicate` },
                { text: '🚫 មិនមែន Slip ពិត', callback_data: `rej_r:${subId}:invalid` },
              ],
              [{ text: '↩️ ត្រឡប់ក្រោយ', callback_data: `rej_back:${subId}:${days}` }],
            ],
          },
        });
      }
      return NextResponse.json({ ok: true, step: 'pick_reason' });
    }

    // បើ Admin ចុច "ត្រឡប់ក្រោយ"
    if (action === 'rej_back') {
      await tgCall('answerCallbackQuery', { callback_query_id: cb.id });
      if (chatId && messageId) {
        await tgCall('editMessageReplyMarkup', {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: {
            inline_keyboard: [
              [
                { text: `✅ Approve (+${days} ថ្ងៃ)`, callback_data: `approve:${subId}:${days}` },
                { text: '❌ Reject', callback_data: `reject:${subId}:${days}` },
              ],
            ],
          },
        });
      }
      return NextResponse.json({ ok: true, step: 'back' });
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
      const rejectReason = REJECT_REASONS[arg3] || REJECT_REASONS.invalid;
      if (pendingIdx !== -1) {
        history[pendingIdx] = {
          ...history[pendingIdx],
          status: 'rejected',
          reject_reason: rejectReason,
          rejected_by: actor,
          rejected_at: nowIso,
        };
      } else {
        history.unshift({
          date: nowIso,
          status: 'rejected',
          reject_reason: rejectReason,
          rejected_by: actor,
          rejected_at: nowIso,
        });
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
        text: '❌ Rejected & បានផ្ញើមូលហេតុទៅភ្ញៀវរួចរាល់!',
      });

      if (chatId && messageId) {
        await tgCall('editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          text: `${originalText}\n\n❌ REJECTED ដោយ ${actor}\n📝 មូលហេតុ: ${rejectReason}`,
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
