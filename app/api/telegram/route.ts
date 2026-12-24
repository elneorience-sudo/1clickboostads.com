import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp, ADMIN_EMAIL } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { 
  sendTelegramMessage, 
  notifyAdDisapproved, 
  notifyPaymentFailed, 
  notifyNewSlipUploaded, 
  notifyKHQRInstantPaid,
  notifyExpiryWarning,
  notifySmartRuleZeroMsgPaused,
  notifySmartRuleHighCpaTriggered,
  notifyBoostSuccess,
  notifyAdApproved,
  notifyDailyReport
} from '@/lib/telegram';

export async function POST(req: Request) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(req);
  if (!(await checkRateLimitDistributed(`telegram:${user.email}:${ip}`, 30, 60000))) {
    return NextResponse.json({ success: false, error: 'Too many Telegram notifications' }, { status: 429 });
  }

  try {
    const body = await req.json();
    const { action, payload, botToken, chatId } = body;

    // targetChatId អាចបញ្ជាក់តាម chatId ផ្ទាល់ ឬតាម payload.chatId
    const rawTargetChatId = chatId ?? payload?.chatId;
    const targetChatId = rawTargetChatId !== undefined && rawTargetChatId !== null
      ? String(rawTargetChatId).trim()
      : '';

    if (targetChatId && !/^-?[0-9]{5,20}$/.test(targetChatId)) {
      return NextResponse.json(
        { success: false, error: 'Telegram Chat ID មិនត្រឹមត្រូវទេ!' },
        { status: 400 }
      );
    }

    const userEmail = String(user.email || '').trim().toLowerCase();
    const isAdmin = userEmail === ADMIN_EMAIL;
    const adminChatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
    const userSavedChatId = String(user.user_metadata?.telegram_chat_id || '').trim();

    // ការពារកុំឱ្យ User ទូទៅក្លែងបន្លំ Alert ទូទាត់ប្រាក់ (`new_slip`, `khqr_paid`) — អនុញ្ញាតតែ Server/Admin
    if (!isAdmin && (action === 'new_slip' || action === 'khqr_paid')) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: សកម្មភាពនេះសម្រាប់តែ Admin/Server ប៉ុណ្ណោះ!' },
        { status: 403 }
      );
    }

    // ការពារកុំឱ្យ User ទូទៅ spam សារតេស្តច្រើនដងតាម Bot របស់ប្រព័ន្ធ
    if (action === 'test' && !(await checkRateLimitDistributed(`telegram-test:${user.id}:${ip}`, 5, 60000))) {
      return NextResponse.json(
        { success: false, error: 'អ្នកបានចុចសាកល្បងច្រើនដងពេក! សូមរង់ចាំ ១ នាទីសិន។' },
        { status: 429 }
      );
    }

    // ការពារកុំឱ្យ User ទូទៅផ្ញើ Notification ទៅកាន់ Telegram Chat ID របស់អ្នកដទៃ ឬផ្ញើសារក្លែងចូល Group Admin
    // (លើកលែងតែ action === 'test' ដែលផ្ញើសារ Welcome ថេររបស់ Server)
    if (
      action !== 'test' &&
      targetChatId &&
      !isAdmin &&
      (targetChatId === adminChatId || !userSavedChatId || targetChatId !== userSavedChatId)
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: អ្នកអាចផ្ញើ Notification ទៅកាន់ Telegram របស់អ្នកផ្ទាល់តែប៉ុណ្ណោះ' },
        { status: 403 }
      );
    }

    const effectiveChatId = targetChatId || undefined;
    // Validate custom botToken format (ប្រើតែពេល action === 'test' ប៉ុណ្ណោះ)
    const rawBotToken = typeof botToken === 'string' ? botToken.trim() : '';
    if (rawBotToken && !/^[0-9]{5,15}:[A-Za-z0-9_-]{20,}$/.test(rawBotToken)) {
      return NextResponse.json(
        { success: false, error: 'ទម្រង់ Telegram Bot Token មិនត្រឹមត្រូវទេ!' },
        { status: 400 }
      );
    }
    const safeBotToken = action === 'test' && rawBotToken ? rawBotToken : undefined;

    // 1. សាកល្បងតេស្តការតភ្ជាប់ (Test Connection)
    if (action === 'test') {
      const isClient = !!effectiveChatId && effectiveChatId !== adminChatId;
      const result = await sendTelegramMessage(
        `🎉 <b>ការតភ្ជាប់ Telegram ជោគជ័យ!</b>\n━━━━━━━━━━━━━━━━━━━━━\n${isClient ? 'គណនី Telegram របស់អ្នកត្រូវបានភ្ជាប់ជាមួយ <b>1Click Boost Ads</b> ដោយជោគជ័យ!' : 'Telegram Bot ត្រូវបានភ្ជាប់ជាមួយ <b>1Click Boost Ads</b> ដោយជោគជ័យ។'}\n\nចាប់ពីពេលនេះ រាល់ Notification ពេល៖\n• 🚨 Ad ត្រូវ Facebook បដិសេធ (Disapproved)\n• 💳 Ad Account គាំងលុយ (Payment Failed)\n• ⏳ គណនីជិតផុតកំណត់សេវា (+៣ ថ្ងៃមុន)\n\nនឹងត្រូវផ្ញើប្រាប់អ្នកតាម Telegram នេះភ្លាមៗ!`,
        { botToken: safeBotToken, chatId: effectiveChatId }
      );
      return NextResponse.json(result);
    }

    // 2. ជូនដំណឹងពេល Ad ត្រូវ Facebook បដិសេធ
    if (action === 'ad_disapproved') {
      const result = await notifyAdDisapproved({ ...payload, chatId: effectiveChatId });
      return NextResponse.json(result);
    }

    // 3. ជូនដំណឹងពេល Payment Failed / គាំងលុយ
    if (action === 'payment_failed') {
      const result = await notifyPaymentFailed({ ...payload, chatId: effectiveChatId });
      return NextResponse.json(result);
    }

    // 4. ជូនដំណឹងពេលសេវាកម្មជិតផុតកំណត់
    if (action === 'expiry_warning') {
      const result = await notifyExpiryWarning({ ...payload, chatId: effectiveChatId });
      return NextResponse.json(result);
    }

    // 5. ជូនដំណឹងពេលមាន Slip ថ្មី
    if (action === 'new_slip') {
      const result = await notifyNewSlipUploaded({ ...payload, chatId: effectiveChatId });
      return NextResponse.json(result);
    }

    // 6. ជូនដំណឹងពេលស្កេន KHQR បង់ប្រាក់ជោគជ័យ
    if (action === 'khqr_paid') {
      const result = await notifyKHQRInstantPaid({ ...payload, chatId: effectiveChatId });
      return NextResponse.json(result);
    }

    // 7. 🎯 Smart Rules: Alert ពេល Auto-Pause Ad ព្រោះស៊ីលុយអត់សារ (Zero Messages)
    if (action === 'smart_rule_zero_msg') {
      const result = await notifySmartRuleZeroMsgPaused({ ...payload, chatId: effectiveChatId });
      return NextResponse.json(result);
    }

    // 8. ⚠️ Smart Rules: Alert ពេល CPA ឡើងខ្ពស់
    if (action === 'smart_rule_high_cpa') {
      const result = await notifySmartRuleHighCpaTriggered({ ...payload, chatId: effectiveChatId });
      return NextResponse.json(result);
    }

    // 9. 🚀 Alert ពេល Boost ជោគជ័យ (Pending Review)
    if (action === 'boost_success') {
      const result = await notifyBoostSuccess({ ...payload, chatId: effectiveChatId });
      return NextResponse.json(result);
    }

    // 10. 🎉 Alert ពេល Facebook បាន Approved យល់ព្រមលើ Ad
    if (action === 'ad_approved') {
      const result = await notifyAdApproved({ ...payload, chatId: effectiveChatId });
      return NextResponse.json(result);
    }

    // 11. 📊 របាយការណ៍ប្រចាំថ្ងៃ (Daily Report) — បង្កើតទម្រង់សារនៅ Server ជៀសវាងការផ្ញើសារទូទៅ
    if (action === 'daily_report') {
      const result = await notifyDailyReport({ ...payload, chatId: effectiveChatId });
      return NextResponse.json(result);
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
