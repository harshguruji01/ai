-- ==============================================================================
-- HARSHGURUJI AI — SUPABASE MIGRATION 006
-- Customer Notifications & Idempotent Email Events
-- ==============================================================================

-- 1. CUSTOMER NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.customer_notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    user_email TEXT NOT NULL,
    order_id TEXT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'error')),
    destination_url TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_customer_notifications_email ON public.customer_notifications(user_email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_notifications_unread ON public.customer_notifications(user_email, is_read);

ALTER TABLE public.customer_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON public.customer_notifications;
CREATE POLICY "Users can view own notifications" ON public.customer_notifications
  FOR SELECT USING (auth.uid() = user_id OR lower(auth.jwt() ->> 'email') = lower(user_email));

-- 2. EMAIL EVENTS TABLE (Idempotent Delivery & Retry Log)
CREATE TABLE IF NOT EXISTS public.email_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key TEXT UNIQUE NOT NULL,
    event_type TEXT NOT NULL CHECK (event_type IN ('admin_utr_alert', 'customer_approval', 'customer_rejection', 'other')),
    order_id TEXT,
    recipient_email TEXT NOT NULL,
    sender_email TEXT NOT NULL DEFAULT 'info@webguruji.online',
    subject TEXT NOT NULL,
    delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'sent', 'failed')),
    retry_count INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    payload JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    sent_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_email_events_order_id ON public.email_events(order_id);
CREATE INDEX IF NOT EXISTS idx_email_events_status ON public.email_events(delivery_status, created_at DESC);

ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
