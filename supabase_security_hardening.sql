-- ============================================================================
-- 🛡️ 1Click Boost Ads — High-Security Supabase Database & Storage Hardening SQL
-- ============================================================================
-- វិធីប្រើ៖ Copy កូដ SQL ទាំងអស់នេះទៅ Paste & Run នៅក្នុង Supabase Dashboard -> SQL Editor
-- ចំណាំ៖ ត្រូវប្រាកដថា Next.js Server ប្រើប្រាស់ SUPABASE_SERVICE_ROLE_KEY លើ Server-side រួចរាល់ (កូដថ្មីបានរៀបចំរួចហើយ)
-- ============================================================================

-- ១. លុប Column password ដែលរក្សាទុកជា Plaintext ចេញពីតារាង customer_subscriptions
-- (Supabase Auth រក្សាទុកលេខសម្ងាត់ដោយ Cryptographic Bcrypt Hash ក្នុង auth.users រួចហើយ)
ALTER TABLE IF EXISTS public.customer_subscriptions DROP COLUMN IF EXISTS password;

-- ២. បើក Row Level Security (RLS) លើគ្រប់ Tables ទាំងអស់
ALTER TABLE IF EXISTS public.customer_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.admin_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.facebook_connections ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'facebook_accounts') THEN
    EXECUTE 'ALTER TABLE public.facebook_accounts ENABLE ROW LEVEL SECURITY';
  END IF;
END $$;

-- ៣. ដកសិទ្ធិទាំងស្រុងពី Public / Anonymous Key (anon) កុំឱ្យអ្នកក្រៅអាន ឬកែទិន្នន័យបានដាច់ខាត
REVOKE ALL ON TABLE public.customer_subscriptions FROM anon;
REVOKE ALL ON TABLE public.admin_settings FROM anon;
REVOKE ALL ON TABLE public.facebook_connections FROM anon;

-- ដកសិទ្ធិសរសេរផ្ទាល់ពី Browser សម្រាប់ authenticated users (បង្ខំឱ្យឆ្លងកាត់ Next.js API Server ដែលមាន JWT + Rate Limit)
REVOKE INSERT, UPDATE, DELETE ON TABLE public.customer_subscriptions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.admin_settings FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.facebook_connections FROM authenticated;

-- ៤. សម្អាត Policies ចាស់ៗដែលអាចបើកចំហជ្រុល
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('customer_subscriptions', 'admin_settings', 'facebook_connections', 'facebook_accounts')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- ៥. បង្កើត Strict RLS Policies សម្រាប់ customer_subscriptions
-- អនុញ្ញាតឱ្យ User ដែលបាន Login អានបានតែទិន្នន័យគណនីផ្ទាល់ខ្លួនឯងប៉ុណ្ណោះ (Admin អានបានទាំងអស់)
CREATE POLICY "strict_select_own_or_admin"
ON public.customer_subscriptions
FOR SELECT
TO authenticated
USING (
  lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'sengsoveasna93@gmail.com'
);

-- ៦. បង្កើត Strict RLS Policy សម្រាប់ admin_settings
-- អនុញ្ញាតឱ្យតែ Admin ឬ Logged-in user អានបាន (មិនឱ្យ anon អាន ឬនរណាកែ QR Code ផ្ដេសផ្ដាសបានឡើយ)
CREATE POLICY "strict_read_admin_settings_auth"
ON public.admin_settings
FOR SELECT
TO authenticated
USING (true);

-- ៧. បង្កើត Strict RLS Policy សម្រាប់ facebook_connections
CREATE POLICY "strict_select_fb_conn_admin"
ON public.facebook_connections
FOR SELECT
TO authenticated
USING (
  lower(coalesce(auth.jwt() ->> 'email', '')) = 'sengsoveasna93@gmail.com'
);

-- ៨. ការពារ Supabase Storage Bucket ('slips') ជា Private ការពារវិក្កយបត្រធនាគារអតិថិជន
UPDATE storage.buckets SET public = false WHERE id = 'slips';

DO $$
BEGIN
  -- លុប Policy ចាស់ៗលើ storage.objects សម្រាប់ slips
  DROP POLICY IF EXISTS "Public slips read" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated slips insert" ON storage.objects;
  DROP POLICY IF EXISTS "Admin slips delete" ON storage.objects;
  DROP POLICY IF EXISTS "Admin slips manage" ON storage.objects;

  -- ហាមអ្នកមិនទាន់ Login អាន ឬអាប់ឡូដចូល Storage ដោយផ្ទាល់ (Server API ប្រើ service_role + Signed URL ជំនួស)
  CREATE POLICY "Admin slips manage"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'slips'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'sengsoveasna93@gmail.com'
  )
  WITH CHECK (
    bucket_id = 'slips'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'sengsoveasna93@gmail.com'
  );
END $$;

-- ដកសិទ្ធិអាន column access_token ដោយផ្ទាល់ពី Browser
REVOKE SELECT (access_token) ON TABLE public.customer_subscriptions FROM authenticated;
REVOKE SELECT (access_token) ON TABLE public.customer_subscriptions FROM anon;

-- ៩. បន្ថែម Column សម្រាប់តាមដានការប្រើប្រាស់ AI (Usage Monitor)
ALTER TABLE public.customer_subscriptions
ADD COLUMN IF NOT EXISTS ai_usage_count integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS ai_usage_month text,
ADD COLUMN IF NOT EXISTS ai_usage_date text;

-- ១០. បង្កើត Table សម្រាប់កត់ត្រាប្រវត្តិ Admin (Admin Log)
CREATE TABLE IF NOT EXISTS public.admin_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  action text NOT NULL,
  target_email text NOT NULL,
  details text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE public.admin_logs ENABLE ROW LEVEL SECURITY;
