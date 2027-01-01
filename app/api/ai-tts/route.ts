import { NextResponse } from 'next/server';
import { requireActiveSubscription, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { enforceAiBudgetGuard } from '@/lib/ai-budget-guard';

export const maxDuration = 60;

const ALLOWED_VOICES = new Set(['Aoede', 'Leda', 'Kore', 'Zephyr', 'Puck', 'Charon']);
const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
const BAD_KEY_TTL_MS = 10 * 60 * 1000; // 10 min skip for invalid (401/403) keys

// Cache invalid keys & prefer last known-good key so requests stay fast
const badKeyUntil = new Map<string, number>();
let preferredKeyIndex = 0;

function normalizeTextForKhmerSpeech(raw: string): string {
  return raw
    // លុប Emoji និង Markdown / Symbols ដែលធ្វើឱ្យអានដាច់ៗ
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[🤖📊💡🟢🟡🔴📌🔊✓✕*#_~`>|[\]{}()]/g, ' ')
    // បំប្លែងសញ្ញារូបិយប័ណ្ណ និងនិមិត្តសញ្ញាគណិតវិទ្យា ឱ្យអានជាភាសាខ្មែររលូន
    .replace(/\$\s*(\d+(?:\.\d+)?)/g, '$1 ដុល្លារ')
    .replace(/(\d+(?:\.\d+)?)\s*%/g, '$1 ភាគរយ')
    .replace(/≤/g, ' ក្រោម ឬស្មើ ')
    .replace(/≥/g, ' លើស ឬស្មើ ')
    .replace(/&/g, ' និង ')
    .replace(/[•▪◦]/g, ' ')
    .replace(/[៖:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

function splitForGoogleTts(text: string, maxLen = 150): string[] {
  const parts = text.split(/(?<=[។!?.\n])\s*/);
  const chunks: string[] = [];
  let current = '';

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if ((current + ' ' + trimmed).trim().length <= maxLen) {
      current = (current + ' ' + trimmed).trim();
    } else {
      if (current) chunks.push(current);
      if (trimmed.length <= maxLen) {
        current = trimmed;
      } else {
        let sub = '';
        for (const word of trimmed.split(' ')) {
          if ((sub + ' ' + word).trim().length <= maxLen) {
            sub = (sub + ' ' + word).trim();
          } else {
            if (sub) chunks.push(sub);
            sub = word;
          }
        }
        current = sub;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function fetchGoogleTranslateFallback(text: string): Promise<Buffer | null> {
  const chunks = splitForGoogleTts(text, 150);
  if (chunks.length === 0) return null;

  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const q = encodeURIComponent(chunk);
    const urls = [
      `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=km&dt=t&q=${q}`,
      `https://translate.google.com/translate_tts?ie=UTF-8&q=${q}&tl=km&client=tw-ob`,
    ];

    let chunkBuf: Buffer | null = null;
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
          },
          signal: AbortSignal.timeout(6000),
        });
        if (!res.ok) continue;
        const arr = await res.arrayBuffer();
        if (arr.byteLength > 200) {
          chunkBuf = Buffer.from(arr);
          break;
        }
      } catch {
        continue;
      }
    }
    if (chunkBuf) buffers.push(chunkBuf);
  }

  return buffers.length > 0 ? Buffer.concat(buffers) : null;
}

export async function POST(request: Request) {
  const { user, errorResponse } = await requireActiveSubscription(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`ai-tts:${user.email}:${ip}`, 40, 60000))) {
    return NextResponse.json(
      { success: false, error: 'សំណើសំឡេងច្រើនពេក សូមរង់ចាំបន្តិច!' },
      { status: 429 }
    );
  }

  const budgetErr = await enforceAiBudgetGuard({ feature: 'tts', userEmail: user.email });
  if (budgetErr) return budgetErr;

  try {
    const body = await request.json();
    const rawText = typeof body?.text === 'string' ? body.text : '';
    const requestedVoice = typeof body?.voice === 'string' ? body.voice : 'Aoede';
    const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Aoede';

    const text = normalizeTextForKhmerSpeech(rawText);
    if (!text) {
      return NextResponse.json({ success: false, error: 'គ្មានអត្ថបទសម្រាប់អានទេ' }, { status: 400 });
    }

    const apiKeys = [
      process.env.GEMINI_API_KEY,
      process.env.GEMINI_API_KEY_1,
      process.env.GEMINI_API_KEY_2,
      process.env.GEMINI_API_KEY_3,
      process.env.GEMINI_API_KEY_4,
      process.env.GEMINI_API_KEY_5,
      process.env.GEMINI_API_KEY_6,
    ].filter((key): key is string => typeof key === 'string' && key.length > 20);

    // Build ordered key indices starting from last known-good key, skipping recently invalid keys
    const now = Date.now();
    const startIdx = apiKeys.length > 0 ? preferredKeyIndex % apiKeys.length : 0;
    const orderedIndices: number[] = [];
    for (let offset = 0; offset < apiKeys.length; offset++) {
      const idx = (startIdx + offset) % apiKeys.length;
      const key = apiKeys[idx];
      const skipUntil = badKeyUntil.get(key) || 0;
      if (skipUntil <= now) {
        orderedIndices.push(idx);
      }
    }

    // Try Gemini 3.8 Studio TTS first (pleasant natural Khmer voice)
    for (const model of TTS_MODELS) {
      for (const idx of orderedIndices) {
        const apiKey = apiKeys[idx];
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text }] }],
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName },
                  },
                },
              },
            }),
            signal: AbortSignal.timeout(15000),
          });

          if (!res.ok) {
            if (res.status === 401 || res.status === 403) {
              badKeyUntil.set(apiKey, Date.now() + BAD_KEY_TTL_MS);
            }
            console.warn(`[ai-tts] ${model} key #${idx + 1} failed (${res.status})`);
            continue;
          }

          const data = await res.json();
          const inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          const base64Audio: string | undefined = inlineData?.data;
          const mimeType: string = inlineData?.mimeType || 'audio/wav';

          if (!base64Audio) {
            console.warn(`[ai-tts] ${model} key #${idx + 1} returned empty audio`);
            continue;
          }

          preferredKeyIndex = idx;
          const audioBuffer = Buffer.from(base64Audio, 'base64');
          return new Response(audioBuffer, {
            status: 200,
            headers: {
              'Content-Type': mimeType,
              'Content-Length': String(audioBuffer.byteLength),
              'Cache-Control': 'no-store',
              'X-TTS-Model': model,
              'X-TTS-Voice': voiceName,
              'X-TTS-Key-Index': String(idx + 1),
            },
          });
        } catch (err) {
          console.warn(`[ai-tts] ${model} key #${idx + 1} exception:`, err);
          continue;
        }
      }
    }

    // Fallback server-side Google Translate TTS proxy (zero CORS/referrer blocking in browser)
    const fallbackBuffer = await fetchGoogleTranslateFallback(text);
    if (fallbackBuffer) {
      return new Response(new Uint8Array(fallbackBuffer), {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Content-Length': String(fallbackBuffer.byteLength),
          'Cache-Control': 'no-store',
          'X-TTS-Model': 'google-translate-proxy',
        },
      });
    }

    return NextResponse.json(
      { success: false, error: 'មិនអាចបង្កើតសំឡេងបានទេពេលនេះ សូមសាកល្បងម្ដងទៀត!' },
      { status: 502 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'TTS server error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
