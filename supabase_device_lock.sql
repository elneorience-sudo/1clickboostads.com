-- ============================================================================
-- 🔐 1Click Boost Ads — Zero-Trust Device Lock (1 PC + 1 Phone)
-- ============================================================================
-- វិធីប្រើ៖ Copy កូដ SQL ទាំងអស់នេះទៅ Paste & Run ក្នុង Supabase Dashboard -> SQL Editor
-- ចំណាំ៖ ដាក់កំហិត PC 1 + Phone 1 សម្រាប់គ្រប់គណនីទាំងអស់ រួមទាំង Admin ផងដែរ!
-- ============================================================================

-- ១. តារាងរក្សាទុកឧបករណ៍ដែលបានចាក់សោ (Trusted Devices: 1 PC + 1 Phone / User)
CREATE TABLE IF NOT EXISTS public.user_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  device_type text NOT NULL CHECK (device_type IN ('pc', 'phone')),
  device_token_hash text NOT NULL,
  device_label text NOT NULL,
  last_ip text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_devices_user_slot_unique UNIQUE (user_id, device_type)
);

CREATE INDEX IF NOT EXISTS idx_user_devices_user_last_seen
  ON public.user_devices (user_id, last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_devices_token_hash
  ON public.user_devices (device_token_hash);

-- ២. តារាងសំណើសុំផ្ទេរឧបករណ៍តាម Telegram Approve / Reject (សុពលភាព 10 នាទី)
CREATE TABLE IF NOT EXISTS public.device_transfer_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  device_type text NOT NULL CHECK (device_type IN ('pc', 'phone')),
  new_device_token_hash text NOT NULL,
  new_device_label text NOT NULL,
  old_device_label text,
  request_ip text,
  owner_telegram_chat_id text,
  poll_secret_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  decided_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_device_transfer_user_status
  ON public.device_transfer_requests (user_id, status, expires_at DESC);

-- ៣. បើក Row Level Security (RLS) និងដកសិទ្ធិទាំងអស់ពី Browser (Server Service Role Only)
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_transfer_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.user_devices FROM anon, authenticated;
REVOKE ALL ON TABLE public.device_transfer_requests FROM anon, authenticated;
