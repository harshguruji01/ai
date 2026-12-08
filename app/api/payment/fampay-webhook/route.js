import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { PaymentRepository } from '@/lib/payment/repository';
import { getPlanDetails } from '@/lib/payment/pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function verifySecret(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request) {
  try {
    const expectedSecret = process.env.FAMPAY_WEBHOOK_SECRET || process.env.UPI_GATEWAY_WEBHOOK_SECRET;
    const providedSecret = request.headers.get('x-fampay-secret') || '';

    if (!verifySecret(providedSecret, expectedSecret)) {
      return NextResponse.json({ error: 'Unauthorized webhook secret' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const amount = Number(body.amount);
    const utr = String(body.utr || body.messageId || '').trim();
    const orderIdHint = String(body.orderId || '').trim();
    const eventId = `fampay_email_${utr || `${amount}_${body.receivedAt || Date.now()}`}`;

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Valid positive amount is required' }, { status: 400 });
    }

    // 1. Idempotency check
    const alreadyProcessed = await PaymentRepository.isWebhookEventProcessed(eventId);
    if (alreadyProcessed) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    // 2. Find matching pending order (by explicit orderId or latest matching amount within 20 min)
    let matchedOrder = null;
    if (orderIdHint) {
      matchedOrder = await PaymentRepository.getPaymentOrder(orderIdHint);
    }

    if (!matchedOrder) {
      const twentyMinsAgo = new Date(Date.now() - 20 * 60 * 1000).toISOString();
      const { data: candidates, error: findErr } = await supabaseAdmin
        .from('payment_orders')
        .select('*')
        .in('status', ['pending', 'created'])
        .eq('amount', amount)
        .gte('created_at', twentyMinsAgo)
        .order('created_at', { ascending: false })
        .limit(1);

      if (findErr) {
        throw new Error(`Order lookup failed: ${findErr.message}`);
      }
      matchedOrder = candidates?.[0] || null;
    }

    if (!matchedOrder) {
      await PaymentRepository.recordWebhookEvent({
        gatewayEventId: eventId,
        eventType: 'fampay.email.unmatched',
        signatureVerified: true,
        processingStatus: 'ignored',
      });
      return NextResponse.json({
        received: true,
        matched: false,
        message: 'No recent pending order found for this amount.',
      });
    }

    if (matchedOrder.status === 'paid') {
      return NextResponse.json({ received: true, alreadyPaid: true, orderId: matchedOrder.gateway_order_id });
    }

    // 3. Mark order paid, record transaction, and grant entitlement
    await PaymentRepository.updatePaymentOrderStatus(matchedOrder.gateway_order_id, 'paid');

    await PaymentRepository.recordPaymentTransaction({
      orderId: matchedOrder.id,
      gatewayPaymentId: utr || `fampay_${matchedOrder.gateway_order_id}`,
      paymentStatus: 'captured',
      paymentMethod: 'UPI_FAMPAY_EMAIL',
      amount: matchedOrder.amount,
      currency: matchedOrder.currency || 'INR',
      verifiedAt: new Date().toISOString(),
    });

    const plan = getPlanDetails(matchedOrder.plan_id);
    if (plan) {
      await PaymentRepository.grantUserEntitlement({
        userId: matchedOrder.user_id,
        userEmail: matchedOrder.user_email,
        planId: plan.planId,
        allowedModels: plan.allowedModels,
        durationDays: plan.durationDays,
        sourcePaymentId: utr || matchedOrder.gateway_order_id,
      });
    }

    await PaymentRepository.recordWebhookEvent({
      gatewayEventId: eventId,
      eventType: 'fampay.email.paid',
      signatureVerified: true,
      processingStatus: 'processed',
    });

    return NextResponse.json({
      received: true,
      matched: true,
      orderId: matchedOrder.gateway_order_id,
      planId: matchedOrder.plan_id,
    });
  } catch (error) {
    console.error('FamPay Email Webhook Error:', error);
    return NextResponse.json({ error: error.message || 'Webhook failed' }, { status: 500 });
  }
}
