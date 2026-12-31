import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { sendTelegramMessage } from '@/lib/telegram';
import { escapeHtml } from '@/lib/auth-guard';

const CROSS_BANK_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours recency window to prevent stale collisions

/** គណនា SHA-256 hash នៃរូបភាព Slip ដើម្បីចាប់ Slip ចាស់/ដដែលបាន 100% ទោះ AI Busy */
export function computeSlipSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export interface DuplicateSlipInfo {
  trxId: string | null;
  matchedEmail: string | null;
  reason: string;
  source: 'bank_transactions' | 'image_hash' | 'payment_history' | 'sender_time';
  previousStatus?: string;
  previousDate?: string;
}

export interface SlipExtractionResult {
  is_bank_slip: boolean;
  bank_name: string | null;
  amount: number | null;
  currency: 'USD' | 'KHR' | null;
  trx_id: string | null;
  apv: string | null;
  /** ឈ្មោះអ្នកវេរប្រាក់លើ Slip (សម្រាប់ផ្ទៀងពេលធនាគារលាក់ (*last3)) */
  sender_name: string | null;
  /** ៣ ខ្ទង់ចុងក្រោយនៃលេខគណនីអ្នកវេរ (សម្រាប់ផ្ទៀង Wing / ACLEDA -> ABA KHQR) */
  sender_last3: string | null;
  /** កាលបរិច្ឆេទលើ Slip ទម្រង់ "YYYY-MM-DD" ឬ "MM-DD" */
  slip_date: string | null;
  /** ម៉ោងលើ Slip ទម្រង់ "HH:MM AM/PM" (ឧ. "03:59 PM") */
  slip_time: string | null;
  /** លេខសម្គាល់ទាំងអស់លើ Slip (Transaction code, Purchase #, Reference #, Hash ...) */
  candidate_ids: string[];
  receiver_name: string | null;
  date_time: string | null;
}

const KHMER_DIGITS = '០១២៣៤៥៦៧៨៩';

const KHMER_MONTHS: Record<string, string> = {
  'មករា': '01',
  'កុម្ភៈ': '02',
  'កុម្ភះ': '02',
  'មីនា': '03',
  'មិនា': '03',
  'មេសា': '04',
  'ឧសភា': '05',
  'មិថុនា': '06',
  'កក្កដា': '07',
  'សីហា': '08',
  'កញ្ញា': '09',
  'តុលា': '10',
  'វិច្ឆិកា': '11',
  'ធ្នូ': '12',
};

const EN_MONTHS: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

function toAsciiDigits(str: string): string {
  return str.replace(/[០-៩]/g, (d) => String(KHMER_DIGITS.indexOf(d)));
}

/**
 * បំលែងម៉ោងពីគ្រប់ទម្រង់ (លេខខ្មែរ, ព្រឹក/រសៀល/ល្ងាច/យប់, 24h, 4:12PM)
 * ទៅជាទម្រង់ស្តង់ដារ PayWay "HH:MM AM/PM" (ឧ. "04:12 PM", "12:42 PM")
 */
export function normalizeSlipTime(rawTime: string | null | undefined): string | null {
  if (!rawTime) return null;
  const text = toAsciiDigits(String(rawTime)).trim();
  if (!text) return null;

  const m = text.match(/(\d{1,2})\s*[:.]\s*(\d{2})(?:\s*[:.]\s*\d{2})?\s*(AM|PM|am|pm|ព្រឹក|ថ្ងៃត្រង់|រសៀល|ល្ងាច|យប់)?/);
  if (!m) return null;

  const hour = Number(m[1]);
  const minute = Number(m[2]);
  const periodRaw = (m[3] || '').toUpperCase();

  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59 || hour < 0 || hour > 23) {
    return null;
  }

  let meridiem: 'AM' | 'PM' | null = null;
  if (periodRaw === 'AM' || periodRaw === 'ព្រឹក') {
    meridiem = 'AM';
  } else if (periodRaw === 'PM' || periodRaw === 'ថ្ងៃត្រង់' || periodRaw === 'រសៀល' || periodRaw === 'ល្ងាច') {
    meridiem = 'PM';
  } else if (periodRaw === 'យប់') {
    // ១២ យប់ = 12 AM (midnight), ៦–១១ យប់ = PM, ១–៥ យប់ = AM
    meridiem = hour === 12 || (hour >= 1 && hour <= 5) ? 'AM' : 'PM';
  }

  let hour24 = hour;
  if (meridiem === 'AM') {
    if (hour === 12) hour24 = 0;
  } else if (meridiem === 'PM') {
    if (hour < 12) hour24 = hour + 12;
  }

  const outMeridiem: 'AM' | 'PM' = hour24 >= 12 ? 'PM' : 'AM';
  let hour12 = hour24 % 12;
  if (hour12 === 0) hour12 = 12;

  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${outMeridiem}`;
}

export function parseTimeToMinutes(rawTime: string | null | undefined): number | null {
  const norm = normalizeSlipTime(rawTime);
  if (!norm) return null;
  const m = norm.match(/^(\d{2}):(\d{2})\s+(AM|PM)$/);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  if (m[3] === 'AM' && hour === 12) hour = 0;
  if (m[3] === 'PM' && hour < 12) hour += 12;
  return hour * 60 + minute;
}

/**
 * បំលែងកាលបរិច្ឆេទពីគ្រប់ទម្រង់ (ឧ. "៣១ ធ្នូ ២០២៦", "31/12/2026", "Dec 31, 2026")
 * ទៅជា "YYYY-MM-DD" (ឬ "MM-DD" បើគ្មានឆ្នាំ)
 */
export function normalizeSlipDate(rawDate: string | null | undefined): string | null {
  if (!rawDate) return null;
  const text = toAsciiDigits(String(rawDate)).trim();
  if (!text) return null;

  // YYYY-MM-DD
  let m = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) {
    const [, y, mo, d] = m;
    if (Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/);
  if (m) {
    const [, d, mo, y] = m;
    if (Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  // Khmer month format: "31 ធ្នូ 2026"
  for (const [khMonth, mm] of Object.entries(KHMER_MONTHS)) {
    const re = new RegExp(`(\\d{1,2})\\s*${khMonth}\\s*(20\\d{2})?`);
    const km = text.match(re);
    if (km) {
      const dd = km[1].padStart(2, '0');
      return km[2] ? `${km[2]}-${mm}-${dd}` : `${mm}-${dd}`;
    }
  }

  // English month format: "Dec 31, 2026" or "31 Dec 2026" or "Dec 31"
  const enMatch1 = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:,?\s*(20\d{2}))?\b/i);
  if (enMatch1) {
    const mm = EN_MONTHS[enMatch1[1].toLowerCase()];
    const dd = enMatch1[2].padStart(2, '0');
    if (mm) return enMatch1[3] ? `${enMatch1[3]}-${mm}-${dd}` : `${mm}-${dd}`;
  }
  const enMatch2 = text.match(/\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:,?\s*(20\d{2}))?\b/i);
  if (enMatch2) {
    const mm = EN_MONTHS[enMatch2[2].toLowerCase()];
    const dd = enMatch2[1].padStart(2, '0');
    if (mm) return enMatch2[3] ? `${enMatch2[3]}-${mm}-${dd}` : `${mm}-${dd}`;
  }

  return null;
}

function extractMonthDay(rawDate: string | null | undefined): string | null {
  const norm = normalizeSlipDate(rawDate);
  if (!norm) return null;
  const parts = norm.split('-');
  if (parts.length === 3) return `${parts[1]}-${parts[2]}`;
  if (parts.length === 2) return `${parts[0]}-${parts[1]}`;
  return null;
}

function toPhnomPenhMonthDayAndMinutes(iso: string | null | undefined): { monthDay: string | null; minutes: number | null } {
  if (!iso) return { monthDay: null, minutes: null };
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return { monthDay: null, minutes: null };
  const dateStr = dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' }); // YYYY-MM-DD
  const timeStr = dt.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Phnom_Penh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return {
    monthDay: extractMonthDay(dateStr),
    minutes: parseTimeToMinutes(timeStr),
  };
}

export interface PayWayMessageMeta {
  sender_name: string | null;
  sender_last3: string | null;
  month_day: string | null;
  time_minutes: number | null;
  apv: string | null;
}

/** ទាញយកទិន្នន័យសំខាន់ៗពីសារ PayWay by ABA (គាំទ្រគ្រប់ធនាគារវេរចូល Group តែមួយ) */
export function parsePayWayMessageMeta(rawMessage: string | null | undefined): PayWayMessageMeta {
  const text = String(rawMessage || '').trim();
  const senderMatch = text.match(/(?:paid by|from)\s+([A-Za-z0-9\s.'-]+?)(?:\s*\(\*?\d{2,4}\)|\s+on\s|\s+via\s|$)/i);
  const last3Match = text.match(/\(\*(\d{3,4})\)/);
  const dateTimeMatch = text.match(/\bon\s+([A-Za-z]{3,9}\s+\d{1,2}),?\s+(\d{1,2}:\d{2}\s*(?:AM|PM))/i);
  const apvMatch = text.match(/APV\s*[:#]?\s*(\d{4,10})/i);

  return {
    sender_name: senderMatch ? senderMatch[1].trim() : null,
    sender_last3: last3Match ? last3Match[1].slice(-3) : null,
    month_day: dateTimeMatch ? extractMonthDay(dateTimeMatch[1]) : null,
    time_minutes: dateTimeMatch ? parseTimeToMinutes(dateTimeMatch[2]) : null,
    apv: apvMatch ? apvMatch[1] : null,
  };
}

/** ផ្ទៀងផ្ទាត់ឈ្មោះអ្នកវេរប្រាក់ (មិនប្រកាន់អក្សរតូច/ធំ និងអាចបញ្ច្រាសលំដាប់នាម/គោត្តនាមបាន) */
export function isSameSenderName(
  slipName: string | null | undefined,
  bankName: string | null | undefined
): boolean {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const a = clean(String(slipName || ''));
  const b = clean(String(bankName || ''));
  if (!a || !b) return false;
  if (a === b) return true;

  const tokensA = Array.from(new Set(a.split(' ').filter((t) => t.length >= 2)));
  const tokensB = Array.from(new Set(b.split(' ').filter((t) => t.length >= 2)));
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  const shorter = tokensA.length <= tokensB.length ? tokensA : tokensB;
  const longerSet = new Set(tokensA.length <= tokensB.length ? tokensB : tokensA);

  // សុវត្ថិភាព៖ ត្រូវមានយ៉ាងតិច ២ ពាក្យដូចគ្នា (ឬ ១ ពាក្យវែង >= 6 តួអក្សរដែលដូចគ្នាបេះបិទ)
  if (shorter.length === 1) {
    return shorter[0].length >= 6 && tokensA.length === 1 && tokensB.length === 1 && longerSet.has(shorter[0]);
  }
  return shorter.every((tok) => longerSet.has(tok));
}

/**
 * ផ្ទៀងផ្ទាត់ថ្ងៃ + ម៉ោងលើ Slip ទល់នឹងសារ PayWay ក្នុងរង្វង់ ±maxDiffMinutes នាទី (default: 2 នាទី)
 * ការពារករណី Bakong KHQR យឺត 10–90 វិនាទី និងករណី Slip សរសេរជាភាសាខ្មែរ/24h
 */
export function isBankTxTimeMatch(
  bankTx: { raw_message?: string | null; received_at?: string | null },
  slipDate: string | null | undefined,
  slipTime: string | null | undefined,
  maxDiffMinutes = 2
): boolean {
  const slipMinutes = parseTimeToMinutes(slipTime);
  if (slipMinutes === null) return false;

  const meta = parsePayWayMessageMeta(bankTx.raw_message);
  let bankMinutes = meta.time_minutes;
  let bankMonthDay = meta.month_day;

  if (bankMinutes === null || bankMonthDay === null) {
    const fallback = toPhnomPenhMonthDayAndMinutes(bankTx.received_at);
    if (bankMinutes === null) bankMinutes = fallback.minutes;
    if (bankMonthDay === null) bankMonthDay = fallback.monthDay;
  }

  if (bankMinutes === null) return false;

  const rawDiff = Math.abs(slipMinutes - bankMinutes);
  const diff = Math.min(rawDiff, 1440 - rawDiff);
  if (diff > maxDiffMinutes) return false;

  const slipMonthDay = extractMonthDay(slipDate);
  if (slipMonthDay && bankMonthDay && slipMonthDay !== bankMonthDay) {
    // អនុញ្ញាតករណីឆ្លងកណ្តាលអធ្រាត្រ 23:59 ↔ 00:01 តែប៉ុណ្ណោះ
    const isMidnightWrap = rawDiff > 1400;
    if (!isMidnightWrap) return false;
  }

  return true;
}

export interface BankAlertParsed {
  amount: number;
  currency: 'USD' | 'KHR';
  trx_id: string;
  sender_name: string | null;
}

export function normalizeTrxId(trxId: string | null | undefined): string {
  if (!trxId) return '';
  return String(trxId).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** បញ្ជីលេខសម្គាល់ (normalized, unique) ពី Slip ដើម្បីយកទៅផ្ទៀងជាមួយ Trx ID ក្នុងសារធនាគារ */
export function getSlipCandidateIds(slip: Pick<SlipExtractionResult, 'trx_id' | 'candidate_ids'> | null): string[] {
  if (!slip) return [];
  const all = [slip.trx_id, ...(slip.candidate_ids || [])]
    .map((id) => normalizeTrxId(id))
    .filter((id) => id.length >= 6);
  return Array.from(new Set(all));
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const n = Number(value.replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return null;
}

function sanitizeApiKey(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .split('#')[0]
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

function getGeminiApiKeys(): string[] {
  const raw = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY_5,
    process.env.GEMINI_API_KEY_6,
  ]
    .map(sanitizeApiKey)
    .filter((key) => key.length >= 25 && !/\s/.test(key));
  return Array.from(new Set(raw));
}

function cleanJsonFromText(raw: string): string {
  let cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1) {
    cleaned = cleaned.substring(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

// តម្រៀប Model ដែលលឿន & មានស្ថេរភាពបំផុតមុន (ជៀសវាង 404/503 ពី model ចាស់ៗ)
const GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
];

async function callGeminiWithRotation(
  parts: Array<Record<string, unknown>>,
  expectJson = false
): Promise<string | null> {
  const apiKeys = getGeminiApiKeys();
  if (apiKeys.length === 0) {
    console.error('[slip-verifier] No GEMINI_API_KEY configured');
    return null;
  }

  const deadKeys = new Set<string>();
  const deadModels = new Set<string>();

  for (const model of GEMINI_MODELS) {
    if (deadModels.has(model)) continue;
    let modelSaw503Or429 = 0;

    for (let i = 0; i < apiKeys.length; i++) {
      const apiKey = apiKeys[i];
      if (deadKeys.has(apiKey)) continue;

      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const payload: Record<string, unknown> = { contents: [{ parts }] };
        if (expectJson) {
          payload.generationConfig = { responseMimeType: 'application/json' };
        }

        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(9000),
        });

        if (!res.ok) {
          console.warn(`[slip-verifier] ${model} key#${i + 1} HTTP ${res.status}`);
          if (res.status === 401 || res.status === 403) {
            deadKeys.add(apiKey);
          } else if (res.status === 404) {
            deadModels.add(model);
            break;
          } else if (res.status === 503 || res.status === 429) {
            modelSaw503Or429 += 1;
            // បើ model នេះ busy/503 ជាប់គ្នា 2 keys រួច ប្ដូរទៅ model បន្ទាប់ភ្លាមដើម្បីលឿន
            if (modelSaw503Or429 >= 2) break;
          }
          continue;
        }

        const data = await res.json();
        const respParts: any[] = data.candidates?.[0]?.content?.parts || [];
        const text = respParts
          .filter((p: any) => typeof p?.text === 'string' && !p.thought)
          .map((p: any) => p.text)
          .join('');
        if (text) return text;
      } catch (err: any) {
        console.warn(`[slip-verifier] ${model} key#${i + 1} failed:`, err?.name || err?.message);
        continue;
      }
    }
  }
  return null;
}

/**
 * ប្រើ Gemini Vision AI ដើម្បីអានព័ត៌មានពីរូបភាព Bank Slip
 */
export async function extractSlipWithGemini(
  buffer: Buffer,
  mimeType: string
): Promise<SlipExtractionResult | null> {
  const prompt = `
You are a Cambodian bank transfer slip OCR extractor (ABA, ACLEDA, Wing, Bakong KHQR, Canadia, Prince, Sathapana, Chip Mong, Hattha, Phillip, Vattanac, AMK, etc.).
Analyze this image and return ONLY valid JSON with these exact fields:
{
  "is_bank_slip": true/false,
  "bank_name": "ABA" | "ACLEDA" | "Bakong" | "Wing" | string | null,
  "amount": number or null (numeric value only, e.g. 5.00 or 20000),
  "currency": "USD" | "KHR" | null,
  "trx_id": string or null (main Transaction ID / លេខកូដប្រតិបត្តិការ),
  "apv": string or null (APV / approval code if shown),
  "sender_name": string or null (name of the sender / "From Account" holder, e.g. "Seng Soveasna" or "TUON LALIN" — NOT the receiver "SOVEASNA SENG"),
  "sender_last3": string or null (last 3 digits ONLY of the sender "From Account" number, e.g. "080" or "776"),
  "slip_date": string or null (date in "YYYY-MM-DD" format; convert Khmer digits ០-៩ and Khmer months មករា..ធ្នូ to Arabic numbers, e.g. "៣១ ធ្នូ ២០២៦" -> "2026-12-31"),
  "slip_time": string or null (exact time shown in 12-hour zero-padded "HH:MM AM/PM" format; convert Khmer digits ០-៩ and ព្រឹក=AM, ថ្ងៃត្រង់/រសៀល/ល្ងាច=PM, e.g. "១២:៤២ ល្ងាច" -> "12:42 PM", "16:12" -> "04:12 PM"),
  "candidate_ids": [array of EVERY identifier number printed on the slip exactly as shown: Transaction ID, លេខកូដប្រតិបត្តិការ, Trx. ID, Purchase #, Reference #, Ref No., Hash, Bill No. — do NOT include phone or account numbers],
  "receiver_name": string or null,
  "date_time": string or null
}
If the image is NOT a bank transfer receipt/slip, set "is_bank_slip": false.
Return ONLY JSON, no markdown or extra text.
`.trim();

  const text = await callGeminiWithRotation(
    [
      { text: prompt },
      {
        inlineData: {
          mimeType: mimeType || 'image/png',
          data: buffer.toString('base64'),
        },
      },
    ],
    true
  );

  if (!text) return null;
  try {
    const parsed = JSON.parse(cleanJsonFromText(text));
    const candidateIds = Array.isArray(parsed.candidate_ids)
      ? parsed.candidate_ids.map((v: unknown) => String(v).trim()).filter(Boolean).slice(0, 10)
      : [];
    const normalizedTime = normalizeSlipTime(parsed.slip_time || parsed.date_time);
    const normalizedDate = normalizeSlipDate(parsed.slip_date || parsed.date_time);
    return {
      is_bank_slip: Boolean(parsed.is_bank_slip),
      bank_name: parsed.bank_name ? String(parsed.bank_name) : null,
      amount: toNumber(parsed.amount),
      currency: parsed.currency === 'KHR' ? 'KHR' : parsed.currency === 'USD' ? 'USD' : null,
      trx_id: parsed.trx_id ? String(parsed.trx_id).trim() : null,
      apv: parsed.apv ? String(parsed.apv).replace(/\D/g, '') || null : null,
      sender_name: parsed.sender_name ? String(parsed.sender_name).trim() : null,
      sender_last3: parsed.sender_last3
        ? toAsciiDigits(String(parsed.sender_last3)).replace(/\D/g, '').slice(-3) || null
        : null,
      slip_date: normalizedDate,
      slip_time: normalizedTime,
      candidate_ids: candidateIds,
      receiver_name: parsed.receiver_name ? String(parsed.receiver_name) : null,
      date_time: parsed.date_time ? String(parsed.date_time) : null,
    };
  } catch {
    return null;
  }
}

/**
 * ញែកទិន្នន័យពីសារ Telegram របស់ Bot ធនាគារ (Regex មុន + Gemini ជំនួយ)
 */
export async function parseBankAlertMessage(rawMessage: string): Promise<BankAlertParsed | null> {
  const text = rawMessage.trim();
  if (!text) return null;

  // 1. Fast Regex check for common ABA / ACLEDA / Bakong Telegram alert formats
  const trxMatch = text.match(
    /(?:Trx\.?\s*ID|Transaction\s*ID|Ref\.?\s*(?:No\.?|ID)?|Reference)\s*[:#]?\s*([A-Za-z0-9-]{6,40})/i
  );
  const usdMatch = text.match(/(?:\$|USD\s*)([\d,]+(?:\.\d{1,2})?)/i);
  const khrMatch = text.match(/(?:KHR\s*|៛\s*)([\d,]+)|([\d,]+)\s*(?:KHR|៛)/i);

  if (trxMatch && (usdMatch || khrMatch)) {
    const currency: 'USD' | 'KHR' = usdMatch ? 'USD' : 'KHR';
    const rawNum = usdMatch ? usdMatch[1] : khrMatch![1] || khrMatch![2];
    const amount = Number(rawNum.replace(/,/g, ''));
    const senderMatch = text.match(/(?:paid by|from)\s+([A-Za-z0-9\s.'-]+?)(?:\s*\(|\s+on\s|\s+via\s|$)/i);

    if (Number.isFinite(amount) && amount > 0) {
      return {
        amount,
        currency,
        trx_id: trxMatch[1].trim(),
        sender_name: senderMatch ? senderMatch[1].trim() : null,
      };
    }
  }

  // 2. Gemini fallback for unfamiliar bank alert wording
  const prompt = `
Extract the incoming bank payment details from this Telegram bank alert message.
Message:
"""
${text}
"""
If this is NOT an incoming payment/credit notification, return {"is_incoming": false}.
Otherwise return ONLY valid JSON:
{
  "is_incoming": true,
  "amount": number,
  "currency": "USD" | "KHR",
  "trx_id": "string (Transaction ID / Reference ID)",
  "sender_name": "string or null"
}
`.trim();

  const aiText = await callGeminiWithRotation([{ text: prompt }], true);
  if (!aiText) return null;

  try {
    const parsed = JSON.parse(cleanJsonFromText(aiText));
    if (!parsed.is_incoming || !parsed.trx_id || !parsed.amount) return null;
    const amount = Number(parsed.amount);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    return {
      amount,
      currency: parsed.currency === 'KHR' ? 'KHR' : 'USD',
      trx_id: String(parsed.trx_id).trim(),
      sender_name: parsed.sender_name ? String(parsed.sender_name) : null,
    };
  } catch {
    return null;
  }
}

const PLAN_TIERS = [
  { usd: 5, days: 30 },
  { usd: 10, days: 90 },
  { usd: 35, days: 365 },
] as const;

/**
 * ផ្ទៀងផ្ទាត់ថាចំនួនទឹកប្រាក់ដែលបង់ត្រូវគ្នាជាមួយគម្រោងទាំង ៣ ($5 -> 30 ថ្ងៃ, $10 -> 90 ថ្ងៃ, $35 -> 365 ថ្ងៃ)
 * បើបង់ខុសពីតម្លៃគម្រោងទាំង ៣ នេះ (ឧ. $7 ឬ $20) នឹង return null ដើម្បីទុកជា pending រង់ចាំ Admin ពិនិត្យ
 */
export function resolveExactPlanDays(
  paidAmount: number,
  paidCurrency: 'USD' | 'KHR',
  expectedUsdAmount: number
): number | null {
  if (!Number.isFinite(paidAmount) || paidAmount <= 0) return null;

  const matchedTier = PLAN_TIERS.find((t) => Math.abs(t.usd - expectedUsdAmount) <= 0.05);
  if (!matchedTier) return null;

  if (paidCurrency === 'USD') {
    return Math.abs(paidAmount - matchedTier.usd) <= 0.05 ? matchedTier.days : null;
  }

  // KHR: អនុញ្ញាតចន្លោះ ~3,950 ទៅ ~4,250 ៛ ក្នុង 1 USD
  const minKhr = matchedTier.usd * 3950;
  const maxKhr = matchedTier.usd * 4250;
  return paidAmount >= minKhr && paidAmount <= maxKhr ? matchedTier.days : null;
}

/**
 * បើកសិទ្ធិប្រើប្រាស់ជូនអតិថិជនដោយស្វ័យប្រវត្តិ (បន្ថែម 30 / 90 / 365 ថ្ងៃតាមគម្រោង)
 */
export async function approveSubscriptionForEmail(
  email: string,
  paidAmount: number,
  paidCurrency: 'USD' | 'KHR',
  trxId: string,
  daysToAdd = 30
): Promise<boolean> {
  const { data: current, error: fetchErr } = await supabaseAdmin
    .from('customer_subscriptions')
    .select('expiry_date, payment_history, client_name, package_name')
    .eq('email', email)
    .maybeSingle();

  if (fetchErr || !current) return false;

  const currentExpiry = current.expiry_date ? new Date(current.expiry_date) : new Date();
  const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
  baseDate.setDate(baseDate.getDate() + daysToAdd);

  const history = Array.isArray(current.payment_history) ? [...current.payment_history] : [];
  const pendingIdx = history.findIndex((item: any) => item?.status === 'pending');
  if (pendingIdx !== -1) {
    history[pendingIdx] = {
      ...history[pendingIdx],
      status: 'approved',
      verified_trx_id: trxId,
      verified_at: new Date().toISOString(),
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
    .eq('email', email);

  if (updateErr) return false;

  // ត្រូវ await ដើម្បីកុំឱ្យ Vercel Serverless បិទមុនពេលផ្ញើសារចូល Group រួច
  await sendTelegramMessage(
    `🤖✅ <b>AUTO-APPROVED ដោយ AI + Telegram Userbot</b>\n━━━━━━━━━━━━━━━━━━━━━\n👤 <b>អតិថិជន:</b> ${escapeHtml(current.client_name || email)}\n📧 <b>Email:</b> ${escapeHtml(email)}\n📦 <b>កញ្ចប់:</b> ${escapeHtml(current.package_name || 'Standard')} (+${daysToAdd} ថ្ងៃ)\n💵 <b>ទឹកប្រាក់ចូលកុង:</b> ${escapeHtml(paidAmount)} ${escapeHtml(paidCurrency)}\n🔖 <b>Trx ID:</b> <code>${escapeHtml(trxId)}</code>\n📅 <b>ផុតកំណត់ថ្មី:</b> ${escapeHtml(baseDate.toLocaleDateString('km-KH'))}`
  ).catch(() => {});

  return true;
}

/** ទាញយក APV ពីសារធនាគារ (ឧ. "APV: 843951") */
export function extractApvFromMessage(raw: string | null | undefined): string | null {
  const m = String(raw || '').match(/APV\s*[:#]?\s*(\d{4,10})/i);
  return m ? m[1] : null;
}

/**
 * ពិនិត្យមើលថា Slip នេះជា Slip ចាស់/ស្ទួនដែលធ្លាប់ Upload ឬប្រើប្រាស់រួចហើយឬនៅ៖
 * 1) ពិនិត្យ SHA-256 hash នៃរូបភាព (ចាប់បាន 100% ភ្លាមៗ ទោះ Gemini AI Busy)
 * 2) ពិនិត្យ Transaction ID / Candidate IDs ក្នុង bank_transactions (status = 'matched')
 * 3) ពិនិត្យ Transaction ID / Candidate IDs / APV ក្នុង payment_history របស់គ្រប់អតិថិជន
 * 4) ពិនិត្យ sender_last3 + slip_time ក្នុង bank_transactions
 */
export async function findUsedDuplicateSlip(
  slipData: SlipExtractionResult | null,
  imageHash?: string | null
): Promise<DuplicateSlipInfo | null> {
  const candidateIds = slipData?.is_bank_slip ? getSlipCandidateIds(slipData) : [];
  const normalizedHash = imageHash ? String(imageHash).trim().toLowerCase() : '';
  const slipApv = slipData?.is_bank_slip && slipData.apv ? String(slipData.apv).trim() : '';

  // Layer 1: Exact image hash & payment_history scan (works even when Gemini AI is busy!)
  if (normalizedHash || candidateIds.length > 0 || slipApv) {
    const { data: allSubs } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('email, payment_history')
      .limit(500);

    if (allSubs && allSubs.length > 0) {
      const candidateSet = new Set(candidateIds);
      for (const sub of allSubs) {
        const hist = Array.isArray(sub.payment_history) ? sub.payment_history : [];
        for (const item of hist) {
          if (!item || typeof item !== 'object') continue;
          // កុំរាប់បញ្ចូលកំណត់ត្រា auto_rejected ខ្លួនឯងជាប្រភពដើម
          if (item.auto_rejected === true) continue;

          const itemHash = typeof item.image_hash === 'string' ? item.image_hash.trim().toLowerCase() : '';
          const itemTrxIds = [
            item.verified_trx_id,
            item.ocr_trx_id,
            ...(Array.isArray(item.ocr_ids) ? item.ocr_ids : []),
          ]
            .map((v: unknown) => normalizeTrxId(typeof v === 'string' ? v : null))
            .filter((v: string) => v.length >= 6);
          const itemApv = typeof item.ocr_apv === 'string' ? item.ocr_apv.trim() : '';

          const matchedByHash = Boolean(normalizedHash && itemHash && itemHash === normalizedHash);
          const matchedByTrx = candidateSet.size > 0 && itemTrxIds.some((id: string) => candidateSet.has(id));
          const matchedByApv = Boolean(slipApv && itemApv && itemApv === slipApv);

          if (matchedByHash || matchedByTrx || matchedByApv) {
            const foundTrx = item.verified_trx_id || item.ocr_trx_id || slipData?.trx_id || null;
            const prevStatus = String(item.status || 'uploaded');
            const prevDate = item.date
              ? new Date(item.date).toLocaleString('km-KH', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : undefined;

            const statusLabel =
              prevStatus === 'approved'
                ? 'ត្រូវបាន Approve និងប្រើប្រាស់រួចហើយ'
                : prevStatus === 'pending'
                  ? 'ធ្លាប់បាន Upload រួចហើយ (កំពុង Pending)'
                  : 'ធ្លាប់បាន Upload ហើយត្រូវបានបដិសេធពីមុន';

            const parts: string[] = [];
            if (foundTrx) parts.push(`Trx: ${foundTrx}`);
            if (prevDate) parts.push(`កាលពី ${prevDate}`);

            const reason = matchedByHash
              ? `រូបភាព Slip នេះជា Slip ចាស់ដែល${statusLabel}${parts.length ? ` (${parts.join(' • ')})` : ''}។ សូមបង់ប្រាក់ថ្មី និង Upload រូបភាព Slip ប្រតិបត្តិការថ្មី!`
              : `Slip នេះជា Slip ចាស់ដែល${statusLabel}${parts.length ? ` (${parts.join(' • ')})` : ''}។ សូមប្រើរូបភាព Slip ប្រតិបត្តិការថ្មី!`;

            return {
              trxId: foundTrx,
              matchedEmail: sub.email || null,
              reason,
              source: matchedByHash ? 'image_hash' : 'payment_history',
              previousStatus: prevStatus,
              previousDate: prevDate,
            };
          }
        }
      }
    }
  }

  if (!slipData?.is_bank_slip) return null;

  // Layer 2: Check bank_transactions where status = 'matched'
  if (candidateIds.length > 0) {
    const { data: usedRows } = await supabaseAdmin
      .from('bank_transactions')
      .select('trx_id, matched_email')
      .in('trx_id_normalized', candidateIds)
      .eq('status', 'matched')
      .limit(1);
    if (usedRows?.[0]) {
      const trxId = usedRows[0].trx_id;
      return {
        trxId,
        matchedEmail: usedRows[0].matched_email || null,
        source: 'bank_transactions',
        previousStatus: 'approved',
        reason: `Slip នេះជា Slip ចាស់ដែលត្រូវបានប្រើប្រាស់ និងផ្ទៀងផ្ទាត់រួចហើយ (Trx: ${trxId})។ សូមបង់ប្រាក់ថ្មី និង Upload រូបភាព Slip ប្រតិបត្តិការថ្មី!`,
      };
    }
  }

  // Layer 3: Cross-bank fallback (sender_last3 or sender_name + normalized date/time ±2 min within last 24h)
  const normSlipTime = normalizeSlipTime(slipData.slip_time);
  const normSlipDate = normalizeSlipDate(slipData.slip_date || slipData.date_time);
  if (normSlipTime && (slipData.sender_last3 || slipData.sender_name)) {
    const cutoffIso = new Date(Date.now() - CROSS_BANK_WINDOW_MS).toISOString();
    const { data: recentTxs } = await supabaseAdmin
      .from('bank_transactions')
      .select('trx_id, matched_email, status, raw_message, received_at')
      .gte('received_at', cutoffIso)
      .order('received_at', { ascending: false })
      .limit(100);

    const timeMatches = (recentTxs || []).filter((tx: any) => {
      if (!isBankTxTimeMatch(tx, normSlipDate, normSlipTime, 2)) return false;
      const meta = parsePayWayMessageMeta(tx.raw_message);
      if (slipData.sender_last3 && meta.sender_last3) {
        return meta.sender_last3 === slipData.sender_last3;
      }
      if (slipData.sender_name && meta.sender_name) {
        return isSameSenderName(slipData.sender_name, meta.sender_name);
      }
      return false;
    });

    if (timeMatches.length > 0 && timeMatches.every((tx: any) => tx.status === 'matched')) {
      const trxId = timeMatches[0].trx_id;
      return {
        trxId,
        matchedEmail: timeMatches[0].matched_email || null,
        source: 'sender_time',
        previousStatus: 'approved',
        reason: `Slip នេះជា Slip ចាស់ដែលត្រូវបានប្រើប្រាស់រួចហើយ (Trx: ${trxId} • ម៉ោង ${normSlipTime})។ សូមបង់ប្រាក់ថ្មី និង Upload រូបភាព Slip ប្រតិបត្តិការថ្មី!`,
      };
    }
  }

  return null;
}

/**
 * ផ្ទៀងផ្ទាត់ Slip ដែលភ្ញៀវទើប Upload ជាមួយទិន្នន័យលុយចូលកុងក្នុង bank_transactions (4-Tier Multi-Bank)
 * - Tier 1: ផ្ទៀងលេខសម្គាល់ទាំងអស់លើ Slip (Trx ID / Purchase # / Reference #)
 * - Tier 2: ផ្ទៀង APV + ចំនួនទឹកប្រាក់គម្រោង
 * - Tier 3: Cross-bank (*last3) + ថ្ងៃ + ម៉ោង (±2 នាទី) + ចំនួនទឹកប្រាក់គម្រោង (unique match only)
 * - Tier 4: Cross-bank (ឈ្មោះអ្នកវេរ sender_name) + ថ្ងៃ + ម៉ោង (±2 នាទី) + ចំនួនទឹកប្រាក់គម្រោង (unique match only)
 */
export async function tryMatchSlipWithBankTransactions(
  email: string,
  expectedUsdAmount: number,
  slipData: SlipExtractionResult | null
): Promise<{ matched: boolean; duplicate?: boolean; trxId?: string; reason?: string }> {
  if (!slipData) {
    return {
      matched: false,
      reason: '🤖 AI មិនអាចអានរូបភាព Slip នេះបានទេ (API Busy / រូបមិនច្បាស់)',
    };
  }

  if (!slipData.is_bank_slip) {
    return {
      matched: false,
      reason: '🚫 រូបភាពនេះមិនមែនជា Slip ផ្ទេរប្រាក់ធនាគារទេ',
    };
  }

  const candidateIds = getSlipCandidateIds(slipData);
  let bankTx: any = null;

  // Tier 1: Exact Transaction ID / Purchase # / Reference #
  if (candidateIds.length > 0) {
    const { data } = await supabaseAdmin
      .from('bank_transactions')
      .select('*')
      .in('trx_id_normalized', candidateIds)
      .eq('status', 'unmatched')
      .limit(1);
    bankTx = data?.[0] || null;

    if (!bankTx) {
      const { data: usedRows } = await supabaseAdmin
        .from('bank_transactions')
        .select('trx_id, matched_email')
        .in('trx_id_normalized', candidateIds)
        .eq('status', 'matched')
        .limit(1);
      if (usedRows?.[0]) {
        return {
          matched: false,
          duplicate: true,
          trxId: usedRows[0].trx_id,
          reason: `♻️ Slip នេះត្រូវបានប្រើប្រាស់រួចហើយ (Trx: ${usedRows[0].trx_id}, Email: ${usedRows[0].matched_email || 'N/A'})`,
        };
      }
    }
  }

  // Tier 2: APV code
  if (!bankTx && slipData.apv) {
    const { data } = await supabaseAdmin
      .from('bank_transactions')
      .select('*')
      .eq('status', 'unmatched')
      .ilike('raw_message', `%APV: ${slipData.apv}%`)
      .limit(1);
    bankTx = data?.[0] || null;
  }

  // Tier 3 & Tier 4: Universal Cross-Bank Matching (ACLEDA / Wing / Bakong / Canadia / etc. -> ABA KHQR)
  const normSlipTime = normalizeSlipTime(slipData.slip_time);
  const normSlipDate = normalizeSlipDate(slipData.slip_date || slipData.date_time);

  if (!bankTx && normSlipTime && (slipData.sender_last3 || slipData.sender_name)) {
    const cutoffIso = new Date(Date.now() - CROSS_BANK_WINDOW_MS).toISOString();
    const { data: recentTxs } = await supabaseAdmin
      .from('bank_transactions')
      .select('*')
      .gte('received_at', cutoffIso)
      .order('received_at', { ascending: false })
      .limit(100);

    const resolveCrossBankCandidate = (
      candidates: any[],
      matchLabel: string
    ): { tx: any | null; error?: { matched: boolean; duplicate?: boolean; trxId?: string; reason: string } } => {
      if (candidates.length === 0) return { tx: null };
      const unmatched = candidates.filter((tx: any) => tx.status === 'unmatched');
      if (unmatched.length === 0) {
        const used = candidates[0];
        return {
          tx: null,
          error: {
            matched: false,
            duplicate: true,
            trxId: used.trx_id,
            reason: `♻️ Slip នេះត្រូវបានប្រើប្រាស់រួចហើយ (Trx: ${used.trx_id}, Email: ${used.matched_email || 'N/A'})`,
          },
        };
      }

      const exactMatches = unmatched.filter((tx: any) =>
        Boolean(
          resolveExactPlanDays(
            Number(tx.amount),
            tx.currency === 'KHR' ? 'KHR' : 'USD',
            expectedUsdAmount
          )
        )
      );

      if (exactMatches.length === 1) {
        return { tx: exactMatches[0] };
      }

      if (exactMatches.length > 1) {
        return {
          tx: null,
          error: {
            matched: false,
            reason: `⚠️ រកឃើញប្រតិបត្តិការដូចគ្នា ${exactMatches.length} ដង (${matchLabel}) — សូម Admin ពិនិត្យផ្ទាល់ដើម្បីសុវត្ថិភាព!`,
          },
        };
      }

      const found = unmatched[0];
      return {
        tx: null,
        error: {
          matched: false,
          reason: `💸 ទឹកប្រាក់ចូលកុងពិត (${found.amount} ${found.currency}) មិនត្រូវគ្នានឹងគម្រោងដែលភ្ញៀវរើស ($${expectedUsdAmount})!`,
        },
      };
    };

    const inTimeWindow = (recentTxs || []).filter((tx: any) =>
      isBankTxTimeMatch(tx, normSlipDate, normSlipTime, 2)
    );

    // Tier 3: sender_last3 + normalized date + time (±2 min)
    if (slipData.sender_last3) {
      const last3Candidates = inTimeWindow.filter((tx: any) => {
        const meta = parsePayWayMessageMeta(tx.raw_message);
        return meta.sender_last3 === slipData.sender_last3;
      });
      const res3 = resolveCrossBankCandidate(last3Candidates, `*${slipData.sender_last3} • ${normSlipTime}`);
      if (res3.tx) {
        bankTx = res3.tx;
      } else if (res3.error) {
        return res3.error;
      }
    }

    // Tier 4: sender_name + normalized date + time (±2 min) — when bank slip hides (*last3)
    if (!bankTx && slipData.sender_name) {
      const nameCandidates = inTimeWindow.filter((tx: any) => {
        const meta = parsePayWayMessageMeta(tx.raw_message);
        const bankSender = meta.sender_name || tx.sender_name;
        return isSameSenderName(slipData.sender_name, bankSender);
      });
      const res4 = resolveCrossBankCandidate(nameCandidates, `${slipData.sender_name} • ${normSlipTime}`);
      if (res4.tx) {
        bankTx = res4.tx;
      } else if (res4.error) {
        return res4.error;
      }
    }
  }

  if (!bankTx) {
    if (
      slipData.amount != null &&
      slipData.currency &&
      !resolveExactPlanDays(slipData.amount, slipData.currency, expectedUsdAmount)
    ) {
      return {
        matched: false,
        reason: `💸 ទឹកប្រាក់លើ Slip (${slipData.amount} ${slipData.currency}) មិនត្រូវគ្នានឹងគម្រោងដែលភ្ញៀវរើស ($${expectedUsdAmount})!`,
      };
    }
    return {
      matched: false,
      reason: '⏳ រកមិនទាន់ឃើញប្រតិបត្តិការលុយចូលកុងនេះក្នុង Group ធនាគារនៅឡើយទេ',
    };
  }

  const paidAmount = Number(bankTx.amount);
  const paidCurrency = bankTx.currency === 'KHR' ? 'KHR' : 'USD';

  const daysToAdd = resolveExactPlanDays(paidAmount, paidCurrency, expectedUsdAmount);
  if (!daysToAdd) {
    return {
      matched: false,
      reason: `💸 ទឹកប្រាក់ចូលកុងពិត (${paidAmount} ${paidCurrency}) មិនត្រូវគ្នានឹងគម្រោងដែលភ្ញៀវរើស ($${expectedUsdAmount})!`,
    };
  }

  // Atomic claim: ការពារកុំឱ្យប្រើ Transaction តែមួយលើសពី ១ ដង
  const { data: claimed } = await supabaseAdmin
    .from('bank_transactions')
    .update({
      status: 'matched',
      matched_email: email,
      matched_at: new Date().toISOString(),
    })
    .eq('id', bankTx.id)
    .eq('status', 'unmatched')
    .select('id')
    .maybeSingle();

  if (!claimed) return { matched: false };

  const approved = await approveSubscriptionForEmail(
    email,
    paidAmount,
    paidCurrency,
    bankTx.trx_id,
    daysToAdd
  );
  return { matched: approved, trxId: bankTx.trx_id };
}

/**
 * ករណីភ្ញៀវ Upload Slip មុនពេលសារធនាគារចូល Telegram៖
 * ពេលសារធនាគារមកដល់ Webhook ត្រូវឆែករក Slip កំពុង Pending ដែលមានលេខសម្គាល់, APV, ឬ Cross-bank (*last3 / ឈ្មោះ + ថ្ងៃ/ម៉ោង ±2 នាទី) ត្រូវគ្នា
 */
export async function matchPendingSlipsForBankTx(bankTx: {
  id: string;
  trx_id: string;
  trx_id_normalized: string;
  amount: number;
  currency: 'USD' | 'KHR';
  raw_message?: string | null;
  received_at?: string | null;
}): Promise<string | null> {
  const { data: pendingSubs } = await supabaseAdmin
    .from('customer_subscriptions')
    .select('email, amount, payment_history')
    .eq('slip_status', 'pending')
    .limit(50);

  if (!pendingSubs || pendingSubs.length === 0) return null;

  const meta = parsePayWayMessageMeta(bankTx.raw_message);
  const bankApv = meta.apv || extractApvFromMessage(bankTx.raw_message);

  for (const sub of pendingSubs) {
    const history = Array.isArray(sub.payment_history) ? sub.payment_history : [];
    const latestPending = history.find((h: any) => h?.status === 'pending');
    if (!latestPending) continue;

    const slipIds = getSlipCandidateIds({
      trx_id: latestPending.ocr_trx_id || null,
      candidate_ids: Array.isArray(latestPending.ocr_ids) ? latestPending.ocr_ids : [],
    });
    const idMatch = slipIds.includes(bankTx.trx_id_normalized);
    const apvMatch = !!bankApv && !!latestPending.ocr_apv && String(latestPending.ocr_apv) === bankApv;

    const slipDate = latestPending.ocr_slip_date || null;
    const slipTime = latestPending.ocr_slip_time || null;
    const inTimeWindow = slipTime ? isBankTxTimeMatch(bankTx, slipDate, slipTime, 2) : false;

    const last3 = String(latestPending.ocr_sender_last3 || '').trim();
    const crossBankLast3Match = inTimeWindow && !!last3 && !!meta.sender_last3 && meta.sender_last3 === last3;

    const slipSenderName = latestPending.ocr_sender_name || null;
    const crossBankNameMatch =
      inTimeWindow && !!slipSenderName && !!meta.sender_name && isSameSenderName(slipSenderName, meta.sender_name);

    if (!idMatch && !apvMatch && !crossBankLast3Match && !crossBankNameMatch) continue;

    const expectedAmount = Number(latestPending?.amount ?? sub.amount ?? 5);
    const daysToAdd = resolveExactPlanDays(Number(bankTx.amount), bankTx.currency, expectedAmount);
    if (!daysToAdd) continue;

    const { data: claimed } = await supabaseAdmin
      .from('bank_transactions')
      .update({
        status: 'matched',
        matched_email: sub.email,
        matched_at: new Date().toISOString(),
      })
      .eq('id', bankTx.id)
      .eq('status', 'unmatched')
      .select('id')
      .maybeSingle();

    if (!claimed) return null;

    const approved = await approveSubscriptionForEmail(
      sub.email,
      Number(bankTx.amount),
      bankTx.currency,
      bankTx.trx_id,
      daysToAdd
    );
    if (approved) return sub.email;
  }

  return null;
}
