import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { notifyKHQRInstantPaid } from '@/lib/telegram';
import { requireAuthUser, getClientIp } from '@/lib/auth-guard';
import { checkRateLimit } from '@/app/api/middleware/rateLimit';

export async function POST(req: Request) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  // 🔒 បិទការបញ្ជាក់ស្វ័យប្រវត្តិដោយគ្មានការផ្ទៀងផ្ទាត់ពីធនាគារ (ការពារការចុច Active ឥតគិតថ្លៃ)
  return NextResponse.json(
    {
      success: false,
      error: 'សូមអាប់ឡូដរូបភាពវិក្កយបត្រ (Bank Slip) ដើម្បីឲ្យ Admin ពិនិត្យ និងបើកសិទ្ធិជូន។',
    },
    { status: 403 }
  );

  const ip = getClientIp(req);
  if (!checkRateLimit(`khqr:${user.email}:${ip}`, 8, 60000)) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  try {
    const body = await req.json();
    const { amount, planName, transactionRef } = body;

    // ប្រើប្រាស់ Email ពី Supabase Auth Session ពិតប្រាកដ ការពារការ Activate គណនីអ្នកដទៃ
    const clientEmail = String(user.email).trim().toLowerCase();
    const rawAmount = Number(amount);
    const payAmount = Number.isFinite(rawAmount) && rawAmount >= 5 ? Math.min(rawAmount, 10000) : 5.00;
    const refCode = String(transactionRef || `KHQR-${Date.now().toString().slice(-8)}`).slice(0, 64);

    // ១. ទាញយកព័ត៌មាន Subscription បច្ចុប្បន្ន
    const { data: client, error: fetchErr } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('*')
      .eq('email', clientEmail)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json({ success: false, error: fetchErr.message }, { status: 500 });
    }

    // ការពារការបាញ់ Reference ដដែលៗ (Replay Attack Protection)
    const existingHistory = Array.isArray(client?.payment_history) ? client.payment_history : [];
    if (existingHistory.some((r: any) => r?.reference && r.reference === refCode)) {
      return NextResponse.json({ success: false, error: 'លេខយោងប្រតិបត្តិការ (Reference) នេះត្រូវបានប្រើរួចហើយ!' }, { status: 400 });
    }

    // ២. គណនាកាលបរិច្ឆេទផុតកំណត់ថ្មី (+៣០ ថ្ងៃ)
    const today = new Date();
    let baseDate = today;
    if (client?.expiry_date) {
      const currentExpiry = new Date(client.expiry_date);
      if (currentExpiry > today) {
        baseDate = currentExpiry; // បើនៅសល់ថ្ងៃ ត្រូវបូកបន្ថែមពីលើថ្ងៃចាស់
      }
    }
    const newExpiry = new Date(baseDate);
    newExpiry.setDate(baseDate.getDate() + 30);

    // ៣. បន្ថែមប្រវត្តិទូទាត់ (Payment History)
    const newPaymentRecord = {
      date: new Date().toISOString(),
      amount: payAmount,
      method: 'KHQR_BAKONG',
      reference: refCode,
      package: planName || 'កញ្ចប់ស្តង់ដារ',
      status: 'approved',
      verified_at: new Date().toISOString()
    };
    const updatedHistory = [newPaymentRecord, ...existingHistory];

    // ៤. Update ឬ Insert ទៅកាន់ Customer Subscriptions (Active ភ្លាមៗ)
    if (client) {
      const { error: updateErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .update({
          status: 'active',
          slip_status: 'approved',
          amount: payAmount,
          package_name: planName || 'កញ្ចប់ស្តង់ដារ',
          expiry_date: newExpiry.toISOString(),
          payment_history: updatedHistory
        })
        .eq('email', clientEmail);

      if (updateErr) {
        return NextResponse.json({ success: false, error: updateErr.message }, { status: 500 });
      }
    } else {
      const { error: insertErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .insert([{
          email: clientEmail,
          client_name: clientEmail.split('@')[0],
          status: 'active',
          slip_status: 'approved',
          amount: payAmount,
          package_name: planName || 'កញ្ចប់ស្តង់ដារ',
          start_date: today.toISOString(),
          expiry_date: newExpiry.toISOString(),
          payment_history: updatedHistory,
          created_at: new Date().toISOString()
        }]);

      if (insertErr) {
        return NextResponse.json({ success: false, error: insertErr.message }, { status: 500 });
      }
    }

    // ៥. ផ្ញើសារ Alert តាម Telegram Bot ជូន Admin
    notifyKHQRInstantPaid({
      clientName: client?.client_name || clientEmail,
      email: clientEmail,
      amount: payAmount,
      transactionRef: refCode,
      newExpiryDate: newExpiry.toLocaleDateString('km-KH')
    }).catch(err => console.warn("Telegram alert error:", err.message));

    return NextResponse.json({
      success: true,
      message: `✅ ការទូទាត់តាម KHQR (Bakong) ជោគជ័យ! គណនីរបស់អ្នកត្រូវបាន Activate +៣០ ថ្ងៃ (រហូតដល់ ${newExpiry.toLocaleDateString('km-KH')})`,
      expiry_date: newExpiry.toISOString(),
      reference: refCode
    });

  } catch (err: any) {
    console.error("KHQR Verify Error:", err.message);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
