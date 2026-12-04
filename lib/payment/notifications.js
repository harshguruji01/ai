import { supabaseAdmin } from '@/lib/supabase/admin';
import { sendHostingerEmail } from '@/lib/mail';

const OFFICIAL_SENDER = 'info@webguruji.online';

/**
 * Insert an in-dashboard customer notification (best-effort, non-fatal if table not migrated yet).
 */
export async function createCustomerNotification({
  userId = null,
  userEmail,
  orderId = null,
  title,
  message,
  type = 'info',
  destinationUrl = '/dashboard'
}) {
  if (!userEmail) return null;
  try {
    const { data } = await supabaseAdmin
      .from('customer_notifications')
      .insert({
        user_id: userId || null,
        user_email: String(userEmail).toLowerCase().trim(),
        order_id: orderId || null,
        title,
        message,
        type,
        destination_url: destinationUrl,
        is_read: false
      })
      .select()
      .maybeSingle();
    return data || null;
  } catch {
    return null;
  }
}

/**
 * Send an email idempotently and track its delivery status in email_events.
 */
export async function sendIdempotentEmail({
  idempotencyKey,
  eventType,
  orderId = null,
  recipientEmail,
  subject,
  html,
  payload = {}
}) {
  const cleanRecipient = String(recipientEmail || '').toLowerCase().trim();
  if (!cleanRecipient) return { sent: false, skipped: true, reason: 'Missing recipient' };

  // Check if already sent with this idempotencyKey
  let existing = null;
  try {
    const { data } = await supabaseAdmin
      .from('email_events')
      .select('*')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    existing = data || null;
    if (existing && existing.delivery_status === 'sent') {
      return { sent: true, deduplicated: true, event: existing };
    }
  } catch {
    // Table may not be migrated yet; proceed to send email directly
  }

  let sendResult = { success: false, error: null };
  try {
    const res = await sendHostingerEmail({
      to: cleanRecipient,
      subject,
      html
    });
    sendResult = { success: Boolean(res?.success !== false), error: res?.error || null };
  } catch (err) {
    sendResult = { success: false, error: err?.message || 'Email dispatch failed' };
  }

  const nowIso = new Date().toISOString();
  try {
    if (existing) {
      await supabaseAdmin
        .from('email_events')
        .update({
          delivery_status: sendResult.success ? 'sent' : 'failed',
          retry_count: Number(existing.retry_count || 0) + 1,
          last_error: sendResult.success ? null : sendResult.error,
          sent_at: sendResult.success ? nowIso : existing.sent_at
        })
        .eq('id', existing.id);
    } else {
      await supabaseAdmin.from('email_events').insert({
        idempotency_key: idempotencyKey,
        event_type: eventType,
        order_id: orderId,
        recipient_email: cleanRecipient,
        sender_email: OFFICIAL_SENDER,
        subject,
        delivery_status: sendResult.success ? 'sent' : 'failed',
        retry_count: 0,
        last_error: sendResult.success ? null : sendResult.error,
        payload: { ...payload, html },
        sent_at: sendResult.success ? nowIso : null
      });
    }
  } catch {
    // Non-fatal if email_events table is not migrated yet
  }

  return { sent: sendResult.success, error: sendResult.error };
}
