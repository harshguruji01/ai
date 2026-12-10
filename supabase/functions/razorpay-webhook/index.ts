// Supabase Edge Function: razorpay-webhook
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const PLAN_MODELS: Record<string, string[]> = {
  basic: ['guru-flash-1', 'guru-flash-1.1', 'guru-flash-1.2'],
  standard: ['guru-flash-1', 'guru-flash-1.1', 'guru-flash-1.2', 'guru-flash-1.3', 'guru-argon-1.4'],
  premium: ['guru-flash-1', 'guru-flash-1.1', 'guru-flash-1.2', 'guru-flash-1.3', 'guru-argon-1.4', 'guru-argon-1.5', 'signature', 'ali-baba'],
  'ali-baba': ['guru-flash-1', 'ali-baba', 'guru-flash-1.1', 'guru-flash-1.2', 'guru-flash-1.3'],
  signature: ['guru-flash-1', 'signature', 'guru-flash-1.1', 'guru-flash-1.2', 'guru-argon-1.4', 'guru-argon-1.5'],
};

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET') || '';
  const signature = req.headers.get('x-razorpay-signature') || '';
  const rawBody = await req.text();

  if (!webhookSecret || !signature) {
    return new Response(JSON.stringify({ error: 'Unauthorized webhook' }), { status: 401 });
  }

  const expected = await hmacSha256Hex(webhookSecret, rawBody);
  if (!timingSafeEqualStr(expected, signature)) {
    return new Response(JSON.stringify({ error: 'Invalid webhook signature' }), { status: 401 });
  }

  const payload = JSON.parse(rawBody || '{}');
  const eventType = String(payload.event || '');
  const paymentEntity = payload?.payload?.payment?.entity || {};
  const orderEntity = payload?.payload?.order?.entity || {};
  const orderId = String(paymentEntity.order_id || orderEntity.id || '').trim();
  const paymentId = String(paymentEntity.id || '').trim();
  const eventId = `rzp_${eventType}_${paymentId || orderId}_${payload.created_at || ''}`;

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  // Idempotency check
  const { data: existing } = await supabase
    .from('payment_webhook_events')
    .select('id')
    .eq('gateway_event_id', eventId)
    .maybeSingle();

  if (existing) {
    return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 });
  }

  if ((eventType === 'payment.captured' || eventType === 'order.paid') && orderId) {
    const { data: order } = await supabase
      .from('payment_orders')
      .select('*')
      .eq('gateway_order_id', orderId)
      .maybeSingle();

    if (order) {
      const nowIso = new Date().toISOString();
      const expiresIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const planId = String(order.plan_id || 'basic').toLowerCase();

      await supabase
        .from('payment_orders')
        .update({ status: 'paid', updated_at: nowIso })
        .eq('gateway_order_id', orderId);

      await supabase.from('payment_transactions').upsert(
        {
          order_id: order.id,
          gateway_payment_id: paymentId || `rzp_${orderId}`,
          payment_status: 'captured',
          payment_method: 'RAZORPAY_WEBHOOK',
          amount: order.amount,
          currency: order.currency || 'INR',
          verified_at: nowIso,
        },
        { onConflict: 'gateway_payment_id' }
      );

      if (planId !== 'donation' && order.user_email) {
        const allowedModels = PLAN_MODELS[planId] || PLAN_MODELS['basic'];
        await supabase.from('user_entitlements').upsert(
          {
            user_id: order.user_id,
            user_email: order.user_email,
            plan_id: planId,
            allowed_models: allowedModels,
            status: 'active',
            starts_at: nowIso,
            expires_at: expiresIso,
            source_payment_id: paymentId || orderId,
            updated_at: nowIso,
          },
          { onConflict: 'user_email,plan_id' }
        );
      }
    }
  }

  await supabase.from('payment_webhook_events').insert({
    gateway_event_id: eventId,
    event_type: eventType,
    signature_verified: true,
    processing_status: 'processed',
    processed_at: new Date().toISOString(),
  });

  return new Response(JSON.stringify({ received: true, processed: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
