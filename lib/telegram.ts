/**
 * 🤖 Telegram Notification Service សម្រាប់ 1Click Boost Ads
 * មុខងារ៖ ផ្ញើសារជូនដំណឹងស្វ័យប្រវត្តិតាម Telegram ទាំងសម្រាប់ Admin និង អតិថិជន (Clients)៖
 * 1. Facebook Ads ត្រូវបដិសេធ (Disapproved/Rejected)
 * 2. Ad Account អស់លុយ ឬគាំងកាត (Payment Failed)
 * 3. គណនីជិតផុតកំណត់សេវាកម្ម (Subscription Expiry Warning)
 * 4. អតិថិជនថ្មីចុះឈ្មោះ ឬ Upload Slip បង់ប្រាក់
 * 5. អតិថិជនស្កេន KHQR (Bakong) បង់ប្រាក់ជោគជ័យ
 */

interface TelegramOptions {
  botToken?: string;
  chatId?: string;
}

export async function sendTelegramMessage(
  text: string, 
  options?: TelegramOptions & {
    parseMode?: 'HTML' | 'Markdown';
    skipAdminFallback?: boolean;
    replyMarkup?: Record<string, unknown>;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    const token = options?.botToken || process.env.TELEGRAM_BOT_TOKEN;
    const chatId = options?.chatId || (options?.skipAdminFallback ? undefined : process.env.TELEGRAM_CHAT_ID);

    if (!token || !chatId) {
      if (options?.skipAdminFallback) {
        return { success: false, error: "Client Telegram Chat ID not configured" };
      }
      console.warn("⚠️ Telegram Bot Token ឬ Chat ID មិនទាន់ត្រូវបានកំណត់");
      return { success: false, error: "Telegram credentials missing" };
    }

    const url = `https://api.telegram.org/bot${token}/sendMessage`;
    const bodyPayload: Record<string, unknown> = {
      chat_id: chatId,
      text: text,
      parse_mode: options?.parseMode || 'HTML',
      disable_web_page_preview: false,
    };
    if (options?.replyMarkup) {
      bodyPayload.reply_markup = options.replyMarkup;
    }
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
    });

    const data = await response.json();
    if (!data.ok) {
      console.error("❌ Telegram Send Error:", data.description);
      return { success: false, error: data.description };
    }

    return { success: true };
  } catch (err: any) {
    console.error("❌ Telegram Network Exception:", err.message);
    return { success: false, error: err.message };
  }
}

/**
 * 🚨 ផ្ញើសារ Alert ពេល Ad ត្រូវ Facebook បដិសេធ (Disapproved/Rejected)
 * (អាចផ្ញើទៅកាន់ Telegram ផ្ទាល់ខ្លួនរបស់អតិថិជន ឬ Admin)
 */
export async function notifyAdDisapproved(params: {
  accountName?: string;
  accountId?: string;
  adName: string;
  adId: string;
  reason?: string;
  recommendation?: string;
  chatId?: string;
  botToken?: string;
}) {
  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const text = `
🚨 <b>[ALERT] FACEBOOK AD ត្រូវបដិសេធ (DISAPPROVED)!</b>
━━━━━━━━━━━━━━━━━━━━━
📢 <b>ឈ្មោះ Ad:</b> <code>${escapeHtml(params.adName)}</code>
🆔 <b>Ad ID:</b> <code>${params.adId}</code>
🏢 <b>គណនី Ad Account:</b> ${escapeHtml(params.accountName || 'N/A')} (<code>${params.accountId || 'N/A'}</code>)
⚠️ <b>មូលហេតុ:</b> ${escapeHtml(params.reason || 'រំលោភគោលការណ៍ផ្សព្វផ្សាយរបស់ Facebook')}
💡 <b>វិធីកែតម្រូវ:</b> ${escapeHtml(params.recommendation || 'សូមចូលទៅកែសម្រួល Caption ឬរូបភាពក្នុង 1Click Boost Ads')}
⏰ <b>ពេលវេលា:</b> ${time}
━━━━━━━━━━━━━━━━━━━━━
👉 <i>ចូលពិនិត្យ និងកែសម្រួលភ្លាមៗនៅ:</i> <a href="https://www.1clickboostads.com">1clickboostads.com</a>
`;
  return sendTelegramMessage(text.trim(), { botToken: params.botToken, chatId: params.chatId, skipAdminFallback: true });
}

/**
 * 💳 ផ្ញើសារ Alert ពេល Ad Account គាំងលុយ ឬកាត់កាតមិនបាន (Payment Failed)
 * (អាចផ្ញើទៅកាន់ Telegram ផ្ទាល់ខ្លួនរបស់អតិថិជន ឬ Admin)
 */
export async function notifyPaymentFailed(params: {
  accountName?: string;
  accountId?: string;
  clientName?: string;
  errorDetail?: string;
  chatId?: string;
  botToken?: string;
}) {
  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const text = `
💳 <b>[ALERT] AD ACCOUNT គាំងលុយ / PAYMENT FAILED!</b>
━━━━━━━━━━━━━━━━━━━━━
👤 <b>ម្ចាស់គណនី:</b> ${escapeHtml(params.clientName || 'អតិថិជន')}
🏢 <b>ឈ្មោះ Account:</b> ${escapeHtml(params.accountName || 'N/A')} (<code>${params.accountId || 'N/A'}</code>)
❌ <b>បញ្ហា:</b> កាតធនាគារកាត់លុយមិនបាន ឬ Ad Account ជាប់ជំពាក់ប្រាក់ Facebook
⚠️ <b>លម្អិត:</b> ${escapeHtml(params.errorDetail || 'សូមពិនិត្យមើលសមតុល្យកាត ឬបញ្ចូលលុយបន្ថែម')}
⏰ <b>ពេលវេលា:</b> ${time}
━━━━━━━━━━━━━━━━━━━━━
💡 <i>សូមបញ្ចូលលុយក្នុងកាតធនាគាររបស់អ្នកជាបន្ទាន់ ដើម្បីកុំឱ្យ Ad ផ្អាកដំណើរការ!</i>
👉 <i>ចូលពិនិត្យ:</i> <a href="https://www.1clickboostads.com">1clickboostads.com</a>
`;
  return sendTelegramMessage(text.trim(), { botToken: params.botToken, chatId: params.chatId, skipAdminFallback: true });
}

/**
 * ⏳ ផ្ញើសាររំលឹកពេលគណនីសេវាកម្មជិតផុតកំណត់ (Subscription Expiry Warning)
 */
export async function notifyExpiryWarning(params: {
  clientName?: string;
  daysLeft: number;
  expiryDate: string;
  chatId?: string;
  botToken?: string;
}) {
  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const text = `
⏳ <b>[REMINDER] សេវាកម្មរបស់អ្នកជិតផុតកំណត់ហើយ!</b>
━━━━━━━━━━━━━━━━━━━━━
👤 <b>អតិថិជន:</b> <b>${escapeHtml(params.clientName || 'អតិថិជន')}</b>
⚠️ <b>នៅសល់រយៈពេល:</b> <b>${params.daysLeft} ថ្ងៃទៀត</b>
📅 <b>កាលបរិច្ឆេទផុតកំណត់:</b> ${params.expiryDate}
⏰ <b>ពេលវេលា:</b> ${time}
━━━━━━━━━━━━━━━━━━━━━
⚡ <i>សូមចូលទៅកាន់ 1Click Boost Ads រួចស្កេន KHQR (Bakong) ដើម្បីបន្តសុពលភាព +៣០ ថ្ងៃស្វ័យប្រវត្តិ កុំឱ្យដាច់ការផ្សាយពាណិជ្ជកម្ម!</i>
👉 <a href="https://www.1clickboostads.com">1clickboostads.com</a>
`;
  return sendTelegramMessage(text.trim(), { botToken: params.botToken, chatId: params.chatId, skipAdminFallback: true });
}

/**
 * 🧾 ផ្ញើសារជូនដំណឹងពេលមាន Slip បង់ប្រាក់ថ្មី Upload មក (ជូន Admin)
 */
export async function notifyNewSlipUploaded(params: {
  clientName: string;
  email: string;
  phone?: string;
  amount: number | string;
  slipUrl?: string;
  packagePlan?: string;
  reason?: string;
  ocrSummary?: string;
  subscriptionId?: string;
  planDays?: number;
  chatId?: string;
}) {
  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const days = params.planDays || (Number(params.amount) >= 35 ? 365 : Number(params.amount) >= 10 ? 90 : 30);
  const text = `
🧾 <b>[NEW SLIP] មានអតិថិជនផ្ញើ SLIP បង់ប្រាក់ថ្មី!</b>
━━━━━━━━━━━━━━━━━━━━━
👤 <b>ឈ្មោះអតិថិជន:</b> <b>${escapeHtml(params.clientName)}</b>
📧 <b>អ៊ីមែល:</b> ${escapeHtml(params.email)}
📱 <b>លេខទូរស័ព្ទ:</b> ${escapeHtml(params.phone || 'N/A')}
💰 <b>តម្លៃគម្រោងដែលរើស:</b> <b>$${params.amount}</b> (${escapeHtml(params.packagePlan || 'Standard')} • +${days} ថ្ងៃ)
${params.ocrSummary ? `🤖 <b>AI អានបានពី Slip:</b> ${escapeHtml(params.ocrSummary)}\n` : ''}${params.reason ? `⚠️ <b>មូលហេតុមិន Auto-Approve:</b> <b>${escapeHtml(params.reason)}</b>\n` : ''}⏰ <b>កាលបរិច្ឆេទ:</b> ${time}
${params.slipUrl ? `🔗 <b>ភ័ស្តុតាង Slip:</b> <a href="${params.slipUrl}">ចុចទីនេះដើម្បីមើលរូបភាព Slip</a>` : ''}
━━━━━━━━━━━━━━━━━━━━━
👨‍💻 Admin: @sengsoveasna — <i>សូមពិនិត្យ និងចុចប៊ូតុងខាងក្រោម៖</i>
`;

  const replyMarkup = params.subscriptionId
    ? {
        inline_keyboard: [
          [
            { text: `✅ Approve (+${days} ថ្ងៃ)`, callback_data: `approve:${params.subscriptionId}:${days}` },
            { text: '❌ Reject', callback_data: `reject:${params.subscriptionId}:${days}` },
          ],
        ],
      }
    : undefined;

  return sendTelegramMessage(text.trim(), { chatId: params.chatId, replyMarkup });
}

/**
 * ⚡ ផ្ញើសារជូនដំណឹងពេលស្កេន KHQR (Bakong) បង់ប្រាក់បានសម្រេចស្វ័យប្រវត្តិ
 */
export async function notifyKHQRInstantPaid(params: {
  clientName: string;
  email: string;
  amount: number | string;
  transactionRef?: string;
  newExpiryDate?: string;
  chatId?: string;
}) {
  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const text = `
🎉 <b>[KHQR AUTO-PAY] ទូទាត់ប្រាក់ជោគជ័យ!</b>
━━━━━━━━━━━━━━━━━━━━━
⚡ <b>វិធីទូទាត់:</b> ស្កេន KHQR (Bakong / ABA) ស្វ័យប្រវត្តិ
👤 <b>អតិថិជន:</b> <b>${escapeHtml(params.clientName)}</b>
📧 <b>អ៊ីមែល:</b> ${escapeHtml(params.email)}
💰 <b>ទឹកប្រាក់:</b> <b>$${params.amount}</b>
🆔 <b>លេខវិក្កយបត្រ (Ref):</b> <code>${params.transactionRef || 'KHQR-' + Date.now().toString().slice(-6)}</code>
📅 <b>សុពលភាពថ្មី:</b> <b>${params.newExpiryDate || '+30 ថ្ងៃ'}</b>
⏰ <b>ពេលវេលា:</b> ${time}
━━━━━━━━━━━━━━━━━━━━━
✅ <i>ប្រព័ន្ធបានធ្វើការ Active និងបន្តសុពលភាព +៣០ ថ្ងៃដោយស្វ័យប្រវត្តិចប់សព្វគ្រប់!</i>
`;
  return sendTelegramMessage(text.trim(), { chatId: params.chatId });
}

/**
 * 👤 ផ្ញើសារជូនដំណឹងពេលមានអតិថិជនថ្មីទើបចុះឈ្មោះ (Sign Up)
 */
export async function notifyNewUserRegistered(params: {
  clientName: string;
  email: string;
  phone?: string;
  chatId?: string;
}) {
  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const text = `
👤 <b>[NEW USER] មានអ្នកចុះឈ្មោះថ្មីលើ 1Click Boost Ads!</b>
━━━━━━━━━━━━━━━━━━━━━
✨ <b>ឈ្មោះ:</b> ${escapeHtml(params.clientName)}
📧 <b>អ៊ីមែល:</b> ${escapeHtml(params.email)}
📱 <b>លេខទូរស័ព្ទ:</b> ${escapeHtml(params.phone || 'N/A')}
⏰ <b>កាលបរិច្ឆេទ:</b> ${time}
━━━━━━━━━━━━━━━━━━━━━
👉 <i>ចូលពិនិត្យមើលបញ្ជីអតិថិជននៅ:</i> <a href="https://www.1clickboostads.com">1clickboostads.com</a>
`;
  return sendTelegramMessage(text.trim(), { chatId: params.chatId });
}

/**
 * 🎯 ផ្ញើសារ Alert ពេល Ad ត្រូវបាន Auto-Pause ដោយ Smart Rules (ស៊ីលុយអត់សារ Zero Messages)
 */
export async function notifySmartRuleZeroMsgPaused(params: {
  adName: string;
  adId: string;
  accountName?: string;
  accountId?: string;
  spend: number | string;
  threshold: number | string;
  chatId?: string;
  botToken?: string;
}) {
  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const text = `
🎯 <b>[SMART RULES] បានផ្អាក (PAUSED) AD ការពារកុំឱ្យខាតលុយ!</b>
━━━━━━━━━━━━━━━━━━━━━
📢 <b>ឈ្មោះ Ad:</b> <code>${escapeHtml(params.adName)}</code>
🆔 <b>Ad ID:</b> <code>${params.adId}</code>
🏢 <b>Account:</b> ${escapeHtml(params.accountName || 'N/A')}
💰 <b>បានចំណាយ (Spend):</b> <b>$${Number(params.spend).toFixed(2)}</b>
💬 <b>ចំនួនសារឆាត:</b> <b>0 សារ (គ្មានអ្នកឆាតទាល់តែសោះ)</b>
⚠️ <b>មូលហេតុ:</b> ចំណាយអស់លើសកំណត់ ($${params.threshold}) តែគ្មានសារឆាតចូល
🛡️ <b>សកម្មភាព:</b> <b>ប្រព័ន្ធបាន Auto-Pause ផ្អាក Ad នេះភ្លាមៗ!</b>
⏰ <b>ពេលវេលា:</b> ${time}
━━━━━━━━━━━━━━━━━━━━━
💡 <i>ការផ្អាកនេះជួយសន្សំប្រាក់អ្នកកុំឱ្យខាតបង់ពេលគេងយប់!</i>
👉 <i>ចូលពិនិត្យ:</i> <a href="https://www.1clickboostads.com">1clickboostads.com</a>
`;
  return sendTelegramMessage(text.trim(), { botToken: params.botToken, chatId: params.chatId, skipAdminFallback: true });
}

/**
 * ⚠️ ផ្ញើសារ Alert ពេល Ad ឡើងថ្លៃសារខ្ពស់ (High CPA Triggered)
 */
export async function notifySmartRuleHighCpaTriggered(params: {
  adName: string;
  adId: string;
  accountName?: string;
  accountId?: string;
  spend: number | string;
  messages: number | string;
  cpa: number | string;
  threshold: number | string;
  actionTaken: 'PAUSED' | 'REDUCED_BUDGET' | 'ALERT_ONLY';
  newBudget?: number | string;
  chatId?: string;
  botToken?: string;
}) {
  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const actionLabel = 
    params.actionTaken === 'PAUSED' 
      ? '🛑 ប្រព័ន្ធបានផ្អាក (PAUSED) Ad នេះស្វ័យប្រវត្តិ' 
      : params.actionTaken === 'REDUCED_BUDGET' 
      ? `📉 ប្រព័ន្ធបានបន្ថយ Budget ៣០% (នៅសល់ $${Number(params.newBudget || 0).toFixed(2)})` 
      : '🔔 ផ្ញើសារដាស់តឿន Alert តាមដាន';

  const text = `
⚠️ <b>[SMART RULES] ថ្លៃដើមសារ (CPA) ឡើងខ្ពស់ខុសប្រក្រតី!</b>
━━━━━━━━━━━━━━━━━━━━━
📢 <b>ឈ្មោះ Ad:</b> <code>${escapeHtml(params.adName)}</code>
🆔 <b>Ad ID:</b> <code>${params.adId}</code>
🏢 <b>Account:</b> ${escapeHtml(params.accountName || 'N/A')}
📈 <b>CPA បច្ចុប្បន្ន:</b> <b>$${Number(params.cpa).toFixed(2)} / មួយសារ</b>
🎯 <b>កម្រិតកំណត់ (Max CPA):</b> $${Number(params.threshold).toFixed(2)} / មួយសារ
💰 <b>ចំណាយសរុប:</b> $${Number(params.spend).toFixed(2)}
💬 <b>ចំនួនសារ:</b> ${params.messages} សារ
🛡️ <b>សកម្មភាព:</b> <b>${actionLabel}</b>
⏰ <b>ពេលវេលា:</b> ${time}
━━━━━━━━━━━━━━━━━━━━━
👉 <i>ចូលពិនិត្យ និងកែសម្រួលនៅ:</i> <a href="https://www.1clickboostads.com">1clickboostads.com</a>
`;
  return sendTelegramMessage(text.trim(), { botToken: params.botToken, chatId: params.chatId, skipAdminFallback: true });
}

/**
 * 🚀 ផ្ញើសារ Alert ពេលបានបង្កើត & BOOST Ad ជោគជ័យ
 */
export async function notifyBoostSuccess(params: {
  campaignName: string;
  adName?: string;
  adId?: string;
  pageName?: string;
  budget?: string | number;
  budgetType?: string;
  chatId?: string;
  botToken?: string;
}) {
  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const text = `
🚀 <b>[BOOST SUCCESS] បានបង្កើត &amp; BOOST ជោគជ័យ!</b>
━━━━━━━━━━━━━━━━━━━━━
📢 <b>ឈ្មោះយុទ្ធនាការ:</b> <code>${escapeHtml(params.campaignName)}</code>
${params.adName ? `📝 <b>ឈ្មោះ Ad:</b> <code>${escapeHtml(params.adName)}</code>\n` : ''}${params.adId ? `🆔 <b>Ad ID:</b> <code>${params.adId}</code>\n` : ''}${params.pageName ? `📄 <b>ផេក (Page):</b> ${escapeHtml(params.pageName)}\n` : ''}${params.budget ? `💰 <b>ថវិកា (Budget):</b> <b>$${params.budget} / ${params.budgetType || 'ថ្ងៃ'}</b>\n` : ''}⏳ <b>ស្ថានភាព Facebook:</b> <b>កំពុងរង់ចាំត្រួតពិនិត្យ (Pending Review)</b>
⏰ <b>ពេលវេលា:</b> ${time}
━━━━━━━━━━━━━━━━━━━━━
💡 <i>Facebook កំពុងពិនិត្យ Ad របស់អ្នក (ជាទូទៅចន្លោះពី ៥ ទៅ ៦០ នាទី)។ ប្រព័ន្ធនឹងផ្ញើសារប្រាប់អ្នកតាម Telegram នេះភ្លាមៗនៅពេល Facebook បាន Approved យល់ព្រម!</i>
👉 <i>ចូលពិនិត្យ:</i> <a href="https://www.1clickboostads.com">1clickboostads.com</a>
`;
  return sendTelegramMessage(text.trim(), { botToken: params.botToken, chatId: params.chatId, skipAdminFallback: true });
}

/**
 * 🎉 ផ្ញើសារ Alert ពេល Facebook បាន Approved យល់ព្រមលើ Ad
 */
export async function notifyAdApproved(params: {
  adName: string;
  adId: string;
  campaignName?: string;
  pageName?: string;
  accountName?: string;
  budget?: string | number;
  chatId?: string;
  botToken?: string;
}) {
  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const text = `
🎉 <b>[AD APPROVED] FACEBOOK បានយល់ព្រម (APPROVED) ហើយ!</b>
━━━━━━━━━━━━━━━━━━━━━
✅ <b>ស្ថានភាព:</b> <b>កំពុងដំណើរការផ្សាយ (ACTIVE / APPROVED)</b>
📢 <b>ឈ្មោះ Ad:</b> <code>${escapeHtml(params.adName)}</code>
🆔 <b>Ad ID:</b> <code>${params.adId}</code>
${params.campaignName ? `🎯 <b>Campaign:</b> <code>${escapeHtml(params.campaignName)}</code>\n` : ''}${params.pageName ? `📄 <b>ផេក (Page):</b> ${escapeHtml(params.pageName)}\n` : ''}${params.accountName ? `🏢 <b>គណនី Ad Account:</b> ${escapeHtml(params.accountName)}\n` : ''}⏰ <b>ពេលវេលា Approved:</b> ${time}
━━━━━━━━━━━━━━━━━━━━━
🚀 <i>ការផ្សាយពាណិជ្ជកម្មរបស់អ្នកបានចាប់ផ្ដើមដំណើរការ និងទៅដល់អតិថិជនពិតៗហើយ! សូមរង់ចាំទទួលសារឆាតចូល។</i>
👉 <i>ចូលតាមដាន Results &amp; Messages:</i> <a href="https://www.1clickboostads.com">1clickboostads.com</a>
`;
  return sendTelegramMessage(text.trim(), { botToken: params.botToken, chatId: params.chatId, skipAdminFallback: true });
}

/**
 * 🔒 ផ្ញើសារ Alert សុវត្ថិភាពភ្លាមៗពេលលេខសម្ងាត់គណនីត្រូវបានផ្លាស់ប្ដូរ
 * (ផ្ញើទៅកាន់ Telegram ផ្ទាល់ខ្លួនរបស់អតិថិជន ប្រសិនបើគាត់បានភ្ជាប់ Telegram Chat ID)
 */
export async function notifyPasswordChanged(params: {
  email: string;
  chatId?: string | null;
  source?: string;
}) {
  const cleanChatId = String(params.chatId || '').trim();
  if (!cleanChatId) {
    return { success: false, error: 'No client Telegram Chat ID connected' };
  }

  const time = new Date().toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });
  const text = `
🔒 <b>[SECURITY ALERT] លេខសម្ងាត់គណនីរបស់អ្នកត្រូវបានផ្លាស់ប្ដូរ!</b>
━━━━━━━━━━━━━━━━━━━━━
💬 <b>សារជូនដំណឹង:</b> <b>លេខសម្ងាត់គណនីរបស់អ្នកត្រូវបានផ្លាស់ប្ដូរ</b>
📧 <b>គណនី (Email):</b> <code>${escapeHtml(params.email)}</code>
🛠️ <b>តាមរយៈ:</b> ${escapeHtml(params.source || 'ការកំណត់គណនី (Settings)')}
⏰ <b>ពេលវេលា:</b> ${time}
━━━━━━━━━━━━━━━━━━━━━
⚠️ <i>ប្រសិនបើមិនមែនជាអ្នកធ្វើការផ្លាស់ប្ដូរនេះទេ សូមចូលទៅកាន់ទំព័រ Login រួចចុច "ភ្លេចលេខសម្ងាត់ (Forgot Password?)" ដើម្បីប្ដូរយកគណនីមកវិញជាបន្ទាន់!</i>
👉 <a href="https://www.1clickboostads.com/login">1clickboostads.com/login</a>
`;
  return sendTelegramMessage(text.trim(), { chatId: cleanChatId });
}

/**
 * 📊 ផ្ញើរបាយការណ៍ប្រចាំថ្ងៃ (Daily Report) តាមទម្រង់សុវត្ថិភាព (Server-formatted)
 */
export async function notifyDailyReport(params: {
  pageName?: string;
  dateStr?: string;
  totalSpend?: number;
  totalResults?: number;
  avgCpa?: number;
  totalImpressions?: number;
  totalReach?: number;
  activeCount?: number;
  totalAds?: number;
  bestAd?: { name?: string; results?: number; cpa?: number } | null;
  worstAd?: { name?: string; spend?: number; results?: number } | null;
  chatId?: string;
}) {
  const num = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const pageName = escapeHtml(String(params.pageName || 'Facebook Ads').slice(0, 120));
  const dateStr = escapeHtml(String(params.dateStr || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })).slice(0, 40));

  const lines = [
    `📊 <b>របាយការណ៍ប្រចាំថ្ងៃ (១ថ្ងៃ) - ${pageName}</b>`,
    `📅 ថ្ងៃទី: ${dateStr} (Today)`,
    `━━━━━━━━━━━━━━━━━━━━━`,
    `💰 ចំណាយសរុប: <b>$${num(params.totalSpend).toFixed(2)}</b>`,
    `💬 លទ្ធផលសរុប: <b>${Math.round(num(params.totalResults))}</b>`,
    `📉 តម្លៃមធ្យម (CPA): <b>$${num(params.avgCpa).toFixed(2)}</b>`,
    `👁️ Impressions: <b>${Math.round(num(params.totalImpressions)).toLocaleString()}</b> | Reach: <b>${Math.round(num(params.totalReach)).toLocaleString()}</b>`,
    `🟢 Ads កំពុងដំណើរការ: <b>${Math.round(num(params.activeCount))} / ${Math.round(num(params.totalAds))}</b>`,
  ];

  if (params.bestAd && params.bestAd.name) {
    lines.push(`\n🏆 <b>Ad ល្អបំផុត:</b> ${escapeHtml(String(params.bestAd.name).slice(0, 120))}`);
    lines.push(`   • ${Math.round(num(params.bestAd.results))} លទ្ធផល | $${num(params.bestAd.cpa).toFixed(2)}/លទ្ធផល`);
  }
  if (params.worstAd && params.worstAd.name && num(params.worstAd.results) === 0) {
    lines.push(`\n⚠️ <b>Ad គួរពិនិត្យ:</b> ${escapeHtml(String(params.worstAd.name).slice(0, 120))}`);
    lines.push(`   • ចំណាយ $${num(params.worstAd.spend).toFixed(2)} (0 លទ្ធផល)`);
  }

  return sendTelegramMessage(lines.join('\n'), { chatId: params.chatId, skipAdminFallback: true });
}

function escapeHtml(text: string): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
