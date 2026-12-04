import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { getPlanDetails, GURU_PLANS } from '@/lib/payment/pricing';
import { PaymentRepository } from '@/lib/payment/repository';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { createCustomerNotification, sendIdempotentEmail } from '@/lib/payment/notifications';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ADMIN_EMAILS = new Set([
  'totalearthshorts2024@gmail.com',
  'harshguruji01@gmail.com',
  'info@webguruji.online'
]);

const MASTER_ADMIN_KEY = process.env.ADMIN_GATE_KEY || 'HarshGuruJi@2547277654';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-admin-secret, x-admin-key, x-admin-email'
  };
}

async function authorizeAdmin(request) {
  const secret = request.headers.get('x-admin-secret');
  if (process.env.ADMIN_API_SECRET && secret === process.env.ADMIN_API_SECRET) {
    return { ok: true, adminEmail: request.headers.get('x-admin-email') || 'admin-api@webguruji.online' };
  }

  const gateKey = request.headers.get('x-admin-key');
  if (gateKey && gateKey === MASTER_ADMIN_KEY) {
    return {
      ok: true,
      adminEmail: (request.headers.get('x-admin-email') || 'harshguruji01@gmail.com').toLowerCase().trim()
    };
  }

  const authState = await getAuthenticatedUser();
  const email = (authState.user?.email || '').toLowerCase().trim();
  if (email && ADMIN_EMAILS.has(email)) {
    return { ok: true, adminEmail: email };
  }
  return { ok: false, adminEmail: null };
}

async function safeSelect(table, orderCol = 'created_at') {
  try {
    const q = supabaseAdmin.from(table).select('*');
    if (orderCol) q.order(orderCol, { ascending: false });
    const { data, error } = await q;
    if (error) return [];
    return data || [];
  } catch {
    return [];
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function GET(request) {
  const auth = await authorizeAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Unauthorized admin access' }, { status: 403, headers: corsHeaders() });
  }

  try {
    const { searchParams } = new URL(request.url);
    const statusFilter = (searchParams.get('status') || '').toLowerCase().trim();
    const planFilter = (searchParams.get('plan') || '').toLowerCase().trim();
    const modelFilter = (searchParams.get('model') || '').toLowerCase().trim();
    const search = (searchParams.get('q') || '').toLowerCase().trim();
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get('pageSize') || 25)));

    const [submissions, orders, profiles, entitlements, auditLogs, emailEvents] = await Promise.all([
      safeSelect('payment_submissions', 'submitted_at'),
      safeSelect('payment_orders', 'created_at'),
      safeSelect('profiles', 'created_at'),
      safeSelect('user_entitlements', 'created_at'),
      safeSelect('payment_audit_logs', 'created_at'),
      safeSelect('email_events', 'created_at')
    ]);

    const profileByEmail = new Map();
    for (const p of profiles) {
      if (p.email) profileByEmail.set(p.email.toLowerCase().trim(), p);
    }

    const orderById = new Map();
    for (const o of orders) {
      if (o.gateway_order_id) orderById.set(o.gateway_order_id, o);
      if (o.id) orderById.set(String(o.id), o);
    }

    const submissionOrderIds = new Set(submissions.map((s) => s.order_id));
    const enrichedSubmissions = submissions.map((s) => {
      const ord = orderById.get(s.order_id) || {};
      const prof = profileByEmail.get((s.customer_email || '').toLowerCase()) || {};
      const plan = getPlanDetails(s.plan_id);
      const modelName = plan?.allowedModels?.slice(-1)[0] || s.plan_id;
      return {
        ...s,
        customer_name: prof.display_name || s.customer_email?.split('@')[0] || 'Customer',
        customer_id: prof.id || ord.user_id || null,
        account_created_at: prof.created_at || null,
        email_verified: Boolean(prof.id),
        plan_name: plan?.name || s.plan_id,
        ai_model: modelName,
        duration_days: plan?.durationDays || 30,
        currency: ord.currency || 'INR',
        order_created_at: ord.created_at || s.submitted_at,
        order_status: ord.status || s.submission_status
      };
    });

    const pendingOrdersWithoutUtr = orders
      .filter((o) => !submissionOrderIds.has(o.gateway_order_id) && !submissionOrderIds.has(String(o.id)))
      .map((o) => {
        const prof = profileByEmail.get((o.user_email || '').toLowerCase()) || {};
        const plan = getPlanDetails(o.plan_id);
        const modelName = plan?.allowedModels?.slice(-1)[0] || o.plan_id;
        return {
          id: o.id,
          order_id: o.gateway_order_id || String(o.id),
          customer_email: o.user_email,
          customer_name: prof.display_name || o.user_email?.split('@')[0] || 'Customer',
          customer_id: prof.id || o.user_id || null,
          account_created_at: prof.created_at || null,
          email_verified: Boolean(prof.id),
          plan_id: o.plan_id,
          plan_name: plan?.name || o.plan_id,
          ai_model: modelName,
          duration_days: plan?.durationDays || 30,
          amount: o.amount,
          currency: o.currency || 'INR',
          normalized_utr: null,
          submitted_utr: null,
          submission_status: o.status === 'paid' ? 'approved' : o.status === 'rejected' ? 'rejected' : 'awaiting_utr',
          submitted_at: o.created_at,
          order_created_at: o.created_at,
          order_status: o.status,
          reviewed_at: null,
          reviewed_by: null,
          rejection_reason: null
        };
      });

    const allRequests = [...enrichedSubmissions, ...pendingOrdersWithoutUtr].sort(
      (a, b) => new Date(b.submitted_at || 0).getTime() - new Date(a.submitted_at || 0).getTime()
    );

    let filtered = allRequests;
    if (statusFilter && statusFilter !== 'all') {
      filtered = filtered.filter((r) => r.submission_status === statusFilter);
    }
    if (planFilter && planFilter !== 'all') {
      filtered = filtered.filter((r) => (r.plan_id || '').toLowerCase() === planFilter);
    }
    if (modelFilter && modelFilter !== 'all') {
      filtered = filtered.filter((r) => (r.ai_model || '').toLowerCase() === modelFilter);
    }
    if (search) {
      filtered = filtered.filter(
        (r) =>
          (r.order_id || '').toLowerCase().includes(search) ||
          (r.customer_email || '').toLowerCase().includes(search) ||
          (r.customer_name || '').toLowerCase().includes(search) ||
          (r.normalized_utr || '').toLowerCase().includes(search)
      );
    }

    const totalFiltered = filtered.length;
    const pagedRequests = filtered.slice((page - 1) * pageSize, page * pageSize);

    const customerMap = new Map();
    for (const p of profiles) {
      const email = (p.email || '').toLowerCase().trim();
      if (!email) continue;
      customerMap.set(email, {
        customer_id: p.id,
        name: p.display_name || email.split('@')[0],
        email,
        created_at: p.created_at,
        email_verified: true,
        account_status: 'active',
        total_orders: 0,
        approved_purchases: 0,
        rejected_purchases: 0,
        active_plans: [],
        purchased_models: [],
        total_spent: 0
      });
    }
    for (const r of allRequests) {
      const email = (r.customer_email || '').toLowerCase().trim();
      if (!email) continue;
      if (!customerMap.has(email)) {
        customerMap.set(email, {
          customer_id: r.customer_id || null,
          name: r.customer_name || email.split('@')[0],
          email,
          created_at: r.order_created_at,
          email_verified: Boolean(r.email_verified),
          account_status: 'active',
          total_orders: 0,
          approved_purchases: 0,
          rejected_purchases: 0,
          active_plans: [],
          purchased_models: [],
          total_spent: 0
        });
      }
      const c = customerMap.get(email);
      c.total_orders += 1;
      if (r.submission_status === 'approved') {
        c.approved_purchases += 1;
        c.total_spent += Number(r.amount || 0);
      } else if (r.submission_status === 'rejected') {
        c.rejected_purchases += 1;
      }
    }

    const nowMs = Date.now();
    const enrichedEntitlements = entitlements.map((e) => {
      const prof = profileByEmail.get((e.user_email || '').toLowerCase()) || {};
      const plan = getPlanDetails(e.plan_id);
      const isExpired = e.expires_at && new Date(e.expires_at).getTime() < nowMs;
      const computedStatus = e.status === 'active' && isExpired ? 'expired' : e.status;
      const c = customerMap.get((e.user_email || '').toLowerCase());
      if (c && computedStatus === 'active') {
        if (!c.active_plans.includes(plan?.name || e.plan_id)) {
          c.active_plans.push(plan?.name || e.plan_id);
        }
        (e.allowed_models || []).forEach((m) => {
          if (!c.purchased_models.includes(m)) c.purchased_models.push(m);
        });
      }
      return {
        ...e,
        customer_name: prof.display_name || e.user_email?.split('@')[0] || 'Customer',
        plan_name: plan?.name || e.plan_id,
        unlocked_model: (e.allowed_models || []).slice(-1)[0] || e.plan_id,
        computed_status: computedStatus
      };
    });

    const approvedList = allRequests.filter((r) => r.submission_status === 'approved');
    const pendingList = allRequests.filter((r) => r.submission_status === 'under_review');
    const rejectedList = allRequests.filter((r) => r.submission_status === 'rejected');

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(startOfToday.getFullYear(), startOfToday.getMonth(), 1);
    const startOfYear = new Date(startOfToday.getFullYear(), 0, 1);

    let dailyRevenue = 0;
    let monthlyRevenue = 0;
    let yearlyRevenue = 0;
    let totalApprovedRevenue = 0;
    const byPlan = {};
    const byModel = {};
    const dailySeriesMap = new Map();

    for (const item of approvedList) {
      const amt = Number(item.amount || 0);
      const dt = new Date(item.reviewed_at || item.submitted_at || Date.now());
      totalApprovedRevenue += amt;
      if (dt >= startOfToday) dailyRevenue += amt;
      if (dt >= startOfMonth) monthlyRevenue += amt;
      if (dt >= startOfYear) yearlyRevenue += amt;

      const pKey = item.plan_name || item.plan_id;
      byPlan[pKey] = byPlan[pKey] || { count: 0, revenue: 0 };
      byPlan[pKey].count += 1;
      byPlan[pKey].revenue += amt;

      const mKey = item.ai_model || item.plan_id;
      byModel[mKey] = byModel[mKey] || { count: 0, revenue: 0 };
      byModel[mKey].count += 1;
      byModel[mKey].revenue += amt;

      const dayKey = dt.toISOString().slice(0, 10);
      dailySeriesMap.set(dayKey, (dailySeriesMap.get(dayKey) || 0) + amt);
    }

    const activeEntitlements = enrichedEntitlements.filter((e) => e.computed_status === 'active');
    const activePremiumUsers = new Set(activeEntitlements.map((e) => (e.user_email || '').toLowerCase())).size;

    const summary = {
      totalCustomers: customerMap.size,
      totalOrders: allRequests.length,
      pending: pendingList.length,
      awaitingUtr: allRequests.filter((r) => r.submission_status === 'awaiting_utr').length,
      approved: approvedList.length,
      rejected: rejectedList.length,
      approvedRevenue: totalApprovedRevenue,
      pendingAmount: pendingList.reduce((acc, s) => acc + Number(s.amount || 0), 0),
      activePremiumUsers,
      activeEntitlements: activeEntitlements.length
    };

    const analytics = {
      totalApprovedRevenue,
      dailyRevenue,
      monthlyRevenue,
      yearlyRevenue,
      byPlan,
      byModel,
      dailySeries: Array.from(dailySeriesMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-14)
        .map(([date, revenue]) => ({ date, revenue }))
    };

    return NextResponse.json(
      {
        success: true,
        adminEmail: auth.adminEmail,
        summary,
        analytics,
        pagination: { page, pageSize, total: totalFiltered },
        requests: pagedRequests,
        allRequestsCount: allRequests.length,
        customers: Array.from(customerMap.values()),
        entitlements: enrichedEntitlements,
        auditLogs: auditLogs.slice(0, 100),
        emailEvents: emailEvents.slice(0, 100),
        plans: Object.values(GURU_PLANS)
      },
      { headers: corsHeaders() }
    );
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to fetch payment requests' }, { status: 500, headers: corsHeaders() });
  }
}

export async function POST(request) {
  const auth = await authorizeAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ error: 'Unauthorized admin access' }, { status: 403, headers: corsHeaders() });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { action, orderId, reason, checklist, entitlementId, newStatus, emailEventId } = body;

    if (!action) {
      return NextResponse.json({ error: 'Missing action' }, { status: 400, headers: corsHeaders() });
    }

    if (action === 'retry_email') {
      if (!emailEventId) {
        return NextResponse.json({ error: 'Missing emailEventId' }, { status: 400, headers: corsHeaders() });
      }
      const { data: ev, error: evErr } = await supabaseAdmin
        .from('email_events')
        .select('*')
        .eq('id', emailEventId)
        .maybeSingle();
      if (evErr || !ev) {
        return NextResponse.json({ error: 'Email event not found' }, { status: 404, headers: corsHeaders() });
      }
      const res = await sendIdempotentEmail({
        idempotencyKey: ev.idempotency_key,
        eventType: ev.event_type,
        orderId: ev.order_id,
        recipientEmail: ev.recipient_email,
        subject: ev.subject,
        html: ev.payload?.html || `<p>GuruAI Payment Notification for Order ${ev.order_id || ''}</p>`,
        payload: ev.payload || {}
      });
      return NextResponse.json({ success: res.sent, result: res }, { headers: corsHeaders() });
    }

    if (action === 'update_entitlement') {
      if (!entitlementId || !['active', 'revoked', 'expired'].includes(newStatus) || !reason?.trim()) {
        return NextResponse.json(
          { error: 'entitlementId, valid newStatus (active/revoked/expired), and mandatory audit reason are required.' },
          { status: 400, headers: corsHeaders() }
        );
      }
      const { data: existingEnt, error: entErr } = await supabaseAdmin
        .from('user_entitlements')
        .select('*')
        .eq('id', entitlementId)
        .maybeSingle();
      if (entErr || !existingEnt) {
        return NextResponse.json({ error: 'Entitlement not found' }, { status: 404, headers: corsHeaders() });
      }

      const { error: updErr } = await supabaseAdmin
        .from('user_entitlements')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', entitlementId);
      if (updErr) throw updErr;

      await PaymentRepository.logAudit({
        userId: existingEnt.user_id,
        paymentId: existingEnt.source_payment_id || entitlementId,
        action: `admin_entitlement_${newStatus}`,
        previousStatus: existingEnt.status,
        newStatus,
        metadata: { adminEmail: auth.adminEmail, reason: reason.trim(), planId: existingEnt.plan_id }
      });

      return NextResponse.json({ success: true, status: newStatus }, { headers: corsHeaders() });
    }

    if (!orderId || !['approve', 'reject', 'return_to_pending'].includes(action)) {
      return NextResponse.json({ error: 'Invalid action or missing orderId' }, { status: 400, headers: corsHeaders() });
    }

    const { data: submission, error: subErr } = await supabaseAdmin
      .from('payment_submissions')
      .select('*')
      .eq('order_id', orderId)
      .maybeSingle();

    if (subErr) throw subErr;
    if (!submission) {
      return NextResponse.json({ error: 'Payment submission not found' }, { status: 404, headers: corsHeaders() });
    }

    const nowIso = new Date().toISOString();
    const order = await PaymentRepository.getPaymentOrder(orderId);
    const plan = getPlanDetails(submission.plan_id);

    if (action === 'return_to_pending') {
      if (!reason?.trim()) {
        return NextResponse.json({ error: 'A mandatory reason is required to return a request to pending.' }, { status: 400, headers: corsHeaders() });
      }
      if (submission.submission_status === 'approved') {
        return NextResponse.json(
          { error: 'Approved orders with activated entitlements cannot be returned to pending. Use Model Access Control with an audit reason if revocation is required.' },
          { status: 409, headers: corsHeaders() }
        );
      }
      await supabaseAdmin
        .from('payment_submissions')
        .update({
          submission_status: 'under_review',
          reviewed_at: null,
          reviewed_by: auth.adminEmail,
          rejection_reason: null
        })
        .eq('id', submission.id);

      if (order?.id) {
        await supabaseAdmin
          .from('payment_orders')
          .update({ status: 'under_review', updated_at: nowIso })
          .eq('id', order.id);
      }

      await PaymentRepository.logAudit({
        userId: order?.user_id || null,
        paymentId: submission.normalized_utr,
        action: 'admin_returned_to_pending',
        previousStatus: submission.submission_status,
        newStatus: 'under_review',
        metadata: { orderId, adminEmail: auth.adminEmail, reason: reason.trim() }
      });

      return NextResponse.json({ success: true, status: 'under_review', orderId }, { headers: corsHeaders() });
    }

    if (submission.submission_status !== 'under_review') {
      return NextResponse.json(
        { error: `Order is already ${submission.submission_status}.` },
        { status: 409, headers: corsHeaders() }
      );
    }

    if (action === 'approve') {
      if (!plan) {
        return NextResponse.json({ error: `Unknown plan ${submission.plan_id}` }, { status: 400, headers: corsHeaders() });
      }

      const { data: dupEnt } = await supabaseAdmin
        .from('user_entitlements')
        .select('id')
        .eq('source_payment_id', submission.normalized_utr)
        .eq('status', 'active')
        .maybeSingle();
      if (dupEnt) {
        return NextResponse.json(
          { error: 'Entitlement has already been activated for this transaction.' },
          { status: 409, headers: corsHeaders() }
        );
      }

      const { error: updSubErr } = await supabaseAdmin
        .from('payment_submissions')
        .update({
          submission_status: 'approved',
          reviewed_at: nowIso,
          reviewed_by: auth.adminEmail
        })
        .eq('id', submission.id)
        .eq('submission_status', 'under_review');

      if (updSubErr) throw updSubErr;

      if (order?.id) {
        await supabaseAdmin
          .from('payment_orders')
          .update({ status: 'paid', updated_at: nowIso })
          .eq('id', order.id);
      }

      await PaymentRepository.grantUserEntitlement({
        userId: order?.user_id || null,
        userEmail: submission.customer_email,
        planId: plan.planId,
        allowedModels: plan.allowedModels,
        durationDays: plan.durationDays,
        sourcePaymentId: submission.normalized_utr
      });

      await PaymentRepository.logAudit({
        userId: order?.user_id || null,
        paymentId: submission.normalized_utr,
        action: 'admin_payment_approved',
        previousStatus: 'under_review',
        newStatus: 'approved',
        metadata: {
          orderId,
          adminEmail: auth.adminEmail,
          planId: plan.planId,
          amount: submission.amount,
          checklist: checklist || null
        }
      });

      const unlockedModelName = plan.allowedModels[plan.allowedModels.length - 1] || plan.name;
      await createCustomerNotification({
        userId: order?.user_id || null,
        userEmail: submission.customer_email,
        orderId,
        title: 'Payment Approved & AI Model Unlocked!',
        message: `Your payment of ₹${submission.amount} (UTR ${submission.normalized_utr}) has been verified. ${plan.name} (${unlockedModelName}) is now ACTIVE.`,
        type: 'success',
        destinationUrl: '/dashboard?tab=models'
      });

      await sendIdempotentEmail({
        idempotencyKey: `customer_approval_${orderId}_${submission.normalized_utr}`,
        eventType: 'customer_approval',
        orderId,
        recipientEmail: submission.customer_email,
        subject: `Payment Verified & ${plan.name} Activated — GuruAI`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#070911;color:#f1f5f9;border-radius:14px;">
            <h2 style="color:#34d399;margin-top:0;">Your GuruAI Premium Plan is Active!</h2>
            <p>Your UPI payment has been verified and your purchased AI model is now unlocked.</p>
            <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
              <tr><td style="padding:6px 0;color:#94a3b8;">Order ID:</td><td><strong>${orderId}</strong></td></tr>
              <tr><td style="padding:6px 0;color:#94a3b8;">Plan:</td><td>${plan.name}</td></tr>
              <tr><td style="padding:6px 0;color:#94a3b8;">Unlocked Model:</td><td><strong style="color:#38bdf8;">${unlockedModelName}</strong></td></tr>
              <tr><td style="padding:6px 0;color:#94a3b8;">Amount Paid:</td><td>₹${submission.amount}</td></tr>
              <tr><td style="padding:6px 0;color:#94a3b8;">UTR Reference:</td><td>${submission.normalized_utr}</td></tr>
            </table>
            <a href="https://ai.webguruji.online/dashboard" style="display:inline-block;padding:12px 20px;background:#38bdf8;color:#070911;font-weight:bold;text-decoration:none;border-radius:10px;">Launch Your AI Model</a>
          </div>
        `,
        payload: { orderId, planId: plan.planId, utr: submission.normalized_utr }
      });

      return NextResponse.json({ success: true, status: 'approved', orderId }, { headers: corsHeaders() });
    }

    const rejectionReason = String(reason || '').trim() || 'Transaction verification failed against official merchant records.';
    await supabaseAdmin
      .from('payment_submissions')
      .update({
        submission_status: 'rejected',
        reviewed_at: nowIso,
        reviewed_by: auth.adminEmail,
        rejection_reason: rejectionReason
      })
      .eq('id', submission.id)
      .eq('submission_status', 'under_review');

    if (order?.id) {
      await supabaseAdmin
        .from('payment_orders')
        .update({ status: 'rejected', updated_at: nowIso })
        .eq('id', order.id);
    }

    await PaymentRepository.logAudit({
      userId: order?.user_id || null,
      paymentId: submission.normalized_utr,
      action: 'admin_payment_rejected',
      previousStatus: 'under_review',
      newStatus: 'rejected',
      metadata: { orderId, adminEmail: auth.adminEmail, reason: rejectionReason, checklist: checklist || null }
    });

    await createCustomerNotification({
      userId: order?.user_id || null,
      userEmail: submission.customer_email,
      orderId,
      title: 'Payment Verification Failed',
      message: `Order ${orderId} (UTR ${submission.normalized_utr}) was rejected: ${rejectionReason}`,
      type: 'error',
      destinationUrl: `/dashboard?tab=purchases&orderId=${encodeURIComponent(orderId)}`
    });

    await sendIdempotentEmail({
      idempotencyKey: `customer_rejection_${orderId}_${submission.normalized_utr}`,
      eventType: 'customer_rejection',
      orderId,
      recipientEmail: submission.customer_email,
      subject: `Payment Verification Failed — Order ${orderId}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#070911;color:#f1f5f9;border-radius:14px;">
          <h2 style="color:#f87171;margin-top:0;">Payment Could Not Be Verified</h2>
          <p>We could not verify your UPI payment for Order <strong>${orderId}</strong> (UTR: <strong>${submission.normalized_utr}</strong>).</p>
          <p style="padding:12px;background:#1e293b;border-radius:8px;color:#fca5a5;"><strong>Reason:</strong> ${rejectionReason}</p>
          <p>Your AI model remains locked. If you believe this is a mistake, contact <a href="mailto:info@webguruji.online" style="color:#38bdf8;">info@webguruji.online</a> or start a new purchase from Buy Plans.</p>
        </div>
      `,
      payload: { orderId, reason: rejectionReason, utr: submission.normalized_utr }
    });

    return NextResponse.json({ success: true, status: 'rejected', orderId }, { headers: corsHeaders() });
  } catch (err) {
    console.error('API /api/admin/payment-requests POST error:', err);
    return NextResponse.json({ error: err.message || 'Admin action failed' }, { status: 500, headers: corsHeaders() });
  }
}
