import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { notifyNewSlipUploaded, sendTelegramMessage } from '@/lib/telegram';
import { requireAuthUser, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import {
  computeSlipSha256,
  extractSlipWithGemini,
  findUsedDuplicateSlip,
  tryMatchSlipWithBankTransactions,
  type DuplicateSlipInfo,
  type SlipExtractionResult,
} from '@/lib/slip-verifier';

async function handleDuplicateReject(params: {
  duplicate: DuplicateSlipInfo;
  email: string;
  amount: number;
  planName: string;
  imageHash: string | null;
  hasFile: boolean;
}) {
  const { duplicate, email, amount, planName, imageHash, hasFile } = params;

  try {
    const { data: existingClient } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('id, status, client_name, payment_history')
      .eq('email', email)
      .maybeSingle();

    if (existingClient) {
      const existingHistory = Array.isArray(existingClient.payment_history)
        ? existingClient.payment_history
        : [];
      const rejectedRecord = {
        date: new Date().toISOString(),
        amount,
        method: hasFile ? 'BANK_SLIP' : 'KHQR_INSTANT',
        package: planName,
        status: 'rejected',
        auto_rejected: true,
        reject_reason: duplicate.reason,
        duplicate_source: duplicate.source,
        ocr_trx_id: duplicate.trxId || undefined,
        image_hash: imageHash || undefined,
        reference: `REJ-${Date.now().toString().slice(-8)}`,
      };

      const updatePayload: Record<string, any> = {
        payment_history: [rejectedRecord, ...existingHistory],
      };
      // កុំបំផ្លាញសិទ្ធិគណនីដែលកំពុង active — បង្ហាញ slip_status = 'rejected' តែប៉ុណ្ណោះ
      updatePayload.slip_status = 'rejected';

      await supabaseAdmin
        .from('customer_subscriptions')
        .update(updatePayload)
        .eq('email', email);
    }

    await sendTelegramMessage(
      `🚫 <b>[AUTO-REJECTED] Slip ចាស់ / ស្ទួន!</b>\n━━━━━━━━━━━━━━━━━━━━━\n📧 <b>Email:</b> ${email}\n💰 <b>គម្រោង:</b> $${amount} (${planName})\n${duplicate.trxId ? `🔖 <b>Trx ID:</b> <code>${duplicate.trxId}</code>\n` : ''}🔎 <b>ប្រភពចាប់បាន:</b> ${duplicate.source}\n📝 <b>មូលហេតុ:</b> ${duplicate.reason}`
    ).catch(() => {});
  } catch (logErr: any) {
    console.warn('Duplicate reject log warning:', logErr?.message);
  }

  return NextResponse.json(
    {
      success: false,
      duplicate: true,
      rejected: true,
      trxId: duplicate.trxId || undefined,
      previousStatus: duplicate.previousStatus,
      previousDate: duplicate.previousDate,
      rejectReason: duplicate.reason,
      error: `🚫 បដិសេធភ្លាមៗ (Rejected): ${duplicate.reason}`,
    },
    { status: 409 }
  );
}

const ALLOWED_SLIP_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
const ALLOWED_SLIP_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
const MAX_SLIP_BYTES = 10 * 1024 * 1024; // 10MB

// អនុញ្ញាតឱ្យ AI អាន Slip បានយូរល្មម (ការពារ Timeout លើ Vercel)
export const maxDuration = 60;

export async function POST(req: Request) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(req);
  if (!(await checkRateLimitDistributed(`upload-slip:${user.email}:${ip}`, 10, 60000))) {
    return NextResponse.json({ success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំបន្តិច!' }, { status: 429 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('slipFile') as File | null;
    // បង្ខំឱ្យប្រើ Email ពី JWT Session ពិតប្រាកដ (ហាមក្លែងបន្លំ Email អ្នកដទៃ)
    const email = String(user.email).trim().toLowerCase();
    const rawAmount = Number(formData.get('amount'));
    const amount = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.min(rawAmount, 10000) : 5.00;
    const planName = String(formData.get('planName') || 'កញ្ចប់ស្តង់ដារ (Starter)').slice(0, 100);
    const phone = String(formData.get('phone') || '').slice(0, 30);

    let publicUrl = '';
    let slipData: SlipExtractionResult | null = null;
    let imageHash: string | null = null;

    // ១. Upload Slip ទៅកាន់ Supabase Storage (ពិនិត្យប្រភេទ និងទំហំឯកសារជាមុន)
    if (file && file.size > 0) {
      if (file.size > MAX_SLIP_BYTES) {
        return NextResponse.json({ success: false, error: 'រូបភាព Slip ធំពេក (អតិបរមា 10MB)' }, { status: 400 });
      }
      if (file.type && !ALLOWED_SLIP_MIME.has(file.type.toLowerCase())) {
        return NextResponse.json({ success: false, error: 'អនុញ្ញាតតែឯកសាររូបភាព PNG/JPG/WEBP ប៉ុណ្ណោះ!' }, { status: 400 });
      }

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const mimeType = file.type || 'image/png';
      const rawExt = (file.name.split('.').pop() || 'png').toLowerCase();
      const fileExt = ALLOWED_SLIP_EXT.has(rawExt) ? rawExt : 'png';
      const cleanFileName = `slip_${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;

      // ១.០ គណនា SHA-256 នៃរូបភាព ហើយ Reject ភ្លាមៗបើជា Slip ចាស់ដដែល (ទោះ AI Busy ក៏ចាប់បាន 100%)
      imageHash = computeSlipSha256(buffer);
      const hashDuplicate = await findUsedDuplicateSlip(null, imageHash);
      if (hashDuplicate) {
        return handleDuplicateReject({
          duplicate: hashDuplicate,
          email,
          amount,
          planName,
          imageHash,
          hasFile: true,
        });
      }

      // ១.១ ប្រើ Gemini Vision AI អានទិន្នន័យ Slip (Trx ID, ចំនួនទឹកប្រាក់)
      slipData = await extractSlipWithGemini(buffer, mimeType);

      // ១.២ ទប់ស្កាត់ Slip ចាស់/ដដែលភ្លាមៗ (កាត់ត / screenshot ថ្មីនៃ Slip ចាស់)
      const duplicate = await findUsedDuplicateSlip(slipData, imageHash);
      if (duplicate) {
        return handleDuplicateReject({
          duplicate,
          email,
          amount,
          planName,
          imageHash,
          hasFile: true,
        });
      }

      try {
        const { data: buckets } = await supabaseAdmin.storage.listBuckets();
        if (!buckets?.some(b => b.name === 'slips')) {
          await supabaseAdmin.storage.createBucket('slips', { public: true });
        }

        const { error: uploadError } = await supabaseAdmin.storage
          .from('slips')
          .upload(cleanFileName, buffer, {
            contentType: file.type || 'image/png',
            upsert: true
          });

        if (!uploadError) {
          const { data: urlData } = supabaseAdmin.storage
            .from('slips')
            .getPublicUrl(cleanFileName);
          publicUrl = urlData.publicUrl;
        } else {
          console.warn("Storage upload warning, fallback to base64:", uploadError.message);
          publicUrl = `data:${file.type || 'image/png'};base64,${buffer.toString('base64')}`;
        }
      } catch (storageErr: any) {
        console.warn("Storage exception, fallback to base64:", storageErr.message);
        publicUrl = `data:${file.type || 'image/png'};base64,${buffer.toString('base64')}`;
      }
    }

    // ២. ទាញយកព័ត៌មាន Subscription បច្ចុប្បន្ន
    const { data: existingClient } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('*')
      .eq('email', email)
      .maybeSingle();

    // ៣. រៀបចំប្រវត្តិទូទាត់ប្រាក់ (Payment History)
    const existingHistory = existingClient?.payment_history || [];
    const newPaymentRecord = {
      date: new Date().toISOString(),
      amount: amount,
      method: file ? 'BANK_SLIP' : 'KHQR_INSTANT',
      slip_url: publicUrl || undefined,
      package: planName,
      status: 'pending', // ⏳ ដាក់ជា pending ដើម្បីឱ្យ AI ផ្ទៀងផ្ទាត់ ឬ Admin Approve
      reference: `SLIP-${Date.now().toString().slice(-8)}`,
      ocr_trx_id: slipData?.trx_id || undefined,
      ocr_ids: slipData?.candidate_ids?.length ? slipData.candidate_ids : undefined,
      ocr_apv: slipData?.apv || undefined,
      ocr_sender_last3: slipData?.sender_last3 || undefined,
      ocr_slip_time: slipData?.slip_time || undefined,
      ocr_amount: slipData?.amount ?? undefined,
      ocr_currency: slipData?.currency || undefined,
      ocr_bank: slipData?.bank_name || undefined,
      image_hash: imageHash || undefined,
    };
    const updatedHistory = [newPaymentRecord, ...existingHistory];

    const today = new Date();
    let subscriptionId: string | undefined = existingClient?.id;

    // ៤. Update ឬ Insert ចូល customer_subscriptions ជាមួយ slip_status = 'pending'
    if (existingClient) {
      const { error: updateErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .update({
          slip_status: 'pending', // 👈 លោតទៅ Admin CRM ជា Pending Slip
          slip_url: publicUrl || existingClient.slip_url || null,
          amount: amount,
          package_name: planName,
          payment_history: updatedHistory
        })
        .eq('email', email);

      if (updateErr) throw updateErr;
    } else {
      const expiryDate = new Date();
      expiryDate.setDate(today.getDate() - 1); // ហួសថ្ងៃសិន រង់ចាំ Admin Approve

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from('customer_subscriptions')
        .insert([{
          email: email,
          client_name: email.split('@')[0],
          phone: phone,
          package_name: planName,
          amount: amount,
          status: 'pending',
          slip_status: 'pending', // 👈 លោតទៅ Admin CRM
          slip_url: publicUrl || null,
          start_date: today.toISOString(),
          expiry_date: expiryDate.toISOString(),
          payment_history: updatedHistory,
          created_at: new Date().toISOString()
        }])
        .select('id')
        .maybeSingle();

      if (insertErr) throw insertErr;
      subscriptionId = inserted?.id;
    }

    // ៥. ផ្ទៀងផ្ទាត់ស្វ័យប្រវត្តិជាមួយទិន្នន័យលុយចូលកុងពី Telegram Bank Group
    const matchResult = await tryMatchSlipWithBankTransactions(email, amount, slipData);
    if (matchResult.matched) {
      return NextResponse.json({
        success: true,
        autoApproved: true,
        trxId: matchResult.trxId,
        message: `🎉 ប្រព័ន្ធបានផ្ទៀងផ្ទាត់ការបង់ប្រាក់របស់អ្នកដោយជោគជ័យ (Trx: ${matchResult.trxId}) និងបានបើកសិទ្ធិប្រើប្រាស់ជូនអ្នកភ្លាមៗ!`,
        slipUrl: publicUrl,
      });
    }

    // រៀបចំសេចក្តីសង្ខេបអ្វីដែល AI អានបានពី Slip ដើម្បីឱ្យ Admin មើលភ្លាមដឹងភ្លាម
    const ocrSummary = slipData?.is_bank_slip
      ? [
          slipData.bank_name,
          slipData.amount != null ? `${slipData.amount} ${slipData.currency || ''}`.trim() : null,
          slipData.trx_id ? `Trx: ${slipData.trx_id}` : null,
          slipData.slip_time ? `ម៉ោង: ${slipData.slip_time}` : null,
        ]
          .filter(Boolean)
          .join(' • ')
      : undefined;

    const planDays = amount >= 35 ? 365 : amount >= 10 ? 90 : 30;

    // ៦. បើមិនទាន់ Auto-Approve ទេ ផ្ញើសារជូនដំណឹងទៅ Group Admin ជាមួយមូលហេតុច្បាស់លាស់ + ប៊ូតុង Approve/Reject
    await notifyNewSlipUploaded({
      clientName: existingClient?.client_name || email.split('@')[0],
      email: email,
      phone: phone || existingClient?.phone || 'N/A',
      amount: amount,
      packagePlan: planName,
      slipUrl: publicUrl || undefined,
      reason: matchResult.reason,
      ocrSummary,
      subscriptionId,
      planDays,
    }).catch(tgErr => console.warn("Telegram Admin Notify Error:", tgErr.message));

    return NextResponse.json({
      success: true,
      autoApproved: false,
      message: `🎉 បានបញ្ជូន Slip ផ្ទេរប្រាក់រួចរាល់! ប្រព័ន្ធកំពុងផ្ទៀងផ្ទាត់ការទូទាត់ប្រាក់របស់អ្នក ឬសូមរង់ចាំ Admin ពិនិត្យបន្តិច។`,
      slipUrl: publicUrl
    });

  } catch (err: any) {
    console.error("Upload Slip Error:", err);
    return NextResponse.json({ success: false, error: err.message || "មានបញ្ហាក្នុងការ Upload Slip" }, { status: 500 });
  }
}
