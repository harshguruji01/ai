// Supabase Edge Function: fampay-webhook
// Deploy with: supabase functions deploy fampay-webhook --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const PLAN_MODELS: Record<string, string[]> = {
  'ali-baba': ['guru-flash-1', 'ali-baba', 'guru-flash-1.1', 'guru-flash-1.2', 'guru-flash-1.3'],
  'signature': ['guru-flash-1', 'signature', 'guru-flash-1.1', 'guru-flash-1.2', 'guru-argon-1.4', 'guru-argon-1.5'],
};

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const expectedSecret = Deno.env.get('FAMPAY_WEBHOOK_SECRET') || '';
  const providedSecret = req.headers.get('x-fampay-secret') || '';
  if (!expectedSecret || !timingSafeEqualStr(providedSecret, expectedSecret)) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const amount = Number(body.amount);
  const utr = String(body.utr || body.messageId || '').trim();
  const orderIdHint = String(body.orderId || '').trim();
  const eventId = `fampay_email_${utr || `${amount}_${body.receivedAt || Date.now()}`}`;

  if (!Number.isFinite(amount) || amount <= 0) {
    return new Response(JSON.stringify({ error: 'Invalid amount' }), { status: 400 });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  // 1. Idempotency check
  const { data: existingEvent } = await supabase
    .from('payment_webhook_events')
    .select('id')
    .eq('gateway_event_id', eventId)
    .maybeSingle();

  if (existingEvent) {
    return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 });
  }

  // 2. Match pending order
  let matchedOrder: Record<string, unknown> | null = null;
  if (orderIdHint) {
    const { data } = await supabase
      .from('payment_orders')
      .select('*')
      .eq('gateway_order_id', orderIdHint)
      .maybeSingle();
    matchedOrder = data;
  }

  if (!matchedOrder) {
    const twentyMinsAgo = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    const { data: candidates } = await supabase
      .from('payment_orders')
      .select('*')
      .in('status', ['pending', 'created'])
      .eq('amount', amount)
      .gte('created_at', twentyMinsAgo)
      .order('created_at', { ascending: false })
      .limit(1);
    matchedOrder = candidates?.[0] || null;
  }

  if (!matchedOrder) {
    await supabase.from('payment_webhook_events').insert({
      gateway_event_id: eventId,
      event_type: 'fampay.email.unmatched',
      signature_verified: true,
      processing_status: 'ignored',
      processed_at: new Date().toISOString(),
    });
    return new Response(JSON.stringify({ received: true, matched: false }), { status: 200 });
  }

  const gatewayOrderId = String(matchedOrder.gateway_order_id);
  const planId = String(matchedOrder.plan_id);
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  await supabase
    .from('payment_orders')
    .update({ status: 'paid', updated_at: nowIso })
    .eq('gateway_order_id', gatewayOrderId);

  await supabase.from('payment_transactions').upsert({
    order_id: matchedOrder.id,
    gateway_payment_id: utr || `fampay_${gatewayOrderId}`,
    payment_status: 'captured',
    payment_method: 'UPI_FAMPAY_EMAIL',
    amount: matchedOrder.amount,
    currency: matchedOrder.currency || 'INR',
    verified_at: nowIso,
  }, { onConflict: 'gateway_payment_id' });

  const allowedModels = PLAN_MODELS[planId] || PLAN_MODELS['ali-baba'];
  await supabase.from('user_entitlements').upsert({
    user_id: matchedOrder.user_id,
    user_email: matchedOrder.user_email,
    plan_id: planId,
    allowed_models: allowedModels,
    status: 'active',
    starts_at: nowIso,
    expires_at: expiresIso,
    source_payment_id: utr || gatewayOrderId,
    updated_at: nowIso,
  }, { onConflict: 'user_email,plan_id' });

  await supabase.from('payment_webhook_events').insert({
    gateway_event_id: eventId,
    event_type: 'fampay.email.paid',
    signature_verified: true,
    processing_status: 'processed',
    processed_at: nowIso,
  });

  return new Response(
    JSON.stringify({ received: true, matched: true, orderId: gatewayOrderId, planId }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
});
