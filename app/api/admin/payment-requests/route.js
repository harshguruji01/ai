import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { getPlanDetails } from '@/lib/payment/pricing';
import { PaymentRepository } from '@/lib/payment/repository';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { sendHostingerEmail } from '@/lib/mail';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ADMIN_EMAILS = new Set([
  'totalearthshorts2024@gmail.com',
  'harshguruji01@gmail.com',
  'info@webguruji.online'
]);

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-admin-secret'
  };
}

async function authorizeAdmin(request) {
  const secret = request.headers.get('x-admin-secret');
  if (process.env.ADMIN_API_SECRET && secret === process.env.ADMIN_API_SECRET) {
    return { ok: true, adminEmail: 'admin-api@webguruji.online' };
  }
  const authState = await getAuthenticatedUser();
  const email = (authState.user?.email || '').toLowerCase().trim();
  if (email && ADMIN_EMAILS.has(email)) {
    return { ok: true, adminEmail: email };
  }
  return { ok: false, adminEmail: null };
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
    const { data: submissions, error } = await supabaseAdmin
      .from('payment_submissions')
      .select('*')
      .order('submitted_at', { ascending: false });

    if (error) throw error;

    const list = submissions || [];
    const summary = {
      total: list.length,
      pending: list.filter((s) => s.submission_status === 'under_review').length,
      approved: list.filter((s) => s.submission_status === 'approved').length,
      rejected: list.filter((s) => s.submission_status === 'rejected').length,
      approvedRevenue: list
        .filter((s) => s.submission_status === 'approved')
        .reduce((acc, s) => acc + Number(s.amount || 0), 0)
    };

    return NextResponse.json({ success: true, summary, requests: list }, { headers: corsHeaders() });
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
    const { action, orderId, reason } = body;

    if (!orderId || !['approve', 'reject'].includes(action)) {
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

    if (submission.submission_status !== 'under_review') {
      return NextResponse.json(
        { error: `Order is already ${submission.submission_status}.` },
        { status: 409, headers: corsHeaders() }
      );
    }

    const order = await PaymentRepository.getPaymentOrder(orderId);
    const plan = getPlanDetails(submission.plan_id);
    const nowIso = new Date().toISOString();

    if (action === 'approve') {
      if (!plan) {
        return NextResponse.json({ error: 'Unknown plan configuration' }, { status: 400, headers: corsHeaders() });
      }

      // 1. Mark submission approved
      await supabaseAdmin
        .from('payment_submissions')
        .update({
          submission_status: 'approved',
          reviewed_at: nowIso,
          reviewed_by: auth.adminEmail
        })
        .eq('id', submission.id);

      // 2. Mark order paid
      if (order) {
        await PaymentRepository.updatePaymentOrderStatus(order.gateway_order_id || orderId, 'paid');
      }

      // 3. Grant exact purchased plan entitlement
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
        action: 'admin_approved',
        previousStatus: 'under_review',
        newStatus: 'approved',
        metadata: { orderId, adminEmail: auth.adminEmail, planId: plan.planId }
      });

      // 4. Send customer thank-you email
      try {
        await sendHostingerEmail({
          to: submission.customer_email,
          subject: `Welcome to GuruAI Premium – Your ${plan.name} Is Unlocked!`,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#070911;color:#f1f5f9;border-radius:14px;">
              <h2 style="color:#34d399;margin-top:0;">Welcome to GuruAI Premium!</h2>
              <p>Hello,</p>
              <p>Thank you for choosing GuruAI by HarshGuruJi! Your payment has been verified and your selected AI model is now unlocked.</p>
              <div style="background:#0f172a;padding:16px;border-radius:10px;margin:16px 0;">
                <p style="margin:4px 0;"><strong>Order ID:</strong> ${orderId}</p>
                <p style="margin:4px 0;"><strong>Plan:</strong> ${plan.name}</p>
                <p style="margin:4px 0;"><strong>Amount Paid:</strong> ₹${submission.amount}</p>
                <p style="margin:4px 0;"><strong>Payment Reference (UTR):</strong> ${submission.normalized_utr}</p>
                <p style="margin:4px 0;"><strong>Status:</strong> Successfully Approved</p>
              </div>
              <a href="https://ai.webguruji.online/" style="display:inline-block;padding:12px 22px;background:#38bdf8;color:#070911;font-weight:bold;text-decoration:none;border-radius:10px;">LAUNCH GURUAI</a>
            </div>
          `
        });
      } catch (e) {
        console.warn('Customer approval email failed:', e.message);
      }

      return NextResponse.json({ success: true, status: 'approved', orderId }, { headers: corsHeaders() });
    }

    // REJECT
    const rejectReason = String(reason || 'Transaction could not be verified').trim();
    await supabaseAdmin
      .from('payment_submissions')
      .update({
        submission_status: 'rejected',
        reviewed_at: nowIso,
        reviewed_by: auth.adminEmail,
        rejection_reason: rejectReason
      })
      .eq('id', submission.id);

    if (order) {
      await supabaseAdmin
        .from('payment_orders')
        .update({ status: 'rejected', updated_at: nowIso })
        .eq('id', order.id);
    }

    await PaymentRepository.logAudit({
      userId: order?.user_id || null,
      paymentId: submission.normalized_utr,
      action: 'admin_rejected',
      previousStatus: 'under_review',
      newStatus: 'rejected',
      metadata: { orderId, adminEmail: auth.adminEmail, reason: rejectReason }
    });

    try {
      await sendHostingerEmail({
        to: submission.customer_email,
        subject: `GuruAI Payment Verification Update – ${orderId}`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#070911;color:#f1f5f9;border-radius:14px;">
            <h2 style="color:#f87171;margin-top:0;">Payment Verification Rejected</h2>
            <p>Your payment verification request for Order <strong>${orderId}</strong> (UTR: <code>${submission.normalized_utr}</code>) could not be approved.</p>
            <p><strong>Reason:</strong> ${rejectReason}</p>
            <p>If you believe this is an error, please contact <a href="mailto:info@webguruji.online" style="color:#38bdf8;">info@webguruji.online</a>.</p>
          </div>
        `
      });
    } catch (e) {
      console.warn('Customer rejection email failed:', e.message);
    }

    return NextResponse.json({ success: true, status: 'rejected', orderId, reason: rejectReason }, { headers: corsHeaders() });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Admin action failed' }, { status: 500, headers: corsHeaders() });
  }
}
