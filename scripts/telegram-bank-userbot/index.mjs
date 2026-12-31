import 'dotenv/config';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { NewMessage } from 'telegram/events/index.js';
import input from 'input';

const apiId = Number(process.env.TELEGRAM_API_ID);
const apiHash = process.env.TELEGRAM_API_HASH;
const sessionString = process.env.TELEGRAM_SESSION || '';
const targetGroupIds = (process.env.BANK_GROUP_CHAT_ID || '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);
const webhookUrl = process.env.WEBHOOK_URL || 'http://localhost:3000/api/payments/bank-webhook';
const webhookSecret = process.env.BANK_WEBHOOK_SECRET || '';

if (!apiId || !apiHash) {
  console.error('❌ សូមបំពេញ TELEGRAM_API_ID និង TELEGRAM_API_HASH ក្នុង .env ជាមុនសិន!');
  process.exit(1);
}

if (!webhookSecret) {
  console.error('❌ សូមបំពេញ BANK_WEBHOOK_SECRET ក្នុង .env ឱ្យដូចគ្នាជាមួយ .env.local របស់ Website!');
  process.exit(1);
}

// លើ Railway / Server (គ្មាន Keyboard) ត្រូវមាន TELEGRAM_SESSION ជាមុនសិន
if (!sessionString && !process.stdin.isTTY) {
  console.error('❌ រកមិនឃើញ TELEGRAM_SESSION ទេ! សូមបន្ថែម TELEGRAM_SESSION ក្នុង Railway Environment Variables ជាមុនសិន។');
  process.exit(1);
}

process.on('unhandledRejection', (err) => {
  console.error('⚠️ Unhandled Rejection:', err?.message || err);
});

process.on('uncaughtException', (err) => {
  console.error('⚠️ Uncaught Exception:', err?.message || err);
});

const client = new TelegramClient(new StringSession(sessionString), apiId, apiHash, {
  connectionRetries: 10,
  autoReconnect: true,
});

async function start() {
  console.log('🚀 កំពុងភ្ជាប់ Telegram Userbot...');
  if (sessionString) {
    // លើ Railway / Server ដែលមាន TELEGRAM_SESSION ស្រាប់៖ ភ្ជាប់ផ្ទាល់ និងកុំឱ្យ input.text() គាំងរង់ចាំ keyboard!
    const connectTimeout = setTimeout(() => {
      console.error('❌ Telegram connect/auth timeout (30s) — Exit ដើម្បីឱ្យ Railway Restart...');
      process.exit(1);
    }, 30_000);
    try {
      await client.connect();
      const me = await client.getMe();
      clearTimeout(connectTimeout);
      console.log(`✅ ភ្ជាប់ Telegram Userbot ជោគជ័យ! (${me?.firstName || 'User'} • ID: ${me?.id?.toString()})`);
    } catch (err) {
      clearTimeout(connectTimeout);
      console.error('❌ មិនអាចភ្ជាប់ TELEGRAM_SESSION បានទេ:', err?.errorMessage || err?.message || err);
      console.error('💡 បើឃើញ AUTH_KEY_DUPLICATED / SESSION_REVOKED សូមបង្កើត TELEGRAM_SESSION ថ្មី ហើយ Update លើ Railway Variables!');
      process.exit(1);
    }
  } else {
    await client.start({
      phoneNumber: async () => await input.text('📱 បញ្ចូលលេខទូរស័ព្ទ Telegram (ឧ. +85512345678): '),
      password: async () => await input.text('🔐 បញ្ចូល 2FA Password (បើមាន, បើគ្មានចុច Enter): '),
      phoneCode: async () => await input.text('💬 បញ្ចូលលេខកូដ OTP ដែល Telegram ផ្ញើមក: '),
      onError: (err) => console.error('Login Error:', err),
    });
    console.log('✅ ភ្ជាប់ Telegram Userbot ជោគជ័យ!');
    console.log('\n🔑 សូម Copy កូដខាងក្រោមនេះដាក់ក្នុង .env ត្រង់ TELEGRAM_SESSION ដើម្បីកុំឱ្យ Login ម្តងទៀត:\n');
    console.log(`TELEGRAM_SESSION=${client.session.save()}\n`);
  }

  if (targetGroupIds.length > 0) {
    console.log(`👀 កំពុងតាមដានសារលុយចូលក្នុង Group IDs: ${targetGroupIds.join(', ')}`);
  } else {
    console.log('👀 មិនទាន់កំណត់ BANK_GROUP_CHAT_ID ទេ — ខាងក្រោមជាបញ្ជី Group របស់ Account នេះ:');
    const dialogs = await client.getDialogs({ limit: 30 });
    for (const d of dialogs) {
      if (d.isGroup || d.isChannel) {
        console.log(`   • ${d.title} => Chat ID: ${d.id?.toString()}`);
      }
    }
  }

  // សារដែលបញ្ជូនមិនចេញ (Website ដាច់ / Error) — រក្សាទុកដើម្បីព្យាយាមម្តងទៀត
  const retryQueue = new Map();
  // កត់ត្រា Message ID ដែលបានបញ្ជូនរួចហើយ (កុំឱ្យ Polling ផ្ញើសារចាស់ៗជាន់គ្នា)
  const seenMsgKeys = new Set();

  function markSeen(key) {
    seenMsgKeys.add(key);
    if (seenMsgKeys.size > 1000) {
      const first = seenMsgKeys.values().next().value;
      if (first !== undefined) seenMsgKeys.delete(first);
    }
  }

  async function forwardToWebsite(text, msgId, chatId) {
    const key = `${chatId}:${msgId}`;
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': webhookSecret,
        },
        body: JSON.stringify({ message: text, telegram_msg_id: msgId }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const result = await res.json();
      console.log(`➡️ [${chatId}#${msgId}] លទ្ធផលពី Website:`, result);
      retryQueue.delete(key);
      markSeen(key);
      return true;
    } catch (err) {
      console.error(`❌ [${chatId}#${msgId}] បញ្ជូនទៅ Website បរាជ័យ (${err.message}) — នឹងព្យាយាមម្តងទៀត`);
      retryQueue.set(key, { text, msgId, chatId });
      return false;
    }
  }

  // ព្យាយាមបញ្ជូនសារដែលបរាជ័យម្តងទៀតរៀងរាល់ 60 វិនាទី
  setInterval(async () => {
    for (const item of Array.from(retryQueue.values())) {
      await forwardToWebsite(item.text, item.msgId, item.chatId);
    }
  }, 60_000);

  // Sync / Catch-up Polling ការពារករណី GramJS NewMessage ស្ងាត់ដោយគ្មាន Error (Silent Freeze)
  let isSyncing = false;
  let consecutiveSyncErrors = 0;

  async function syncRecentMessages(limit = 15, label = 'poll') {
    if (targetGroupIds.length === 0 || isSyncing) return;
    isSyncing = true;
    let hadError = false;
    try {
      if (!client.connected) {
        console.warn('⚠️ Telegram client disconnected — កំពុងភ្ជាប់ឡើងវិញ...');
        await client.connect();
      }

      for (const groupId of targetGroupIds) {
        try {
          const recent = await client.getMessages(groupId, { limit });
          if (label === 'startup') {
            console.log(`🔄 កំពុងផ្ទៀងសារចាស់ ${recent.length} សារពី Group ${groupId}...`);
          }
          for (const msg of recent.reverse()) {
            if (!msg?.message || !msg.id) continue;
            const key = `${groupId}:${msg.id}`;
            if (seenMsgKeys.has(key) || retryQueue.has(key)) continue;
            if (label === 'poll') {
              console.log(`🔎 [Catch-up] រកឃើញសារថ្មីដែលខកពី NewMessage (${groupId}#${msg.id})`);
            }
            await forwardToWebsite(msg.message, msg.id, groupId);
          }
        } catch (err) {
          hadError = true;
          console.error(`⚠️ មិនអាចទាញសារពី Group ${groupId}:`, err.message);
        }
      }
      consecutiveSyncErrors = hadError ? consecutiveSyncErrors + 1 : 0;
    } catch (err) {
      consecutiveSyncErrors += 1;
      console.error('⚠️ Telegram reconnect/sync failed:', err?.message || err);
    } finally {
      isSyncing = false;
      // បើដាច់ជាប់គ្នាច្រើនដង ឱ្យ Railway auto-restart យក Connection ថ្មីស្អាត
      if (consecutiveSyncErrors >= 10) {
        console.error('❌ Telegram sync បរាជ័យ 10 ដងជាប់គ្នា — Exit ដើម្បីឱ្យ Railway Restart...');
        process.exit(1);
      }
    }
  }

  // ពេលបើក Userbot: ទាញយកសារចុងក្រោយ 30 សារ ដើម្បីកុំឱ្យខកសារពេល Userbot បិទ/Restart
  await syncRecentMessages(30, 'startup');

  // បន្ត Poll រៀងរាល់ 20 វិនាទី ជា Backup ឱ្យ NewMessage + Keep-Alive 24/7
  if (targetGroupIds.length > 0) {
    setInterval(() => {
      syncRecentMessages(15, 'poll').catch((err) => {
        console.error('⚠️ Poll sync error:', err?.message || err);
      });
    }, 20_000);
    console.log('⏱️ បានបើក Catch-up Polling រៀងរាល់ 20 វិនាទី (ការពារ GramJS ស្ងាត់/គាំង)');
  }

  client.addEventHandler(async (event) => {
    const message = event.message;
    if (!message || !message.message) return;

    const chatId = message.chatId?.toString() || '';
    if (targetGroupIds.length === 0) {
      console.log(`📩 [Chat ID: ${chatId}] សារ: ${message.message.slice(0, 80)}...`);
      return;
    }

    if (!targetGroupIds.includes(chatId)) return;

    const key = `${chatId}:${message.id}`;
    if (seenMsgKeys.has(key)) return;

    console.log(`💰 ទទួលបានសារធនាគារថ្មី (Msg ID: ${message.id})`);
    await forwardToWebsite(message.message, message.id, chatId);
  }, new NewMessage({}));
}

start();
