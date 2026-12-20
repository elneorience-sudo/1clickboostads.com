# ការណែនាំបើកដំណើរការ Telegram Bank Userbot 24/7 (Railway)

## ជំហាន Deploy លើ Railway (ដំណើរការ 24/7 ទោះបិទកុំព្យូទ័រ)

1. ចូលទៅ https://railway.com → **New Project** → **Deploy from GitHub repo**។
2. ជ្រើសរើស repo `elneorience-sudo/1clickboostads.com`។
3. ចូល **Settings → Source → Root Directory** → បំពេញ៖
   ```
   scripts/telegram-bank-userbot
   ```
4. ចូល **Variables** → បន្ថែម ៦ Keys នេះ (Copy តម្លៃពី `scripts/telegram-bank-userbot/.env` លើកុំព្យូទ័របង)៖
   - `TELEGRAM_API_ID`
   - `TELEGRAM_API_HASH`
   - `TELEGRAM_SESSION`
   - `BANK_GROUP_CHAT_ID` (`-1002259080843,-1005896092746`)
   - `WEBHOOK_URL` (`https://www.1clickboostads.com/api/payments/bank-webhook`)
   - `BANK_WEBHOOK_SECRET`
5. ចុច **Deploy** → ពិនិត្យ **Logs** បើឃើញ៖
   ```
   ✅ ភ្ជាប់ Telegram Userbot ជោគជ័យ!
   👀 កំពុងតាមដានសារលុយចូលក្នុង Group IDs: -1002259080843, -1005896092746
   ```
   គឺដំណើរការ 24/7 ជោគជ័យហើយ! (ពេល Deploy លើ Railway រួច អាចបិទ Userbot លើកុំព្យូទ័របាន ដើម្បីកុំឱ្យរត់ ២ កន្លែងជាន់គ្នា)។
