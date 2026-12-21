import { createClient } from '@supabase/supabase-js';

const rawSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const rawSupabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!rawSupabaseUrl || !rawSupabaseServiceKey) {
  throw new Error(
    'Missing required Supabase server environment variables: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'
  );
}

export const supabaseUrl: string = rawSupabaseUrl;
export const supabaseServiceKey: string = rawSupabaseServiceKey;

// SERVER-SIDE ONLY: Service role client that bypasses RLS for administrative tasks
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false },
});
