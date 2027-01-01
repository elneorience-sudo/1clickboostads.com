-- ============================================================================
-- 🛡️ 1Click Boost Ads — Distributed Rate Limit Fallback (Supabase Postgres)
-- ============================================================================
-- វិធីប្រើ៖ Copy កូដ SQL ទាំងអស់នេះទៅ Paste & Run នៅក្នុង Supabase Dashboard -> SQL Editor
-- គោលបំណង៖ ការពារ Bot ឆ្លងកាត់ Rate Limit នៅលើ Vercel Serverless ទោះបីជា
-- មិនទាន់បានកំណត់ UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN ក៏ដោយ។
-- ============================================================================

-- ១. បង្កើតតារាង api_rate_limits (Server-only / service_role)
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  expires_at TIMESTAMPTZ NOT NULL
);

-- Index សម្រាប់លុប rows ដែលផុតកំណត់ឱ្យបានលឿន
CREATE INDEX IF NOT EXISTS idx_api_rate_limits_expires_at
  ON public.api_rate_limits (expires_at);

-- ២. បើក RLS និងដកសិទ្ធិទាំងស្រុងពី anon / authenticated (អនុញ្ញាតឱ្យតែ service_role ប៉ុណ្ណោះ)
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.api_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.api_rate_limits TO service_role;

-- ៣. Atomic RPC Function សម្រាប់ពិនិត្យ និងរាប់ចំនួន Request ក្នុងពេលតែមួយ (គ្មាន Race Condition)
CREATE OR REPLACE FUNCTION public.check_api_rate_limit(
  p_key TEXT,
  p_limit INTEGER,
  p_window_ms INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_safe_key TEXT := left(coalesce(nullif(trim(p_key), ''), 'unknown'), 256);
  v_safe_limit INTEGER := GREATEST(1, LEAST(coalesce(p_limit, 30), 10000));
  v_safe_window_ms INTEGER := GREATEST(1000, LEAST(coalesce(p_window_ms, 60000), 86400000));
  v_bucket_key TEXT;
  v_expires_at TIMESTAMPTZ;
  v_count INTEGER;
BEGIN
  -- ប្រើ Fixed Time Window Bucket ដូចគ្នានឹង Upstash Redis
  v_bucket_key := v_safe_key || ':' || floor(extract(epoch FROM v_now) * 1000 / v_safe_window_ms)::BIGINT::TEXT;
  v_expires_at := v_now + (v_safe_window_ms::TEXT || ' milliseconds')::INTERVAL;

  -- Atomic Upsert (បង្កើន count ត្រឹម p_limit + 1 ដើម្បីការពារ integer overflow ពេលមាន flood)
  INSERT INTO public.api_rate_limits (key, count, expires_at)
  VALUES (v_bucket_key, 1, v_expires_at)
  ON CONFLICT (key) DO UPDATE
    SET
      count = CASE
        WHEN public.api_rate_limits.expires_at <= v_now THEN 1
        ELSE LEAST(public.api_rate_limits.count + 1, v_safe_limit + 1)
      END,
      expires_at = CASE
        WHEN public.api_rate_limits.expires_at <= v_now THEN v_expires_at
        ELSE public.api_rate_limits.expires_at
      END
  RETURNING count INTO v_count;

  -- សម្អាត expired rows ដោយស្វ័យប្រវត្តិ (ប្រហែល 1% នៃ requests) កុំឱ្យតារាងរីកធំ
  IF random() < 0.01 THEN
    DELETE FROM public.api_rate_limits
    WHERE expires_at < v_now;
  END IF;

  RETURN v_count <= v_safe_limit;
END;
$$;

-- ៤. ចាក់សោសិទ្ធិ Function ឱ្យហៅបានតែ Server (service_role) ប៉ុណ្ណោះ
REVOKE ALL ON FUNCTION public.check_api_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_api_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;
