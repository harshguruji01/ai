import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { getPlanDetails } from '@/lib/payment/pricing';
import { PaymentRepository } from '@/lib/payment/repository';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { createCustomerNotification, sendIdempotentEmail } from '@/lib/payment/notifications';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ADMIN_NOTIFY_EMAIL = 'totalearthshorts2024@gmail.com';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-user-email'
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawUtr = String(body.utr || '').trim();
    const orderId = String(body.orderId || '').trim();
    const authState = await getAuthenticatedUser();
    const email = String(authState.user?.email || body.email || '').trim().toLowerCase();

    if (!orderId || !email) {
      return NextResponse.json(
        { error: 'Order ID and verified customer email are required.' },
        { status: 400, headers: corsHeaders() }
      );
    }

    const normalizedUtr = rawUtr.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z0-9]{10,24}$/.test(normalizedUtr)) {
      return NextResponse.json(
        { error: 'Please enter a valid 10–24 character UPI UTR / transaction reference number.' },
        { status: 400, headers: corsHeaders() }
      );
    }

    const order = await PaymentRepository.getPaymentOrder(orderId);
    if (!order) {
      return NextResponse.json(
        { error: 'Order not found. Please start checkout from GuruAI Buy Plans.' },
        { status: 404, headers: corsHeaders() }
      );
    }

    if (order.status === 'paid') {
      return NextResponse.json(
        { error: 'This order has already been approved.' },
        { status: 409, headers: corsHeaders() }
      );
    }

    if (order.status === 'under_review') {
      return NextResponse.json(
        { error: 'A UTR has already been submitted for this order and is currently under review.' },
        { status: 409, headers: corsHeaders() }
      );
    }

    const plan = getPlanDetails(order.plan_id);
    const amount = plan ? plan.priceInr : Number(order.amount);

    // Insert into payment_submissions (DB-level UNIQUE constraint on normalized_utr)
    const { error: subErr } = await supabaseAdmin
      .from('payment_submissions')
      .insert({
        order_id: order.gateway_order_id || orderId,
        customer_email: email,
        plan_id: order.plan_id,
        amount,
        normalized_utr: normalizedUtr,
        submitted_utr: rawUtr,
        submission_status: 'under_review'
      });

    if (subErr) {
      if (subErr.code === '23505' || /duplicate|unique/i.test(subErr.message || '')) {
        return NextResponse.json(
          { error: 'THIS TRANSACTION REFERENCE HAS ALREADY BEEN SUBMITTED. Please check your payment details or contact support.' },
          { status: 409, headers: corsHeaders() }
        );
      }
      throw subErr;
    }

    // Move order status to under_review
    await supabaseAdmin
      .from('payment_orders')
      .update({ status: 'under_review', updated_at: new Date().toISOString() })
      .eq('id', order.id);

    await PaymentRepository.logAudit({
      userId: order.user_id,
      paymentId: normalizedUtr,
      action: 'utr_submitted',
      previousStatus: order.status,
      newStatus: 'under_review',
      metadata: { orderId, email, planId: order.plan_id, amount }
    });

    // Record customer notification
    await createCustomerNotification({
      userId: order.user_id,
      userEmail: email,
      orderId,
      title: 'UTR Submitted & Under Review',
      message: `Your UTR (${normalizedUtr}) for ${plan?.name || order.plan_id} (₹${amount}) has been submitted. Our admin team is verifying your transaction.`,
      type: 'info',
      destinationUrl: `/dashboard?tab=purchases&orderId=${encodeURIComponent(orderId)}`
    });

    // Notify Admin idempotently
    const adminHtml = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;background:#0b1020;color:#f1f5f9;border-radius:12px;">
        <h2 style="color:#38bdf8;margin-top:0;">New GuruAI Payment Verification Request</h2>
        <p>A new GuruAI premium plan purchase is awaiting manual verification.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
          <tr><td style="padding:6px 0;color:#94a3b8;">Order ID:</td><td><strong>${orderId}</strong></td></tr>
          <tr><td style="padding:6px 0;color:#94a3b8;">Customer Email:</td><td>${email}</td></tr>
          <tr><td style="padding:6px 0;color:#94a3b8;">Selected Plan:</td><td>${plan?.name || order.plan_id}</td></tr>
          <tr><td style="padding:6px 0;color:#94a3b8;">Amount:</td><td>₹${amount}</td></tr>
          <tr><td style="padding:6px 0;color:#94a3b8;">Submitted UTR:</td><td><strong style="color:#fbbf24;">${normalizedUtr}</strong></td></tr>
          <tr><td style="padding:6px 0;color:#94a3b8;">Status:</td><td>UNDER REVIEW</td></tr>
        </table>
        <p>Please open your administration dashboard, verify the UTR against official merchant bank/UPI records, and approve or reject the purchase.</p>
        <a href="https://admin.webguruji.online/admin-payments.html" style="display:inline-block;padding:10px 18px;background:#38bdf8;color:#070911;font-weight:bold;text-decoration:none;border-radius:8px;">Open Payment Control Center</a>
      </div>
    `;
    const mailRes = await sendIdempotentEmail({
      idempotencyKey: `admin_utr_${orderId}_${normalizedUtr}`,
      eventType: 'admin_utr_alert',
      orderId,
      recipientEmail: ADMIN_NOTIFY_EMAIL,
      subject: `New GuruAI Payment Verification Request – ${orderId}`,
      html: adminHtml,
      payload: { email, planId: order.plan_id, amount, utr: normalizedUtr }
    });
    const emailSent = Boolean(mailRes?.sent);

    return NextResponse.json(
      {
        success: true,
        status: 'under_review',
        orderId,
        utr: normalizedUtr,
        emailSent
      },
      { headers: corsHeaders() }
    );
  } catch (error) {
    console.error('API /api/payment/submit-utr Exception:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to submit UTR.' },
      { status: 500, headers: corsHeaders() }
    );
  }
}
