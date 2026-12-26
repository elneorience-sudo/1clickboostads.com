import { NextResponse } from 'next/server';
import { requireAuthUser, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';

const ALLOWED_VOICES = new Set(['Aoede', 'Leda', 'Kore', 'Zephyr', 'Puck', 'Charon']);
const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];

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
    .slice(0, 1400);
}

export async function POST(request: Request) {
  const { user, errorResponse } = await requireAuthUser(request);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(request);
  if (!(await checkRateLimitDistributed(`ai-tts:${user.email}:${ip}`, 20, 60000))) {
    return NextResponse.json(
      { success: false, error: 'សំណើសំឡេងច្រើនពេក សូមរង់ចាំបន្តិច!' },
      { status: 429 }
    );
  }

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

    if (apiKeys.length === 0) {
      return NextResponse.json(
        { success: false, error: 'រកមិនឃើញ GEMINI API Keys ទេ' },
        { status: 500 }
      );
    }

    for (const model of TTS_MODELS) {
      for (let i = 0; i < apiKeys.length; i++) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKeys[i])}`;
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
          });

          if (!res.ok) {
            console.warn(`[ai-tts] ${model} key #${i + 1} failed (${res.status})`);
            continue;
          }

          const data = await res.json();
          const inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          const base64Audio: string | undefined = inlineData?.data;
          const mimeType: string = inlineData?.mimeType || 'audio/wav';

          if (!base64Audio) {
            console.warn(`[ai-tts] ${model} key #${i + 1} returned empty audio`);
            continue;
          }

          const audioBuffer = Buffer.from(base64Audio, 'base64');
          return new Response(audioBuffer, {
            status: 200,
            headers: {
              'Content-Type': mimeType,
              'Content-Length': String(audioBuffer.byteLength),
              'Cache-Control': 'no-store',
              'X-TTS-Model': model,
              'X-TTS-Voice': voiceName,
            },
          });
        } catch (err) {
          console.warn(`[ai-tts] ${model} key #${i + 1} exception:`, err);
          continue;
        }
      }
    }

    return NextResponse.json(
      { success: false, error: 'មិនអាចបង្កើតសំឡេង Gemini TTS បានទេពេលនេះ' },
      { status: 502 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'TTS server error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
