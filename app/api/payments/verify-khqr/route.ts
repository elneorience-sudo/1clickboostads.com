import { NextResponse } from 'next/server';
import { requireAuthUser } from '@/lib/auth-guard';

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
}
