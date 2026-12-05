-- ==============================================================================
-- HARSHGURUJI AI — SUPABASE MIGRATION 005
-- UTR Submissions (DB-Level Unique Guard), Review States & Admin Audit Extensions
-- ==============================================================================

-- 1. Extend payment_orders status constraint to support under_review and rejected
ALTER TABLE public.payment_orders DROP CONSTRAINT IF EXISTS payment_orders_status_check;
ALTER TABLE public.payment_orders
  ADD CONSTRAINT payment_orders_status_check
  CHECK (status IN ('created', 'pending', 'under_review', 'paid', 'failed', 'expired', 'rejected', 'refunded'));

ALTER TABLE public.payment_orders
  ADD COLUMN IF NOT EXISTS checkout_token_hash TEXT;

-- 2. PAYMENT SUBMISSIONS TABLE (Unique UTR Enforcement)
CREATE TABLE IF NOT EXISTS public.payment_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    normalized_utr TEXT UNIQUE NOT NULL,
    submitted_utr TEXT NOT NULL,
    submission_status TEXT NOT NULL DEFAULT 'under_review' CHECK (submission_status IN ('under_review', 'approved', 'rejected')),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    reviewed_at TIMESTAMPTZ,
    reviewed_by TEXT,
    rejection_reason TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_normalized_utr ON public.payment_submissions(normalized_utr);
CREATE INDEX IF NOT EXISTS idx_payment_submissions_order_id ON public.payment_submissions(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_submissions_status ON public.payment_submissions(submission_status);

ALTER TABLE public.payment_submissions ENABLE ROW LEVEL SECURITY;

-- 3. Extend payment_audit_logs with admin_email and reason
ALTER TABLE public.payment_audit_logs
  ADD COLUMN IF NOT EXISTS admin_email TEXT,
  ADD COLUMN IF NOT EXISTS reason TEXT;

NOTIFY pgrst, 'reload schema';
