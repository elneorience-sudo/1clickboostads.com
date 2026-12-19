# ការណែនាំបើកដំណើរការ Telegram Bank Userbot (Auto 100%)

## ១. បង្កើតតារាងក្នុង Supabase
បើក Supabase Dashboard → **SQL Editor** → Copy កូដពី `supabase_bank_transactions.sql` ទៅ Run។

## ២. បន្ថែម Secret ក្នុង `.env.local` របស់ Website
បន្ថែម ១ បន្ទាត់នេះទៅក្នុង `.env.local` នៅ Root នៃ Project:
```env
BANK_WEBHOOK_SECRET=បង្កើតពាក្យសម្ងាត់វែងមួយនៅទីនេះ
```

## ៣. យក Telegram API ID & Hash
1. ចូលទៅកាន់ https://my.telegram.org ហើយ Login ដោយលេខទូរស័ព្ទ Telegram (គួរប្រើលេខ Telegram ដាច់ដោយឡែក ឬលេខហាងដែលនៅក្នុង Group ធនាគារ)។
2. ចុច **API development tools** → បង្កើត App ថ្មី → យក `api_id` និង `api_hash`។

## ៤. ដំឡើង និងបើក Userbot
```bash
cd "scripts/telegram-bank-userbot"
cp .env.example .env
npm install
npm start
```
1. ពេលបើកលើកដំបូង វានឹងសួរលេខទូរស័ព្ទ និង OTP → បន្ទាប់មកវានឹង Print `TELEGRAM_SESSION=...`។
2. Copy `TELEGRAM_SESSION=...` ដាក់ចូល `.env`។
3. បាញ់លុយសាកល្បង $0.01 ចូលកុង → មើល Terminal វានឹងបង្ហាញ `[Chat ID: -100xxxxxxxxxx]` → Copy លេខនោះដាក់ចូល `BANK_GROUP_CHAT_ID=` ក្នុង `.env` រួច Restart `npm start` ជាការស្រេច!
