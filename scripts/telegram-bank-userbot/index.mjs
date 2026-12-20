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
  await client.start({
    phoneNumber: async () => await input.text('📱 បញ្ចូលលេខទូរស័ព្ទ Telegram (ឧ. +85512345678): '),
    password: async () => await input.text('🔐 បញ្ចូល 2FA Password (បើមាន, បើគ្មានចុច Enter): '),
    phoneCode: async () => await input.text('💬 បញ្ចូលលេខកូដ OTP ដែល Telegram ផ្ញើមក: '),
    onError: (err) => console.error('Login Error:', err),
  });

  console.log('✅ ភ្ជាប់ Telegram Userbot ជោគជ័យ!');
  if (!sessionString) {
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

  async function forwardToWebsite(text, msgId, chatId) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': webhookSecret,
        },
        body: JSON.stringify({ message: text, telegram_msg_id: msgId }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const result = await res.json();
      console.log(`➡️ [${chatId}#${msgId}] លទ្ធផលពី Website:`, result);
      retryQueue.delete(`${chatId}:${msgId}`);
      return true;
    } catch (err) {
      console.error(`❌ [${chatId}#${msgId}] បញ្ជូនទៅ Website បរាជ័យ (${err.message}) — នឹងព្យាយាមម្តងទៀត`);
      retryQueue.set(`${chatId}:${msgId}`, { text, msgId, chatId });
      return false;
    }
  }

  // ព្យាយាមបញ្ជូនសារដែលបរាជ័យម្តងទៀតរៀងរាល់ 60 វិនាទី
  setInterval(async () => {
    for (const item of Array.from(retryQueue.values())) {
      await forwardToWebsite(item.text, item.msgId, item.chatId);
    }
  }, 60_000);

  // ពេលបើក Userbot: ទាញយកសារចុងក្រោយក្នុង Group ធនាគារ ដើម្បីកុំឱ្យខកសារពេល Userbot បិទ
  // (សារដែលកត់ត្រារួចហើយ Website នឹងរំលងដោយស្វ័យប្រវត្តិ)
  if (targetGroupIds.length > 0) {
    for (const groupId of targetGroupIds) {
      try {
        const recent = await client.getMessages(groupId, { limit: 30 });
        console.log(`🔄 កំពុងផ្ទៀងសារចាស់ ${recent.length} សារពី Group ${groupId}...`);
        for (const msg of recent.reverse()) {
          if (msg?.message) await forwardToWebsite(msg.message, msg.id, groupId);
        }
      } catch (err) {
        console.error(`⚠️ មិនអាចទាញសារចាស់ពី Group ${groupId}:`, err.message);
      }
    }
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

    console.log(`💰 ទទួលបានសារធនាគារថ្មី (Msg ID: ${message.id})`);
    await forwardToWebsite(message.message, message.id, chatId);
  }, new NewMessage({}));
}

start();
