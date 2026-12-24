import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAdminUser, requireAuthUser } from '@/lib/auth-guard';
import { validateImageMagicBytes, toSlipStorageRef, signSlipUrl } from '@/lib/storage-security';

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const MAX_QR_BYTES = 5 * 1024 * 1024; // 5MB

export async function GET(request: Request) {
  const { errorResponse } = await requireAuthUser(request);
  if (errorResponse) return errorResponse;

  try {
    const { data, error } = await supabaseAdmin
      .from('admin_settings')
      .select('setting_value')
      .eq('setting_key', 'bank_qr_url')
      .maybeSingle();

    if (error) throw error;
    const rawUrl = data?.setting_value || '';
    const bankQrUrl = rawUrl ? (await signSlipUrl(rawUrl, 24 * 3600)) || rawUrl : '';
    return NextResponse.json({ success: true, bank_qr_url: bankQrUrl });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const { errorResponse } = await requireAdminUser(request);
  if (errorResponse) return errorResponse;

  try {
    const formData = await request.formData();
    const file = formData.get('qrFile') as File | null;
    if (!file || file.size === 0) {
      return NextResponse.json({ success: false, error: 'សូមជ្រើសរើសរូបភាព QR Code!' }, { status: 400 });
    }

    if (file.size > MAX_QR_BYTES) {
      return NextResponse.json({ success: false, error: 'រូបភាពធំពេក (អតិបរមា 5MB)' }, { status: 400 });
    }

    if (file.type && !ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
      return NextResponse.json({ success: false, error: 'អនុញ្ញាតតែឯកសាររូបភាព PNG/JPG/WEBP ប៉ុណ្ណោះ' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // 🔒 ពិនិត្យ Magic Bytes នៃរូបភាព QR
    const imgCheck = validateImageMagicBytes(buffer);
    if (!imgCheck.valid || !imgCheck.ext || !imgCheck.mime) {
      return NextResponse.json(
        { success: false, error: 'ឯកសារមិនមែនជារូបភាព QR ត្រឹមត្រូវទេ (PNG/JPG/WEBP)!' },
        { status: 400 }
      );
    }

    const fileName = `admin_qr_${Date.now()}.${imgCheck.ext}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from('slips')
      .upload(fileName, buffer, {
        contentType: imgCheck.mime,
        upsert: true,
      });

    if (uploadError) throw uploadError;

    const storageRef = toSlipStorageRef(fileName);

    const { error: upsertErr } = await supabaseAdmin
      .from('admin_settings')
      .upsert({ setting_key: 'bank_qr_url', setting_value: storageRef }, { onConflict: 'setting_key' });

    if (upsertErr) throw upsertErr;

    const displayUrl = (await signSlipUrl(storageRef, 24 * 3600)) || storageRef;
    return NextResponse.json({ success: true, bank_qr_url: displayUrl });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
