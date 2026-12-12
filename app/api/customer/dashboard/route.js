import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { getPlanDetails, GURU_PLANS, normalizeModelId } from '@/lib/payment/pricing';
import { PaymentRepository } from '@/lib/payment/repository';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const authState = await getAuthenticatedUser();
    const userId = authState.userId;
    const userEmail = (authState.user?.email || '').toLowerCase().trim();

    if (!userId && !userEmail) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    // Fetch only this customer's own records (strict server-side ownership)
    const [ordersRes, subsRes, entRes, notifRes] = await Promise.all([
      supabaseAdmin
        .from('payment_orders')
        .select('*')
        .eq('user_email', userEmail)
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('payment_submissions')
        .select('*')
        .eq('customer_email', userEmail)
        .order('submitted_at', { ascending: false }),
      PaymentRepository.getUserActiveEntitlements(userId, userEmail),
      supabaseAdmin
        .from('customer_notifications')
        .select('*')
        .eq('user_email', userEmail)
        .order('created_at', { ascending: false })
        .limit(50)
    ]);

    const orders = ordersRes.data || [];
    const submissions = subsRes.data || [];
    const notifications = notifRes.error ? [] : notifRes.data || [];

    const subByOrderId = new Map();
    for (const s of submissions) {
      subByOrderId.set(s.order_id, s);
    }

    const purchases = orders.map((o) => {
      const oid = o.gateway_order_id || String(o.id);
      const sub = subByOrderId.get(oid) || null;
      const plan = getPlanDetails(o.plan_id);
      const modelName = plan?.allowedModels?.slice(-1)[0] || o.plan_id;
      const status = sub ? sub.submission_status : o.status === 'paid' ? 'approved' : o.status === 'rejected' ? 'rejected' : 'awaiting_payment';
      return {
        orderId: oid,
        planId: o.plan_id,
        planName: plan?.name || o.plan_id,
        aiModel: modelName,
        amount: o.amount,
        currency: o.currency || 'INR',
        createdAt: o.created_at,
        status,
        utr: sub?.normalized_utr || null,
        submittedAt: sub?.submitted_at || null,
        reviewedAt: sub?.reviewed_at || null,
        rejectionReason: sub?.rejection_reason || null
      };
    });

    const unlockedModels = new Set(['guru-flash-1.1']);
    if (process.env.GROQ_API_KEY) unlockedModels.add('guru-flash-1.2');
    for (const ent of entRes) {
      if (Array.isArray(ent.allowed_models)) {
        ent.allowed_models.forEach((model) => {
          const normalizedModel = normalizeModelId(model);
          if (normalizedModel !== 'guru-flash-1.2' || process.env.GROQ_API_KEY) {
            unlockedModels.add(normalizedModel);
          }
        });
      }
    }

    const activeEntitlement = entRes[0] || null;
    const activePlanDetails = activeEntitlement ? getPlanDetails(activeEntitlement.plan_id) : null;

    return NextResponse.json({
      success: true,
      customerEmail: userEmail,
      summary: {
        activePlans: entRes.length,
        totalPurchases: purchases.length,
        pendingPayments: purchases.filter((p) => p.status === 'under_review' || p.status === 'awaiting_payment').length,
        availableModels: unlockedModels.size
      },
      activePlan: activeEntitlement
        ? {
            planId: activeEntitlement.plan_id,
            planName: activePlanDetails?.name || activeEntitlement.plan_id,
            aiModel: (activeEntitlement.allowed_models || []).slice(-1)[0] || activeEntitlement.plan_id,
            priceInr: activePlanDetails?.priceInr || 0,
            activatedAt: activeEntitlement.starts_at || activeEntitlement.created_at,
            expiresAt: activeEntitlement.expires_at,
            status: activeEntitlement.status
          }
        : null,
      purchases,
      entitlements: entRes,
      unlockedModels: Array.from(unlockedModels),
      plans: Object.values(GURU_PLANS),
      notifications
    });
  } catch (err) {
    console.error('API /api/customer/dashboard GET error:', err);
    return NextResponse.json({ error: err.message || 'Failed to load dashboard' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const authState = await getAuthenticatedUser();
    const userEmail = (authState.user?.email || '').toLowerCase().trim();
    if (!userEmail) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    if (body.action === 'mark_all_read') {
      await supabaseAdmin
        .from('customer_notifications')
        .update({ is_read: true })
        .eq('user_email', userEmail);
      return NextResponse.json({ success: true });
    }

    if (body.action === 'mark_read' && body.notificationId) {
      await supabaseAdmin
        .from('customer_notifications')
        .update({ is_read: true })
        .eq('id', body.notificationId)
        .eq('user_email', userEmail);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to update notification' }, { status: 500 });
  }
}
