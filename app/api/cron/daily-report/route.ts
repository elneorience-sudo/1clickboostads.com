import { NextResponse } from 'next/server';
import { buildPaymentSummaryReport } from '@/lib/payment-report';
import { sendTelegramMessage } from '@/lib/telegram';

export const maxDuration = 30;

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization') || '';
  const cronSecret = process.env.CRON_SECRET || process.env.BANK_WEBHOOK_SECRET;
  const isVercelCron = req.headers.get('x-vercel-cron') === '1';

  if (!isVercelCron && cronSecret && authHeader !== `Bearer ${cronSecret}`) {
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
