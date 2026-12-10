import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAdminUser } from '@/lib/auth-guard';
import { logAdminAction } from '@/lib/admin-log';

export async function POST(request: Request) {
  const { errorResponse } = await requireAdminUser(request);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { clientName, email, password, phone, linkedFbPage, packageName, durationDays, amountPaid } = body;

    if (!email || !password) {
      return NextResponse.json({ success: false, error: "សូមបញ្ចូល Email និង Password ឱ្យបានត្រឹមត្រូវ!" }, { status: 400 });
    }

    // ប្រើប្រាស់ supabaseAdmin client ពី lib/supabase-admin

    // ១. បង្កើតគណនី Login (Authentication) តាមរយៈ Admin API
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password: password,
      email_confirm: true // អនុញ្ញាតឱ្យ Login ได้ភ្លាមៗโดยไม่บាច់ Verify Gmail
    });

    // ប្រសិនបើ Email ហ្នឹងមានរួចហើយក្នុង Auth គឺយើងរំលងการបង្កើត Auth ចោល
    if (authError && !authError.message.includes("already been registered")) {
      return NextResponse.json({ success: false, error: authError.message });
    }

    // ២. កំណត់កាលបរិច្ឆេទចាប់ផ្តើម និងថ្ងៃផុតកំណត់សេវា
    const startDate = new Date();
    const expiryDate = new Date();
    expiryDate.setDate(startDate.getDate() + Number(durationDays || 30));

    // ៣. ពិនិត្យមើលសិនថាមាន Email នេះក្នុង Database customer_subscriptions ហើយឬยัง (លុប password ចออกទាំង Update និង Insert)
    const { data: existingUser } = await supabaseAdmin
      .from('customer_subscriptions')
      .select('id, expiry_date')
      .eq('email', email.trim().toLowerCase())
      .single();

    let dbError;
    if (existingUser) {
      // បើគណនីមានថ្ងៃប្រើប្រាស់នៅសល់ (មិនទាន់ផុតកំណត់) ត្រូវបូកបន្ថែមពីលើថ្ងៃផុតកំណត់ចាស់
      const existingExpiry = existingUser.expiry_date ? new Date(existingUser.expiry_date) : null;
      const baseDate = existingExpiry && existingExpiry > startDate ? existingExpiry : startDate;
      const renewedExpiryDate = new Date(baseDate);
      renewedExpiryDate.setDate(baseDate.getDate() + Number(durationDays || 30));

      // បើមានរួចហើយ ធ្វើការ Update ព័ត៌មានថ្មី (គ្មាន password ទេ)
      const { error } = await supabaseAdmin.from('customer_subscriptions').update({
        client_name: clientName || 'No Name',
        phone: phone || '',
        linked_fb_page: linkedFbPage || null,
        package_name: packageName || '១ ខែ (Standard)',
        expiry_date: renewedExpiryDate.toISOString(),
        amount: Number(amountPaid) || 0,
        status: 'active',
      }).eq('email', email.trim().toLowerCase());
      dbError = error;
    } else {
      // បើអត់ទាន់មាន ធ្វើការ Insert ថ្មីចូល Database (គ្មាន password ទេ)
      const { error } = await supabaseAdmin.from('customer_subscriptions').insert([{
        client_name: clientName || 'No Name',
        email: email.trim().toLowerCase(),
        phone: phone || '',
        linked_fb_page: linkedFbPage || null,
        package_name: packageName || '១ ខែ (Standard)',
        start_date: startDate.toISOString(),
        expiry_date: expiryDate.toISOString(),
        amount: Number(amountPaid) || 0,
        status: 'active',
        slip_status: 'approved'
      }]);
      dbError = error;
    }

    if (dbError) {
      return NextResponse.json({ success: false, error: dbError.message });
    }

    await logAdminAction({
      action: existingUser ? 'RENEW_OR_UPDATE_CLIENT' : 'CREATE_CLIENT',
      targetEmail: email,
      details: `${packageName || '១ ខែ (Standard)'} (+${Number(durationDays || 30)} ថ្ងៃ, $${Number(amountPaid) || 0})`,
    });

    return NextResponse.json({ success: true, message: 'គណនីត្រូវបានបង្កើតជោគជ័យ!' });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Server Internal Error' });
  }
}