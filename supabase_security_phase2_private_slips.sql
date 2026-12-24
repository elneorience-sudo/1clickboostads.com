-- ============================================================================
-- 🛡️ 1Click Boost Ads — Phase 2 Security SQL (Private Slips & Token Protection)
-- ============================================================================
-- វិធីប្រើ៖ Copy កូដ SQL នេះទៅ Paste & Run ក្នុង Supabase Dashboard -> SQL Editor
-- ចំណាំ៖ ធ្វើបន្ទាប់ពី Deploy កូដ Phase 2 (Signed URLs) ឡើង Vercel រួចហើយ!
-- ============================================================================

-- ១. ប្ដូរ Storage Bucket 'slips' ទៅជា Private (ឈប់ឱ្យអ្នកក្រៅមើលវិក្កយបត្រធនាគារតាម Link Public)
UPDATE storage.buckets
SET public = false
WHERE id = 'slips';

-- ២. លុប Policy "Public slips read" ចាស់ចោល
DROP POLICY IF EXISTS "Public slips read" ON storage.objects;

-- ៣. ទុកឱ្យតែ Admin (និង Backend Service Role) អាចគ្រប់គ្រង/អាន slips ដោយផ្ទាល់បាន
DROP POLICY IF EXISTS "Admin slips manage" ON storage.objects;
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

-- ៤. ដកសិទ្ធិអាន column access_token ដោយផ្ទាល់ពី Browser (authenticated)
-- (Server API ប្រើ service_role ដូច្នេះមិនប៉ះពាល់មុខងារណាមួយឡើយ)
REVOKE SELECT (access_token) ON TABLE public.customer_subscriptions FROM authenticated;
REVOKE SELECT (access_token) ON TABLE public.customer_subscriptions FROM anon;
