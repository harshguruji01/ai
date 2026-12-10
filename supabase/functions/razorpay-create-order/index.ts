// Supabase Edge Function: razorpay-create-order
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const PLAN_PRICES_INR: Record<string, number> = {
  basic: 399,
  standard: 699,
  premium: 999,
  'ali-baba': 49,
  signature: 99,
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const keyId = Deno.env.get('RAZORPAY_KEY_ID') || '';
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET') || '';
    if (!keyId || !keySecret) {
      return new Response(
        JSON.stringify({
          error: 'Razorpay keys not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Supabase Edge Function Secrets.',
        }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const purpose = String(body.purpose || 'plan').toLowerCase(); // 'plan' | 'donation'
    const planId = String(body.plan_id || 'basic').toLowerCase().trim();
    const userId = body.user_id ? String(body.user_id) : null;
    const userEmail = String(body.user_email || '').trim().toLowerCase() || null;

    let amountInr = 0;
    if (purpose === 'donation') {
      const rawAmt = Number(body.amount);
      if (!Number.isFinite(rawAmt) || rawAmt < 5 || rawAmt > 10000) {
        return new Response(JSON.stringify({ error: 'Donation amount must be between ₹5 and ₹10,000.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      amountInr = Math.round(rawAmt);
    } else {
      amountInr = PLAN_PRICES_INR[planId] || 0;
      if (!amountInr) {
        return new Response(JSON.stringify({ error: 'Invalid plan selected.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    const amountPaise = amountInr * 100;
    const receipt = `HG_${purpose === 'donation' ? 'DON' : 'AI'}_${Date.now().toString(36).toUpperCase()}`;

    const authHeader = 'Basic ' + btoa(`${keyId}:${keySecret}`);
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          purpose,
          plan_id: purpose === 'donation' ? 'donation' : planId,
          user_email: userEmail || '',
          user_id: userId || '',
        },
      }),
    });

    const rzpOrder = await rzpRes.json();
    if (!rzpRes.ok || !rzpOrder.id) {
      return new Response(
        JSON.stringify({ error: rzpOrder?.error?.description || 'Failed to create Razorpay order' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const nowIso = new Date().toISOString();
    await supabase.from('payment_orders').insert({
      gateway_order_id: rzpOrder.id,
      user_id: userId,
      user_email: userEmail,
      plan_id: purpose === 'donation' ? 'donation' : planId,
      amount: amountInr,
      currency: 'INR',
      status: 'created',
      created_at: nowIso,
      updated_at: nowIso,
    });

    return new Response(
      JSON.stringify({
        order_id: rzpOrder.id,
        amount_paise: amountPaise,
        amount_inr: amountInr,
        currency: 'INR',
        key_id: keyId,
        receipt,
        purpose,
        plan_id: purpose === 'donation' ? 'donation' : planId,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message || 'Server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
