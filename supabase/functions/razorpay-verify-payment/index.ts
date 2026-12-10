// Supabase Edge Function: razorpay-verify-payment
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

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
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET') || '';
    if (!keySecret) {
      return new Response(JSON.stringify({ error: 'Razorpay secret not configured' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json().catch(() => ({}));
    const orderId = String(body.razorpay_order_id || '').trim();
    const paymentId = String(body.razorpay_payment_id || '').trim();
    const signature = String(body.razorpay_signature || '').trim();
    const donor = body.donor || {};

    if (!orderId || !paymentId || !signature) {
      return new Response(JSON.stringify({ error: 'Missing payment verification fields' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const expectedSig = await hmacSha256Hex(keySecret, `${orderId}|${paymentId}`);
    if (!timingSafeEqualStr(expectedSig, signature)) {
      return new Response(JSON.stringify({ verified: false, error: 'Invalid payment signature' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: order } = await supabase
      .from('payment_orders')
      .select('*')
      .eq('gateway_order_id', orderId)
      .maybeSingle();

    if (!order) {
      return new Response(JSON.stringify({ verified: false, error: 'Order record not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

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
        gateway_payment_id: paymentId,
        payment_status: 'captured',
        payment_method: 'RAZORPAY',
        amount: order.amount,
        currency: order.currency || 'INR',
        verified_at: nowIso,
      },
      { onConflict: 'gateway_payment_id' }
    );

    if (planId === 'donation') {
      const LEDGER_EMAIL = 'donate-ledger@webguruji.online';
      const { data: ledRow } = await supabase
        .from('user_ai_limits')
        .select('plan_name')
        .eq('email', LEDGER_EMAIL)
        .maybeSingle();

      let ledger: Array<Record<string, unknown>> = [];
      try {
        if (ledRow?.plan_name) ledger = JSON.parse(ledRow.plan_name) || [];
      } catch (_) {}

      const exists = ledger.some((x) => x.upi_reference === paymentId || x.public_transaction_id === orderId);
      if (!exists) {
        ledger.push({
          id: paymentId,
          public_transaction_id: orderId,
          donor_name: donor.is_anonymous ? 'Anonymous' : (donor.name || 'Supporter'),
          donor_email: donor.email || '',
          donor_phone: donor.phone || '',
          donation_message: donor.message || '',
          is_anonymous: !!donor.is_anonymous,
          amount: Number(order.amount),
          currency: 'INR',
          upi_reference: paymentId,
          payment_status: 'VERIFIED',
          verification_method: 'RAZORPAY_AUTO',
          created_at: nowIso,
          updated_at: nowIso,
          verified_at: nowIso,
        });

        await supabase.from('user_ai_limits').upsert(
          {
            email: LEDGER_EMAIL,
            plan_name: JSON.stringify(ledger),
            max_requests: ledger.length,
            context_limit: 9999,
            is_active: true,
            updated_at: nowIso,
          },
          { onConflict: 'email' }
        );
      }

      return new Response(
        JSON.stringify({
          verified: true,
          purpose: 'donation',
          order_id: orderId,
          payment_id: paymentId,
          amount: order.amount,
          verified_at: nowIso,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const allowedModels = PLAN_MODELS[planId] || PLAN_MODELS['basic'];
    if (order.user_email) {
      await supabase.from('user_entitlements').upsert(
        {
          user_id: order.user_id,
          user_email: order.user_email,
          plan_id: planId,
          allowed_models: allowedModels,
          status: 'active',
          starts_at: nowIso,
          expires_at: expiresIso,
          source_payment_id: paymentId,
          updated_at: nowIso,
        },
        { onConflict: 'user_email,plan_id' }
      );
    }

    return new Response(
      JSON.stringify({
        verified: true,
        purpose: 'plan',
        unlocked: true,
        plan_id: planId,
        allowed_models: allowedModels,
        order_id: orderId,
        payment_id: paymentId,
        amount: order.amount,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message || 'Verification failed' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
