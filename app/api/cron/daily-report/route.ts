import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { buildPaymentSummaryReport } from '@/lib/payment-report';
import { sendTelegramMessage } from '@/lib/telegram';

export const maxDuration = 30;

function verifyBearerSecret(authHeader: string, secret: string): boolean {
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization') || '';
  const explicitCronSecret = process.env.CRON_SECRET;
  const fallbackSecret = process.env.BANK_WEBHOOK_SECRET;
  const isVercelCron = req.headers.get('x-vercel-cron') === '1';

  // 🔒 បើកំណត់ CRON_SECRET រួចហើយ ត្រូវបង្ខំឱ្យផ្ទៀងផ្ទាត់ Bearer Token ជានិច្ច (ការពារ Spoof Header x-vercel-cron)
  if (explicitCronSecret) {
    if (!verifyBearerSecret(authHeader, explicitCronSecret)) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
  } else if (!isVercelCron && fallbackSecret && !verifyBearerSecret(authHeader, fallbackSecret)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const reportText = await buildPaymentSummaryReport();
    const res = await sendTelegramMessage(reportText);
    return NextResponse.json({ ok: res.success, error: res.error });
  } catch (err: any) {
    console.error('Daily report cron error:', err);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
