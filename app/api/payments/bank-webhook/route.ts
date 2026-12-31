import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';
import {
  parseBankAlertMessage,
  normalizeTrxId,
  matchPendingSlipsForBankTx,
} from '@/lib/slip-verifier';

function verifyWebhookSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const secret = req.headers.get('x-webhook-secret');
  if (!verifyWebhookSecret(secret, process.env.BANK_WEBHOOK_SECRET)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const rawMessage = String(body.message || '').trim();
    const telegramMsgId = body.telegram_msg_id ? Number(body.telegram_msg_id) : null;

    if (!rawMessage) {
      return NextResponse.json({ success: false, error: 'Empty message' }, { status: 400 });
    }

    const parsed = await parseBankAlertMessage(rawMessage);
    if (!parsed) {
      return NextResponse.json({
        success: true,
        ignored: true,
        reason: 'Not an incoming bank payment alert',
      });
    }

    const trxIdNormalized = normalizeTrxId(parsed.trx_id);
    if (!trxIdNormalized) {
      return NextResponse.json({ success: true, ignored: true, reason: 'Invalid Trx ID' });
    }

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from('bank_transactions')
      .insert([
        {
          trx_id: parsed.trx_id,
          trx_id_normalized: trxIdNormalized,
          amount: parsed.amount,
          currency: parsed.currency,
          sender_name: parsed.sender_name,
          raw_message: rawMessage.slice(0, 2000),
          telegram_msg_id: telegramMsgId,
          status: 'unmatched',
        },
      ])
      .select('id, trx_id, trx_id_normalized, amount, currency, raw_message, received_at')
      .maybeSingle();

    if (insertErr) {
      // 23505 = duplicate trx_id_normalized (បានកត់ត្រារួចហើយ)
      if (insertErr.code === '23505') {
        return NextResponse.json({ success: true, duplicate: true, trx_id: parsed.trx_id });
      }
      throw insertErr;
    }

    let autoApprovedEmail: string | null = null;
    if (inserted) {
      autoApprovedEmail = await matchPendingSlipsForBankTx({
        id: inserted.id,
        trx_id: inserted.trx_id,
        trx_id_normalized: inserted.trx_id_normalized,
        amount: Number(inserted.amount),
        currency: inserted.currency === 'KHR' ? 'KHR' : 'USD',
        raw_message: inserted.raw_message,
        received_at: inserted.received_at,
      });
    }

    return NextResponse.json({
      success: true,
      recorded: true,
      trx_id: parsed.trx_id,
      amount: parsed.amount,
      currency: parsed.currency,
      autoApprovedEmail,
    });
  } catch (err: any) {
    console.error('Bank Webhook Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
