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

const client = new TelegramClient(new StringSession(sessionString), apiId, apiHash, {
  connectionRetries: 5,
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

    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-secret': webhookSecret,
        },
        body: JSON.stringify({
          message: message.message,
          telegram_msg_id: message.id,
        }),
      });
      const result = await res.json();
      console.log('➡️ លទ្ធផលពី Website:', result);
    } catch (err) {
      console.error('❌ បញ្ជូនទៅ Website បរាជ័យ:', err.message);
    }
  }, new NewMessage({}));
}

start();
