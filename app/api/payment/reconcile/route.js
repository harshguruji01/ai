import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { UpiGatewayProvider } from '@/lib/payment/upi-gateway';
import { PaymentRepository } from '@/lib/payment/repository';
import { getPlanDetails } from '@/lib/payment/pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function matchesCronSecret(candidate) {
  const expected = process.env.PAYMENT_RECONCILE_SECRET;
  if (!candidate || !expected) return false;

  const candidateBuffer = Buffer.from(candidate);
  const expectedBuffer = Buffer.from(expected);
  return candidateBuffer.length === expectedBuffer.length && timingSafeEqual(candidateBuffer, expectedBuffer);
}

async function hasAdminRole(userId) {
  if (!userId) return false;

  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select('role, is_admin')
    .eq('id', userId)
    .maybeSingle();

  return !error && (profile?.is_admin === true || profile?.role === 'admin');
}

async function applyPaidOrder(order, paymentId) {
  await PaymentRepository.updatePaymentOrderStatus(order.gateway_order_id, 'paid');

  const plan = getPlanDetails(order.plan_id);
  if (plan) {
    await PaymentRepository.grantUserEntitlement({
      userId: order.user_id,
      userEmail: order.user_email,
      planId: plan.planId,
      allowedModels: plan.allowedModels,
      durationDays: plan.durationDays,
      sourcePaymentId: paymentId || order.gateway_order_id,
    });
  }
}

export async function POST(request) {
  try {
    const authState = await getAuthenticatedUser();
    const authorization = request.headers.get('authorization') || '';
    const bearerToken = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    const cronToken = request.headers.get('x-reconcile-secret') || bearerToken;
    const cronAuthorized = matchesCronSecret(cronToken);
    const userIsAdmin = authState.isLoggedIn && await hasAdminRole(authState.userId);

    if (!cronAuthorized && !userIsAdmin) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: authState.isLoggedIn ? 403 : 401 }
      );
    }

    const provider = new UpiGatewayProvider();
    const results = [];
    let reconciledCount = 0;

    const { data: pendingOrders, error: ordersError } = await supabaseAdmin
      .from('payment_orders')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(50);

    if (ordersError) throw ordersError;

    for (const order of pendingOrders || []) {
      try {
        const gatewayStatus = await provider.getOrder(order.gateway_order_id);
        if (gatewayStatus.status === 'paid') {
          await applyPaidOrder(order, gatewayStatus.paymentId);
          reconciledCount += 1;
          results.push({ orderId: order.gateway_order_id, status: 'reconciled_paid' });
        } else if (gatewayStatus.status === 'failed' || gatewayStatus.status === 'expired') {
          await PaymentRepository.updatePaymentOrderStatus(order.gateway_order_id, gatewayStatus.status);
          results.push({ orderId: order.gateway_order_id, status: gatewayStatus.status });
        }
      } catch (error) {
        console.warn('Payment order reconciliation failed:', error?.message || 'Unknown error');
      }
    }

    const { data: pendingMessages, error: messagesError } = await supabaseAdmin
      .from('contact_messages')
      .select('*')
      .eq('subject', 'AI_PAYMENT_ORDER')
      .eq('status', 'Pending')
      .order('created_at', { ascending: false })
      .limit(50);

    if (messagesError) throw messagesError;

    for (const message of pendingMessages || []) {
      try {
        const parsed = JSON.parse(message.message || '{}');
        const orderId = parsed.gateway_order_id || parsed.gatewayOrderId;
        if (!orderId) continue;

        const gatewayStatus = await provider.getOrder(orderId);
        if (gatewayStatus.status !== 'paid') continue;

        const order = {
          gateway_order_id: orderId,
          user_id: message.user_id,
          user_email: message.email,
          plan_id: parsed.plan_id || parsed.planId,
        };
        await PaymentRepository.updatePaymentOrderStatus(orderId, 'paid');

        const plan = getPlanDetails(order.plan_id);
        if (plan) {
          await PaymentRepository.grantUserEntitlement({
            userId: order.user_id,
            userEmail: order.user_email,
            planId: plan.planId,
            allowedModels: plan.allowedModels,
            durationDays: plan.durationDays,
            sourcePaymentId: gatewayStatus.paymentId || orderId,
          });
        }

        reconciledCount += 1;
        results.push({ orderId, status: 'reconciled_paid' });
      } catch (error) {
        console.warn('Legacy payment reconciliation failed:', error?.message || 'Unknown error');
      }
    }

    return NextResponse.json({
      success: true,
      reconciledCount,
      results,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Payment reconciliation failed:', error?.message || 'Unknown error');
    return NextResponse.json({ error: 'Payment reconciliation failed.' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json(
    { error: 'Method not allowed. Use POST for payment reconciliation.' },
    { status: 405, headers: { Allow: 'POST' } }
  );
}
