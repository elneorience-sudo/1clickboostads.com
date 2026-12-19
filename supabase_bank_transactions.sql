-- តារាងសម្រាប់រក្សាទុកប្រតិបត្តិការលុយចូលកុងពិតប្រាកដពី Telegram Bank Group
-- សូម Run SQL នេះនៅក្នុង Supabase SQL Editor របស់អ្នក

CREATE TABLE IF NOT EXISTS public.bank_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trx_id TEXT NOT NULL,
  trx_id_normalized TEXT NOT NULL UNIQUE,
  amount NUMERIC(12, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  sender_name TEXT,
  raw_message TEXT NOT NULL,
  telegram_msg_id BIGINT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'unmatched' CHECK (status IN ('unmatched', 'matched')),
  matched_email TEXT,
  matched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bank_transactions_status
  ON public.bank_transactions (status, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_bank_transactions_trx_norm
  ON public.bank_transactions (trx_id_normalized);

-- បិទសិទ្ធិ Public/Anon ទាំងអស់ (អនុញ្ញាតឱ្យតែ Backend Service Role ប្រើប្រាស់)
ALTER TABLE public.bank_transactions ENABLE ROW LEVEL SECURITY;
