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
  const cronSecret = process.env.CRON_SECRET;

  // 🔒 Fail-closed: require dedicated CRON_SECRET Bearer token (never trust spoofable x-vercel-cron header)
  if (!cronSecret) {
    console.error('CRON_SECRET is not configured');
    return NextResponse.json({ ok: false, error: 'Server misconfigured: CRON_SECRET missing' }, { status: 500 });
  }
  if (!verifyBearerSecret(authHeader, cronSecret)) {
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
