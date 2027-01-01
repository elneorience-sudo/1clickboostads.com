import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { notifyNewUserRegistered } from '@/lib/telegram';
import { getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { evaluatePasswordStrength } from '@/lib/password-policy';
import { verifyTurnstileToken } from '@/lib/turnstile';

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!(await checkRateLimitDistributed(`signup:${ip}`, 5, 60000))) {
      return NextResponse.json(
        { success: false, error: 'សំណើច្រើនពេក សូមរង់ចាំ ១ នាទីសិន!' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { clientName, email, password, phone, packageName, turnstileToken } = body;

    const captcha = await verifyTurnstileToken(turnstileToken, ip);
    if (!captcha.ok) {
      return NextResponse.json(
        { success: false, error: captcha.error || 'សូមបញ្ជាក់ CAPTCHA ជាមុនសិន!' },
        { status: 400 }
      );
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    const pwEval = evaluatePasswordStrength(String(password || ''));
    if (!clientName || !cleanEmail || !pwEval.isValidPolicy) {
      return NextResponse.json(
        { success: false, error: 'សូមបំពេញឈ្មោះ អ៊ីមែល និងលេខសម្ងាត់ (យ៉ាងតិច ៨ តួអក្សរ រួមបញ្ចូលទាំងអក្សរ និងលេខ) ឱ្យបានត្រឹមត្រូវ!' },
        { status: 400 }
      );
    }

    // ១. បង្កើត User ថ្មីក្នុង Supabase Auth ដោយសុវត្ថិភាព
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password: String(password),
      email_confirm: true,
    });

    if (authError) {
      throw new Error(authError.message);
    }

    // ២. បញ្ចូលទិន្នន័យអតិថិជនចូលទៅក្នុងតារាង customer_subscriptions ជា pending (មិនអនុញ្ញាតឱ្យ Self-activate ទេ)
    const today = new Date();
    const expiryDate = new Date();
    expiryDate.setDate(today.getDate() - 1);

    const { error: dbError } = await supabaseAdmin
      .from('customer_subscriptions')
      .insert([
        {
          user_id: authData.user?.id || null,
          client_name: String(clientName).trim().slice(0, 120),
          email: cleanEmail,
          phone: String(phone || '').trim().slice(0, 30),
          package_name: String(packageName || '១ ខែ (Standard)').slice(0, 100),
          amount: 5.00,
          start_date: today.toISOString(),
          expiry_date: expiryDate.toISOString(),
          status: 'pending',
          slip_status: 'pending',
        },
      ]);

    if (dbError) {
      console.error('Database insert error:', dbError);
      throw new Error(dbError.message);
    }

    // ត្រូវ await ដើម្បីកុំឱ្យ Vercel Serverless បិទមុនពេល Telegram ផ្ញើសារចូល Group រួច
    await notifyNewUserRegistered({
      clientName: String(clientName).trim(),
      email: cleanEmail,
      phone: String(phone || ''),
    }).catch((e) => console.warn('Telegram notify failed:', e.message));

    return NextResponse.json({
      success: true,
      message: 'បានចុះឈ្មោះដោយជោគជ័យ! សូមធ្វើការ Login និងទូទាត់ប្រាក់ដើម្បីបន្តប្រើប្រាស់។',
    });
  } catch (err: any) {
    console.error('Signup API Error:', err.message);
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
